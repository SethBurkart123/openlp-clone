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

const readImageUrl = (slide: Slide, content: Record<string, unknown>): string => {
  for (const key of ["imageUrl", "path", "url", "src"]) {
    const value = content[key];

    if (typeof value === "string" && value.trim().length > 0) {
      return value.trim();
    }
  }

  if (typeof slide.content === "string" && slide.content.trim().length > 0) {
    return slide.content.trim();
  }

  return "";
};

const readCaption = (slide: Slide, content: Record<string, unknown>): string => {
  for (const key of ["caption", "title", "filename", "name"]) {
    const value = content[key];

    if (typeof value === "string" && value.trim().length > 0) {
      return value.trim();
    }
  }

  if (typeof slide.title === "string" && slide.title.trim().length > 0) {
    return slide.title.trim();
  }

  return "Image";
};

const buildBackdropCss = (theme: ThemeDefinition): string => {
  if (theme.backgroundType === "gradient" && theme.backgroundGradient && theme.backgroundGradient.colors.length >= 2) {
    if (theme.backgroundGradient.type === "radial") {
      return `background-image: radial-gradient(circle, ${theme.backgroundGradient.colors.join(", ")});`;
    }

    const angle = Number.isFinite(theme.backgroundGradient.angle) ? theme.backgroundGradient.angle : 180;
    return `background-image: linear-gradient(${angle}deg, ${theme.backgroundGradient.colors.join(", ")});`;
  }

  if (theme.backgroundType === "image" && theme.backgroundImage) {
    return `background-image: url("${escapeCssUrl(theme.backgroundImage)}"); background-position: center; background-repeat: no-repeat; background-size: cover;`;
  }

  return `background-color: ${theme.backgroundColor ?? "#000000"};`;
};

export const renderImageSlide: SlideRenderer = async (slide, theme) => {
  const content = readSlideContent(slide);
  const imageUrl = readImageUrl(slide, content);

  if (imageUrl.length === 0) {
    return `<article class=\"image-surface\" style=\"width:100%;height:100%;display:grid;place-items:center;${buildBackdropCss(theme)}\"><p class=\"image-error\" style=\"margin:0;color:${theme.fontColor};font-family:${theme.fontFamily};font-size:${Math.max(20, Math.floor(theme.fontSize * 0.55))}px;\">Image unavailable</p></article>`;
  }

  const caption = readCaption(slide, content);
  const escapedImageUrl = escapeCssUrl(imageUrl);

  return `<article class=\"image-surface\" style=\"position:relative;width:100%;height:100%;overflow:hidden;${buildBackdropCss(theme)}\"><img class=\"image-content\" src=\"${escapedImageUrl}\" alt=\"${escapeHtml(caption)}\" style=\"display:block;width:100%;height:100%;object-fit:cover;\" loading=\"eager\" decoding=\"async\" /></article>`;
};
