import { describe, expect, test, vi } from "vitest";
import { createEditorsState } from "./editors.svelte";

describe("editors state", () => {
  test("loads a custom slide set for editing and saves updates through the refresh callback", async () => {
    const setMessage = vi.fn();
    const loadCustomSlidesLibrary = vi.fn(async () => undefined);
    const fetchFn = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const method = init?.method ?? "GET";

      if (url.endsWith("/api/plugins/custom-slides/set-1") && method === "GET") {
        return new Response(
          JSON.stringify({
            id: "set-1",
            title: "Welcome",
            slides: [
              { id: "slide-1", text: "Line one", order: 0 },
              { id: "slide-2", text: "Line two", order: 1 }
            ]
          }),
          {
            status: 200,
            headers: { "content-type": "application/json" }
          }
        );
      }

      if (url.endsWith("/api/plugins/custom-slides/set-1") && method === "PUT") {
        return new Response(JSON.stringify({ ok: true }), {
          status: 200,
          headers: { "content-type": "application/json" }
        });
      }

      throw new Error(`Unhandled request: ${method} ${url}`);
    });

    const state = createEditorsState({
      fetchFn,
      setMessage,
      loadCustomSlidesLibrary
    });

    await state.openEditCustomSlides({
      id: "set-1",
      title: "Welcome",
      pluginType: "custom-slides"
    });

    expect(state.customSlidesOpen).toBe(true);
    expect(state.customSlidesMode).toBe("edit");
    expect(state.customSlidesSlides).toHaveLength(2);

    state.updateCustomSlideText(state.customSlidesSlides[0]!.id, "Updated line");

    await state.saveCustomSlides();

    expect(loadCustomSlidesLibrary).toHaveBeenCalledTimes(1);
    expect(setMessage).toHaveBeenCalledWith("Custom slide set updated.");
    expect(state.customSlidesOpen).toBe(false);
  });

  test("saves songs with normalized section labels and closes the editor", async () => {
    const setMessage = vi.fn();
    const loadSongsLibrary = vi.fn(async () => undefined);
    const fetchFn = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const method = init?.method ?? "GET";

      if (url.endsWith("/api/plugins/songs") && method === "POST") {
        return new Response(JSON.stringify({ ok: true }), {
          status: 201,
          headers: { "content-type": "application/json" }
        });
      }

      throw new Error(`Unhandled request: ${method} ${url}`);
    });

    const state = createEditorsState({
      fetchFn,
      setMessage,
      loadSongsLibrary
    });

    state.openCreateSongs();
    state.setSongsTitle("Amazing Grace");
    state.updateSongSectionLabel(state.songsSections[0]!.id, "");
    state.updateSongSectionLyrics(state.songsSections[0]!.id, "Amazing grace, how sweet the sound");
    state.addSongSection();
    state.updateSongSectionType(state.songsSections[1]!.id, "chorus");
    state.updateSongSectionLyrics(state.songsSections[1]!.id, "I once was lost, but now am found");

    await state.saveSongs();

    expect(fetchFn).toHaveBeenCalledWith(
      "/api/plugins/songs",
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({
          title: "Amazing Grace",
          author: null,
          key: null,
          copyright: null,
          sections: [
            {
              type: "verse",
              label: "Verse 1",
              lyrics: "Amazing grace, how sweet the sound",
              order: 0
            },
            {
              type: "chorus",
              label: "Verse 2",
              lyrics: "I once was lost, but now am found",
              order: 1
            }
          ]
        })
      })
    );
    expect(loadSongsLibrary).toHaveBeenCalledTimes(1);
    expect(setMessage).toHaveBeenCalledWith("Song created.");
    expect(state.songsOpen).toBe(false);
  });
});
