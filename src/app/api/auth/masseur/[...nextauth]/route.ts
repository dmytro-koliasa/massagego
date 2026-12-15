import { withSafeRoute } from "@/lib/http/safe-route";
import { handlers } from "@/auth/masseur";

export const GET = (...args: Parameters<typeof handlers.GET>) => withSafeRoute("GET /api/auth/masseur/[...nextauth]", () => handlers.GET(...args));
export const POST = (...args: Parameters<typeof handlers.POST>) => withSafeRoute("POST /api/auth/masseur/[...nextauth]", () => handlers.POST(...args));
