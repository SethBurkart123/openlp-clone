import { describe, expect, test, vi } from "vitest";
import { customSlidesPluginId, imagesPluginId, mediaPluginId, songsPluginId } from "./constants";
import {
  buildLibraryItemsForPlugin,
  createEditorSlide,
  createSongEditorSection,
  defaultLabelForSongSection,
  mapCustomSlidesLibraryItems,
  toImageGroupLibraryItem,
  toImageGroupSummary,
  toImageLibraryItem,
  toMediaLibraryItem,
  toSongLibraryItem
} from "./library";

describe("library utilities", () => {
  test("creates editor ids and default song section labels", () => {
    const randomUUID = vi.fn(() => "editor-id");
    const originalCrypto = globalThis.crypto;
    Object.defineProperty(globalThis, "crypto", {
      value: { ...originalCrypto, randomUUID },
      configurable: true
    });

    expect(createEditorSlide("Welcome")).toEqual({ id: "editor-id", text: "Welcome" });
    expect(createSongEditorSection("chorus", { nextIndex: 2 })).toEqual({
      id: "editor-id",
      type: "chorus",
      label: "Chorus 3",
      lyrics: ""
    });
    expect(defaultLabelForSongSection("pre-chorus", 1)).toBe("Pre Chorus 2");

    Object.defineProperty(globalThis, "crypto", { value: originalCrypto, configurable: true });
  });

  test("maps image, media, song, and custom slide records into library items", () => {
    const groupSummary = toImageGroupSummary(
      { id: "group-1", name: "Backgrounds", createdAt: "2026-01-01T00:00:00.000Z" },
      new Map([["group-1", 2]])
    );

    expect(toImageGroupLibraryItem(groupSummary)).toMatchObject({
      id: "group:group-1",
      pluginType: imagesPluginId,
      kind: "group",
      slideCount: 2
    });
    expect(
      toImageLibraryItem({
        id: "image-1",
        filename: "cross.jpg",
        path: "/cross.jpg",
        groupId: "group-1",
        groupName: "Backgrounds",
        createdAt: "2026-01-01T00:00:00.000Z"
      })
    ).toMatchObject({ pluginType: imagesPluginId, kind: "image", title: "cross.jpg" });
    expect(
      toSongLibraryItem({
        id: "song-1",
        title: "Amazing Grace",
        author: null,
        key: null,
        copyright: null,
        createdAt: "2026-01-01T00:00:00.000Z",
        updatedAt: "2026-01-01T00:00:00.000Z",
        sectionCount: 4
      })
    ).toMatchObject({ pluginType: songsPluginId, slideCount: 4 });
    expect(
      toMediaLibraryItem({
        id: "media-1",
        filename: "countdown.mp4",
        path: "/countdown.mp4",
        mimeType: "video/mp4",
        mediaType: "video",
        duration: 95,
        createdAt: "2026-01-01T00:00:00.000Z"
      })
    ).toMatchObject({ pluginType: mediaPluginId, mediaTypeLabel: "Video", thumbnailUrl: "/countdown.mp4" });
    expect(
      mapCustomSlidesLibraryItems([
        {
          id: "slides-1",
          title: "Welcome",
          slideCount: 2,
          createdAt: "2026-01-01T00:00:00.000Z",
          updatedAt: "2026-01-02T00:00:00.000Z"
        }
      ])
    ).toEqual([
      {
        id: "slides-1",
        title: "Welcome",
        pluginType: customSlidesPluginId,
        slideCount: 2,
        createdAt: "2026-01-01T00:00:00.000Z",
        updatedAt: "2026-01-02T00:00:00.000Z"
      }
    ]);
  });

  test("uses stable defaults for unknown plugin library items", () => {
    expect(
      buildLibraryItemsForPlugin({
        id: "announcements",
        name: "announcements",
        version: "0.1.0",
        label: "Announcements"
      })
    ).toEqual([
      { id: "announcements:1", title: "Announcements Item 1", pluginType: "announcements" },
      { id: "announcements:2", title: "Announcements Item 2", pluginType: "announcements" }
    ]);
  });
});
