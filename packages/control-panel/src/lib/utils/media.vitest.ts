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
});
