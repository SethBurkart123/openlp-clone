import { describe, expect, test, vi, beforeEach, afterEach } from "vitest";
import { getDisplayUrl, copyToClipboard } from "./display-url";

describe("getDisplayUrl", () => {
  test("returns URL using provided hostname and protocol", () => {
    const url = getDisplayUrl({
      location: { hostname: "192.168.1.42", protocol: "http:" }
    });

    expect(url).toBe("http://192.168.1.42:4100/display");
  });

  test("uses https protocol when location uses https", () => {
    const url = getDisplayUrl({
      location: { hostname: "my-host.local", protocol: "https:" }
    });

    expect(url).toBe("https://my-host.local:4100/display");
  });

  test("falls back to localhost when no location is available", () => {
    // In test (jsdom) environment, globalThis.location may exist.
    // Override to simulate SSR/no-location by providing explicit options.
    const url = getDisplayUrl({
      location: { hostname: "", protocol: "" }
    });

    expect(url).toBe("http://localhost:4100/display");
  });

  test("uses window.location.hostname by default in browser context", () => {
    // jsdom sets location.hostname to "localhost" by default.
    const url = getDisplayUrl();

    expect(url).toContain(":4100/display");
    expect(url).toMatch(/^https?:\/\/.+:4100\/display$/);
  });

  test("never returns localhost for a LAN hostname", () => {
    const url = getDisplayUrl({
      location: { hostname: "10.0.0.5", protocol: "http:" }
    });

    expect(url).not.toContain("localhost");
    expect(url).toBe("http://10.0.0.5:4100/display");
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

    const result = await copyToClipboard("http://192.168.1.42:4100/display");

    expect(result).toBe(true);
    expect(writeText).toHaveBeenCalledWith("http://192.168.1.42:4100/display");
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
