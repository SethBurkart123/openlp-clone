export const normalizeMediaId = (value: string | null | undefined): string | null => {
  if (typeof value !== "string") {
    return null;
  }

  const trimmed = value.trim();

  if (/^[1-9]\d*$/.test(trimmed)) {
    return trimmed;
  }

  const prefixed = trimmed.match(/^media:(\d+)$/);

  if (prefixed?.[1]) {
    return prefixed[1];
  }

  return null;
};

export const isTempLibraryId = (value: string): boolean => {
  return value.startsWith("temp-image:") || value.startsWith("temp-media:");
};
