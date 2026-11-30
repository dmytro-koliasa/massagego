import { z } from "zod";

// In the browser, Zod probes `new Function` to compile faster parsers. The
// Content Security Policy forbids eval and reports even that caught attempt
// (#224), so switch the probe off before any schema is created. Always import
// `z` from this module in code that can reach the client.
if (typeof window !== "undefined") {
  z.config({ jitless: true });
}

export { z };
