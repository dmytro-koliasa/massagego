import { withSafeRoute } from "@/lib/http/safe-route";
import { handlers } from "@/auth/admin";

export const GET = (...args: Parameters<typeof handlers.GET>) => withSafeRoute("GET /api/auth/admin/[...nextauth]", () => handlers.GET(...args));
export const POST = (...args: Parameters<typeof handlers.POST>) => withSafeRoute("POST /api/auth/admin/[...nextauth]", () => handlers.POST(...args));
