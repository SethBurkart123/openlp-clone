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

  test("falls back to default plugins when API fails completely", async () => {
    const fetchFn = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);

      if (url.endsWith("/api/plugins")) {
        throw new Error("Network failure");
      }

      // Return empty for all library endpoints
      return new Response(JSON.stringify({}), {
        status: 200,
        headers: { "content-type": "application/json" }
      });
    });

    const state = createLibraryState({ fetchFn });
    await state.loadPlugins();

    expect(state.plugins.length).toBe(4);
    expect(state.plugins.map((p) => p.id)).toEqual(["custom-slides", "songs", "images", "media"]);
  });

  test("registerContentTitle and registerPreviewTitles update the title map", () => {
    const state = createLibraryState({
      fetchFn: vi.fn(async () => new Response("{}", { status: 200 }))
    });

    state.registerContentTitle({
      pluginType: "songs",
      contentId: "song-1",
      title: "Amazing Grace"
    });

    expect(state.contentTitleById["songs:song-1"]).toBe("Amazing Grace");

    state.registerPreviewTitles({
      fileName: "svc.json",
      serviceName: "Sunday",
      savedAt: "2026-01-01",
      itemCount: 1,
      warningCount: 0,
      items: [
        { order: 0, pluginType: "custom-slides", contentId: "cs-1", title: "Welcome", themeId: null, metadata: null, warnings: [], hasWarning: false }
      ]
    });

    expect(state.contentTitleById["custom-slides:cs-1"]).toBe("Welcome");
  });

  test("selectPlugin changes the selected plugin", () => {
    const state = createLibraryState({
      fetchFn: vi.fn(async () => new Response("{}", { status: 200 }))
    });

    state.selectPlugin("songs");
    expect(state.selectedPluginId).toBe("songs");

    state.selectPlugin("media");
    expect(state.selectedPluginId).toBe("media");
  });

  test("setAddingContentId tracks upload state", () => {
    const state = createLibraryState({
      fetchFn: vi.fn(async () => new Response("{}", { status: 200 }))
    });

    state.setAddingContentId("images:upload");
    expect(state.addingContentId).toBe("images:upload");

    state.setAddingContentId(null);
    expect(state.addingContentId).toBeNull();
  });

  test("createImageGroup is guarded against concurrent calls", async () => {
    let createCalls = 0;
    const fetchFn = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const method = init?.method ?? "GET";

      if (url.endsWith("/api/plugins/images/groups") && method === "POST") {
        createCalls++;
        return new Response(JSON.stringify({ ok: true }), { status: 201, headers: { "content-type": "application/json" } });
      }

      if (url.endsWith("/api/plugins/images") && method === "GET") {
        return new Response(JSON.stringify({ images: [], groups: [] }), { status: 200, headers: { "content-type": "application/json" } });
      }

      return new Response(JSON.stringify({}), { status: 404 });
    });

    const state = createLibraryState({
      fetchFn,
      promptFn: () => "Group A"
    });

    await Promise.all([state.createImageGroup(), state.createImageGroup()]);
    expect(createCalls).toBe(1);
  });

  test("createImageGroup skips creation when prompt is empty", async () => {
    const fetchFn = vi.fn();
    const state = createLibraryState({
      fetchFn,
      promptFn: () => ""
    });

    await state.createImageGroup();
    expect(fetchFn).not.toHaveBeenCalled();
  });

  test("createImageGroup skips creation when prompt is cancelled", async () => {
    const fetchFn = vi.fn();
    const state = createLibraryState({
      fetchFn,
      promptFn: () => null
    });

    await state.createImageGroup();
    expect(fetchFn).not.toHaveBeenCalled();
  });

  test("assignImageGroup is guarded against concurrent calls", async () => {
    let assignCalls = 0;
    const fetchFn = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const method = init?.method ?? "GET";

      if (url.includes("/group") && method === "PUT") {
        assignCalls++;
        return new Response(JSON.stringify({ ok: true }), { status: 200, headers: { "content-type": "application/json" } });
      }

      if (url.endsWith("/api/plugins/images") && method === "GET") {
        return new Response(JSON.stringify({ images: [], groups: [] }), { status: 200, headers: { "content-type": "application/json" } });
      }

      return new Response(JSON.stringify({}), { status: 404 });
    });

    const state = createLibraryState({ fetchFn });
    await Promise.all([
      state.assignImageGroup("img-1", "group-1"),
      state.assignImageGroup("img-2", "group-2")
    ]);

    expect(assignCalls).toBe(1);
  });

  test("deleteCustomSlidesSet shows 'still visible' message when item persists after refresh", async () => {
    const messages: (string | null)[] = [];
    const fetchFn = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const method = init?.method ?? "GET";

      if (url.endsWith("/api/plugins/custom-slides/cs-1") && method === "DELETE") {
        return new Response(JSON.stringify({ ok: true }), { status: 200, headers: { "content-type": "application/json" } });
      }

      if (url.endsWith("/api/plugins/custom-slides") && method === "GET") {
        // The item is still present after deletion
        return new Response(
          JSON.stringify({
            slideSets: [{ id: "cs-1", title: "Slides", slideCount: 2, createdAt: "2026-01-01", updatedAt: "2026-01-01" }]
          }),
          { status: 200, headers: { "content-type": "application/json" } }
        );
      }

      return new Response(JSON.stringify({}), { status: 404 });
    });

    const state = createLibraryState({
      fetchFn,
      setMessage: (msg) => messages.push(msg)
    });

    await state.deleteCustomSlidesSet({ id: "cs-1", title: "Slides", pluginType: "custom-slides" });

    expect(messages.some((m) => m?.includes("still visible"))).toBe(true);
  });

  test("uploadMedia rolls back on upload failure", async () => {
    const messages: (string | null)[] = [];
    const fetchFn = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const method = init?.method ?? "GET";

      if (url.endsWith("/upload") && method === "POST") {
        return new Response(JSON.stringify({ error: "Upload failed" }), { status: 500, headers: { "content-type": "application/json" } });
      }

      return new Response(JSON.stringify({}), { status: 404 });
    });

    const state = createLibraryState({
      fetchFn,
      setMessage: (msg) => messages.push(msg),
      pickMediaFile: async () => new File(["data"], "video.mp4", { type: "video/mp4" }),
      generateId: () => "temp-1"
    });

    await state.uploadMedia();

    expect(state.libraryItemsByPlugin.media ?? []).toHaveLength(0);
    expect(messages.some((m) => m !== null && m.length > 0)).toBe(true);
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
