import { Hono } from "hono";
import type {
  CreateCustomSlideSetInput,
  CustomSlidesStore,
  UpdateCustomSlideSetInput
} from "./custom-slides-store";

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

const parseSlideInput = (value: unknown): { text: string } | null => {
  if (!isObjectRecord(value)) {
    return null;
  }

  const text = parseString(value.text);

  if (!text) {
    return null;
  }

  return { text };
};

const parseSlidesInput = (value: unknown): Array<{ text: string }> | null => {
  if (!Array.isArray(value) || value.length === 0) {
    return null;
  }

  const parsed = value.map((slide) => parseSlideInput(slide));

  if (parsed.some((slide) => slide === null)) {
    return null;
  }

  return parsed as Array<{ text: string }>;
};

const parseCreateInput = (value: unknown): CreateCustomSlideSetInput | null => {
  if (!isObjectRecord(value)) {
    return null;
  }

  const title = parseString(value.title);
  const slides = parseSlidesInput(value.slides);

  if (!title || !slides) {
    return null;
  }

  return {
    title,
    slides
  };
};

const parseUpdateInput = (value: unknown): UpdateCustomSlideSetInput | null => {
  if (!isObjectRecord(value)) {
    return null;
  }

  const title = parseString(value.title);
  const slides = parseSlidesInput(value.slides);

  if (!title || !slides) {
    return null;
  }

  return {
    title,
    slides
  };
};

const parseSetId = (value: string): string | null => {
  const parsed = Number.parseInt(value, 10);

  if (!Number.isInteger(parsed) || parsed <= 0) {
    return null;
  }

  return String(parsed);
};

export interface CreateCustomSlidesRoutesOptions {
  customSlidesStore: CustomSlidesStore;
}

export const createCustomSlidesRoutes = (options: CreateCustomSlidesRoutesOptions): Hono => {
  const app = new Hono();

  app.get("/", async (c) => {
    const slideSets = await options.customSlidesStore.listSlideSets();
    return c.json({ slideSets });
  });

  app.get("/:id", async (c) => {
    const setId = parseSetId(c.req.param("id"));

    if (!setId) {
      return c.json({ error: "Invalid custom slide set id" }, 400);
    }

    const slideSet = await options.customSlidesStore.getSlideSetById(setId);

    if (!slideSet) {
      return c.json({ error: "Custom slide set not found" }, 404);
    }

    return c.json(slideSet);
  });

  app.post("/", async (c) => {
    const payload = await c.req.json();
    const input = parseCreateInput(payload);

    if (!input) {
      return c.json({ error: "Invalid custom slide payload" }, 400);
    }

    const created = await options.customSlidesStore.createSlideSet(input);
    return c.json(created, 201);
  });

  app.put("/:id", async (c) => {
    const setId = parseSetId(c.req.param("id"));

    if (!setId) {
      return c.json({ error: "Invalid custom slide set id" }, 400);
    }

    const payload = await c.req.json();
    const input = parseUpdateInput(payload);

    if (!input) {
      return c.json({ error: "Invalid custom slide payload" }, 400);
    }

    const updated = await options.customSlidesStore.updateSlideSet(setId, input);

    if (!updated) {
      return c.json({ error: "Custom slide set not found" }, 404);
    }

    return c.json(updated);
  });

  app.delete("/:id", async (c) => {
    const setId = parseSetId(c.req.param("id"));

    if (!setId) {
      return c.json({ error: "Invalid custom slide set id" }, 400);
    }

    const deleted = await options.customSlidesStore.deleteSlideSet(setId);

    if (deleted === null) {
      return c.json({ error: "Invalid custom slide set id" }, 400);
    }

    if (!deleted) {
      return c.json({ error: "Custom slide set not found" }, 404);
    }

    return c.json({ ok: true, removedSlideSetId: setId });
  });

  return app;
};
