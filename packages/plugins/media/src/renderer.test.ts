import { describe, expect, test } from "bun:test";
import type { Slide, ThemeDefinition } from "@worship-presenter/core";
import { renderMediaSlide } from "./renderer";

const theme: ThemeDefinition = {
  id: "theme-1",
  name: "Theme",
  backgroundType: "solid",
  backgroundColor: "#000000",
  fontFamily: "Inter",
  fontSize: 48,
  fontColor: "#ffffff",
  textAlign: "center",
  isDefault: true
};

describe("media renderer", () => {
  test("renders full-screen video element for video slides", async () => {
    const slide: Slide = {
      id: "media-video-1",
      pluginType: "media",
      title: "Countdown",
      content: {
        mediaType: "video",
        mediaUrl: "/media/media/countdown.mp4",
        playbackState: "playing"
      }
    };

    const html = await renderMediaSlide(slide, theme);

    expect(html).toContain("media-video");
    expect(html).toContain("<video");
    expect(html).toContain('src="/media/media/countdown.mp4"');
    expect(html).toContain("autoplay");
    expect(html).toContain('data-playback-state="playing"');
  });

  test("renders now-playing audio surface for audio slides", async () => {
    const slide: Slide = {
      id: "media-audio-1",
      pluginType: "media",
      content: {
        mediaType: "audio",
        path: "/media/media/track.mp3",
        filename: "Intro Track",
        playbackState: "paused"
      }
    };

    const html = await renderMediaSlide(slide, theme);

    expect(html).toContain("media-audio");
    expect(html).toContain("Now Playing");
    expect(html).toContain("Intro Track");
    expect(html).toContain("<audio");
    expect(html).toContain('data-playback-state="paused"');
    expect(html).not.toContain("autoplay");
  });

  test("renders fallback message when media source is missing", async () => {
    const slide: Slide = {
      id: "media-missing",
      pluginType: "media",
      content: {
        mediaType: "video"
      }
    };

    const html = await renderMediaSlide(slide, theme);

    expect(html).toContain("Media unavailable");
    expect(html).not.toContain("<video");
    expect(html).not.toContain("<audio");
  });
});
