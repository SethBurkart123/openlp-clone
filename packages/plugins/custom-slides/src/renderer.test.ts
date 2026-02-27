import { describe, expect, test } from "bun:test";
import type { Slide, ThemeDefinition } from "@worship-presenter/core";
import { renderCustomSlide } from "./renderer";

const theme: ThemeDefinition = {
  id: "theme-1",
  name: "Default Theme",
  backgroundType: "solid",
  backgroundColor: "#000000",
  fontFamily: "Inter",
  fontSize: 48,
  fontColor: "#ffffff",
  textAlign: "center",
  isDefault: true
};

describe("custom slides renderer", () => {
  test("renders slide text and escapes html", async () => {
    const slide: Slide = {
      id: "slide-1",
      pluginType: "custom-slides",
      content: {
        text: "<Welcome> & Friends"
      }
    };

    const html = await renderCustomSlide(slide, theme);

    expect(html).toContain("slide-surface");
    expect(html).toContain("&lt;Welcome&gt; &amp; Friends");
    expect(html).not.toContain("<Welcome>");
  });

  test("renders multiline text with line breaks and theme styles", async () => {
    const gradientTheme: ThemeDefinition = {
      ...theme,
      backgroundType: "gradient",
      backgroundGradient: {
        type: "linear",
        colors: ["#111111", "#333333"],
        angle: 90
      }
    };

    const slide: Slide = {
      id: "slide-2",
      pluginType: "custom-slides",
      content: {
        text: "Line 1\nLine 2"
      }
    };

    const html = await renderCustomSlide(slide, gradientTheme);

    expect(html).toContain("Line 1<br />Line 2");
    expect(html).toContain("linear-gradient(90deg, #111111, #333333)");
    expect(html).toContain("font-family: Inter");
  });
});
