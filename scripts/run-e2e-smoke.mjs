import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const listPath = path.join(root, "e2e", "smoke-specs.txt");
const specs = fs
  .readFileSync(listPath, "utf8")
  .split(/\r?\n/)
  .map((line) => line.trim())
  .filter((line) => line && !line.startsWith("#"));

if (specs.length === 0) {
  console.error(`No smoke specs listed in ${listPath}`);
  process.exit(1);
}

const result = spawnSync(
  "npx",
  ["playwright", "test", ...specs, ...process.argv.slice(2)],
  { cwd: root, stdio: "inherit", shell: true, env: process.env },
);

process.exit(result.status ?? 1);
