import { logRouteError, withLogOperation } from "@/lib/http/route-error";

/** Prevent unhandled application errors from reaching framework logs. */
export function withSafeRoute<T extends Response>(operation: string, run: () => Promise<T>): Promise<T | Response> {
  return withLogOperation(async () => {
    try { return await run(); }
    catch (error) {
      logRouteError(operation, error);
      return Response.json({ error: "server_error" }, { status: 500 });
    }
  });
}
