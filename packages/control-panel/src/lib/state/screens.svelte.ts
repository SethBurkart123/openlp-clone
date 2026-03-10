import type { ScreenSummary, ViewTemplateOption } from "$lib/types";
import { defaultViewTemplates, screensEndpoint, viewTemplatesEndpoint } from "$lib/utils/constants";
import { parseErrorMessage, readJsonSafely } from "$lib/utils/http";
import { parseScreenSummary, parseViewTemplateOption, sortScreens } from "$lib/utils/screens";

type FetchLike = typeof fetch;

export interface ScreensStateOptions {
  fetchFn?: FetchLike;
  setMessage?: (message: string | null) => void;
}

export interface ScreensState {
  screens: ScreenSummary[];
  viewTemplates: ViewTemplateOption[];
  readonly hasLoadedScreens: boolean;
  updatingScreenTemplateId: string | null;
  renamingScreenId: string | null;
  loadScreens: (options?: { surfaceErrors?: boolean }) => Promise<boolean>;
  loadViewTemplates: () => Promise<void>;
  updateScreenTemplate: (screenId: string, templateId: string) => Promise<void>;
  renameScreen: (screenId: string, nextName: string) => Promise<void>;
}

export const createScreensState = (options: ScreensStateOptions = {}): ScreensState => {
  const fetchFn = options.fetchFn ?? fetch;
  const setMessage = options.setMessage ?? (() => undefined);

  let screens = $state<ScreenSummary[]>([]);
  let viewTemplates = $state<ViewTemplateOption[]>(defaultViewTemplates);
  let hasLoadedScreens = $state(false);
  let updatingScreenTemplateId = $state<string | null>(null);
  let renamingScreenId = $state<string | null>(null);

  const loadViewTemplates = async (): Promise<void> => {
    try {
      const response = await fetchFn(viewTemplatesEndpoint, {
        headers: {
          accept: "application/json"
        }
      });

      if (!response.ok) {
        viewTemplates = defaultViewTemplates;
        return;
      }

      const payload = (await readJsonSafely(response)) as { templates?: unknown[] } | null;
      const parsed = Array.isArray(payload?.templates)
        ? payload.templates
            .map((entry) => parseViewTemplateOption(entry))
            .filter((entry): entry is ViewTemplateOption => entry !== null)
        : [];

      viewTemplates = parsed.length > 0 ? parsed : defaultViewTemplates;
    } catch {
      viewTemplates = defaultViewTemplates;
    }
  };

  const loadScreens = async (loadOptions: { surfaceErrors?: boolean } = {}): Promise<boolean> => {
    const { surfaceErrors = false } = loadOptions;

    try {
      const response = await fetchFn(screensEndpoint, {
        headers: {
          accept: "application/json"
        }
      });

      if (!response.ok) {
        throw new Error(`Failed to load screens (${response.status})`);
      }

      const payload = (await readJsonSafely(response)) as { screens?: unknown[] } | null;
      const parsedScreens = Array.isArray(payload?.screens)
        ? payload.screens.map((entry) => parseScreenSummary(entry)).filter((entry): entry is ScreenSummary => entry !== null)
        : [];

      screens = sortScreens(parsedScreens);
      hasLoadedScreens = true;
      return true;
    } catch (error) {
      if (surfaceErrors) {
        setMessage(error instanceof Error ? error.message : "Could not load screens.");
      }

      return false;
    }
  };

  const updateScreenTemplate = async (screenId: string, templateId: string) => {
    if (updatingScreenTemplateId) {
      return;
    }

    const previousScreens = screens;
    updatingScreenTemplateId = screenId;

    screens = sortScreens(
      screens.map((screen) =>
        screen.screenId === screenId
          ? {
              ...screen,
              assignedTemplate: templateId
            }
          : screen
      )
    );

    try {
      const response = await fetchFn(`${screensEndpoint}/${encodeURIComponent(screenId)}/template`, {
        method: "PUT",
        headers: {
          accept: "application/json",
          "content-type": "application/json"
        },
        body: JSON.stringify({
          assignedTemplate: templateId
        })
      });

      if (!response.ok) {
        const errorMessage = await parseErrorMessage(response, `Failed to update screen template (${response.status})`);
        throw new Error(errorMessage);
      }

      const payload = parseScreenSummary(await readJsonSafely(response));

      if (payload) {
        screens = sortScreens(screens.map((screen) => (screen.screenId === payload.screenId ? payload : screen)));
      }

      setMessage("Screen template updated.");
    } catch (error) {
      screens = previousScreens;
      setMessage(error instanceof Error ? error.message : "Could not update screen template.");
    } finally {
      updatingScreenTemplateId = null;
    }
  };

  const renameScreen = async (screenId: string, nextName: string) => {
    if (renamingScreenId) {
      return;
    }

    const previousScreens = screens;
    renamingScreenId = screenId;

    screens = sortScreens(
      screens.map((screen) =>
        screen.screenId === screenId
          ? {
              ...screen,
              screenName: nextName
            }
          : screen
      )
    );

    try {
      const response = await fetchFn(`${screensEndpoint}/${encodeURIComponent(screenId)}/name`, {
        method: "PUT",
        headers: {
          accept: "application/json",
          "content-type": "application/json"
        },
        body: JSON.stringify({
          screenName: nextName
        })
      });

      if (!response.ok) {
        const errorMessage = await parseErrorMessage(response, `Failed to rename screen (${response.status})`);
        throw new Error(errorMessage);
      }

      const payload = parseScreenSummary(await readJsonSafely(response));

      if (payload) {
        screens = sortScreens(screens.map((screen) => (screen.screenId === payload.screenId ? payload : screen)));
      }

      setMessage("Screen renamed.");
    } catch (error) {
      screens = previousScreens;
      setMessage(error instanceof Error ? error.message : "Could not rename screen.");
    } finally {
      renamingScreenId = null;
    }
  };

  return {
    get screens() {
      return screens;
    },
    get viewTemplates() {
      return viewTemplates;
    },
    get hasLoadedScreens() {
      return hasLoadedScreens;
    },
    get updatingScreenTemplateId() {
      return updatingScreenTemplateId;
    },
    get renamingScreenId() {
      return renamingScreenId;
    },
    loadScreens,
    loadViewTemplates,
    updateScreenTemplate,
    renameScreen
  };
};
