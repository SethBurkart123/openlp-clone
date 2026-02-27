import type { Plugin, PluginContext, SlideResolverRequest } from "@worship-presenter/core";
import { renderSongSlide } from "./renderer";

export { renderSongSlide } from "./renderer";

export const SONG_SECTION_TYPES = [
  "verse",
  "chorus",
  "bridge",
  "pre-chorus",
  "tag",
  "intro",
  "outro"
] as const;

export type SongSectionType = (typeof SONG_SECTION_TYPES)[number];

interface SongQueryRow {
  id: number;
  title: string;
}

interface SongSectionQueryRow {
  id: number;
  label: string;
  lyrics: string;
  type: SongSectionType;
  order: number;
}

const SONGS_TYPE_ID = "songs";

const parseSongId = (contentId: string): number | null => {
  const trimmed = contentId.trim();

  if (/^[0-9]+$/.test(trimmed)) {
    const parsed = Number.parseInt(trimmed, 10);
    return Number.isInteger(parsed) && parsed > 0 ? parsed : null;
  }

  const prefixed = trimmed.match(/^songs:(\d+)$/);

  if (!prefixed?.[1]) {
    return null;
  }

  const parsed = Number.parseInt(prefixed[1], 10);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : null;
};

const normalizeSectionLabel = (sectionType: SongSectionType, label: string, index: number): string => {
  const trimmed = label.trim();

  if (trimmed.length > 0) {
    return trimmed;
  }

  const fallbackPrefix = sectionType
    .split("-")
    .map((segment) => segment[0]?.toUpperCase() + segment.slice(1))
    .join(" ");

  return `${fallbackPrefix} ${index + 1}`;
};

const normalizeLyrics = (lyrics: string): string => {
  const trimmed = lyrics.trim();
  return trimmed.length > 0 ? trimmed : "(No lyrics)";
};

const createFallbackSongSlide = (request: SlideResolverRequest) => {
  return {
    id: `${request.serviceId}:${request.serviceItemId}:0`,
    title: "Song",
    text: "Song",
    content: {
      songTitle: "Song",
      sectionLabel: "Section",
      lyrics: "Song",
      sectionType: "verse"
    }
  };
};

export const songsPlugin: Plugin = {
  name: "songs",
  version: "0.1.0",
  initialize(context: PluginContext) {
    context.registerSlideType(
      {
        id: SONGS_TYPE_ID,
        label: "Songs",
        description: "Song lyrics with verse/chorus sections"
      },
      renderSongSlide
    );

    context.registerSlideResolver(SONGS_TYPE_ID, async (request) => {
      const songId = parseSongId(request.contentId);

      if (!songId) {
        return [];
      }

      const db = context.getDB<{ $client?: { query?: (sql: string) => { get: (param: number) => unknown; all: (param: number) => unknown[] } } }>();
      const sqlite = db.$client;

      if (!sqlite || typeof sqlite.query !== "function") {
        return [];
      }

      const songQuery = sqlite.query("SELECT id, title FROM songs WHERE id = ?1");
      const songRow = songQuery.get(songId) as SongQueryRow | null;

      if (!songRow || typeof songRow.title !== "string") {
        return [];
      }

      const sectionsQuery = sqlite.query(
        "SELECT id, label, lyrics, type, `order` FROM song_sections WHERE song_id = ?1 ORDER BY `order` ASC, id ASC"
      );
      const sectionRows = sectionsQuery.all(songId) as SongSectionQueryRow[];

      if (sectionRows.length === 0) {
        return [createFallbackSongSlide(request)];
      }

      return sectionRows.map((section, index) => {
        const sectionType = SONG_SECTION_TYPES.includes(section.type) ? section.type : "verse";
        const label = normalizeSectionLabel(sectionType, String(section.label ?? ""), index);
        const lyrics = normalizeLyrics(String(section.lyrics ?? ""));
        const slideId = `${request.serviceId}:${request.serviceItemId}:${section.id}`;

        return {
          id: slideId,
          title: songRow.title,
          text: lyrics,
          content: {
            songId: String(songRow.id),
            songTitle: songRow.title,
            sectionId: String(section.id),
            sectionLabel: label,
            sectionType,
            lyrics
          }
        };
      });
    });

    context.registerEditor(SONGS_TYPE_ID, {
      id: "songs-editor",
      label: "Songs",
      description: "Create and arrange song sections"
    });
  },
  destroy() {
    // PluginManager handles cleanup.
  }
};
