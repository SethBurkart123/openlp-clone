import { describe, expect, test } from "bun:test";
import type { ThemeDefinition } from "./index";
import {
  TransitionType,
  DEFAULT_TRANSITION_TYPE,
  DefaultThemeEngine,
  TRANSITION_DURATION_MS,
  buildThemeCss,
  createDefaultTheme,
  isThemeResolutionInput,
  isTransitionType,
  normalizeTransitionType,
  transitionTypes
} from "./index";

const defaultTheme = createDefaultTheme({
  id: "default",
  name: "Default Theme"
});

const serviceTheme: ThemeDefinition = {
  ...defaultTheme,
  id: "service-theme",
  name: "Service Theme",
  backgroundColor: "#112233",
  isDefault: false
};

const explicitTheme: ThemeDefinition = {
  ...defaultTheme,
  id: "explicit-theme",
  name: "Explicit Theme",
  backgroundColor: "#334455",
  isDefault: false
};

describe("DefaultThemeEngine", () => {
  test("uses explicit theme id before service-item theme id", async () => {
    const engine = new DefaultThemeEngine({
      getThemeById: async (id) => {
        if (id === explicitTheme.id) {
          return explicitTheme;
        }

        if (id === serviceTheme.id) {
          return serviceTheme;
        }

        return null;
      },
      getDefaultTheme: async () => defaultTheme
    });

    const resolved = await engine.resolveTheme({
      explicitThemeId: explicitTheme.id,
      serviceItemThemeId: serviceTheme.id
    });

    expect(resolved.id).toBe(explicitTheme.id);
  });

  test("falls back to service-item theme when explicit theme is missing", async () => {
    const engine = new DefaultThemeEngine({
      getThemeById: async (id) => {
        if (id === serviceTheme.id) {
          return serviceTheme;
        }

        return null;
      },
      getDefaultTheme: async () => defaultTheme
    });

    const resolved = await engine.resolveTheme({
      explicitThemeId: "missing-theme",
      serviceItemThemeId: serviceTheme.id
    });

    expect(resolved.id).toBe(serviceTheme.id);
  });

  test("falls back to default theme when provided ids cannot be resolved", async () => {
    const engine = new DefaultThemeEngine({
      getThemeById: async () => null,
      getDefaultTheme: async () => defaultTheme
    });

    const resolved = await engine.resolveTheme({
      explicitThemeId: "missing-1",
      serviceItemThemeId: "missing-2"
    });

    expect(resolved.id).toBe(defaultTheme.id);
  });

  test("supports legacy resolveTheme signature with direct theme id", async () => {
    const engine = new DefaultThemeEngine({
      getThemeById: async (id) => (id === explicitTheme.id ? explicitTheme : null),
      getDefaultTheme: async () => defaultTheme
    });

    const resolved = await engine.resolveTheme(explicitTheme.id);
    expect(resolved.id).toBe(explicitTheme.id);
  });

  test("isThemeResolutionInput identifies only object inputs", () => {
    expect(isThemeResolutionInput(undefined)).toBe(false);
    expect(isThemeResolutionInput("theme-id")).toBe(false);
    expect(isThemeResolutionInput({ explicitThemeId: "x" })).toBe(true);
  });
});

describe("transition utilities", () => {
  test("exports supported transition types and defaults", () => {
    expect(transitionTypes).toEqual([
      TransitionType.Cut,
      TransitionType.Fade,
      TransitionType.SlideLeft,
      TransitionType.SlideRight
    ]);
    expect(DEFAULT_TRANSITION_TYPE).toBe(TransitionType.Fade);
    expect(TRANSITION_DURATION_MS).toBe(300);
  });

  test("validates and normalizes transition types", () => {
    const valid: TransitionType[] = [
      TransitionType.Cut,
      TransitionType.Fade,
      TransitionType.SlideLeft,
      TransitionType.SlideRight
    ];

    for (const transitionType of valid) {
      expect(isTransitionType(transitionType)).toBe(true);
      expect(normalizeTransitionType(transitionType)).toBe(transitionType);
    }

    expect(isTransitionType("spin")).toBe(false);
    expect(normalizeTransitionType("spin")).toBe(TransitionType.Fade);
    expect(normalizeTransitionType(undefined)).toBe(TransitionType.Fade);
  });
});

describe("buildThemeCss", () => {
  test("generates solid background CSS", () => {
    const css = buildThemeCss({
      ...defaultTheme,
      backgroundType: "solid",
      backgroundColor: "#010203"
    });

    expect(css).toContain("background-color: #010203;");
    expect(css).toContain("color: #ffffff;");
  });

  test("generates linear gradient CSS with angle", () => {
    const css = buildThemeCss({
      ...defaultTheme,
      backgroundType: "gradient",
      backgroundGradient: {
        type: "linear",
        colors: ["#111111", "#333333"],
        angle: 35
      }
    });

    expect(css).toContain("linear-gradient(35deg, #111111, #333333)");
  });

  test("generates radial gradient CSS", () => {
    const css = buildThemeCss({
      ...defaultTheme,
      backgroundType: "gradient",
      backgroundGradient: {
        type: "radial",
        colors: ["#111111", "#333333"]
      }
    });

    expect(css).toContain("radial-gradient(circle, #111111, #333333)");
  });

  test("generates image background CSS and safely escapes URL", () => {
    const css = buildThemeCss({
      ...defaultTheme,
      backgroundType: "image",
      backgroundImage: "https://example.com/path/hero\"slide.png"
    });

    expect(css).toContain('background-image: url("https://example.com/path/hero\\"slide.png");');
    expect(css).toContain("background-size: cover;");
  });

  test("always includes text presentation rules", () => {
    const css = buildThemeCss({
      ...defaultTheme,
      fontFamily: "Inter",
      fontSize: 52,
      fontColor: "#fefefe",
      textAlign: "right"
    });

    expect(css).toContain("font-family: Inter;");
    expect(css).toContain("font-size: 52px;");
    expect(css).toContain("color: #fefefe;");
    expect(css).toContain("text-align: right;");
  });
});
