/**
 * Re-encode home landing media to AVIF (#304).
 * Keeps WebP originals under public/media/backup/ and writes .avif in public/media/.
 *
 * Note: the committed WebPs are already small (~q72). Sharp AVIF at literal 70–80
 * is larger than those WebPs; quality 50 is the band that stays visually close for
 * these photos while still beating WebP byte size (see script log).
 *
 * Run: node scripts/compress-home-media.mjs
 */
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  statSync,
  unlinkSync,
} from "node:fs";
import path from "node:path";
import sharp from "sharp";

const root = path.resolve(import.meta.dirname, "..");
const mediaDir = path.join(root, "public", "media");
const backupDir = path.join(mediaDir, "backup");

/** Tuned for size wins vs backup WebP without an obvious quality cliff. */
const AVIF_QUALITY = 50;
const AVIF_EFFORT = 9;

const FILES = ["hero", "masseur-card", "client-card"];

function kb(bytes) {
  return Math.round((bytes / 1024) * 10) / 10;
}

function resolveWebpSource(base) {
  mkdirSync(backupDir, { recursive: true });
  const liveWebp = path.join(mediaDir, `${base}.webp`);
  const backupWebp = path.join(backupDir, `${base}.webp`);

  if (existsSync(liveWebp) && !existsSync(backupWebp)) {
    copyFileSync(liveWebp, backupWebp);
  }
  if (existsSync(backupWebp)) {
    return backupWebp;
  }
  if (existsSync(liveWebp)) {
    copyFileSync(liveWebp, backupWebp);
    return backupWebp;
  }
  throw new Error(
    `Missing WebP source for ${base} (checked public/media/ and public/media/backup/)`,
  );
}

async function encodeOne(base) {
  const sourceWebp = resolveWebpSource(base);
  const beforeBytes = statSync(sourceWebp).size;
  const outAvif = path.join(mediaDir, `${base}.avif`);
  const liveWebp = path.join(mediaDir, `${base}.webp`);

  const meta = await sharp(sourceWebp).metadata();
  await sharp(sourceWebp)
    .avif({ quality: AVIF_QUALITY, effort: AVIF_EFFORT })
    .toFile(outAvif);

  if (existsSync(liveWebp)) {
    unlinkSync(liveWebp);
  }

  const afterBytes = statSync(outAvif).size;
  const afterMeta = await sharp(outAvif).metadata();

  return {
    base,
    beforeBytes,
    afterBytes,
    width: meta.width,
    height: meta.height,
    afterWidth: afterMeta.width,
    afterHeight: afterMeta.height,
  };
}

const rows = [];
for (const base of FILES) {
  rows.push(await encodeOne(base));
}

let beforeTotal = 0;
let afterTotal = 0;
console.log(`AVIF quality=${AVIF_QUALITY} effort=${AVIF_EFFORT}`);
for (const row of rows) {
  beforeTotal += row.beforeBytes;
  afterTotal += row.afterBytes;
  const saved = row.beforeBytes - row.afterBytes;
  const pct = row.beforeBytes
    ? Math.round((saved / row.beforeBytes) * 1000) / 10
    : 0;
  console.log(
    `${row.base}: ${row.width}x${row.height} → ${row.afterWidth}x${row.afterHeight} | WebP ${row.beforeBytes} B (${kb(row.beforeBytes)} KB) → AVIF ${row.afterBytes} B (${kb(row.afterBytes)} KB) | saved ${saved} B (${pct}%)`,
  );
}
const totalSaved = beforeTotal - afterTotal;
const totalPct = beforeTotal
  ? Math.round((totalSaved / beforeTotal) * 1000) / 10
  : 0;
console.log(
  `TOTAL: ${beforeTotal} B (${kb(beforeTotal)} KB) → ${afterTotal} B (${kb(afterTotal)} KB) | saved ${totalSaved} B (${totalPct}%)`,
);
