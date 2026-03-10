import { TransitionType } from "@worship-presenter/core";
import { describe, expect, test, vi } from "vitest";
import type { ControlLiveState } from "$lib/types";
import { initialLiveState } from "$lib/utils/live-state";
import { createLiveEngineState } from "./live-engine.svelte";

const liveLiveState: ControlLiveState = {
  state: "live",
  blanked: false,
  isLive: true,
  currentServiceId: "1",
  currentItemId: "item-1",
  currentItemIndex: 0,
  currentSlideIndex: 0,
  slide: { id: "slide-1", pluginType: "custom-slides", contentId: "1", text: "Hello" },
  transitionType: TransitionType.Fade,
  transitionDurationMs: 300
};

const mediaLiveState: ControlLiveState = {
  ...liveLiveState,
  slide: { id: "slide-media-1", pluginType: "media", contentId: "media-1", text: "Video.mp4" },
  mediaPlaybackState: {
    mediaId: "media-1",
    playbackState: "paused",
    updatedAt: new Date().toISOString()
  }
};

const createMockFetch = (
  handler: (url: string, method: string) => { status: number; body: unknown }
) => {
  return vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const method = init?.method ?? "GET";
    const result = handler(url, method);

    return new Response(JSON.stringify(result.body), {
      status: result.status,
      headers: { "content-type": "application/json" }
    });
  });
};

