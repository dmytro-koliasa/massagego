import { describe, expect, it } from "vitest";
import config from "../../next.config";
describe("development framework logging", () => {
  it("does not log request URLs, server-function arguments, or browser output", () => {
    expect(config.logging).toMatchObject({ incomingRequests: false, serverFunctions: false, browserToTerminal: false });
  });
});
