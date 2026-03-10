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
});
