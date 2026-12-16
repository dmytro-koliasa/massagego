/**
 * Synthetic-only local restore drill. Never reads a real DATABASE_URL, uploads,
 * production keys, or backup objects. Requires a locally available Docker
 * postgres:16-alpine image. Creates fresh resources and removes only those it
 * created, checking resource IDs/labels and filesystem targets first.
 */
import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";
import { execFileSync, spawn } from "node:child_process";
import net from "node:net";
import { existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, unlinkSync, writeFileSync } from "node:fs";
import { dirname, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";

const repo = realpathSync(resolve(dirname(fileURLToPath(import.meta.url)), ".."));
const marker = randomBytes(16).toString("hex");
const suffix = marker.slice(0, 12);
const sourceDb = `drill_source_${suffix}`;
const restoreDb = `drill_restore_${suffix}`;
const label = `org.massagego.synthetic-drill=${marker}`;
const containerName = `massagego-restore-drill-${suffix}`;
const projectRoot = realpathSync(process.cwd());
if (projectRoot !== repo) throw new Error("Run the synthetic drill from the repository root");
let containerId = "", workspace = "", proxy = null;
const proxySockets = new Set(), proxyProcesses = new Set();
let encryptionKey = null;
let interrupted = false;
for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => { interrupted = true; });
const checkInterrupted = () => { if (interrupted) throw new Error("Synthetic drill interrupted"); };

function command(file, args, options = {}) {
  checkInterrupted();
  return execFileSync(file, args, { encoding: options.binary ? undefined : "utf8", input: options.input, cwd: options.cwd ?? repo, env: options.env ?? process.env, stdio: ["pipe", "pipe", "pipe"], maxBuffer: 32 * 1024 * 1024, timeout: options.timeout ?? 120_000 });
}
function docker(...args) { return String(command("docker", args)).trim(); }
function commandAsync(file, args, options = {}) {
  checkInterrupted();
  return new Promise((resolveCommand, reject) => {
    const child = spawn(file, args, { cwd: options.cwd ?? repo, env: options.env ?? process.env, stdio: ["ignore", "pipe", "pipe"], windowsHide: true });
    let output = "", errors = "";
    child.stdout.on("data", data => { if (output.length < 100_000) output += data.toString(); });
    child.stderr.on("data", data => { if (errors.length < 100_000) errors += data.toString(); });
    const timer = setTimeout(() => { child.kill(); reject(new Error("Synthetic subprocess timed out")); }, options.timeout ?? 120_000);
    child.on("error", error => { clearTimeout(timer); reject(error); });
    child.on("close", code => { clearTimeout(timer); if (code === 0) resolveCommand(output); else reject(new Error(`Synthetic subprocess failed (${code}): ${errors.slice(-3000)} ${output.slice(-3000)}`)); });
  });
}
function sha(value) { return createHash("sha256").update(value).digest("hex"); }
function ensure(condition, message) { if (!condition) throw new Error(message); }
function safeDirectory(dir) {
  const absolute = realpathSync(dir);
  ensure(absolute.startsWith(repo + sep) && /^\.synthetic-restore-[a-zA-Z0-9]+$/.test(relative(repo, absolute)), "Unsafe synthetic workspace");
  return absolute;
}
function cleanup() {
  // Cleanup must remain possible after an interrupt.
  interrupted = false;
  encryptionKey?.fill(0);
  for (const socket of proxySockets) socket.destroy();
  for (const child of proxyProcesses) child.kill();
  proxy?.close();
  // Never delete by a caller-supplied path or name. Inspect IDs and our marker first.
  if (containerId) {
    const found = docker("inspect", "--format", '{{.Id}} {{index .Config.Labels "org.massagego.synthetic-drill"}}', containerId).split(" ");
    ensure(found[0] === containerId && found[1] === marker, "Container identity changed; refusing cleanup");
    docker("rm", "--force", containerId);
  }
  if (workspace && existsSync(workspace)) rmSync(safeDirectory(workspace), { recursive: true, force: false });
}
function isolatedEnv(extra) {
  const env = {};
  for (const name of ["PATH", "Path", "SystemRoot", "SYSTEMROOT", "WINDIR", "TEMP", "TMP", "PATHEXT"]) if (process.env[name]) env[name] = process.env[name];
  return { ...env, NODE_ENV: "test", CI: "1", NO_COLOR: "1", EMAIL_PROVIDER: "mock", BLOB_READ_WRITE_TOKEN: "", TELEGRAM_BOT_TOKEN: "", RESEND_API_KEY: "", ...extra };
}
function databaseUrl(port, database) { return `postgresql://drill@127.0.0.1:${port}/${database}?schema=public`; }
function client(port, database) { return new pg.Client({ host: "127.0.0.1", port, user: "drill", database, ssl: false, connectionTimeoutMillis: 10_000 }); }
const networkGuardOption = `--require="${join(repo, "tests/drill/deny-network.cjs").replaceAll("\\", "/")}"`;

