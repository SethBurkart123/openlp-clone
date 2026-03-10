import type { ScreenSummary, ViewTemplateOption } from "$lib/types";

export const parseScreenSummary = (value: unknown): ScreenSummary | null => {
  if (typeof value !== "object" || value === null) {
    return null;
  }

  const candidate = value as Record<string, unknown>;
  const screenId = typeof candidate.screenId === "string" ? candidate.screenId.trim() : "";
  const screenName = typeof candidate.screenName === "string" ? candidate.screenName.trim() : "";
  const assignedTemplate = typeof candidate.assignedTemplate === "string" ? candidate.assignedTemplate.trim() : "";
  const connectionStatus = candidate.connectionStatus;

  if (
    screenId.length === 0 ||
    screenName.length === 0 ||
    assignedTemplate.length === 0 ||
    (connectionStatus !== "online" && connectionStatus !== "offline")
  ) {
    return null;
  }

  const clientId = typeof candidate.clientId === "string" ? candidate.clientId : candidate.clientId === null ? null : null;

  return {
    screenId,
    screenName,
    assignedTemplate,
    connectionStatus,
    clientId
  };
};

export const parseViewTemplateOption = (value: unknown): ViewTemplateOption | null => {
  if (typeof value !== "object" || value === null) {
    return null;
  }

  const candidate = value as Record<string, unknown>;
  const id = typeof candidate.id === "string" ? candidate.id.trim() : "";
  const name = typeof candidate.name === "string" ? candidate.name.trim() : "";

  if (id.length === 0 || name.length === 0) {
    return null;
  }

  const description = typeof candidate.description === "string" ? candidate.description.trim() : "";
  const previewHtml = typeof candidate.previewHtml === "string" ? candidate.previewHtml.trim() : "";

  return {
    id,
    label: name,
    ...(description.length > 0 ? { description } : {}),
    ...(previewHtml.length > 0 ? { previewHtml } : {})
  };
};

export const sortScreens = (items: ScreenSummary[]): ScreenSummary[] => {
  return [...items].sort((left, right) => left.screenName.localeCompare(right.screenName, undefined, { sensitivity: "base" }));
};
