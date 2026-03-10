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

  test("GET /display includes connection overlay with status, progress, and hints", async () => {
    const { app } = createApp();

    const response = await app.request("/display");
    expect(response.status).toBe(200);

    const html = await response.text();

    // Overlay element exists with proper accessibility
    expect(html).toContain('id="connection-overlay"');
    expect(html).toContain('class="connection-overlay"');
    expect(html).toContain('role="alert"');
    expect(html).toContain('aria-live="assertive"');

    // Status and progress elements
    expect(html).toContain('id="overlay-title"');
    expect(html).toContain('id="overlay-status"');
    expect(html).toContain('id="overlay-attempt"');
    expect(html).toContain('id="overlay-countdown"');

    // Troubleshooting hints
    expect(html).toContain("Make sure the Worship Presenter server is running");
    expect(html).toContain("connect automatically when the server is available");

    // Spinner animation
    expect(html).toContain("overlay-spin");
    expect(html).toContain("card-icon");
  });

  test("GET /display overlay hides on connected status via data-hidden attribute", async () => {
    const { app } = createApp();

    const response = await app.request("/display");
    const html = await response.text();

    // Overlay managed via data-hidden attribute
    expect(html).toContain('data-hidden="true"');
    expect(html).toContain('dataset.hidden = "false"');

    // Overlay disappears on connect and returns on reconnect
    expect(html).toContain("updateOverlay");
    expect(html).toContain("Reconnecting to Server");
    expect(html).toContain("Connecting to Server");
  });

  test("GET /display shows reconnection attempt count and countdown timer", async () => {
    const { app } = createApp();

    const response = await app.request("/display");
    const html = await response.text();

    // Reconnection attempt tracking
    expect(html).toContain("Attempt ");
    expect(html).toContain("startCountdown");
    expect(html).toContain("Retry in ");
    expect(html).toContain("countdownRemaining");

    // Connection lost feedback
    expect(html).toContain("Connection lost. Attempting to reconnect");
  });

  test("GET /display overlay is responsive with mobile media query", async () => {
    const { app } = createApp();

    const response = await app.request("/display");
    const html = await response.text();

    // Has mobile responsive breakpoint for overlay
    expect(html).toContain("@media (max-width: 480px)");
    expect(html).toContain(".connection-card");
    expect(html).toContain("connection-overlay");
  });

  test("GET /display includes media transport handlers that issue DOM playback commands", async () => {
    const { app } = createApp();

    const response = await app.request("/display");
    expect(response.status).toBe(200);

    const html = await response.text();

    expect(html).toContain('case "live:media:play"');
    expect(html).toContain('case "live:media:pause"');
    expect(html).toContain('case "live:media:stop"');

    expect(html).toContain("activeLayer.querySelector(\"video, audio\")");
    expect(html).toContain("mediaElement.play()");
    expect(html).toContain("mediaElement.pause()");
    expect(html).toContain("mediaElement.currentTime = 0");
    expect(html).toContain("activeLayer.dataset.slideKey");
    expect(html).toContain("activeKey !== currentKey");
  });
});

