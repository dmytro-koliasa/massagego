/**
 * #242 — start production Next, wait for /en+/uk, then `lhci autorun`.
 * Keeps server logs visible and fails fast if the app never becomes ready
 * (LHCI's startServerCommand hid crashes behind CHROME_INTERSTITIAL_ERROR).
 */
import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import { setTimeout as delay } from "node:timers/promises";

const require = createRequire(import.meta.url);
const nextBin = require.resolve("next/dist/bin/next");
const lhciBin = require.resolve("@lhci/cli/src/cli.js");

const host = process.env.PERF_HOST || "127.0.0.1";
const port = process.env.PERF_PORT || "3002";
const base = `http://${host}:${port}`;
// Prefer `/en` for readiness: Node fetch follows a redirect loop on `/`
// (uk default) that Playwright/Lighthouse Chromium do not hit in practice.
const readyUrls = [`${base}/en`];
const readyTimeoutMs = Number(process.env.PERF_READY_TIMEOUT_MS || 90_000);

function log(msg) {
	console.log(`[perf-ci] ${msg}`);
}

async function waitForUrl(url, deadline) {
	while (Date.now() < deadline) {
		try {
			const res = await fetch(url, { redirect: "follow" });
			if (res.ok) {
				log(`ready ${url} → ${res.status}`);
				return;
			}
			log(`waiting ${url} → ${res.status}`);
		} catch (err) {
			const cause =
				err instanceof Error && err.cause instanceof Error
					? err.cause.message
					: "";
			log(
				`waiting ${url} → ${err instanceof Error ? err.message : err}${cause ? ` (${cause})` : ""}`,
			);
		}
		await delay(1500);
	}
	throw new Error(`Timed out waiting for ${url}`);
}

const server = spawn(process.execPath, [nextBin, "start", "-H", host, "-p", port], {
	stdio: ["ignore", "pipe", "pipe"],
	env: process.env,
});

server.stdout.on("data", (chunk) => process.stdout.write(`[next] ${chunk}`));
server.stderr.on("data", (chunk) => process.stderr.write(`[next] ${chunk}`));

let shuttingDown = false;

async function shutdown(code) {
	if (shuttingDown) return;
	shuttingDown = true;
	if (server.exitCode === null && !server.killed) {
		server.kill("SIGTERM");
		await delay(1500);
		if (server.exitCode === null && !server.killed) {
			server.kill("SIGKILL");
		}
	}
	process.exit(code);
}

server.on("exit", (code, signal) => {
	if (!shuttingDown) {
		log(`next start exited early (code=${code}, signal=${signal})`);
		process.exit(code ?? 1);
	}
});

try {
	const deadline = Date.now() + readyTimeoutMs;
	for (const url of readyUrls) {
		await waitForUrl(url, deadline);
	}

	const lhci = spawn(process.execPath, [lhciBin, "autorun"], {
		stdio: "inherit",
		env: process.env,
	});

	const lhciCode = await new Promise((resolve) => {
		lhci.on("exit", (code) => resolve(code ?? 1));
	});
	await shutdown(lhciCode);
} catch (err) {
	console.error(`[perf-ci] ${err instanceof Error ? err.message : err}`);
	await shutdown(1);
}
