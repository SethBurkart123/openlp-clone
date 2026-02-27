import { describe, expect, test } from "bun:test";
import type { Slide, ThemeDefinition } from "@worship-presenter/core";
import { renderImageSlide } from "./renderer";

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

describe("images renderer", () => {
  test("renders full-screen image markup", async () => {
    const slide: Slide = {
      id: "image-slide-1",
      pluginType: "images",
      content: {
        path: "/media/images/background.jpg",
        filename: "Background"
      }
    };

    const html = await renderImageSlide(slide, baseTheme);

    expect(html).toContain("image-surface");
    expect(html).toContain("<img");
    expect(html).toContain('src="/media/images/background.jpg"');
    expect(html).toContain("object-fit:cover");
  });

  test("renders fallback message when image path is missing", async () => {
    const slide: Slide = {
      id: "image-slide-2",
      pluginType: "images",
      content: {}
    };

    const html = await renderImageSlide(slide, baseTheme);

    expect(html).toContain("Image unavailable");
  });
});
