/**
 * Lighthouse CI for public marketing homes (#242).
 *
 * Phase 1 (this file): warn-only LCP/CLS thresholds so CI reports
 * regressions without failing the job. Flip `warn` → `error` after
 * baselines are stable on GitHub Actions runners.
 *
 * Requires a production `.next` build and a reachable Next server
 * (LHCI starts `next start` itself via startServerCommand).
 */
module.exports = {
	ci: {
		collect: {
			numberOfRuns: 3,
			// Default locale (uk) is unprefixed; `/uk` 301s away (see src/proxy.ts).
			url: ["http://127.0.0.1:3002/", "http://127.0.0.1:3002/en"],
			// Server is started by scripts/run-lighthouse-ci.mjs (health-checked).
			settings: {
				onlyCategories: ["performance"],
				chromeFlags: "--no-sandbox --disable-dev-shm-usage",
			},
		},
		assert: {
			aggregationMethod: "median",
			assertions: {
				// Lab LCP on GHA is noisy; 8s is a soft ceiling while we calibrate (#205 saw ~6s locally).
				"largest-contentful-paint": ["warn", { maxNumericValue: 8000 }],
				"cumulative-layout-shift": ["warn", { maxNumericValue: 0.1 }],
			},
		},
		upload: {
			target: "filesystem",
			outputDir: ".lighthouseci",
		},
	},
};
