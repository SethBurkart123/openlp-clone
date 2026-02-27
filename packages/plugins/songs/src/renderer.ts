import type { Slide, SlideRenderer, ThemeDefinition } from "@worship-presenter/core";

const escapeHtml = (value: string): string => {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
};

const escapeCssUrl = (value: string): string => {
  return value.replaceAll("\\", "\\\\").replaceAll('"', '\\"');
};

const readSlideContent = (slide: Slide): Record<string, unknown> => {
  if (typeof slide.content === "object" && slide.content !== null) {
    return slide.content as Record<string, unknown>;
  }

  return {};
};

const readStringField = (record: Record<string, unknown>, keys: string[]): string => {
  for (const key of keys) {
    const value = record[key];

    if (typeof value === "string" && value.trim().length > 0) {
      return value.trim();
    }
  }

  return "";
};

const readLyrics = (slide: Slide, content: Record<string, unknown>): string => {
  const direct = readStringField(content, ["lyrics", "text", "body"]);

  if (direct.length > 0) {
    return direct;
  }

  if (typeof slide.content === "string" && slide.content.trim().length > 0) {
    return slide.content.trim();
  }

  return "";
};

const buildThemeCss = (theme: ThemeDefinition): string => {
  const declarations = [
    "width: 100%;",
    "height: 100%;",
    "display: flex;",
    "align-items: center;",
    "justify-content: center;",
    "padding: clamp(2rem, 4vw, 5rem);",
    `font-family: ${theme.fontFamily};`,
    `font-size: ${theme.fontSize}px;`,
    `color: ${theme.fontColor};`,
    `text-align: ${theme.textAlign};`
  ];

  if (theme.backgroundType === "solid") {
    declarations.push(`background-color: ${theme.backgroundColor ?? "#000000"};`);
  } else if (theme.backgroundType === "gradient" && theme.backgroundGradient && theme.backgroundGradient.colors.length >= 2) {
    if (theme.backgroundGradient.type === "radial") {
      declarations.push(`background-image: radial-gradient(circle, ${theme.backgroundGradient.colors.join(", ")});`);
    } else {
      const angle = Number.isFinite(theme.backgroundGradient.angle) ? theme.backgroundGradient.angle : 180;
      declarations.push(`background-image: linear-gradient(${angle}deg, ${theme.backgroundGradient.colors.join(", ")});`);
    }
  } else if (theme.backgroundType === "image" && theme.backgroundImage) {
    declarations.push(`background-image: url("${escapeCssUrl(theme.backgroundImage)}");`);
    declarations.push("background-position: center;");
    declarations.push("background-repeat: no-repeat;");
    declarations.push("background-size: cover;");
  } else {
    declarations.push(`background-color: ${theme.backgroundColor ?? "#000000"};`);
  }

  return declarations.join(" ");
};

export const renderSongSlide: SlideRenderer = async (slide, theme) => {
  const content = readSlideContent(slide);
  const title = readStringField(content, ["songTitle", "title"]);
  const sectionLabel = readStringField(content, ["sectionLabel", "label"]);
  const lyrics = readLyrics(slide, content);
  const escapedLyrics = escapeHtml(lyrics).replaceAll(/\r?\n/g, "<br />");

  return `<article class=\"song-surface\" style=\"${buildThemeCss(theme)}\"><div class=\"song-body\">${title.length > 0 ? `<h1 class=\"song-title\">${escapeHtml(title)}</h1>` : ""}${sectionLabel.length > 0 ? `<p class=\"song-section-label\">${escapeHtml(sectionLabel)}</p>` : ""}<p class=\"song-lyrics\">${escapedLyrics}</p></div></article>`;
};
