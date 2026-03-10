import type {
  CustomSlideSetSummary,
  EditableSongSection,
  EditorSlide,
  ImageApiRecord,
  ImageGroupApiRecord,
  ImageGroupSummary,
  LibraryItemSummary,
  PluginSummary,
  SongApiSummary,
  SongSectionType,
  MediaApiRecord
} from "$lib/types";
import {
  customSlidesPluginId,
  defaultLibraryTitlesByPlugin,
  imagesPluginId,
  mediaPluginId,
  songsPluginId
} from "./constants";
import { generateUUID } from "./ids";

export const createEditorSlide = (text = ""): EditorSlide => {
  return {
    id: generateUUID(),
    text
  };
};

export const formatSectionTypeLabel = (sectionType: SongSectionType): string => {
  return sectionType
    .split("-")
    .map((segment) => segment[0]?.toUpperCase() + segment.slice(1))
    .join(" ");
};

export const defaultLabelForSongSection = (sectionType: SongSectionType, index: number): string => {
  return `${formatSectionTypeLabel(sectionType)} ${index + 1}`;
};

export const createSongEditorSection = (
  sectionType: SongSectionType = "verse",
  options: {
    nextIndex?: number;
    overrides?: Partial<EditableSongSection>;
  } = {}
): EditableSongSection => {
  const { nextIndex = 0, overrides = {} } = options;

  return {
    id: overrides.id ?? generateUUID(),
    type: sectionType,
    label: overrides.label ?? defaultLabelForSongSection(sectionType, nextIndex),
    lyrics: overrides.lyrics ?? ""
  };
};

export const toImageGroupSummary = (
  group: ImageGroupApiRecord,
  imageCountByGroupId: Map<string, number>
): ImageGroupSummary => {
  return {
    id: group.id,
    name: group.name,
    createdAt: group.createdAt,
    imageCount: imageCountByGroupId.get(group.id) ?? 0
  };
};

export const toImageGroupLibraryItem = (group: ImageGroupSummary): LibraryItemSummary => {
  return {
    id: `group:${group.id}`,
    title: group.name,
    pluginType: imagesPluginId,
    slideCount: group.imageCount,
    createdAt: group.createdAt,
    updatedAt: group.createdAt,
    kind: "group",
    groupId: group.id,
    groupName: group.name
  };
};

export const toImageLibraryItem = (image: ImageApiRecord): LibraryItemSummary => {
  return {
    id: image.id,
    title: image.filename,
    pluginType: imagesPluginId,
    slideCount: 1,
    createdAt: image.createdAt,
    updatedAt: image.createdAt,
    thumbnailUrl: image.path,
    groupId: image.groupId,
    groupName: image.groupName,
    kind: "image"
  };
};

export const toSongLibraryItem = (song: SongApiSummary): LibraryItemSummary => {
  return {
    id: song.id,
    title: song.title,
    pluginType: songsPluginId,
    slideCount: song.sectionCount,
    createdAt: song.createdAt,
    updatedAt: song.updatedAt
  };
};

export const mapCustomSlidesLibraryItems = (slideSets: CustomSlideSetSummary[]): LibraryItemSummary[] => {
  return slideSets.map((slideSet) => ({
    id: slideSet.id,
    title: slideSet.title,
    pluginType: customSlidesPluginId,
    slideCount: slideSet.slideCount,
    createdAt: slideSet.createdAt,
    updatedAt: slideSet.updatedAt
  }));
};

export const toMediaLibraryItem = (media: MediaApiRecord): LibraryItemSummary => {
  const mediaLabel = media.mediaType === "video" ? "Video" : "Audio";

  return {
    id: media.id,
    title: media.filename,
    pluginType: mediaPluginId,
    slideCount: 1,
    createdAt: media.createdAt,
    updatedAt: media.createdAt,
    kind: media.mediaType,
    mimeType: media.mimeType,
    mediaType: media.mediaType,
    mediaTypeLabel: mediaLabel,
    durationSeconds: media.duration,
    thumbnailUrl: media.mediaType === "video" ? media.path : undefined
  };
};

export const buildLibraryItemsForPlugin = (plugin: PluginSummary): LibraryItemSummary[] => {
  const predefinedTitles = defaultLibraryTitlesByPlugin[plugin.id] ?? [
    `${plugin.label} Item 1`,
    `${plugin.label} Item 2`
  ];

  return predefinedTitles.map((title, index) => ({
    id: `${plugin.id}:${index + 1}`,
    title,
    pluginType: plugin.id
  }));
};
