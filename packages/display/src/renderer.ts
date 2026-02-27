import { DEFAULT_TRANSITION_TYPE, TRANSITION_DURATION_MS, type TransitionType } from "@worship-presenter/core";

export type DisplayMode = "idle" | "blank" | "live";

export interface DisplayLiveState {
  state: "idle" | "live";
  slide: unknown | null;
  blanked: boolean;
  transitionType?: TransitionType;
  transitionDurationMs?: number;
}

export interface RenderedSlide {
  key: string;
  text: string;
  themeCss: string;
  html: string;
}

const DEFAULT_THEME_CSS = [
  "background-color: #000000;",
  "color: #ffffff;",
  "font-family: Inter, system-ui, -apple-system, Segoe UI, Roboto, sans-serif;",
  "font-size: 64px;",
  "text-align: center;"
].join("\n");

const isRecord = (value: unknown): value is Record<string, unknown> => {
  return typeof value === "object" && value !== null;
};

const asNonEmptyString = (value: unknown): string | null => {
  if (typeof value !== "string") {
    return null;
  }

  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
};

const asNumber = (value: unknown): number | null => {
  if (typeof value === "number" && Number.isFinite(value)) {
    return value;
  }

  if (typeof value === "string" && value.trim().length > 0) {
    const parsed = Number(value.trim());
    if (Number.isFinite(parsed)) {
      return parsed;
    }
  }

  return null;
};

const createSlideHash = (value: string): string => {
  let hash = 5381;

  for (let index = 0; index < value.length; index += 1) {
    hash = (hash * 33) ^ value.charCodeAt(index);
  }

  return `slide_${(hash >>> 0).toString(36)}`;
};

const readNestedString = (record: Record<string, unknown>, keys: string[]): string | null => {
  for (const key of keys) {
    const value = asNonEmptyString(record[key]);

    if (value) {
      return value;
    }
  }

  return null;
};

const readTextFromContent = (content: unknown): string => {
  if (typeof content === "string") {
    return content.trim();
  }

  if (Array.isArray(content)) {
    const parts = content
      .map((item) => (typeof item === "string" ? item.trim() : ""))
      .filter((item) => item.length > 0);

    return parts.join("\n");
  }

  if (!isRecord(content)) {
    return "";
  }

  const fromField = readNestedString(content, ["text", "lyrics", "body", "title", "content"]);
  if (fromField) {
    return fromField;
  }

  const lines = content.lines;
  if (Array.isArray(lines)) {
    const mergedLines = lines
      .map((line) => (typeof line === "string" ? line.trim() : ""))
      .filter((line) => line.length > 0)
      .join("\n");

    if (mergedLines.length > 0) {
      return mergedLines;
    }
  }

  return "";
};

const readThemeCssFromThemeObject = (theme: unknown): string | null => {
  if (!isRecord(theme)) {
    return null;
  }

  const declarations: string[] = [];

  const backgroundType = asNonEmptyString(theme.backgroundType);
  const backgroundColor = asNonEmptyString(theme.backgroundColor);
  const backgroundImage = asNonEmptyString(theme.backgroundImage);

  if (backgroundType === "gradient" && isRecord(theme.backgroundGradient)) {
    const gradient = theme.backgroundGradient;
    const gradientType = asNonEmptyString(gradient.type) === "radial" ? "radial" : "linear";
    const colors = Array.isArray(gradient.colors)
      ? gradient.colors.map((entry) => asNonEmptyString(entry)).filter((entry): entry is string => entry !== null)
      : [];

    if (colors.length >= 2) {
      if (gradientType === "radial") {
        declarations.push(`background-image: radial-gradient(circle, ${colors.join(", ")});`);
      } else {
        const angle = asNumber(gradient.angle) ?? 180;
        declarations.push(`background-image: linear-gradient(${angle}deg, ${colors.join(", ")});`);
      }
    } else {
      declarations.push(`background-color: ${backgroundColor ?? "#000000"};`);
    }
  } else if (backgroundType === "image" && backgroundImage) {
    declarations.push(`background-image: url("${backgroundImage.replaceAll("\\", "\\\\").replaceAll('"', '\\"')}");`);
    declarations.push("background-position: center;");
    declarations.push("background-repeat: no-repeat;");
    declarations.push("background-size: cover;");
  } else {
    declarations.push(`background-color: ${backgroundColor ?? "#000000"};`);
  }

  const fontFamily = asNonEmptyString(theme.fontFamily);
  if (fontFamily) {
    declarations.push(`font-family: ${fontFamily};`);
  }

  const fontSize = asNumber(theme.fontSize);
  if (fontSize !== null) {
    declarations.push(`font-size: ${fontSize}px;`);
  }

  const fontColor = asNonEmptyString(theme.fontColor);
  if (fontColor) {
    declarations.push(`color: ${fontColor};`);
  }

  const textAlign = asNonEmptyString(theme.textAlign);
  if (textAlign) {
    declarations.push(`text-align: ${textAlign};`);
  }

  return declarations.length > 0 ? declarations.join("\n") : null;
};

