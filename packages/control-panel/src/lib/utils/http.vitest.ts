import { describe, expect, test } from "vitest";
import { parseErrorMessage, readJsonSafely } from "./http";

describe("http utilities", () => {
  test("reads JSON safely without consuming the original response", async () => {
    const response = new Response(JSON.stringify({ ok: true }), {
      headers: { "content-type": "application/json" }
    });

    await expect(readJsonSafely(response)).resolves.toEqual({ ok: true });
    await expect(response.json()).resolves.toEqual({ ok: true });
  });

  test("returns null for empty or non-json response bodies", async () => {
    await expect(readJsonSafely(new Response(""))).resolves.toBeNull();
    await expect(readJsonSafely(new Response("not-json"))).resolves.toBeNull();
  });

  test("parses API error payloads and falls back when absent", async () => {
    await expect(
      parseErrorMessage(
        new Response(JSON.stringify({ error: "  Save failed  " }), {
          headers: { "content-type": "application/json" }
        }),
        "Fallback"
      )
    ).resolves.toBe("Save failed");

    await expect(parseErrorMessage(new Response("{}"), "Fallback")).resolves.toBe("Fallback");
  });
});
