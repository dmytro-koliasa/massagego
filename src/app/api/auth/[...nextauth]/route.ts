import { withSafeRoute } from "@/lib/http/safe-route";
import { handlers } from "@/auth/masseur";

/** Legacy Auth.js path — prefer `/api/auth/masseur` or `/api/auth/client`. */
export const GET = (...args: Parameters<typeof handlers.GET>) => withSafeRoute("GET /api/auth/[...nextauth]", () => handlers.GET(...args));
export const POST = (...args: Parameters<typeof handlers.POST>) => withSafeRoute("POST /api/auth/[...nextauth]", () => handlers.POST(...args));