const escapeHtml = (value: string): string => {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
};

const extractAssetUrlsFromRecord = (record: Record<string, unknown>, output: Set<string>): void => {
  for (const key of ["backgroundImage", "imageUrl", "url", "src"]) {
    const value = asNonEmptyString(record[key]);

    if (value) {
      output.add(value);
    }
  }

  const assetUrls = record.assetUrls;

  if (Array.isArray(assetUrls)) {
    for (const entry of assetUrls) {
      const url = asNonEmptyString(entry);
      if (url) {
        output.add(url);
      }
    }
  }
};

const looksLikeSlide = (value: unknown): value is Record<string, unknown> => {
  if (!isRecord(value)) {
    return false;
  }

  return (
    Object.hasOwn(value, "content") ||
    Object.hasOwn(value, "text") ||
    Object.hasOwn(value, "theme") ||
    Object.hasOwn(value, "themeCss") ||
    Object.hasOwn(value, "pluginType") ||
    Object.hasOwn(value, "id")
  );
};

export const resolveDisplayMode = (liveState: DisplayLiveState): DisplayMode => {
  if (liveState.blanked) {
    return "blank";
  }

  if (liveState.state !== "live" || liveState.slide === null) {
    return "idle";
  }

  return "live";
};

export const resolveTransitionType = (liveState: DisplayLiveState): TransitionType => {
  const transitionType = liveState.transitionType;

  return transitionType === "cut" || transitionType === "fade" || transitionType === "slide-left" || transitionType === "slide-right"
    ? transitionType
    : DEFAULT_TRANSITION_TYPE;
};

export const resolveTransitionDurationMs = (liveState: DisplayLiveState): number => {
  const duration = liveState.transitionDurationMs;

  if (typeof duration !== "number" || !Number.isFinite(duration)) {
    return TRANSITION_DURATION_MS;
  }

  return Math.max(0, Math.round(duration));
};

export const extractSlideText = (slide: unknown): string => {
  if (!isRecord(slide)) {
    return "";
  }

  const fromTopLevel = readNestedString(slide, ["text", "lyrics", "body", "title"]);
  if (fromTopLevel) {
    return fromTopLevel;
  }

  return readTextFromContent(slide.content);
};

export const resolveThemeCss = (slide: unknown): string => {
  if (!isRecord(slide)) {
    return DEFAULT_THEME_CSS;
  }

  const directThemeCss = asNonEmptyString(slide.themeCss);
  if (directThemeCss) {
    return directThemeCss;
  }

  const themeFromSlide = readThemeCssFromThemeObject(slide.theme);
  if (themeFromSlide) {
    return themeFromSlide;
  }

  const themeFromContent = isRecord(slide.content) ? readThemeCssFromThemeObject(slide.content.theme) : null;
  if (themeFromContent) {
    return themeFromContent;
  }

  return DEFAULT_THEME_CSS;
};

export const getSlideCacheKey = (slide: unknown): string => {
  if (!isRecord(slide)) {
    return "slide_unknown";
  }

  const explicitId = asNonEmptyString(slide.id) ?? asNonEmptyString(slide.cacheKey);
  if (explicitId) {
    return explicitId;
  }

  const text = extractSlideText(slide);
  if (text.length > 0) {
    return createSlideHash(text);
  }

  return createSlideHash(JSON.stringify(slide));
};

export const createRenderedSlide = (slide: unknown): RenderedSlide => {
  const text = extractSlideText(slide);
  const key = getSlideCacheKey(slide);
  const themeCss = resolveThemeCss(slide);

  return {
    key,
    text,
    themeCss,
    html: `<div class="slide-surface"><p class="slide-text">${escapeHtml(text)}</p></div>`
  };
};

export const extractPreloadSlide = (payload: unknown): unknown | null => {
  if (looksLikeSlide(payload)) {
    return payload;
  }

  if (!isRecord(payload)) {
    return null;
  }

  for (const key of ["slide", "nextSlide", "payload", "data"]) {
    const candidate = payload[key];

    if (looksLikeSlide(candidate)) {
      return candidate;
    }
  }

  if (isRecord(payload.data)) {
    const nestedData = payload.data;

    for (const key of ["slide", "nextSlide"]) {
      const candidate = nestedData[key];
      if (looksLikeSlide(candidate)) {
        return candidate;
      }
    }
  }

  return null;
};

export const collectPreloadAssetUrls = (payload: unknown): string[] => {
  const urls = new Set<string>();

  if (isRecord(payload)) {
    extractAssetUrlsFromRecord(payload, urls);
  }

  const slide = extractPreloadSlide(payload);

  if (isRecord(slide)) {
    extractAssetUrlsFromRecord(slide, urls);

    if (isRecord(slide.theme)) {
      extractAssetUrlsFromRecord(slide.theme, urls);
    }

    if (isRecord(slide.content)) {
      extractAssetUrlsFromRecord(slide.content, urls);

      if (isRecord(slide.content.theme)) {
        extractAssetUrlsFromRecord(slide.content.theme, urls);
      }
    }
  }

  return [...urls];
};
