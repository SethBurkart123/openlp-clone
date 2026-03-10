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
});
