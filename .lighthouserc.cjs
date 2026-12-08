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
			// v1: `/en` only. Unprefixed uk home `/` hits a redirect loop under
			// headless Chrome/LHCI (and Node fetch); Playwright still loads it.
			// Re-add `/` once that loop is fixed (see src/proxy.ts locale rewrite).
			url: ["http://127.0.0.1:3002/en"],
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
