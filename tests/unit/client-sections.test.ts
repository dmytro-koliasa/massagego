import { describe, expect, it } from "vitest";
import { clientSessionsHref, CLIENT_FIND_HREF, parseSessionsView } from "@/lib/client-sections";

describe("client cabinet sections (#389)", () => {
  it("opens the cancelled tab only for the exact value", () => {
    expect(parseSessionsView("cancelled")).toBe("cancelled");
    expect(parseSessionsView(["cancelled", "x"])).toBe("cancelled");
    for (const value of [undefined, null, "", "calendar", "Cancelled", "other"]) {
      expect(parseSessionsView(value)).toBe("calendar");
    }
  });

  it("builds the links back to my sessions and to the search", () => {
    expect(clientSessionsHref()).toBe("/client/dashboard#client-sessions");
    expect(clientSessionsHref("cancelled")).toBe("/client/dashboard?sessions=cancelled#client-sessions");
    expect(CLIENT_FIND_HREF).toBe("/client/dashboard#client-masseurs");
  });
});