async function runReplay(dbPort, database, targetRoot, configPath) {
  ensure([sourceDb, restoreDb].includes(database), "Unsafe database name");
  ensure([join(workspace, "source"), join(workspace, "restored")].includes(targetRoot), "Unsafe replay directory");
  const env = isolatedEnv({
    DATABASE_URL: databaseUrl(dbPort, database), TEST_DATABASE_URL: databaseUrl(dbPort, database),
    MASSAGEGO_DRILL_TARGET_ROOT: targetRoot, MASSAGEGO_DRILL_MARKER: marker, MASSAGEGO_DRILL_DB_PORT: String(dbPort),
    NODE_OPTIONS: networkGuardOption,
  });
  await commandAsync(process.execPath, [join(repo, "node_modules/vitest/vitest.mjs"), "run", "--config", configPath, "--no-color"], { cwd: targetRoot, env, timeout: 120_000 });
}

try {
  const dockerHost = docker("context", "inspect", "--format", "{{.Endpoints.docker.Host}}");
  ensure(/^(npipe:|unix:)/.test(dockerHost) && (!process.env.DOCKER_HOST || /^(npipe:|unix:)/.test(process.env.DOCKER_HOST)), "Synthetic drill requires a local Docker daemon");
  docker("image", "inspect", "postgres:16-alpine"); // Refuse an implicit image pull.
  workspace = safeDirectory(mkdtempSync(join(repo, ".synthetic-restore-")));
  const sourceDir = join(workspace, "source"), restoredDir = join(workspace, "restored");
  for (const dir of [sourceDir, restoredDir]) { mkdirSync(dir); writeFileSync(join(dir, ".synthetic-drill"), marker, { mode: 0o600 }); }
  containerId = docker("run", "--detach", "--pull", "never", "--name", containerName, "--label", label, "--network", "none", "-e", "POSTGRES_USER=drill", "-e", "POSTGRES_HOST_AUTH_METHOD=trust", "postgres:16-alpine");
  ensure(/^[a-f0-9]{64}$/.test(containerId), "Unexpected container identifier");
  ensure(docker("inspect", "--format", "{{.HostConfig.NetworkMode}}", containerId) === "none", "Drill container has network access");
  let ready = false;
  for (let i = 0; i < 60 && !ready; i++) {
    try { docker("exec", containerId, "pg_isready", "-h", "127.0.0.1", "-U", "drill", "-d", "postgres"); ready = true; }
    catch { await new Promise(resolveSleep => setTimeout(resolveSleep, 500)); }
  }
  ensure(ready, "Synthetic database did not start");
  // A loopback-only, short-lived tunnel carries PostgreSQL bytes over Docker
  // exec/stdin; the container itself remains on the "none" network.
  proxy = net.createServer(socket => {
    if (socket.remoteAddress !== "127.0.0.1") { socket.destroy(); return; }
    proxySockets.add(socket);
    const child = spawn("docker", ["exec", "-i", containerId, "nc", "127.0.0.1", "5432"], { stdio: ["pipe", "pipe", "ignore"], windowsHide: true });
    proxyProcesses.add(child);
    socket.pipe(child.stdin); child.stdout.pipe(socket);
    socket.on("error", () => child.kill());
    child.stdin.on("error", () => socket.destroy());
    child.on("error", () => socket.destroy());
    child.on("close", () => { proxyProcesses.delete(child); socket.destroy(); });
    socket.on("close", () => { proxySockets.delete(socket); child.kill(); });
  });
  await new Promise((resolveListen, reject) => { proxy.once("error", reject); proxy.listen(0, "127.0.0.1", resolveListen); });
  const address = proxy.address();
  ensure(address && typeof address === "object" && address.address === "127.0.0.1", "Synthetic tunnel is not bound to loopback");
  const port = address.port;
  ensure(port >= 1024 && port <= 65535, "Unexpected local port");
  for (const name of [sourceDb, restoreDb]) docker("exec", containerId, "createdb", "-U", "drill", name);
  const migrateEnv = isolatedEnv({
    DATABASE_URL: databaseUrl(port, sourceDb), MASSAGEGO_DRILL_DB_PORT: String(port),
    NODE_OPTIONS: networkGuardOption,
    CHECKPOINT_DISABLE: "1", PRISMA_HIDE_UPDATE_MESSAGE: "1",
  });
  await commandAsync(process.execPath, [join(repo, "node_modules/prisma/build/index.js"), "migrate", "deploy", "--config", join(repo, "prisma.config.ts")], { cwd: workspace, env: migrateEnv });

  const source = client(port, sourceDb);
  await source.connect();
  try {
    await source.query('CREATE TABLE "DrillMarker" (marker TEXT NOT NULL)');
    await source.query('INSERT INTO "DrillMarker" (marker) VALUES ($1)', [marker]);
    await source.query(`INSERT INTO "User" (id,email,portal,name,image,"imageStorage","updatedAt") VALUES
      ('drillclient','client@synthetic.invalid','client','Synthetic Client','/api/uploads/clients/drillclient-0123456789abcdef.png','local',NOW()),
      ('drillmasseur','masseur@synthetic.invalid','masseur','Synthetic Masseur','/uploads/masseurs/drillmasseur.png','local',NOW()),
      ('drillotherclient','other-client@synthetic.invalid','client','Other Client',NULL,NULL,NOW()),
      ('drillothermasseur','other-masseur@synthetic.invalid','masseur','Other Masseur',NULL,NULL,NOW())`);
    await source.query(`INSERT INTO "Booking" (id,"masseurId","clientUserId","clientName","clientPhone","slotStart",note,"updatedAt") VALUES
      ('drillheld','drillmasseur','drillclient','Synthetic Client','000','2025-01-01 10:00:00','synthetic-held-evidence',NOW()),
      ('drillunheld','drillmasseur','drillclient','Synthetic Client','000','2025-01-01 12:00:00','synthetic-unheld-note',NOW())`);
    await source.query(`INSERT INTO "Complaint" (id,"reporterId","targetId","bookingId",category,body,status,"updatedAt") VALUES
      ('drillcomplaint','drillclient','drillmasseur','drillheld','rude','synthetic-held-complaint','open',NOW())`);
  } finally { await source.end(); }
  const fileNames = ["storage/uploads/clients/drillclient-0123456789abcdef.png", "public/uploads/masseurs/drillmasseur.png"];
  const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+nm2kAAAAASUVORK5CYII=", "base64");
  for (const name of fileNames) { const file = join(sourceDir, ...name.split("/")); mkdirSync(dirname(file), { recursive: true }); writeFileSync(file, png); }

  const config = join(workspace, "vitest.drill.config.mjs");
  writeFileSync(config, `import { defineConfig } from "vitest/config";\nexport default defineConfig({ root: ${JSON.stringify(repo)}, envDir: ${JSON.stringify(workspace)}, resolve: { alias: { "@": ${JSON.stringify(join(repo, "src"))}, "server-only": ${JSON.stringify(join(repo, "tests/shims/server-only.ts"))} } }, test: { include: ["tests/drill/restore-replay.test.ts"], environment: "node", fileParallelism: false, testTimeout: 30000 } });\n`);

  const snapshotAt = Date.now();
  const dump = command("docker", ["exec", containerId, "pg_dump", "-U", "drill", "--format=custom", "--no-owner", sourceDb], { binary: true });
  const files = fileNames.map(name => { const file = join(sourceDir, ...name.split("/")); ensure(!lstatSync(file).isSymbolicLink(), "Synthetic file must not be a symlink"); const bytes = readFileSync(file); return { name, bytes: bytes.toString("base64"), sha256: sha(bytes) }; });
  const plain = Buffer.from(JSON.stringify({ marker, database: dump.toString("base64"), databaseSha256: sha(dump), files }));
  const key = encryptionKey = randomBytes(32), iv = randomBytes(12);
  const keyDir = join(workspace, "synthetic-key-vault");
  mkdirSync(keyDir, { mode: 0o700 });
  const keyFile = join(keyDir, "test-key");
  writeFileSync(keyFile, key, { mode: 0o600 });
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const encrypted = Buffer.concat([cipher.update(plain), cipher.final()]);
  const archive = join(workspace, "synthetic-backup.enc");
  writeFileSync(archive, JSON.stringify({ version: 1, iv: iv.toString("base64"), tag: cipher.getAuthTag().toString("base64"), data: encrypted.toString("base64") }), { mode: 0o600 });
  ensure(!readFileSync(archive).includes(Buffer.from("synthetic-held-evidence")), "Backup contains plaintext fixture data");
  key.fill(0);
  encryptionKey = null;

  // Simulate one new record and one deletion after the snapshot. The deletion
  // journal is a test-only artifact, not an implementation of production replay.
  const changed = client(port, sourceDb);
  await changed.connect();
  try { await changed.query(`INSERT INTO "User" (id,email,portal,"updatedAt") VALUES ('drillpostbackup','post@synthetic.invalid','client',NOW())`); } finally { await changed.end(); }
  await runReplay(port, sourceDb, sourceDir, config);
  const journal = join(workspace, "synthetic-deletion-journal.json");
  writeFileSync(journal, JSON.stringify({ marker, events: [{ type: "client-deleted", userId: "drillclient" }] }), { mode: 0o600 });
  const incidentAt = Date.now();

  const sealed = JSON.parse(readFileSync(archive, "utf8"));
  const restoreKey = encryptionKey = readFileSync(keyFile);
  ensure(restoreKey.length === 32, "Separate synthetic test key unavailable");
  const tampered = Buffer.from(sealed.data, "base64"); tampered[0] ^= 1;
  let rejectedTampering = false;
  try { const probe = createDecipheriv("aes-256-gcm", restoreKey, Buffer.from(sealed.iv, "base64")); probe.setAuthTag(Buffer.from(sealed.tag, "base64")); probe.update(tampered); probe.final(); }
  catch { rejectedTampering = true; }
  ensure(rejectedTampering, "Encrypted backup did not reject tampering");
  const decipher = createDecipheriv("aes-256-gcm", restoreKey, Buffer.from(sealed.iv, "base64"));
  decipher.setAuthTag(Buffer.from(sealed.tag, "base64"));
  const restored = JSON.parse(Buffer.concat([decipher.update(Buffer.from(sealed.data, "base64")), decipher.final()]).toString("utf8"));
  ensure(restored.marker === marker && sha(Buffer.from(restored.database, "base64")) === restored.databaseSha256, "Backup integrity check failed");
  ensure(restored.files.length === fileNames.length && restored.files.every((item, i) => item.name === fileNames[i] && sha(Buffer.from(item.bytes, "base64")) === item.sha256), "File integrity or inventory check failed");
  for (const item of restored.files) { const file = join(restoredDir, ...item.name.split("/")); mkdirSync(dirname(file), { recursive: true }); writeFileSync(file, Buffer.from(item.bytes, "base64")); }
  const verifyFiles = () => restored.files.every(item => {
    const file = join(restoredDir, ...item.name.split("/"));
    return existsSync(file) && lstatSync(file).isFile() && !lstatSync(file).isSymbolicLink() && sha(readFileSync(file)) === item.sha256;
  });
  ensure(verifyFiles(), "Restored files failed their checksum checks");
  // Prove an incomplete synthetic set fails validation before replay/go-live.
  const missingFile = join(restoredDir, ...fileNames[1].split("/"));
  unlinkSync(missingFile);
  ensure(!verifyFiles(), "Missing synthetic file was not detected");
  writeFileSync(missingFile, Buffer.from(restored.files[1].bytes, "base64"));
  ensure(verifyFiles(), "Synthetic file could not be restored after validation test");
  command("docker", ["exec", "-i", containerId, "pg_restore", "-U", "drill", "--no-owner", "--exit-on-error", "-d", restoreDb], { input: Buffer.from(restored.database, "base64") });
  const target = client(port, restoreDb);
  await target.connect();
  try {
    const migrationDir = join(repo, "prisma", "migrations");
    const expectedMigrations = readdirSync(migrationDir, { withFileTypes: true }).filter(entry => entry.isDirectory() && existsSync(join(migrationDir, entry.name, "migration.sql"))).map(entry => ({ name: entry.name, checksum: sha(readFileSync(join(migrationDir, entry.name, "migration.sql"))) }));
    const migrations = await target.query('SELECT migration_name, checksum FROM "_prisma_migrations" WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL');
    ensure(migrations.rowCount === expectedMigrations.length && expectedMigrations.every(expected => migrations.rows.some(row => row.migration_name === expected.name && row.checksum === expected.checksum)), "Restored migration history does not match the repository");
    const rows = await target.query(`SELECT c.id, c."bookingId", b."clientUserId", b."masseurId" FROM "Complaint" c JOIN "Booking" b ON b.id=c."bookingId" WHERE c.id='drillcomplaint'`);
    ensure(rows.rowCount === 1 && rows.rows[0].clientUserId === "drillclient" && rows.rows[0].masseurId === "drillmasseur", "Restored relationships invalid");
    const references = await target.query(`SELECT id,image FROM "User" WHERE id IN ('drillclient','drillmasseur') ORDER BY id`);
    ensure(references.rowCount === 2 && references.rows[0].image === "/api/uploads/clients/drillclient-0123456789abcdef.png" && references.rows[1].image === "/uploads/masseurs/drillmasseur.png", "Restored file references do not match the inventory");
    const constraints = await target.query(`SELECT conname FROM pg_constraint WHERE conrelid='"Booking"'::regclass AND conname = ANY($1::text[])`, [["Booking_no_overlapping_active_slots", "Booking_no_overlapping_active_client_slots"]]);
    ensure(constraints.rowCount === 2, "Restored booking constraints missing");
    for (const [id, masseur, clientId] of [["drillconflictmasseur", "drillmasseur", "drillotherclient"], ["drillconflictclient", "drillothermasseur", "drillclient"]]) {
      let blocked = false;
      try { await target.query(`INSERT INTO "Booking" (id,"masseurId","clientUserId","clientName","clientPhone","slotStart","updatedAt") VALUES ($1,$2,$3,'Synthetic','000','2025-01-01 10:30:00',NOW())`, [id, masseur, clientId]); }
      catch (error) { blocked = error?.code === "23P01"; }
      ensure(blocked, "A restored booking constraint did not reject overlap");
    }
    const missing = await target.query(`SELECT count(*)::int AS count FROM "User" WHERE id='drillpostbackup'`);
    ensure(missing.rows[0].count === 0, "Unexpected post-snapshot record");
  } finally { await target.end(); }
  const validJournal = value => value?.marker === marker && Array.isArray(value.events) && value.events.length === 1 && value.events[0].type === "client-deleted" && value.events[0].userId === "drillclient";
  ensure(!validJournal(null) && !validJournal({ marker, events: [] }), "Missing or incomplete synthetic journal was accepted");
  const events = JSON.parse(readFileSync(journal, "utf8"));
  ensure(validJournal(events), "Deletion journal unavailable or invalid");
  await runReplay(port, restoreDb, restoredDir, config);
  ensure(existsSync(join(restoredDir, ...fileNames[1].split("/"))), "Unrelated synthetic file missing after deletion replay");
  const finishedAt = Date.now();
  console.log(JSON.stringify({ outcome: "passed", snapshotAt: new Date(snapshotAt).toISOString(), finishedAt: new Date(finishedAt).toISOString(), simulatedRecoveryMs: finishedAt - incidentAt, snapshotToIncidentMs: incidentAt - snapshotAt, syntheticPostSnapshotRecordsLost: 1, tests: ["encrypted_backup_and_decryption", "files_and_checksums", "relationships_and_open_hold", "booking_exclusion", "actual_account_deletion_replayed", "outbound_denied"], caveat: "Synthetic local drill only; production readiness, external journal, offsite storage, alerts, detection and owner approval are not verified." }));
} catch (error) {
  console.error(`Synthetic restore drill failed: ${error instanceof Error ? error.message : "unknown error"}`);
  process.exitCode = 1;
} finally {
  try { cleanup(); } catch (error) { console.error(`Synthetic cleanup failed: ${error instanceof Error ? error.message : "unknown error"}`); process.exitCode = 1; }
}
