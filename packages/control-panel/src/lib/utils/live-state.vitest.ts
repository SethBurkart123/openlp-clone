import { TransitionType } from "@worship-presenter/core";
import { describe, expect, test } from "vitest";
import { initialLiveState, parseIncomingState } from "./live-state";

describe("live-state utilities", () => {
  test("exposes the expected initial live state defaults", () => {
    expect(initialLiveState).toMatchObject({
      state: "idle",
      slide: null,
      blanked: false,
      transitionType: TransitionType.Fade,
      transitionDurationMs: 300,
      mediaPlaybackState: {
        mediaId: null,
        playbackState: "stopped"
      }
    });
  });

  test("normalizes valid incoming live state payloads and applies fallbacks", () => {
    const parsed = parseIncomingState({
      state: "live",
      blanked: false,
      slide: {
        id: "slide-1",
        pluginType: "songs",
        contentId: "song-1",
        title: "Song 1",
        text: "Verse 1",
        content: { section: "verse" },
        html: 42
      },
      transitionType: "unknown",
      transitionDurationMs: -50,
      currentServiceId: "   ",
      currentItemId: "item-1",
      currentItemIndex: -1,
      currentSlideIndex: 1.5,
      mediaPlaybackState: {
        mediaId: " media:22 ",
        playbackState: "playing",
        updatedAt: ""
      },
      updatedAt: ""
    });

    expect(parsed).toMatchObject({
      state: "live",
      blanked: false,
      isLive: true,
      transitionType: TransitionType.Fade,
      transitionDurationMs: 300,
      currentServiceId: null,
      currentItemId: "item-1",
      currentItemIndex: 0,
      currentSlideIndex: 0,
      slide: {
        id: "slide-1",
        pluginType: "songs",
        contentId: "song-1",
        title: "Song 1",
        text: "Verse 1",
        content: { section: "verse" },
        html: undefined
      },
      mediaPlaybackState: {
        mediaId: "media:22",
        playbackState: "playing"
      },
      updatedAt: undefined
    });
    expect(parsed?.mediaPlaybackState?.updatedAt).toEqual(expect.any(String));
  });

  test("rejects malformed incoming payloads", () => {
    expect(parseIncomingState(null)).toBeNull();
    expect(parseIncomingState({ state: "oops", blanked: false })).toBeNull();
    expect(parseIncomingState({ state: "idle" })).toBeNull();
  });

  test("parses minimal valid idle state", () => {
    const parsed = parseIncomingState({ state: "idle", blanked: false });
    expect(parsed).toMatchObject({
      state: "idle",
      blanked: false,
      isLive: false,
      transitionType: TransitionType.Fade,
      transitionDurationMs: 300,
      currentServiceId: null,
      currentItemId: null,
      currentItemIndex: 0,
      currentSlideIndex: 0,
      slide: null
    });
  });

  test("parses all valid transition types", () => {
    for (const tt of [TransitionType.Cut, TransitionType.Fade, TransitionType.SlideLeft, TransitionType.SlideRight]) {
      const parsed = parseIncomingState({ state: "live", blanked: false, transitionType: tt });
      expect(parsed?.transitionType).toBe(tt);
    }
  });

  test("fallback for isLive when not explicitly set", () => {
    const liveState = parseIncomingState({ state: "live", blanked: false });
    expect(liveState?.isLive).toBe(true);

    const idleState = parseIncomingState({ state: "idle", blanked: false });
    expect(idleState?.isLive).toBe(false);
  });

  test("handles slide with missing optional fields", () => {
    const parsed = parseIncomingState({
      state: "live",
      blanked: false,
      slide: { id: "s1" } // Only has id, missing pluginType, text, etc
    });

    expect(parsed?.slide).toBeDefined();
    expect(parsed?.slide?.id).toBe("s1");
    expect(parsed?.slide?.pluginType).toBeUndefined();
    expect(parsed?.slide?.text).toBeUndefined();
  });

  test("handles slide as null explicitly", () => {
    const parsed = parseIncomingState({
      state: "idle",
      blanked: false,
      slide: null
    });
    expect(parsed?.slide).toBeNull();
  });

  test("rejects non-object payloads", () => {
    expect(parseIncomingState(undefined)).toBeNull();
    expect(parseIncomingState("string")).toBeNull();
    expect(parseIncomingState(42)).toBeNull();
    expect(parseIncomingState([])).toBeNull();
    expect(parseIncomingState(true)).toBeNull();
  });

  test("handles mediaPlaybackState with invalid playbackState", () => {
    const parsed = parseIncomingState({
      state: "live",
      blanked: false,
      mediaPlaybackState: {
        mediaId: "1",
        playbackState: "invalid_state",
        updatedAt: "2026-01-01"
      }
    });

    expect(parsed?.mediaPlaybackState).toBeUndefined();
  });

  test("normalizes string whitespace for service and item IDs", () => {
    const parsed = parseIncomingState({
      state: "live",
      blanked: false,
      currentServiceId: "  svc-1  ",
      currentItemId: "  item-1  ",
      updatedAt: "  2026-01-01  "
    });

    expect(parsed?.currentServiceId).toBe("svc-1");
    expect(parsed?.currentItemId).toBe("item-1");
    expect(parsed?.updatedAt).toBe("2026-01-01");
  });

  test("falls back transitionDurationMs for non-integer values", () => {
    const parsed = parseIncomingState({
      state: "live",
      blanked: false,
      transitionDurationMs: 500.5
    });

    expect(parsed?.transitionDurationMs).toBe(300); // fallback since 500.5 is not an integer
  });
});
