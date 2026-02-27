import type { Plugin, PluginContext, SlideResolverRequest } from "@worship-presenter/core";
import { renderMediaSlide } from "./renderer";

export { renderMediaSlide } from "./renderer";

const MEDIA_TYPE_ID = "media";

type MediaType = "video" | "audio";

interface MediaFileRow {
  id: number;
  filename: string;
  path: string;
  mimeType: string;
  duration: number | null;
}

interface SqliteQueryResult {
  get: (param: number) => unknown;
}

interface SqliteLike {
  query: (sql: string) => SqliteQueryResult;
}

const parsePositiveInteger = (value: string): number | null => {
  if (!/^[0-9]+$/.test(value)) {
    return null;
  }

  const parsed = Number.parseInt(value, 10);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : null;
};

const parseContentId = (contentId: string): number | null => {
  const trimmed = contentId.trim();

  const plainId = parsePositiveInteger(trimmed);

  if (plainId) {
    return plainId;
  }

  const prefixed = trimmed.match(/^media:(\d+)$/);

  if (!prefixed?.[1]) {
    return null;
  }

  return parsePositiveInteger(prefixed[1]);
};

const inferMediaType = (mimeType: string): MediaType | null => {
  const normalized = mimeType.trim().toLowerCase();

  if (normalized.startsWith("video/")) {
    return "video";
  }

  if (normalized.startsWith("audio/")) {
    return "audio";
  }

  return null;
};

const createFallbackTitle = (request: SlideResolverRequest): string => {
  const value = request.contentId.trim();
  return value.length > 0 ? `Media • ${value}` : "Media";
};

export const mediaPlugin: Plugin = {
  name: "media",
  version: "0.1.0",
  initialize(context: PluginContext) {
    context.registerSlideType(
      {
        id: MEDIA_TYPE_ID,
        label: "Media",
        description: "Video and audio playback slides"
      },
      renderMediaSlide
    );

    context.registerSlideResolver(MEDIA_TYPE_ID, async (request) => {
      const mediaId = parseContentId(request.contentId);

      if (!mediaId) {
        return [];
      }

      const db = context.getDB<{
        $client?: SqliteLike;
      }>();
      const sqlite = db.$client;

      if (!sqlite) {
        return [];
      }

      const mediaQuery = sqlite.query(
        "SELECT id, filename, path, mime_type as mimeType, duration FROM media_files WHERE id = ?1"
      );
      const mediaRow = mediaQuery.get(mediaId) as MediaFileRow | null;

      if (!mediaRow) {
        return [];
      }

      const mediaType = inferMediaType(mediaRow.mimeType);

      if (!mediaType) {
        return [];
      }

      const title = mediaRow.filename.trim().length > 0 ? mediaRow.filename : createFallbackTitle(request);

      return [
        {
          id: `${request.serviceId}:${request.serviceItemId}:${mediaRow.id}`,
          title,
          text: title,
          content: {
            mediaId: String(mediaRow.id),
            filename: mediaRow.filename,
            title,
            path: mediaRow.path,
            mediaUrl: mediaRow.path,
            mimeType: mediaRow.mimeType,
            mediaType,
            duration: mediaRow.duration
          }
        }
      ];
    });

    context.registerEditor(MEDIA_TYPE_ID, {
      id: "media-editor",
      label: "Media",
      description: "Upload video and audio files"
    });
  },
  destroy() {
    // PluginManager handles cleanup.
  }
};
