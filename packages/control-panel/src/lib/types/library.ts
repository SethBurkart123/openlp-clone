export interface LibraryItemSummary {
  id: string;
  title: string;
  pluginType: string;
  slideCount?: number;
  createdAt?: string;
  updatedAt?: string;
  thumbnailUrl?: string;
  groupId?: string | null;
  groupName?: string | null;
  kind?: "image" | "group" | "video" | "audio";
  mimeType?: string;
  mediaType?: "video" | "audio";
  mediaTypeLabel?: string;
  durationSeconds?: number | null;
}

export interface ImageGroupSummary {
  id: string;
  name: string;
  createdAt: string;
  imageCount: number;
}

export interface LoadCustomSlidesLibraryOptions {
  surfaceErrors?: boolean;
  preserveExisting?: boolean;
  failureMessagePrefix?: string;
}

export interface LoadCustomSlidesLibraryResult {
  ok: boolean;
  items: LibraryItemSummary[];
}

export interface LoadSongsLibraryOptions {
  query?: string;
  surfaceErrors?: boolean;
  preserveExisting?: boolean;
  failureMessagePrefix?: string;
}

export interface LoadSongsLibraryResult {
  ok: boolean;
  items: LibraryItemSummary[];
}

export interface LoadMediaLibraryOptions {
  surfaceErrors?: boolean;
  preserveExisting?: boolean;
  failureMessagePrefix?: string;
}

export interface LoadMediaLibraryResult {
  ok: boolean;
  items: LibraryItemSummary[];
}

export interface LoadImagesLibraryOptions {
  surfaceErrors?: boolean;
  preserveExisting?: boolean;
  failureMessagePrefix?: string;
}

export interface LoadImagesLibraryResult {
  ok: boolean;
  items: LibraryItemSummary[];
  groups: ImageGroupSummary[];
}
