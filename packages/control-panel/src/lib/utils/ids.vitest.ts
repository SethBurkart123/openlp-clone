import { describe, expect, test, vi } from "vitest";
import { generateUUID } from "./ids";

describe("id utilities", () => {
  test("uses crypto.randomUUID when available", () => {
    const originalCrypto = globalThis.crypto;
    Object.defineProperty(globalThis, "crypto", {
      value: { ...originalCrypto, randomUUID: () => "fixed-uuid" },
      configurable: true
    });

    expect(generateUUID()).toBe("fixed-uuid");

    Object.defineProperty(globalThis, "crypto", { value: originalCrypto, configurable: true });
  });

  test("falls back to getRandomValues with a v4-compatible uuid shape", () => {
    const originalCrypto = globalThis.crypto;
    Object.defineProperty(globalThis, "crypto", {
      value: {
        getRandomValues: (bytes: Uint8Array) => {
          bytes.set(Array.from({ length: bytes.length }, (_, index) => index + 1));
          return bytes;
        }
      },
      configurable: true
    });

    const value = generateUUID();

    expect(value).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i);

    Object.defineProperty(globalThis, "crypto", { value: originalCrypto, configurable: true });
  });
});
