/**
 * Runs Vitest with the given arguments (#249).
 *
 * On Windows, Vitest 4 finds no tests when the working directory starts with
 * a lowercase drive letter (`d:\…`): the worker loads the file as `D:/…` and
 * the collector looks for `d:/…` (vitest-dev/vitest#9507). Start Vitest from
 * the same folder with an uppercase drive letter instead. Elsewhere the
 * working directory is unchanged. Remove this script when #9507 is fixed.
 */
import { spawnSync } from "node:child_process";
import path from "node:path";

const cwd = process.cwd().replace(/^[a-z]:/, (drive) => drive.toUpperCase());
const vitest = path.join(cwd, "node_modules", "vitest", "vitest.mjs");

const result = spawnSync(process.execPath, [vitest, ...process.argv.slice(2)], {
  cwd,
  stdio: "inherit",
});

if (result.error) throw result.error;
process.exit(result.status ?? 1);
