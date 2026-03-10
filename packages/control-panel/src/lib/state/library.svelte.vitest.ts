import { afterEach, describe, expect, test, vi } from "vitest";
import { createLibraryState } from "./library.svelte";

describe("library state", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  test("loads plugin tabs with built-in fallbacks when the plugins API is incomplete", async () => {
    const fetchFn = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);

      if (url.endsWith("/api/plugins")) {
        return new Response(
          JSON.stringify({
            plugins: [
              {
                id: "custom-slides",
                name: "custom-slides",
                version: "0.1.0",
                label: "Custom Slides"
              }
            ]
          }),
          {
            status: 200,
            headers: { "content-type": "application/json" }
          }
        );
      }

      if (url.endsWith("/api/plugins/custom-slides")) {
        return new Response(JSON.stringify({ slideSets: [] }), {
          status: 200,
          headers: { "content-type": "application/json" }
        });
      }

      if (url.endsWith("/api/plugins/songs")) {
        return new Response(JSON.stringify({ songs: [] }), {
          status: 200,
          headers: { "content-type": "application/json" }
        });
      }

      if (url.endsWith("/api/plugins/images")) {
        return new Response(JSON.stringify({ images: [], groups: [] }), {
          status: 200,
          headers: { "content-type": "application/json" }
        });
      }

      if (url.endsWith("/api/plugins/media")) {
        return new Response(JSON.stringify({ media: [] }), {
          status: 200,
          headers: { "content-type": "application/json" }
        });
      }

      throw new Error(`Unhandled request: ${url}`);
    });

    const state = createLibraryState({ fetchFn });

    await state.loadPlugins();

    expect(state.plugins.map((plugin) => plugin.id)).toEqual(["custom-slides", "songs", "images", "media"]);
    expect(state.selectedPluginId).toBe("custom-slides");
  });

  test("ignores stale song search responses from earlier requests", async () => {
    vi.useFakeTimers();

    const fetchFn = vi.fn((input: RequestInfo | URL) => {
      const url = String(input);

      if (url.includes("/api/plugins/songs/search?q=old")) {
        return new Promise<Response>((resolve) => {
          setTimeout(() => {
            resolve(
              new Response(JSON.stringify({ songs: [{ id: "song-old", title: "Old Song", sectionCount: 1 }] }), {
                status: 200,
                headers: { "content-type": "application/json" }
              })
            );
          }, 40);
        });
      }

      if (url.includes("/api/plugins/songs/search?q=new")) {
        return Promise.resolve(
          new Response(JSON.stringify({ songs: [{ id: "song-new", title: "New Song", sectionCount: 1 }] }), {
            status: 200,
            headers: { "content-type": "application/json" }
          })
        );
      }

      throw new Error(`Unhandled request: ${url}`);
    });

    const state = createLibraryState({ fetchFn });

    const oldPromise = state.loadSongsLibrary({ query: "old" });
    const newPromise = state.loadSongsLibrary({ query: "new" });

    await Promise.resolve();
    await newPromise;

    vi.advanceTimersByTime(40);
    await oldPromise;

    expect(state.songsSearchQuery).toBe("new");
    expect(state.libraryItemsByPlugin.songs?.map((item) => item.title)).toEqual(["New Song"]);
  });

  test("retries image refresh after upload and removes temporary state when refresh still fails", async () => {
    const setMessage = vi.fn();
    let imageListRequests = 0;

    const fetchFn = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const method = init?.method ?? "GET";

      if (url.endsWith("/api/plugins/images/upload") && method === "POST") {
        return new Response(
          JSON.stringify({
            id: "img-1",
            filename: "upload-fail.png",
            path: "/media/images/upload-fail.png",
            groupId: null,
            groupName: null,
            createdAt: new Date(2026, 0, 3).toISOString()
          }),
          {
            status: 201,
            headers: { "content-type": "application/json" }
          }
        );
      }

      if (url.endsWith("/api/plugins/images") && method === "GET") {
        imageListRequests += 1;
        return new Response(JSON.stringify({ error: "Refresh failed" }), {
          status: 500,
          headers: { "content-type": "application/json" }
        });
      }

      throw new Error(`Unhandled request: ${method} ${url}`);
    });

    const state = createLibraryState({
      fetchFn,
      setMessage,
      generateId: () => "temp-upload",
      pickImageFile: async () => new File(["pixel"], "upload-fail.png", { type: "image/png" }),
      readFileAsDataUrl: async () => "data:image/png;base64,pixel"
    });

    await state.uploadImage();

    expect(imageListRequests).toBe(2);
    expect(state.libraryItemsByPlugin.images ?? []).toHaveLength(0);
    expect(setMessage).toHaveBeenLastCalledWith(
      "Uploaded upload-fail.png, but image refresh failed after retry. The temporary entry was removed; please refresh and retry."
    );
  });
});
