import { Hono } from "hono";
import type { BackgroundGradient, BackgroundType, TextAlign } from "@worship-presenter/core";
import type { ThemeMutationInput, ThemeStore } from "./store";

const isObjectRecord = (value: unknown): value is Record<string, unknown> => {
  return typeof value === "object" && value !== null;
};

const parseString = (value: unknown): string | null => {
  if (typeof value !== "string") {
    return null;
  }

  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
};

const parseBoolean = (value: unknown): boolean | null => {
  return typeof value === "boolean" ? value : null;
};

const parseNumber = (value: unknown): number | null => {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    return null;
  }

  return value;
};

const parseBackgroundType = (value: unknown): BackgroundType | null => {
  return value === "solid" || value === "gradient" || value === "image" ? value : null;
};

const parseTextAlign = (value: unknown): TextAlign | null => {
  return value === "left" || value === "center" || value === "right" ? value : null;
};

const parseGradient = (value: unknown): BackgroundGradient | null => {
  if (!isObjectRecord(value)) {
    return null;
  }

  const type = value.type;
  if (type !== "linear" && type !== "radial") {
    return null;
  }

  const colors = value.colors;
  if (!Array.isArray(colors)) {
    return null;
  }

  const normalizedColors = colors
    .map((color) => parseString(color))
    .filter((color): color is string => color !== null);

  if (normalizedColors.length < 2 || normalizedColors.length !== colors.length) {
    return null;
  }

  const angleValue = value.angle;
  const angle = angleValue === undefined ? undefined : parseNumber(angleValue);

  if (angleValue !== undefined && angle === null) {
    return null;
  }

  const gradient: BackgroundGradient = {
    type,
    colors: normalizedColors
  };

  if (angle !== undefined && angle !== null) {
    gradient.angle = angle;
  }

  return gradient;
};

const parseThemeInput = (value: unknown): ThemeMutationInput | null => {
  if (!isObjectRecord(value)) {
    return null;
  }

  const name = parseString(value.name);
  const backgroundType = parseBackgroundType(value.backgroundType);
  const fontFamily = parseString(value.fontFamily);
  const fontSize = parseNumber(value.fontSize);
  const fontColor = parseString(value.fontColor);
  const textAlign = parseTextAlign(value.textAlign);
  const isDefault = parseBoolean(value.isDefault);

  if (!name || !backgroundType || !fontFamily || fontSize === null || !fontColor || !textAlign || isDefault === null) {
    return null;
  }

  if (backgroundType === "solid") {
    const backgroundColor = parseString(value.backgroundColor);

    if (!backgroundColor) {
      return null;
    }

    return {
      name,
      backgroundType,
      backgroundColor,
      fontFamily,
      fontSize,
      fontColor,
      textAlign,
      isDefault
    };
  }

  if (backgroundType === "gradient") {
    const backgroundGradient = parseGradient(value.backgroundGradient);

    if (!backgroundGradient) {
      return null;
    }

    return {
      name,
      backgroundType,
      backgroundGradient,
      fontFamily,
      fontSize,
      fontColor,
      textAlign,
      isDefault
    };
  }

  const backgroundImage = parseString(value.backgroundImage);

  if (!backgroundImage) {
    return null;
  }

  return {
    name,
    backgroundType,
    backgroundImage,
    fontFamily,
    fontSize,
    fontColor,
    textAlign,
    isDefault
  };
};

const parseThemeIdParam = (value: string): string | null => {
  if (!/^[0-9]+$/.test(value)) {
    return null;
  }

  const parsed = Number(value);

  if (!Number.isSafeInteger(parsed) || parsed <= 0) {
    return null;
  }

  return String(parsed);
};

export const createThemeRoutes = (themeStore: ThemeStore): Hono => {
  const app = new Hono();

  app.get("/", async (c) => {
    const themes = await themeStore.listThemes();
    return c.json({ themes });
  });

  app.get("/:id", async (c) => {
    const id = parseThemeIdParam(c.req.param("id"));

    if (!id) {
      return c.json({ error: "Invalid theme id" }, 400);
    }

    const theme = await themeStore.getThemeById(id);

    if (!theme) {
      return c.json({ error: "Theme not found" }, 404);
    }

    return c.json(theme);
  });

  app.post("/", async (c) => {
    const payload = await c.req.json();
    const parsed = parseThemeInput(payload);

    if (!parsed) {
      return c.json({ error: "Invalid theme payload" }, 400);
    }

    const created = await themeStore.createTheme(parsed);
    return c.json(created, 201);
  });

  app.put("/:id", async (c) => {
    const id = parseThemeIdParam(c.req.param("id"));

    if (!id) {
      return c.json({ error: "Invalid theme id" }, 400);
    }

    const payload = await c.req.json();
    const parsed = parseThemeInput(payload);

    if (!parsed) {
      return c.json({ error: "Invalid theme payload" }, 400);
    }

    const updated = await themeStore.updateTheme(id, parsed);

    if (!updated) {
      return c.json({ error: "Theme not found" }, 404);
    }

    return c.json(updated);
  });

  app.delete("/:id", async (c) => {
    const id = parseThemeIdParam(c.req.param("id"));

    if (!id) {
      return c.json({ error: "Invalid theme id" }, 400);
    }

    const removed = await themeStore.deleteTheme(id);

    if (!removed) {
      return c.json({ error: "Theme not found" }, 404);
    }

    return c.json({ ok: true, removedThemeId: id });
  });

  return app;
};
