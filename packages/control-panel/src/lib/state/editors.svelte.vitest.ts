import { describe, expect, test, vi } from "vitest";
import { createEditorsState } from "./editors.svelte";

describe("editors state", () => {
  test("openCreateCustomSlides initializes with one empty slide", () => {
    const state = createEditorsState({
      fetchFn: vi.fn(async () => new Response("{}", { status: 200 }))
    });

    state.openCreateCustomSlides();

    expect(state.customSlidesOpen).toBe(true);
    expect(state.customSlidesMode).toBe("create");
    expect(state.customSlidesSlides).toHaveLength(1);
    expect(state.customSlidesSlides[0]?.text).toBe("");
  });

  test("addCustomSlide appends a new blank slide", () => {
    const state = createEditorsState({
      fetchFn: vi.fn(async () => new Response("{}", { status: 200 }))
    });

    state.openCreateCustomSlides();
    state.addCustomSlide();

    expect(state.customSlidesSlides).toHaveLength(2);
  });

  test("moveCustomSlide reorders slides correctly", () => {
    const state = createEditorsState({
      fetchFn: vi.fn(async () => new Response("{}", { status: 200 }))
    });

    state.openCreateCustomSlides();
    state.updateCustomSlideText(state.customSlidesSlides[0]!.id, "Slide 1");
    state.addCustomSlide();
    state.updateCustomSlideText(state.customSlidesSlides[1]!.id, "Slide 2");

    const slide2Id = state.customSlidesSlides[1]!.id;
    state.moveCustomSlide(slide2Id, "up");

    expect(state.customSlidesSlides[0]?.text).toBe("Slide 2");
    expect(state.customSlidesSlides[1]?.text).toBe("Slide 1");
  });

  test("moveCustomSlide ignores out-of-bounds moves", () => {
    const state = createEditorsState({
      fetchFn: vi.fn(async () => new Response("{}", { status: 200 }))
    });

    state.openCreateCustomSlides();
    const firstId = state.customSlidesSlides[0]!.id;
    state.updateCustomSlideText(firstId, "Only slide");

    // Can't move up when already at top
    state.moveCustomSlide(firstId, "up");
    expect(state.customSlidesSlides[0]?.text).toBe("Only slide");

    // Can't move down when already at bottom
    state.moveCustomSlide(firstId, "down");
    expect(state.customSlidesSlides[0]?.text).toBe("Only slide");
  });

  test("removeCustomSlide replaces with blank if last slide", () => {
    const state = createEditorsState({
      fetchFn: vi.fn(async () => new Response("{}", { status: 200 }))
    });

    state.openCreateCustomSlides();
    const onlySlideId = state.customSlidesSlides[0]!.id;

    state.removeCustomSlide(onlySlideId);

    expect(state.customSlidesSlides).toHaveLength(1);
    expect(state.customSlidesSlides[0]?.id).not.toBe(onlySlideId);
  });

  test("saveCustomSlides validates title and content", async () => {
    const messages: (string | null)[] = [];
    const state = createEditorsState({
      fetchFn: vi.fn(),
      setMessage: (msg) => messages.push(msg)
    });

    state.openCreateCustomSlides();
    // Don't set title or content
    await state.saveCustomSlides();

    expect(messages.some((m) => m?.includes("Title and at least one slide"))).toBe(true);
  });

  test("saveCustomSlides is guarded against concurrent calls", async () => {
    let saveCalls = 0;
    const fetchFn = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const method = init?.method ?? "GET";

      if (method === "POST") {
        saveCalls++;
        return new Response(JSON.stringify({ ok: true }), { status: 201, headers: { "content-type": "application/json" } });
      }

      return new Response(JSON.stringify({}), { status: 404 });
    });

    const state = createEditorsState({
      fetchFn,
      loadCustomSlidesLibrary: vi.fn(async () => undefined)
    });

    state.openCreateCustomSlides();
    state.setCustomSlidesTitle("Test");
    state.updateCustomSlideText(state.customSlidesSlides[0]!.id, "Content");

    await Promise.all([state.saveCustomSlides(), state.saveCustomSlides()]);
    expect(saveCalls).toBe(1);
  });

  test("openCreateSongs initializes with one verse section", () => {
    const state = createEditorsState({
      fetchFn: vi.fn(async () => new Response("{}", { status: 200 }))
    });

    state.openCreateSongs();

    expect(state.songsOpen).toBe(true);
    expect(state.songsMode).toBe("create");
    expect(state.songsSections).toHaveLength(1);
    expect(state.songsSections[0]?.type).toBe("verse");
    expect(state.songsSections[0]?.label).toBe("Verse 1");
  });

  test("moveSongSection reorders sections correctly", () => {
    const state = createEditorsState({
      fetchFn: vi.fn(async () => new Response("{}", { status: 200 }))
    });

    state.openCreateSongs();
    state.updateSongSectionLyrics(state.songsSections[0]!.id, "First");
    state.addSongSection();
    state.updateSongSectionLyrics(state.songsSections[1]!.id, "Second");

    const secondId = state.songsSections[1]!.id;
    state.moveSongSection(secondId, "up");

    expect(state.songsSections[0]?.lyrics).toBe("Second");
    expect(state.songsSections[1]?.lyrics).toBe("First");
  });

  test("removeSongSection replaces with verse if last section", () => {
    const state = createEditorsState({
      fetchFn: vi.fn(async () => new Response("{}", { status: 200 }))
    });

    state.openCreateSongs();
    const onlySectionId = state.songsSections[0]!.id;

    state.removeSongSection(onlySectionId);

    expect(state.songsSections).toHaveLength(1);
    expect(state.songsSections[0]?.type).toBe("verse");
  });

  test("saveSongs validates title and lyrics", async () => {
    const messages: (string | null)[] = [];
    const state = createEditorsState({
      fetchFn: vi.fn(),
      setMessage: (msg) => messages.push(msg)
    });

    state.openCreateSongs();
    await state.saveSongs();

    expect(messages.some((m) => m?.includes("Song title and at least one section"))).toBe(true);
  });

  test("saveSongs is guarded against concurrent calls", async () => {
    let saveCalls = 0;
    const fetchFn = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const method = init?.method ?? "GET";
      if (method === "POST") {
        saveCalls++;
        return new Response(JSON.stringify({ ok: true }), { status: 201, headers: { "content-type": "application/json" } });
      }
      return new Response(JSON.stringify({}), { status: 404 });
    });

    const state = createEditorsState({
      fetchFn,
      loadSongsLibrary: vi.fn(async () => undefined)
    });

    state.openCreateSongs();
    state.setSongsTitle("Test Song");
    state.updateSongSectionLyrics(state.songsSections[0]!.id, "Lyrics content");

    await Promise.all([state.saveSongs(), state.saveSongs()]);
    expect(saveCalls).toBe(1);
  });

  test("openEditCustomSlides shows error on fetch failure", async () => {
    const messages: (string | null)[] = [];
    const fetchFn = vi.fn(async () => {
      throw new Error("Network error");
    });

    const state = createEditorsState({
      fetchFn,
      setMessage: (msg) => messages.push(msg)
    });

    await state.openEditCustomSlides({ id: "missing", title: "Gone", pluginType: "custom-slides" });
    expect(messages.some((m) => m?.includes("Could not load"))).toBe(true);
    expect(state.customSlidesOpen).toBe(false);
  });

  test("openEditSongs loads song data and populates sections", async () => {
    const fetchFn = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.endsWith("/api/plugins/songs/song-1")) {
        return new Response(
          JSON.stringify({
            id: "song-1",
            title: "Amazing Grace",
            author: "John Newton",
            key: "G",
            copyright: "Public Domain",
            sections: [
              { type: "verse", label: "Verse 1", lyrics: "Amazing grace", order: 0 },
              { type: "chorus", label: "Chorus", lyrics: "How sweet the sound", order: 1 }
            ]
          }),
          { status: 200, headers: { "content-type": "application/json" } }
        );
      }
      return new Response(JSON.stringify({}), { status: 404 });
    });

    const state = createEditorsState({ fetchFn });

    await state.openEditSongs({ id: "song-1", title: "Amazing Grace", pluginType: "songs" });

    expect(state.songsOpen).toBe(true);
    expect(state.songsMode).toBe("edit");
    expect(state.songsEditingId).toBe("song-1");
    expect(state.songsTitle).toBe("Amazing Grace");
    expect(state.songsAuthor).toBe("John Newton");
    expect(state.songsKey).toBe("G");
    expect(state.songsCopyright).toBe("Public Domain");
    expect(state.songsSections).toHaveLength(2);
  });

  test("openEditSongs shows error on fetch failure", async () => {
    const messages: (string | null)[] = [];
    const fetchFn = vi.fn(async () => {
      throw new Error("Network error");
    });

    const state = createEditorsState({
      fetchFn,
      setMessage: (msg) => messages.push(msg)
    });

    await state.openEditSongs({ id: "missing", title: "Gone", pluginType: "songs" });
    expect(messages.some((m) => m?.includes("Could not load"))).toBe(true);
    expect(state.songsOpen).toBe(false);
  });

  test("anyOpen is true when custom slides or songs editor is open", () => {
    const state = createEditorsState({
      fetchFn: vi.fn(async () => new Response("{}", { status: 200 }))
    });

    expect(state.anyOpen).toBe(false);

    state.openCreateCustomSlides();
    expect(state.anyOpen).toBe(true);

    state.closeCustomSlides();
    expect(state.anyOpen).toBe(false);

    state.openCreateSongs();
    expect(state.anyOpen).toBe(true);

    state.closeSongs();
    expect(state.anyOpen).toBe(false);
  });

  test("updateSongSectionType provides default label when current is empty", () => {
    const state = createEditorsState({
      fetchFn: vi.fn(async () => new Response("{}", { status: 200 }))
    });

    state.openCreateSongs();
    const sectionId = state.songsSections[0]!.id;

    // Clear label first
    state.updateSongSectionLabel(sectionId, "");
    state.updateSongSectionType(sectionId, "chorus");

    expect(state.songsSections[0]?.type).toBe("chorus");
    expect(state.songsSections[0]?.label).toMatch(/Verse|Chorus/); // Default label applied
  });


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