describe("createLiveEngineState", () => {
  test("handleGoLive shows guidance when no items", () => {
    const messages: (string | null)[] = [];
    const state = createLiveEngineState({
      setMessage: (msg) => messages.push(msg)
    });

    state.handleGoLive({ id: "1", name: "Service", createdAt: "", updatedAt: "" }, [], null);

    expect(messages.some((m) => m?.includes("Add items"))).toBe(true);
  });

  test("handleGoLive shows guidance when no service", () => {
    const messages: (string | null)[] = [];
    const state = createLiveEngineState({
      setMessage: (msg) => messages.push(msg)
    });

    state.handleGoLive(null, [{ id: "1", title: "Item", pluginType: "custom-slides", contentId: "1", order: 0, themeId: null }], "1");

    expect(messages.some((m) => m?.includes("Add items"))).toBe(true);
  });

  test("handlePrevious shows guidance when not live", () => {
    const messages: (string | null)[] = [];
    const state = createLiveEngineState({
      setMessage: (msg) => messages.push(msg)
    });

    state.handlePrevious(initialLiveState);
    expect(messages.some((m) => m?.includes("Go live before"))).toBe(true);
  });

  test("handleNext shows guidance when not live", () => {
    const messages: (string | null)[] = [];
    const state = createLiveEngineState({
      setMessage: (msg) => messages.push(msg)
    });

    state.handleNext(initialLiveState);
    expect(messages.some((m) => m?.includes("Go live before"))).toBe(true);
  });

  test("handleBlank shows guidance when not live", () => {
    const messages: (string | null)[] = [];
    const state = createLiveEngineState({
      setMessage: (msg) => messages.push(msg)
    });

    state.handleBlank(initialLiveState);
    expect(messages.some((m) => m?.includes("Go live before"))).toBe(true);
  });

  test("handleMediaPlay shows guidance when not live", () => {
    const messages: (string | null)[] = [];
    const state = createLiveEngineState({
      setMessage: (msg) => messages.push(msg)
    });

    state.handleMediaPlay(initialLiveState);
    expect(messages.some((m) => m?.includes("Go live"))).toBe(true);
  });

  test("handleMediaPlay shows guidance when non-media item is live", () => {
    const messages: (string | null)[] = [];
    const state = createLiveEngineState({
      setMessage: (msg) => messages.push(msg)
    });

    state.handleMediaPlay(liveLiveState);
    expect(messages.some((m) => m?.includes("only available when media is live"))).toBe(true);
  });

  test("handleMediaPause shows guidance when non-media item is live", () => {
    const messages: (string | null)[] = [];
    const state = createLiveEngineState({
      setMessage: (msg) => messages.push(msg)
    });

    state.handleMediaPause(liveLiveState);
    expect(messages.some((m) => m?.includes("only available when media is live"))).toBe(true);
  });

  test("handleMediaStop shows guidance when non-media item is live", () => {
    const messages: (string | null)[] = [];
    const state = createLiveEngineState({
      setMessage: (msg) => messages.push(msg)
    });

    state.handleMediaStop(liveLiveState);
    expect(messages.some((m) => m?.includes("only available when media is live"))).toBe(true);
  });

  test("handleTransitionChange calls API and updates live state", async () => {
    let updatedState: ControlLiveState | null = null as ControlLiveState | null;
    const messages: (string | null)[] = [];
    const fetchFn = createMockFetch((url, method) => {
      if (url === "/api/settings/transition" && method === "PUT") {
        return {
          status: 200,
          body: {
            transitionType: TransitionType.Cut,
            transitionDurationMs: 0
          }
        };
      }

      return { status: 404, body: {} };
    });

    const state = createLiveEngineState({
      fetchFn,
      setMessage: (msg) => messages.push(msg),
      getLiveState: () => liveLiveState,
      setLiveState: (s) => {
        updatedState = s;
      }
    });

    await state.handleTransitionChange(TransitionType.Cut);

    expect(updatedState).not.toBeNull();
    expect(updatedState?.transitionType).toBe(TransitionType.Cut);
    expect(messages.some((m) => m?.includes("Transition set to"))).toBe(true);
  });

  test("goLiveWithItem calls live/go with correct payload", async () => {
    const messages: (string | null)[] = [];
    const fetchFn = createMockFetch((url, method) => {
      if (url === "/api/live/go" && method === "POST") {
        return {
          status: 200,
          body: {
            state: "live",
            blanked: false,
            isLive: true,
            currentServiceId: "1",
            currentItemId: "item-1"
          }
        };
      }

      return { status: 404, body: {} };
    });

    const state = createLiveEngineState({
      fetchFn,
      setMessage: (msg) => messages.push(msg),
      getLiveState: () => initialLiveState,
      setLiveState: () => undefined
    });

    await state.goLiveWithItem("item-1", { id: "1", name: "Service", createdAt: "", updatedAt: "" });

    expect(fetchFn).toHaveBeenCalledWith(
      "/api/live/go",
      expect.objectContaining({ method: "POST" })
    );
    expect(messages.some((m) => m?.includes("Live output updated"))).toBe(true);
  });

  test("goLiveWithItem shows guidance when no service is provided", async () => {
    const messages: (string | null)[] = [];
    const state = createLiveEngineState({
      setMessage: (msg) => messages.push(msg)
    });

    await state.goLiveWithItem("item-1", null);
    expect(messages.some((m) => m?.includes("Create a service first"))).toBe(true);
  });

  test("goLiveWithItem sets error message on API failure", async () => {
    const messages: (string | null)[] = [];
    const fetchFn = createMockFetch((url, method) => {
      if (url === "/api/live/go" && method === "POST") {
        return { status: 500, body: { error: "Live engine crash" } };
      }
      return { status: 404, body: {} };
    });

    const state = createLiveEngineState({
      fetchFn,
      setMessage: (msg) => messages.push(msg),
      getLiveState: () => initialLiveState,
      setLiveState: () => undefined
    });

    await state.goLiveWithItem("item-1", { id: "1", name: "Service", createdAt: "", updatedAt: "" });
    expect(messages.some((m) => m?.includes("Live engine crash"))).toBe(true);
  });

  test("handleTransitionChange is guarded against concurrent calls", async () => {
    let transitionCalls = 0;
    const fetchFn = createMockFetch((url, method) => {
      if (url === "/api/settings/transition" && method === "PUT") {
        transitionCalls++;
        return {
          status: 200,
          body: { transitionType: TransitionType.Cut, transitionDurationMs: 0 }
        };
      }
      return { status: 404, body: {} };
    });

    const state = createLiveEngineState({
      fetchFn,
      getLiveState: () => liveLiveState,
      setLiveState: () => undefined
    });

    // Concurrent calls
    await Promise.all([
      state.handleTransitionChange(TransitionType.Cut),
      state.handleTransitionChange(TransitionType.Fade)
    ]);

    expect(transitionCalls).toBe(1);
  });

  test("handleTransitionChange sets error on API failure", async () => {
    const messages: (string | null)[] = [];
    const fetchFn = createMockFetch(() => ({
      status: 500,
      body: { error: "Server down" }
    }));

    const state = createLiveEngineState({
      fetchFn,
      setMessage: (msg) => messages.push(msg),
      getLiveState: () => liveLiveState,
      setLiveState: () => undefined
    });

    await state.handleTransitionChange(TransitionType.Cut);
    expect(messages.some((m) => m?.includes("Server down"))).toBe(true);
    expect(state.transitionUpdating).toBe(false);
  });

  test("handlePrevious calls API when live and sets error on failure", async () => {
    const messages: (string | null)[] = [];
    const fetchFn = createMockFetch((url) => {
      if (url === "/api/live/prev") {
        return { status: 500, body: { error: "No previous slide" } };
      }
      return { status: 404, body: {} };
    });

    const state = createLiveEngineState({
      fetchFn,
      setMessage: (msg) => messages.push(msg),
      getLiveState: () => liveLiveState,
      setLiveState: () => undefined
    });

    state.handlePrevious(liveLiveState);
    // Wait for async
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(messages.some((m) => m?.includes("No previous slide"))).toBe(true);
  });

  test("handleNext calls API when live and sets error on failure", async () => {
    const messages: (string | null)[] = [];
    const fetchFn = createMockFetch((url) => {
      if (url === "/api/live/next") {
        return { status: 500, body: { error: "No next slide" } };
      }
      return { status: 404, body: {} };
    });

    const state = createLiveEngineState({
      fetchFn,
      setMessage: (msg) => messages.push(msg),
      getLiveState: () => liveLiveState,
      setLiveState: () => undefined
    });

    state.handleNext(liveLiveState);
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(messages.some((m) => m?.includes("No next slide"))).toBe(true);
  });

  test("handleBlank calls API when live and sets error on failure", async () => {
    const messages: (string | null)[] = [];
    const fetchFn = createMockFetch((url) => {
      if (url === "/api/live/blank") {
        return { status: 500, body: {} };
      }
      return { status: 404, body: {} };
    });

    const state = createLiveEngineState({
      fetchFn,
      setMessage: (msg) => messages.push(msg),
      getLiveState: () => liveLiveState,
      setLiveState: () => undefined
    });

    state.handleBlank(liveLiveState);
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(messages.some((m) => m !== null)).toBe(true);
  });

  test("handleMediaPlay works with media live state and calls correct endpoint", async () => {
    const messages: (string | null)[] = [];
    const numericMediaState: ControlLiveState = {
      ...liveLiveState,
      slide: { id: "slide-media-1", pluginType: "media", contentId: "42", text: "Video.mp4" },
      mediaPlaybackState: {
        mediaId: "42",
        playbackState: "paused",
        updatedAt: new Date().toISOString()
      }
    };
    const fetchFn = createMockFetch((url, method) => {
      if (url === "/api/live/media/play" && method === "POST") {
        return {
          status: 200,
          body: { state: { state: "live", blanked: false, isLive: true } }
        };
      }
      return { status: 404, body: {} };
    });

    const state = createLiveEngineState({
      fetchFn,
      setMessage: (msg) => messages.push(msg),
      getLiveState: () => numericMediaState,
      setLiveState: () => undefined
    });

    state.handleMediaPlay(numericMediaState);
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(messages.some((m) => m?.includes("Media playback started"))).toBe(true);
  });

  test("handleMediaPause works with media live state", async () => {
    const messages: (string | null)[] = [];
    const numericMediaState: ControlLiveState = {
      ...liveLiveState,
      slide: { id: "slide-media-1", pluginType: "media", contentId: "42", text: "Video.mp4" },
      mediaPlaybackState: {
        mediaId: "42",
        playbackState: "playing",
        updatedAt: new Date().toISOString()
      }
    };
    const fetchFn = createMockFetch((url, method) => {
      if (url === "/api/live/media/pause" && method === "POST") {
        return { status: 200, body: {} };
      }
      return { status: 404, body: {} };
    });

    const state = createLiveEngineState({
      fetchFn,
      setMessage: (msg) => messages.push(msg),
      getLiveState: () => numericMediaState,
      setLiveState: () => undefined
    });

    state.handleMediaPause(numericMediaState);
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(messages.some((m) => m?.includes("paused"))).toBe(true);
  });

  test("handleMediaStop sends stop request without mediaId", async () => {
    const messages: (string | null)[] = [];
    let capturedBody = "";
    const fetchFn = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url === "/api/live/media/stop") {
        capturedBody = typeof init?.body === "string" ? init.body : "";
        return new Response(JSON.stringify({}), { status: 200, headers: { "content-type": "application/json" } });
      }
      return new Response(JSON.stringify({}), { status: 404 });
    });

    const state = createLiveEngineState({
      fetchFn,
      setMessage: (msg) => messages.push(msg),
      getLiveState: () => mediaLiveState,
      setLiveState: () => undefined
    });

    state.handleMediaStop(mediaLiveState);
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(messages.some((m) => m?.includes("stopped"))).toBe(true);
    expect(JSON.parse(capturedBody)).toEqual({});
  });

  test("handleMediaPlay shows guidance when no media id available", () => {
    const messages: (string | null)[] = [];
    const state = createLiveEngineState({
      setMessage: (msg) => messages.push(msg)
    });

    const noMediaState: ControlLiveState = {
      ...liveLiveState,
      slide: { id: "s1", pluginType: "media", text: "Video.mp4" }
    };

    state.handleMediaPlay(noMediaState);
    expect(messages.some((m) => m?.includes("No media item selected"))).toBe(true);
  });

  test("handleMediaPause shows guidance when not live", () => {
    const messages: (string | null)[] = [];
    const state = createLiveEngineState({
      setMessage: (msg) => messages.push(msg)
    });

    state.handleMediaPause(initialLiveState);
    expect(messages.some((m) => m?.includes("Go live"))).toBe(true);
  });

  test("handleMediaStop shows guidance when not live", () => {
    const messages: (string | null)[] = [];
    const state = createLiveEngineState({
      setMessage: (msg) => messages.push(msg)
    });

    state.handleMediaStop(initialLiveState);
    expect(messages.some((m) => m?.includes("Go live"))).toBe(true);
  });

  test("jumpToLiveItem does nothing without a service", async () => {
    const messages: (string | null)[] = [];
    const fetchFn = vi.fn();
    const state = createLiveEngineState({
      fetchFn,
      setMessage: (msg) => messages.push(msg)
    });

    await state.jumpToLiveItem("item-1", null);
    expect(fetchFn).not.toHaveBeenCalled();
  });

  test("jumpToLiveItem sets error on API failure", async () => {
    const messages: (string | null)[] = [];
    const fetchFn = createMockFetch(() => ({
      status: 500,
      body: { error: "Jump failed" }
    }));

    const state = createLiveEngineState({
      fetchFn,
      setMessage: (msg) => messages.push(msg),
      getLiveState: () => liveLiveState,
      setLiveState: () => undefined
    });

    await state.jumpToLiveItem("item-1", { id: "1", name: "Service", createdAt: "", updatedAt: "" });
    expect(messages.some((m) => m?.includes("Jump failed"))).toBe(true);
  });

  test("handleGoLive selects first item when none is selected", () => {
    const messages: (string | null)[] = [];
    const fetchFn = createMockFetch((url) => {
      if (url === "/api/live/go") {
        return { status: 200, body: { state: "live", blanked: false, isLive: true } };
      }
      return { status: 404, body: {} };
    });

    const state = createLiveEngineState({
      fetchFn,
      setMessage: (msg) => messages.push(msg),
      getLiveState: () => initialLiveState,
      setLiveState: () => undefined
    });

    state.handleGoLive(
      { id: "1", name: "Service", createdAt: "", updatedAt: "" },
      [{ id: "item-1", title: "Song", pluginType: "songs", contentId: "s-1", order: 0, themeId: null }],
      null // No selection
    );

    expect(fetchFn).toHaveBeenCalledWith(
      "/api/live/go",
      expect.objectContaining({ method: "POST" })
    );
  });
});
