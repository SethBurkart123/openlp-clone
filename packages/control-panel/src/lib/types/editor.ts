export type SongSectionType = "verse" | "chorus" | "bridge" | "pre-chorus" | "tag" | "intro" | "outro";

export interface EditorSlide {
  id: string;
  text: string;
}

export interface EditableSongSection {
  id: string;
  type: SongSectionType;
  label: string;
  lyrics: string;
}
