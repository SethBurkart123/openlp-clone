import { describe, expect, test } from "bun:test";
import { TransitionType } from "@worship-presenter/core";
import {
  collectPreloadAssetUrls,
  createRenderedSlide,
  extractPreloadSlide,
  extractSlideText,
  getSlideCacheKey,
  resolveDisplayMode,
  resolveThemeCss,
  resolveTransitionDurationMs,
  resolveTransitionType,
  type DisplayLiveState
} from "./renderer";

const liveState = (overrides: Partial<DisplayLiveState>): DisplayLiveState => ({
  state: "idle",
  slide: null,
  blanked: false,
  ...overrides
});

describe("display renderer helpers", () => {
  test("resolveDisplayMode returns idle when nothing is live", () => {
    expect(resolveDisplayMode(liveState({}))).toBe("idle");
    expect(resolveDisplayMode(liveState({ state: "live", slide: null }))).toBe("idle");
  });

  test("resolveDisplayMode returns blank when blanked flag is true", () => {
    expect(resolveDisplayMode(liveState({ state: "live", slide: { id: "slide-1" }, blanked: true }))).toBe("blank");
  });

  test("resolveDisplayMode returns live when slide exists and not blanked", () => {
    expect(resolveDisplayMode(liveState({ state: "live", slide: { id: "slide-2" } }))).toBe("live");
  });

  test("extractSlideText reads text from top-level fields and content", () => {
    expect(extractSlideText({ text: "Top level" })).toBe("Top level");
    expect(extractSlideText({ content: { text: "From content" } })).toBe("From content");
    expect(extractSlideText({ content: { lines: ["Line 1", "Line 2"] } })).toBe("Line 1\nLine 2");
    expect(extractSlideText({ content: "  Direct body  " })).toBe("Direct body");
  });

  test("resolveThemeCss prefers explicit themeCss and falls back to defaults", () => {
    expect(resolveThemeCss({ themeCss: "background: hotpink; color: black;" })).toContain("hotpink");

    const derived = resolveThemeCss({
      theme: {
        backgroundType: "solid",
        backgroundColor: "#111111",
        fontFamily: "Inter",
        fontSize: 72,
        fontColor: "#eeeeee",
        textAlign: "left"
      }
    });

    expect(derived).toContain("background-color: #111111;");
    expect(derived).toContain("font-size: 72px;");
    expect(resolveThemeCss(null)).toContain("background-color: #000000;");
  });

  test("createRenderedSlide escapes HTML and includes slide markup", () => {
    const rendered = createRenderedSlide({
      id: "slide-html",
      text: "<script>alert('xss')</script>"
    });

    expect(rendered.key).toBe("slide-html");
    expect(rendered.text).toContain("<script>");
    expect(rendered.html).toContain("&lt;script&gt;alert(&#39;xss&#39;)&lt;/script&gt;");
    expect(rendered.html).toContain("slide-surface");
  });

  test("getSlideCacheKey uses explicit id or stable hash", () => {
    expect(getSlideCacheKey({ id: "slide-explicit" })).toBe("slide-explicit");

    const keyA = getSlideCacheKey({ content: { text: "Same text" } });
    const keyB = getSlideCacheKey({ content: { text: "Same text" } });

    expect(keyA).toBe(keyB);
  });

  test("extractPreloadSlide finds nested preload slide payloads", () => {
    const topLevel = { id: "next-1", content: { text: "Top" } };
    const nested = { data: { nextSlide: { id: "next-2", content: { text: "Nested" } } } };

    expect(extractPreloadSlide(topLevel)).toEqual(topLevel);
    expect(extractPreloadSlide(nested)).toEqual({ id: "next-2", content: { text: "Nested" } });
  });

  test("collectPreloadAssetUrls extracts URLs from payload and nested slide/theme", () => {
    const urls = collectPreloadAssetUrls({
      backgroundImage: "/assets/bg-a.jpg",
      data: {
        nextSlide: {
          content: {
            imageUrl: "/assets/image-main.png",
            assetUrls: ["/assets/video.mp4"]
          },
          theme: {
            backgroundImage: "/assets/bg-b.jpg"
          }
        }
      }
    });

    expect(urls).toContain("/assets/bg-a.jpg");
    expect(urls).toContain("/assets/bg-b.jpg");
    expect(urls).toContain("/assets/image-main.png");
    expect(urls).toContain("/assets/video.mp4");
  });

  test("resolveTransitionType and resolveTransitionDurationMs use live state values", () => {
    expect(resolveTransitionType(liveState({ transitionType: TransitionType.Cut }))).toBe(TransitionType.Cut);
    expect(resolveTransitionType(liveState({ transitionType: TransitionType.SlideLeft }))).toBe(TransitionType.SlideLeft);
    expect(resolveTransitionType(liveState({ transitionType: "bogus" as TransitionType }))).toBe(TransitionType.Fade);

    expect(resolveTransitionDurationMs(liveState({ transitionDurationMs: 450 }))).toBe(450);
    expect(resolveTransitionDurationMs(liveState({ transitionDurationMs: -20 }))).toBe(0);
    expect(resolveTransitionDurationMs(liveState({}))).toBe(300);
  });
});
