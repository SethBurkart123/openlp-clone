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

const readSlideText = (slide: Slide): string => {
  const content = slide.content;

  if (typeof content === "string") {
    return content.trim();
  }

  if (typeof content === "object" && content !== null) {
    const candidate = content as Record<string, unknown>;

    for (const key of ["text", "lyrics", "body", "title"]) {
      const value = candidate[key];

      if (typeof value === "string" && value.trim().length > 0) {
        return value.trim();
      }
    }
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
    "padding: clamp(2rem, 5vw, 6rem);",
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

export const renderCustomSlide: SlideRenderer = async (slide, theme) => {
  const text = readSlideText(slide);
  const lines = escapeHtml(text).replaceAll(/\r?\n/g, "<br />");

  return `<div class=\"slide-surface\" style=\"${buildThemeCss(theme)}\"><p class=\"slide-text\">${lines}</p></div>`;
};
