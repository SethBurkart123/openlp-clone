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

  test("readJsonSafely handles bodyUsed responses by falling back to original", async () => {
    const response = new Response(JSON.stringify({ data: "test" }), {
      headers: { "content-type": "application/json" }
    });

    // Consume the body
    await response.text();

    // Should still try to parse (clone will fail since body is used)
    const result = await readJsonSafely(response);
    // bodyUsed is true, so it tries the original which was already consumed
    expect(result).toBeNull();
  });

  test("parseErrorMessage handles non-JSON response body", async () => {
    const response = new Response("Plain text error", {
      status: 500,
      headers: { "content-type": "text/plain" }
    });

    const result = await parseErrorMessage(response, "Default error");
    expect(result).toBe("Default error");
  });

  test("parseErrorMessage handles empty error string in payload", async () => {
    const response = new Response(JSON.stringify({ error: "   " }), {
      headers: { "content-type": "application/json" }
    });

    const result = await parseErrorMessage(response, "Fallback");
    expect(result).toBe("Fallback");
  });

  test("readJsonSafely handles response with parseable text fallback", async () => {
    // A response where .json() would fail but .text() returns valid JSON
    const response = new Response('{"fallback": true}');

    const result = await readJsonSafely(response);
    expect(result).toEqual({ fallback: true });
  });
});
