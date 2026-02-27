import { describe, expect, test } from "bun:test";
import { createApp } from "../src/app";

describe("display routes", () => {
  test("GET /display serves the lightweight display renderer HTML", async () => {
    const { app } = createApp();

    const response = await app.request("/display");

    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toContain("text/html");

    const html = await response.text();

    expect(html).toContain("id=\"display-root\"");
    expect(html).toContain("WORSHIP PRESENTER READY");
    expect(html).toContain("new WebSocket");
    expect(html).toContain("transition-slide-left");
    expect(html).toContain("--transition-duration-ms");
  });
});
