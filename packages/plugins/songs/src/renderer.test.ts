import { describe, expect, test } from "bun:test";
import type { Slide, ThemeDefinition } from "@worship-presenter/core";
import { renderSongSlide } from "../src/renderer";

const baseTheme: ThemeDefinition = {
  id: "default",
  name: "Default",
  backgroundType: "solid",
  backgroundColor: "#000000",
  fontFamily: "Inter",
  fontSize: 48,
  fontColor: "#ffffff",
  textAlign: "center",
  isDefault: true
};

describe("songs renderer", () => {
  test("renders song title, section label, and escaped lyrics", async () => {
    const slide: Slide = {
      id: "song-slide-1",
      pluginType: "songs",
      content: {
        songTitle: "Amazing Grace",
        sectionLabel: "Verse 1",
        lyrics: "Amazing <grace>\nHow sweet"
      }
    };

    const html = await renderSongSlide(slide, baseTheme);

    expect(html).toContain("Amazing Grace");
    expect(html).toContain("Verse 1");
    expect(html).toContain("Amazing &lt;grace&gt;<br />How sweet");
    expect(html).toContain("song-surface");
  });

  test("renders gradient theme styles when provided", async () => {
    const slide: Slide = {
      id: "song-slide-2",
      pluginType: "songs",
      content: {
        songTitle: "Great Is Thy Faithfulness",
        sectionLabel: "Chorus",
        lyrics: "Morning by morning"
      }
    };

    const gradientTheme: ThemeDefinition = {
      ...baseTheme,
      id: "gradient",
      backgroundType: "gradient",
      backgroundGradient: {
        type: "linear",
        colors: ["#111111", "#333333"],
        angle: 90
      }
    };

    const html = await renderSongSlide(slide, gradientTheme);

    expect(html).toContain("linear-gradient(90deg, #111111, #333333)");
    expect(html).toContain("Morning by morning");
  });
});
