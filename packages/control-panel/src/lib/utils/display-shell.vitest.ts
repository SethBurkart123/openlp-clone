import { describe, expect, test, vi } from "vitest";
import { resolveDisplayShellResponse } from "./display-shell";

describe("resolveDisplayShellResponse", () => {
  test("returns the upstream display shell when the server is available", async () => {
    const fetchUpstream = vi.fn().mockResolvedValue(
      new Response("<html><body>upstream display</body></html>", {
        status: 200,
        headers: {
          "content-type": "text/html; charset=utf-8"
        }
      })
    );

    const response = await resolveDisplayShellResponse({
      requestMethod: "GET",
      requestUrl: "/display",
      fallbackHtml: "<html><body>fallback display</body></html>",
      fetchUpstream
    });

    expect(response).toEqual({
      status: 200,
      body: "<html><body>upstream display</body></html>",
      contentType: "text/html; charset=utf-8"
    });
    expect(fetchUpstream).toHaveBeenCalledTimes(1);
  });

  test("falls back to the local display shell when the upstream server is unavailable", async () => {
    const fetchUpstream = vi.fn().mockRejectedValue(new Error("connect ECONNREFUSED"));

    const response = await resolveDisplayShellResponse({
      requestMethod: "GET",
      requestUrl: "/display",
      fallbackHtml: "<html><body>fallback display</body></html>",
      fetchUpstream
    });

    expect(response).toEqual({
      status: 200,
      body: "<html><body>fallback display</body></html>",
      contentType: "text/html; charset=utf-8"
    });
  });

  test("ignores non-display requests", async () => {
    const fetchUpstream = vi.fn();

    const response = await resolveDisplayShellResponse({
      requestMethod: "GET",
      requestUrl: "/api/screens",
      fallbackHtml: "<html><body>fallback display</body></html>",
      fetchUpstream
    });

    expect(response).toBeNull();
    expect(fetchUpstream).not.toHaveBeenCalled();
  });
});
