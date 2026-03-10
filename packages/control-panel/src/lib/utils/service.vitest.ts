import { beforeEach, describe, expect, test, vi } from "vitest";
import { customSlidesPluginId } from "./constants";
import {
  formatSavedAt,
  mapServiceItem,
  parsePersistedServicePreview,
  parseSavedServiceSummary,
  parseServiceSummary,
  parseServiceSummaryFromHeaders,
  resolveServiceItemTitle
} from "./service";

describe("service utilities", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-02-01T10:15:00.000Z"));
  });

  test("parses service summaries and backfills timestamps", () => {
    expect(parseServiceSummary({ id: 4, name: "Sunday Service" })).toEqual({
      id: "4",
      name: "Sunday Service",
      createdAt: "2026-02-01T10:15:00.000Z",
      updatedAt: "2026-02-01T10:15:00.000Z"
    });
  });

  test("parses service summaries from response headers", () => {
    const response = new Response(null, {
      headers: {
        "x-service-id": "svc-1",
        "x-service-name": "Morning",
        "x-service-created-at": "2026-01-01T00:00:00.000Z",
        "x-service-updated-at": "2026-01-01T00:05:00.000Z"
      }
    });

    expect(parseServiceSummaryFromHeaders(response)).toEqual({
      id: "svc-1",
      name: "Morning",
      createdAt: "2026-01-01T00:00:00.000Z",
      updatedAt: "2026-01-01T00:05:00.000Z"
    });
  });

  test("sorts persisted preview items and rejects malformed entries", () => {
    const parsed = parsePersistedServicePreview({
      fileName: "service.json",
      serviceName: "Morning",
      savedAt: "2026-02-01T10:15:00.000Z",
      itemCount: 2,
      warningCount: 1,
      items: [
        { order: 2, pluginType: "songs", contentId: "song-2", warnings: [], hasWarning: false },
        { order: 0, pluginType: "songs", contentId: "song-1", warnings: [" missing-title "], hasWarning: false }
      ]
    });

    expect(parsed?.items.map((item) => item.contentId)).toEqual(["song-1", "song-2"]);
    expect(parsed?.items[0]).toMatchObject({
      title: "songs • song-1",
      warnings: ["missing-title"],
      hasWarning: true
    });

    expect(
      parsePersistedServicePreview({
        fileName: "broken.json",
        serviceName: "Broken",
        savedAt: "2026-02-01T10:15:00.000Z",
        itemCount: 1,
        items: [{ order: -1, pluginType: "songs", contentId: "song-1" }]
      })
    ).toBeNull();
  });

  test("resolves service item titles across direct and fallback keys", () => {
    const item = {
      id: "item-1",
      title: "",
      pluginType: customSlidesPluginId,
      contentId: "slide-set-1",
      order: 0,
      themeId: null
    };
    const contentTitles = {
      [`${customSlidesPluginId}:custom-slides:slide-set-1`]: "Welcome"
    };

    expect(resolveServiceItemTitle(item, contentTitles)).toBe("Welcome");
    expect(mapServiceItem(item, contentTitles).title).toBe("Welcome");
  });

  test("keeps unknown saved-at values readable", () => {
    expect(formatSavedAt("not-a-date")).toBe("not-a-date");
  });

  test("parseServiceSummary rejects null, undefined, and non-object inputs", () => {
    expect(parseServiceSummary(null)).toBeNull();
    expect(parseServiceSummary(undefined)).toBeNull();
    expect(parseServiceSummary("string")).toBeNull();
    expect(parseServiceSummary(42)).toBeNull();
  });

  test("parseServiceSummary rejects entries with empty or missing id/name", () => {
    expect(parseServiceSummary({ id: "", name: "Service" })).toBeNull();
    expect(parseServiceSummary({ id: "1", name: "" })).toBeNull();
    expect(parseServiceSummary({ id: "  ", name: "Service" })).toBeNull();
    expect(parseServiceSummary({ id: 0, name: "Service" })).toBeNull(); // 0 is not > 0
    expect(parseServiceSummary({ id: -1, name: "Service" })).toBeNull();
  });

  test("parseServiceSummary handles string id with timestamps", () => {
    expect(parseServiceSummary({
      id: "svc-uuid-1",
      name: "Morning Service",
      createdAt: "2026-03-01T00:00:00Z",
      updatedAt: "2026-03-01T12:00:00Z"
    })).toEqual({
      id: "svc-uuid-1",
      name: "Morning Service",
      createdAt: "2026-03-01T00:00:00Z",
      updatedAt: "2026-03-01T12:00:00Z"
    });
  });

  test("parseServiceSummaryFromHeaders returns null for missing headers", () => {
    expect(parseServiceSummaryFromHeaders(new Response(null))).toBeNull();
    expect(parseServiceSummaryFromHeaders(
      new Response(null, { headers: { "x-service-id": "1", "x-service-name": "Svc" } })
    )).toBeNull(); // missing created/updated
  });

  test("parseSavedServiceSummary rejects invalid entries", () => {
    expect(parseSavedServiceSummary(null)).toBeNull();
    expect(parseSavedServiceSummary({})).toBeNull();
    expect(parseSavedServiceSummary({
      fileName: "f.json",
      serviceName: "S",
      savedAt: "2026-01-01",
      itemCount: -1 // invalid
    })).toBeNull();
    expect(parseSavedServiceSummary({
      fileName: "f.json",
      serviceName: "S",
      savedAt: "2026-01-01",
      itemCount: 1.5 // not integer
    })).toBeNull();
  });

  test("parsePersistedServicePreview rejects when items contain invalid entries", () => {
    expect(parsePersistedServicePreview({
      fileName: "f.json",
      serviceName: "S",
      savedAt: "2026-01-01",
      itemCount: 1,
      warningCount: 0,
      items: [
        { order: 0, pluginType: "", contentId: "c-1" } // empty pluginType
      ]
    })).toBeNull(); // item parsing fails -> length mismatch
  });

  test("parsePersistedServicePreview rejects missing items array", () => {
    expect(parsePersistedServicePreview({
      fileName: "f.json",
      serviceName: "S",
      savedAt: "2026-01-01",
      itemCount: 0
      // missing items array
    })).toBeNull();
  });

  test("resolveServiceItemTitle uses direct key, then fallback key, then contentId", () => {
    const item = {
      id: "item-1",
      title: "",
      pluginType: "songs",
      contentId: "song-42",
      order: 0,
      themeId: null
    };

    // No matching key - falls back to contentId
    expect(resolveServiceItemTitle(item, {})).toBe("song-42");

    // Matching primary key
    expect(resolveServiceItemTitle(item, { "songs:song-42": "Song Title" })).toBe("Song Title");

    // Matching fallback key
    expect(resolveServiceItemTitle(item, { "songs:songs:song-42": "Fallback Title" })).toBe("Fallback Title");
  });

  test("resolveServiceItemTitle handles all plugin types", () => {
    const types = [
      { pluginType: "custom-slides", contentId: "cs-1", expectedKey: "custom-slides:cs-1" },
      { pluginType: "songs", contentId: "s-1", expectedKey: "songs:s-1" },
      { pluginType: "images", contentId: "img-1", expectedKey: "images:img-1" },
      { pluginType: "media", contentId: "m-1", expectedKey: "media:m-1" }
    ];

    for (const { pluginType, contentId, expectedKey } of types) {
      const item = { id: "i-1", title: "", pluginType, contentId, order: 0, themeId: null };
      expect(resolveServiceItemTitle(item, { [expectedKey]: "Title" })).toBe("Title");
    }
  });

  test("resolveServiceItemTitle handles unknown plugin types", () => {
    const item = { id: "i-1", title: "", pluginType: "unknown-plugin", contentId: "u-1", order: 0, themeId: null };
    expect(resolveServiceItemTitle(item, { "u-1": "Unknown Title" })).toBe("Unknown Title");
  });

  test("formatSavedAt formats valid ISO dates", () => {
    // Valid date
    const result = formatSavedAt("2026-03-01T10:30:00.000Z");
    expect(result).not.toBe("2026-03-01T10:30:00.000Z"); // Should be formatted
    expect(result.length).toBeGreaterThan(0);
  });
});
