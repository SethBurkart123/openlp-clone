import { beforeEach, describe, expect, test, vi } from "vitest";
import { customSlidesPluginId } from "./constants";
import {
  formatSavedAt,
  mapServiceItem,
  parsePersistedServicePreview,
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
});
