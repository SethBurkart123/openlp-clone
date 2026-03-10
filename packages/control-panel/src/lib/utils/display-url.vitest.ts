import { describe, expect, test, vi, beforeEach, afterEach } from "vitest";
import { getDisplayUrl, copyToClipboard } from "./display-url";

describe("getDisplayUrl", () => {
  test("returns proxied display URL using provided share host and protocol", () => {
    const url = getDisplayUrl({
      location: { hostname: "localhost", protocol: "http:", port: "4101" },
      shareHost: "192.168.1.42"
    });

    expect(url).toBe("http://192.168.1.42:4101/display");
  });

  test("uses https protocol when location uses https", () => {
    const url = getDisplayUrl({
      location: { hostname: "my-host.local", protocol: "https:", port: "4101" },
      shareHost: null
    });

    expect(url).toBe("https://my-host.local:4101/display");
  });

  test("falls back to localhost when no location or share host is available", () => {
    const url = getDisplayUrl({
      location: { hostname: "", protocol: "", port: "" },
      shareHost: null
    });

    expect(url).toBe("http://localhost:4101/display");
  });

  test("uses a configured share host when the current hostname is localhost", () => {
    const url = getDisplayUrl({
      location: { hostname: "localhost", protocol: "http:", port: "4101" },
      shareHost: "10.0.0.5"
    });

    expect(url).toBe("http://10.0.0.5:4101/display");
  });

  test("keeps the current hostname when it is already LAN reachable", () => {
    const url = getDisplayUrl();

    expect(url).toContain(":4101/display");
    expect(url).toMatch(/^https?:\/\/.+:4101\/display$/);
  });

  test("treats loopback IPs as non-shareable and uses the provided share host", () => {
    const url = getDisplayUrl({
      location: { hostname: "127.0.0.1", protocol: "http:", port: "4101" },
      shareHost: "10.0.0.5"
    });

    expect(url).not.toContain("localhost");
    expect(url).toBe("http://10.0.0.5:4101/display");
  });
});

describe("copyToClipboard", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  test("uses navigator.clipboard.writeText when available", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText },
      writable: true,
      configurable: true
    });

    const result = await copyToClipboard("http://192.168.1.42:4101/display");

    expect(result).toBe(true);
    expect(writeText).toHaveBeenCalledWith("http://192.168.1.42:4101/display");
  });

  test("falls back to execCommand when clipboard API fails", async () => {
    Object.defineProperty(navigator, "clipboard", {
      value: {
        writeText: vi.fn().mockRejectedValue(new Error("denied"))
      },
      writable: true,
      configurable: true
    });

    const execCommand = vi.fn().mockReturnValue(true);
    document.execCommand = execCommand;

    const result = await copyToClipboard("test-url");

    expect(result).toBe(true);
    expect(execCommand).toHaveBeenCalledWith("copy");
  });

  test("returns false when both clipboard API and execCommand fail", async () => {
    Object.defineProperty(navigator, "clipboard", {
      value: {
        writeText: vi.fn().mockRejectedValue(new Error("denied"))
      },
      writable: true,
      configurable: true
    });

    document.execCommand = vi.fn().mockReturnValue(false);

    const result = await copyToClipboard("test-url");

    expect(result).toBe(false);
  });
});
