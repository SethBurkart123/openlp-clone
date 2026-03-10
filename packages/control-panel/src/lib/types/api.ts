import type { SongSectionType } from "./editor";

export interface CustomSlideApiRecord {
  id: string;
  text: string;
  order: number;
}

export interface CustomSlideSetSummary {
  id: string;
  title: string;
  slideCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface CustomSlideSetPayload {
  id: string;
  title: string;
  slides: CustomSlideApiRecord[];
}

export interface ImageApiRecord {
  id: string;
  filename: string;
  path: string;
  groupId: string | null;
  groupName: string | null;
  createdAt: string;
}

export interface ImageGroupApiRecord {
  id: string;
  name: string;
  createdAt: string;
}

export interface SongApiSection {
  id?: string;
  type: SongSectionType;
  label: string;
  lyrics: string;
  order: number;
}

export interface SongApiSummary {
  id: string;
  title: string;
  author: string | null;
  key: string | null;
  copyright: string | null;
  createdAt: string;
  updatedAt: string;
  sectionCount: number;
}

export interface SongApiRecord extends SongApiSummary {
  sections: SongApiSection[];
}

export interface MediaApiRecord {
  id: string;
  filename: string;
  path: string;
  mimeType: string;
  mediaType: "video" | "audio";
  duration: number | null;
  createdAt: string;
}
