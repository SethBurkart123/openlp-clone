import type { Plugin, PluginContext, SlideResolverRequest } from "@worship-presenter/core";
import { renderImageSlide } from "./renderer";

export { renderImageSlide } from "./renderer";

const IMAGES_TYPE_ID = "images";

interface ImageQueryRow {
  id: number;
  filename: string;
  path: string;
  groupId: number | null;
}

interface ImageGroupRow {
  id: number;
  name: string;
}

interface SqliteQueryResult {
  get: (param: number) => unknown;
  all: (param: number) => unknown[];
}

interface SqliteLike {
  query: (sql: string) => SqliteQueryResult;
}

type ParsedContentId =
  | {
      kind: "image";
      id: number;
    }
  | {
      kind: "group";
      id: number;
    };

const parsePositiveInteger = (value: string): number | null => {
  if (!/^[0-9]+$/.test(value)) {
    return null;
  }

  const parsed = Number.parseInt(value, 10);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : null;
};

const parseContentId = (contentId: string): ParsedContentId | null => {
  const trimmed = contentId.trim();

  const plainId = parsePositiveInteger(trimmed);

  if (plainId) {
    return {
      kind: "image",
      id: plainId
    };
  }

  const imageMatch = trimmed.match(/^images:(\d+)$/);

  if (imageMatch?.[1]) {
    const id = parsePositiveInteger(imageMatch[1]);

    if (id) {
      return {
        kind: "image",
        id
      };
    }
  }

  const groupMatch = trimmed.match(/^(?:group|image-group|images-group):(\d+)$/);

  if (groupMatch?.[1]) {
    const id = parsePositiveInteger(groupMatch[1]);

    if (id) {
      return {
        kind: "group",
        id
      };
    }
  }

  return null;
};

const readImageRowsForGroup = (sqlite: SqliteLike, groupId: number): ImageQueryRow[] => {
  const imagesQuery = sqlite.query(
    "SELECT id, filename, path, group_id as groupId FROM images WHERE group_id = ?1 ORDER BY created_at ASC, id ASC"
  );

  return imagesQuery.all(groupId) as ImageQueryRow[];
};

const mapResolvedSlides = (request: SlideResolverRequest, titlePrefix: string, images: ImageQueryRow[]) => {
  return images.map((image, index) => {
    const title = image.filename.trim().length > 0 ? image.filename : `${titlePrefix} ${index + 1}`;
    const imagePath = image.path.trim();

    return {
      id: `${request.serviceId}:${request.serviceItemId}:${image.id}`,
      title,
      text: title,
      content: {
        imageId: String(image.id),
        groupId: image.groupId ? String(image.groupId) : null,
        filename: image.filename,
        path: imagePath,
        imageUrl: imagePath,
        caption: title
      }
    };
  });
};

export const imagesPlugin: Plugin = {
  name: "images",
  version: "0.1.0",
  initialize(context: PluginContext) {
    context.registerSlideType(
      {
        id: IMAGES_TYPE_ID,
        label: "Images",
        description: "Image library and grouped image slides"
      },
      renderImageSlide
    );

    context.registerSlideResolver(IMAGES_TYPE_ID, async (request) => {
      const parsed = parseContentId(request.contentId);

      if (!parsed) {
        return [];
      }

      const db = context.getDB<{
        $client?: SqliteLike;
      }>();
      const sqlite = db.$client;

      if (!sqlite) {
        return [];
      }

      if (parsed.kind === "image") {
        const imageQuery = sqlite.query(
          "SELECT id, filename, path, group_id as groupId FROM images WHERE id = ?1"
        );
        const imageRow = imageQuery.get(parsed.id) as ImageQueryRow | null;

        if (!imageRow) {
          return [];
        }

        return mapResolvedSlides(request, "Image", [imageRow]);
      }

      const groupQuery = sqlite.query("SELECT id, name FROM image_groups WHERE id = ?1");
      const group = groupQuery.get(parsed.id) as ImageGroupRow | null;

      if (!group) {
        return [];
      }

      const rows = readImageRowsForGroup(sqlite, parsed.id);

      if (rows.length === 0) {
        return [];
      }

      return mapResolvedSlides(request, group.name, rows);
    });

    context.registerEditor(IMAGES_TYPE_ID, {
      id: "images-editor",
      label: "Images",
      description: "Upload images and organize image groups"
    });
  },
  destroy() {
    // PluginManager handles cleanup.
  }
};
