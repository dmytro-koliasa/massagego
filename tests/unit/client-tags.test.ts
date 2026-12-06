import { describe, expect, it } from "vitest";
import { clientTagsFromInput, parseClientTags } from "@/lib/client-feedback";

describe("client tags (#284)", () => {
  it("keeps known tags in a fixed order and rejects an unknown one", () => {
    expect(clientTagsFromInput(["recommend", "on_time", "on_time"])).toEqual({
      ok: true,
      tags: ["on_time", "recommend"],
    });
    expect(clientTagsFromInput(["late"])).toEqual({ ok: false });
    expect(parseClientTags('["polite","<script>"]')).toEqual(["polite"]);
  });
});
