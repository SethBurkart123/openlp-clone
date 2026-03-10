import { describe, expect, test } from "vitest";
import { isTempLibraryId, normalizeMediaId } from "./media";

describe("media utilities", () => {
  test("normalizes numeric and prefixed media ids", () => {
    expect(normalizeMediaId("42")).toBe("42");
    expect(normalizeMediaId(" media:24 ")).toBe("24");
  });

  test("rejects invalid media ids and detects optimistic temp ids", () => {
    expect(normalizeMediaId("0")).toBeNull();
    expect(normalizeMediaId("media:abc")).toBeNull();
    expect(normalizeMediaId(null)).toBeNull();
    expect(isTempLibraryId("temp-image:123")).toBe(true);
    expect(isTempLibraryId("temp-media:123")).toBe(true);
    expect(isTempLibraryId("media:123")).toBe(false);
  });

  test("normalizeMediaId handles edge cases", () => {
    expect(normalizeMediaId(undefined)).toBeNull();
    expect(normalizeMediaId("")).toBeNull();
    expect(normalizeMediaId("   ")).toBeNull();
    expect(normalizeMediaId("abc")).toBeNull();
    expect(normalizeMediaId("media:")).toBeNull();
    expect(normalizeMediaId("media:0")).toBe("0"); // 0 is a valid digit match
    expect(normalizeMediaId("1")).toBe("1");
    expect(normalizeMediaId("999")).toBe("999");
    expect(normalizeMediaId(" 42 ")).toBe("42");
  });

  test("isTempLibraryId rejects non-temp identifiers", () => {
    expect(isTempLibraryId("image:123")).toBe(false);
    expect(isTempLibraryId("regular-id")).toBe(false);
    expect(isTempLibraryId("")).toBe(false);
    expect(isTempLibraryId("temp-video:1")).toBe(false);
  });
});
