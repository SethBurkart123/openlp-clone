import { describe, expect, test } from "bun:test";
import type { PluginContext, ResolvedSlide, SlideResolver } from "@worship-presenter/core";
import { imagesPlugin } from "./index";

interface QueryResult {
  get: (param: number) => unknown;
  all: (param: number) => unknown[];
}

const createContext = () => {
  const registeredResolvers = new Map<string, SlideResolver>();

  const imageRows = [
    {
      id: 1,
      filename: "single.jpg",
      path: "/media/images/single.jpg",
      groupId: null
    },
    {
      id: 2,
      filename: "group-a.jpg",
      path: "/media/images/group-a.jpg",
      groupId: 10
    },
    {
      id: 3,
      filename: "group-b.jpg",
      path: "/media/images/group-b.jpg",
      groupId: 10
    }
  ];

  const groupRows = [
    {
      id: 10,
      name: "Backgrounds"
    }
  ];

  const query = (sql: string): QueryResult => {
    if (sql.includes("FROM images WHERE id = ?1")) {
      return {
        get: (id) => imageRows.find((row) => row.id === id) ?? null,
        all: () => []
      };
    }

    if (sql.includes("FROM images WHERE group_id = ?1")) {
      return {
        get: () => null,
        all: (groupId) => imageRows.filter((row) => row.groupId === groupId)
      };
    }

    if (sql.includes("FROM image_groups WHERE id = ?1")) {
      return {
        get: (id) => groupRows.find((row) => row.id === id) ?? null,
        all: () => []
      };
    }

    return {
      get: () => null,
      all: () => []
    };
  };

  const context: PluginContext = {
    registerSlideType() {
      // no-op in this test
    },
    registerSlideResolver(typeId, resolver) {
      registeredResolvers.set(typeId, resolver);
    },
    registerEditor() {
      // no-op in this test
    },
    registerViewTemplate() {
      // no-op in this test
    },
    getDB<T = unknown>() {
      return {
        $client: {
          query
        }
      } as T;
    },
    getThemeEngine() {
      return {
        resolveTheme: async () => {
          throw new Error("not used in test");
        }
      };
    }
  };

  return {
    context,
    getResolver: () => registeredResolvers.get("images")
  };
};

describe("images plugin", () => {
  test("resolves a single image content id to one slide", async () => {
    const fixture = createContext();
    imagesPlugin.initialize(fixture.context);

    const resolver = fixture.getResolver();
    expect(resolver).toBeDefined();

    const resolved = (await resolver?.({
      serviceId: "1",
      serviceItemId: "10",
      pluginType: "images",
      contentId: "1"
    })) as ResolvedSlide[];

    expect(resolved).toHaveLength(1);
    expect(resolved[0]).toMatchObject({
      title: "single.jpg",
      content: {
        imageId: "1",
        path: "/media/images/single.jpg",
        imageUrl: "/media/images/single.jpg"
      }
    });
  });

  test("resolves a group content id to multi-slide image set", async () => {
    const fixture = createContext();
    imagesPlugin.initialize(fixture.context);

    const resolver = fixture.getResolver();
    expect(resolver).toBeDefined();

    const resolved = (await resolver?.({
      serviceId: "1",
      serviceItemId: "11",
      pluginType: "images",
      contentId: "group:10"
    })) as ResolvedSlide[];

    expect(resolved).toHaveLength(2);
    expect(resolved[0]).toMatchObject({
      title: "group-a.jpg",
      content: {
        groupId: "10"
      }
    });
    expect(resolved[1]).toMatchObject({
      title: "group-b.jpg"
    });
  });
});
