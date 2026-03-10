import type { ThemeDetail, ThemeSummary } from "$lib/types";
import { isObjectRecord } from "./guards";

export const parseThemeSummary = (value: unknown): ThemeSummary | null => {
  if (!isObjectRecord(value)) {
    return null;
  }

  const id =
    typeof value.id === "string"
      ? value.id.trim()
      : typeof value.id === "number" && Number.isInteger(value.id) && value.id > 0
        ? String(value.id)
        : "";
  const name = typeof value.name === "string" ? value.name.trim() : "";

  if (id.length === 0 || name.length === 0) {
    return null;
  }

  return {
    id,
    name
  };
};

export const parseThemeDetail = (value: unknown): ThemeDetail | null => {
  if (!isObjectRecord(value)) {
    return null;
  }

  const summary = parseThemeSummary(value);

  if (!summary) {
    return null;
  }

  const backgroundType = value.backgroundType;

  if (backgroundType !== "solid" && backgroundType !== "gradient" && backgroundType !== "image") {
    return null;
  }

  const fontFamily = typeof value.fontFamily === "string" ? value.fontFamily.trim() : "";
  const fontColor = typeof value.fontColor === "string" ? value.fontColor.trim() : "";
  const textAlign = value.textAlign;
  const fontSize = typeof value.fontSize === "number" && Number.isFinite(value.fontSize) ? value.fontSize : null;

  if (
    fontFamily.length === 0 ||
    fontColor.length === 0 ||
    fontSize === null ||
    (textAlign !== "left" && textAlign !== "center" && textAlign !== "right")
  ) {
    return null;
  }

  const detail: ThemeDetail = {
    ...summary,
    backgroundType,
    fontFamily,
    fontSize,
    fontColor,
    textAlign,
    isDefault: value.isDefault === true
  };

  if (backgroundType === "solid") {
    if (typeof value.backgroundColor !== "string" || value.backgroundColor.trim().length === 0) {
      return null;
    }

    detail.backgroundColor = value.backgroundColor;
    return detail;
  }

  if (backgroundType === "gradient") {
    if (!isObjectRecord(value.backgroundGradient)) {
      return null;
    }

    const gradientType = value.backgroundGradient.type;
    const colors = value.backgroundGradient.colors;
    const angleRaw = value.backgroundGradient.angle;

    if ((gradientType !== "linear" && gradientType !== "radial") || !Array.isArray(colors)) {
      return null;
    }

    const normalizedColors = colors
      .map((color) => (typeof color === "string" ? color.trim() : ""))
      .filter((color) => color.length > 0);

    if (normalizedColors.length < 2 || normalizedColors.length !== colors.length) {
      return null;
    }

    detail.backgroundGradient = {
      type: gradientType,
      colors: normalizedColors,
      angle: typeof angleRaw === "number" && Number.isFinite(angleRaw) ? angleRaw : undefined
    };

    return detail;
  }

  if (typeof value.backgroundImage !== "string" || value.backgroundImage.trim().length === 0) {
    return null;
  }

  detail.backgroundImage = value.backgroundImage.trim();
  return detail;
};
