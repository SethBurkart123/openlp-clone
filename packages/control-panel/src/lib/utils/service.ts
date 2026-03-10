import type {
  PersistedPreviewItem,
  PersistedServicePreview,
  SavedServiceSummary,
  ServiceItemSummary,
  ServiceSummary
} from "$lib/types";
import {
  customSlidesPluginId,
  imagesPluginId,
  mediaPluginId,
  songsPluginId
} from "./constants";
import { isObjectRecord } from "./guards";

export const parseServiceSummary = (value: unknown): ServiceSummary | null => {
  if (!isObjectRecord(value)) {
    return null;
  }

  const rawId = value.id;
  const id =
    typeof rawId === "string"
      ? rawId.trim()
      : typeof rawId === "number" && Number.isInteger(rawId) && rawId > 0
        ? String(rawId)
        : "";
  const name = typeof value.name === "string" ? value.name.trim() : "";
  const createdAtRaw = typeof value.createdAt === "string" ? value.createdAt.trim() : "";
  const updatedAtRaw = typeof value.updatedAt === "string" ? value.updatedAt.trim() : "";

  if (id.length === 0 || name.length === 0) {
    return null;
  }

  const nowIso = new Date().toISOString();

  return {
    id,
    name,
    createdAt: createdAtRaw.length > 0 ? createdAtRaw : nowIso,
    updatedAt: updatedAtRaw.length > 0 ? updatedAtRaw : nowIso
  };
};

export const parseServiceSummaryFromHeaders = (response: Response): ServiceSummary | null => {
  const id = response.headers.get("x-service-id")?.trim() ?? "";
  const name = response.headers.get("x-service-name")?.trim() ?? "";
  const createdAt = response.headers.get("x-service-created-at")?.trim() ?? "";
  const updatedAt = response.headers.get("x-service-updated-at")?.trim() ?? "";

  if (id.length === 0 || name.length === 0 || createdAt.length === 0 || updatedAt.length === 0) {
    return null;
  }

  return {
    id,
    name,
    createdAt,
    updatedAt
  };
};

export const parseSavedServiceSummary = (value: unknown): SavedServiceSummary | null => {
  if (!isObjectRecord(value)) {
    return null;
  }

  const fileName = typeof value.fileName === "string" ? value.fileName.trim() : "";
  const serviceName = typeof value.serviceName === "string" ? value.serviceName.trim() : "";
  const savedAt = typeof value.savedAt === "string" ? value.savedAt.trim() : "";
  const itemCount = typeof value.itemCount === "number" && Number.isInteger(value.itemCount) && value.itemCount >= 0 ? value.itemCount : null;

  if (fileName.length === 0 || serviceName.length === 0 || savedAt.length === 0 || itemCount === null) {
    return null;
  }

  return {
    fileName,
    serviceName,
    savedAt,
    itemCount
  };
};

export const parsePersistedPreviewItem = (value: unknown): PersistedPreviewItem | null => {
  if (!isObjectRecord(value)) {
    return null;
  }

  const order = typeof value.order === "number" && Number.isInteger(value.order) && value.order >= 0 ? value.order : null;
  const pluginType = typeof value.pluginType === "string" ? value.pluginType.trim() : "";
  const contentId = typeof value.contentId === "string" ? value.contentId.trim() : "";
  const themeId = typeof value.themeId === "string" ? value.themeId.trim() : value.themeId === null ? null : null;
  const title = typeof value.title === "string" && value.title.trim().length > 0 ? value.title.trim() : `${pluginType} • ${contentId}`;
  const warnings = Array.isArray(value.warnings)
    ? value.warnings.filter((entry): entry is string => typeof entry === "string" && entry.trim().length > 0).map((entry) => entry.trim())
    : [];

  if (order === null || pluginType.length === 0 || contentId.length === 0) {
    return null;
  }

  return {
    order,
    pluginType,
    contentId,
    themeId,
    title,
    metadata: Object.hasOwn(value, "metadata") ? value.metadata : null,
    warnings,
    hasWarning: value.hasWarning === true || warnings.length > 0
  };
};

export const parsePersistedServicePreview = (value: unknown): PersistedServicePreview | null => {
  if (!isObjectRecord(value)) {
    return null;
  }

  const fileName = typeof value.fileName === "string" ? value.fileName.trim() : "";
  const serviceName = typeof value.serviceName === "string" ? value.serviceName.trim() : "";
  const savedAt = typeof value.savedAt === "string" ? value.savedAt.trim() : "";
  const itemCount = typeof value.itemCount === "number" && Number.isInteger(value.itemCount) && value.itemCount >= 0 ? value.itemCount : null;
  const warningCount =
    typeof value.warningCount === "number" && Number.isInteger(value.warningCount) && value.warningCount >= 0
      ? value.warningCount
      : 0;

  if (fileName.length === 0 || serviceName.length === 0 || savedAt.length === 0 || itemCount === null || !Array.isArray(value.items)) {
    return null;
  }

  const items = value.items
    .map((item) => parsePersistedPreviewItem(item))
    .filter((item): item is PersistedPreviewItem => item !== null)
    .sort((left, right) => left.order - right.order);

  if (items.length !== value.items.length) {
    return null;
  }

  return {
    fileName,
    serviceName,
    savedAt,
    itemCount,
    warningCount,
    items
  };
};

export const parseServiceItemRecord = (value: unknown): ServiceItemSummary | null => {
  if (!isObjectRecord(value)) {
    return null;
  }

  const id = typeof value.id === "string" ? value.id.trim() : "";
  const pluginType = typeof value.pluginType === "string" ? value.pluginType.trim() : "";
  const contentId = typeof value.contentId === "string" ? value.contentId.trim() : "";
  const order = typeof value.order === "number" && Number.isInteger(value.order) ? value.order : null;
  const themeId = typeof value.themeId === "string" ? value.themeId.trim() : value.themeId === null ? null : null;

  if (id.length === 0 || pluginType.length === 0 || contentId.length === 0 || order === null) {
    return null;
  }

  return {
    id,
    title: "",
    pluginType,
    contentId,
    order,
    themeId
  };
};

export const formatSavedAt = (iso: string): string => {
  const parsed = new Date(iso);

  if (Number.isNaN(parsed.getTime())) {
    return iso;
  }

  return parsed.toLocaleString();
};

const buildContentTitleKeys = (item: ServiceItemSummary): string[] => {
  if (item.pluginType === customSlidesPluginId) {
    return [`${customSlidesPluginId}:${item.contentId}`, `${customSlidesPluginId}:custom-slides:${item.contentId}`];
  }

  if (item.pluginType === songsPluginId) {
    return [`${songsPluginId}:${item.contentId}`, `${songsPluginId}:songs:${item.contentId}`];
  }

  if (item.pluginType === imagesPluginId) {
    return [`${imagesPluginId}:${item.contentId}`, `${imagesPluginId}:images:${item.contentId}`];
  }

  if (item.pluginType === mediaPluginId) {
    return [`${mediaPluginId}:${item.contentId}`, `${mediaPluginId}:media:${item.contentId}`];
  }

  return [item.contentId];
};

export const resolveServiceItemTitle = (item: ServiceItemSummary, contentTitleById: Record<string, string>): string => {
  for (const key of buildContentTitleKeys(item)) {
    const title = contentTitleById[key];

    if (title) {
      return title;
    }
  }

  return contentTitleById[item.contentId] ?? item.contentId;
};

export const mapServiceItem = (item: ServiceItemSummary, contentTitleById: Record<string, string>): ServiceItemSummary => {
  return {
    ...item,
    title: resolveServiceItemTitle(item, contentTitleById)
  };
};
