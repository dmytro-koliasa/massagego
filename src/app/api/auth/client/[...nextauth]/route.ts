import { withSafeRoute } from "@/lib/http/safe-route";
import { handlers } from "@/auth/client";

export const GET = (...args: Parameters<typeof handlers.GET>) => withSafeRoute("GET /api/auth/client/[...nextauth]", () => handlers.GET(...args));
export const POST = (...args: Parameters<typeof handlers.POST>) => withSafeRoute("POST /api/auth/client/[...nextauth]", () => handlers.POST(...args));
