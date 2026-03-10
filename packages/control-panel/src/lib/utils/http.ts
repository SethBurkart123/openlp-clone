export const readJsonSafely = async (inputResponse: Response): Promise<unknown | null> => {
  const parseFrom = async (candidate: Response): Promise<unknown | null> => {
    try {
      return await candidate.json();
    } catch {
      try {
        const raw = await candidate.text();

        if (raw.trim().length === 0) {
          return null;
        }

        return JSON.parse(raw);
      } catch {
        return null;
      }
    }
  };

  if (!inputResponse.bodyUsed) {
    try {
      const parsedFromClone = await parseFrom(inputResponse.clone());

      if (parsedFromClone !== null) {
        return parsedFromClone;
      }
    } catch {
      // Fall through and try original response.
    }
  }

  return parseFrom(inputResponse);
};

export const parseErrorMessage = async (response: Response, fallback: string): Promise<string> => {
  const payload = (await readJsonSafely(response)) as { error?: string } | null;

  if (!payload || typeof payload.error !== "string" || payload.error.trim().length === 0) {
    return fallback;
  }

  return payload.error.trim();
};
