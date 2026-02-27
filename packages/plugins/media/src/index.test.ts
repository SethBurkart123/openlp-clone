import { describe, expect, test } from "bun:test";
import type { PluginContext, SlideResolver } from "@worship-presenter/core";
import { mediaPlugin } from "./index";

interface TestMediaRow {
  id: number;
  filename: string;
  path: string;
  mimeType: string;
  duration: number | null;
}

class MockQuery {
  private readonly rows: TestMediaRow[];

  public constructor(rows: TestMediaRow[]) {
    this.rows = rows;
  }

  public get(id: number): unknown {
    return this.rows.find((row) => row.id === id) ?? null;
  }
}

class MockSqlite {
  private readonly rows: TestMediaRow[];

  public constructor(rows: TestMediaRow[]) {
    this.rows = rows;
  }

  public query(_sql: string): { get: (param: number) => unknown } {
    return new MockQuery(this.rows);
  }
}

describe("media plugin", () => {
  test("registers media slide type, resolver, and editor", async () => {
    const captured: {
      slideTypeId?: string;
      resolver?: Parameters<PluginContext["registerSlideResolver"]>[1];
      editorTypeId?: string;
    } = {};

    await mediaPlugin.initialize({
      registerSlideType(type) {
        captured.slideTypeId = type.id;
      },
      registerSlideResolver(typeId, resolver) {
        captured.resolver = resolver;
        captured.editorTypeId = typeId;
      },
      registerEditor(typeId) {
        captured.editorTypeId = typeId;
      },
      registerViewTemplate() {
        // no-op
      },
      getDB<T = unknown>() {
        return {
          $client: new MockSqlite([
            {
              id: 7,
              filename: "Clip.mp4",
              path: "/media/media/clip.mp4",
              mimeType: "video/mp4",
              duration: 90
            }
          ])
        } as T;
      },
      getThemeEngine() {
        return {
          resolveTheme: async () => {
            throw new Error("not needed");
          }
        };
      }
    });

    expect(captured.slideTypeId).toBe("media");
    expect(captured.editorTypeId).toBe("media");
    expect(typeof captured.resolver).toBe("function");

    const resolver = captured.resolver as SlideResolver;

    const slides = await resolver({
      serviceId: "svc-1",
      serviceItemId: "item-1",
      pluginType: "media",
      contentId: "7"
    });

    expect(slides).toHaveLength(1);
    expect(slides?.[0]).toMatchObject({
      title: "Clip.mp4",
      content: {
        mediaId: "7",
        mediaType: "video",
        path: "/media/media/clip.mp4"
      }
    });
  });

  test("returns empty slides when id is invalid or media type unsupported", async () => {
    let resolver: Parameters<PluginContext["registerSlideResolver"]>[1] | null = null;

    await mediaPlugin.initialize({
      registerSlideType() {
        // no-op
      },
      registerSlideResolver(_typeId, nextResolver) {
        resolver = nextResolver;
      },
      registerEditor() {
        // no-op
      },
      registerViewTemplate() {
        // no-op
      },
      getDB<T = unknown>() {
        return {
          $client: new MockSqlite([
            {
              id: 9,
              filename: "Doc.pdf",
              path: "/media/media/doc.pdf",
              mimeType: "application/pdf",
              duration: null
            }
          ])
        } as T;
      },
      getThemeEngine() {
        return {
          resolveTheme: async () => {
            throw new Error("not needed");
          }
        };
      }
    });

    if (!resolver) {
      throw new Error("Expected resolver registration");
    }

    const resolveSlides: SlideResolver = resolver;

    const invalidIdResult = await resolveSlides({
      serviceId: "svc",
      serviceItemId: "item",
      pluginType: "media",
      contentId: "abc"
    });

    expect(invalidIdResult).toEqual([]);

    const unsupportedTypeResult = await resolveSlides({
      serviceId: "svc",
      serviceItemId: "item",
      pluginType: "media",
      contentId: "9"
    });

    expect(unsupportedTypeResult).toEqual([]);
  });
});
