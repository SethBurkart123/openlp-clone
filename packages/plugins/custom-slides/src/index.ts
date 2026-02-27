import type { Plugin, PluginContext, SlideResolverRequest } from "@worship-presenter/core";
import { renderCustomSlide } from "./renderer";

export { renderCustomSlide } from "./renderer";

const CUSTOM_SLIDES_TYPE_ID = "custom-slides";

const parseSetId = (contentId: string): number | null => {
  const trimmed = contentId.trim();

  if (/^[0-9]+$/.test(trimmed)) {
    const parsed = Number.parseInt(trimmed, 10);
    return Number.isInteger(parsed) && parsed > 0 ? parsed : null;
  }

  const prefixed = trimmed.match(/^custom-slides:(\d+)$/);

  if (!prefixed?.[1]) {
    return null;
  }

  const parsed = Number.parseInt(prefixed[1], 10);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : null;
};

const createFallbackResolvedSlide = (
  request: SlideResolverRequest,
  title: string
): { id: string; title: string; text: string; content: { title: string; text: string } } => {
  return {
    id: `${request.serviceId}:${request.serviceItemId}:0`,
    title,
    text: title,
    content: {
      title,
      text: title
    }
  };
};

export const customSlidesPlugin: Plugin = {
  name: "custom-slides",
  version: "0.1.0",
  initialize(context: PluginContext) {
    context.registerSlideType(
      {
        id: CUSTOM_SLIDES_TYPE_ID,
        label: "Custom Slides",
        description: "Multi-slide custom text sets"
      },
      renderCustomSlide
    );

    context.registerSlideResolver(CUSTOM_SLIDES_TYPE_ID, async (request) => {
      const setId = parseSetId(request.contentId);

      if (!setId) {
        return [];
      }

      const db = context.getDB<{ $client?: { query?: (sql: string) => { get: (param: number) => unknown; all: (param: number) => unknown[] } } }>();
      const sqlite = db.$client;

      if (!sqlite || typeof sqlite.query !== "function") {
        return [];
      }

      const slideSetQuery = sqlite.query("SELECT title FROM custom_slide_sets WHERE id = ?1");
      const slideSet = slideSetQuery.get(setId) as { title?: unknown } | null;

      if (!slideSet || typeof slideSet.title !== "string") {
        return [];
      }

      const title = slideSet.title.trim().length > 0 ? slideSet.title.trim() : "Custom Slides";

      const slidesQuery = sqlite.query(
        "SELECT id, text, `order` FROM custom_slides WHERE set_id = ?1 ORDER BY `order` ASC, id ASC"
      );
      const rows = slidesQuery.all(setId) as Array<{ id?: unknown; text?: unknown }>;

      if (rows.length === 0) {
        return [createFallbackResolvedSlide(request, title)];
      }

      return rows.map((row, index) => {
        const text = typeof row.text === "string" && row.text.trim().length > 0 ? row.text.trim() : title;
        const id = typeof row.id === "number" || typeof row.id === "string" ? String(row.id) : `${request.serviceItemId}:${index}`;

        return {
          id,
          title,
          text,
          content: {
            title,
            text
          }
        };
      });
    });

    context.registerEditor(CUSTOM_SLIDES_TYPE_ID, {
      id: "custom-slides-editor",
      label: "Custom Slides",
      description: "Create and manage custom text slide sets"
    });
  },
  destroy() {
    // PluginManager handles resource cleanup for registered slide type and editor.
  }
};
