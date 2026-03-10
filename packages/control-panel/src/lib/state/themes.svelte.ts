import type { ThemeDetail, ThemeSummary } from "$lib/types";
import type { ThemeEditorPayload } from "$lib/components/themes/ThemeEditor.svelte";
import type { ThemeManagerState } from "$lib/components/themes/ThemeManager.svelte";
import { themesEndpoint } from "$lib/utils/constants";
import { parseErrorMessage, readJsonSafely } from "$lib/utils/http";
import { parseThemeDetail, parseThemeSummary } from "$lib/utils/theme";

type FetchLike = typeof fetch;

export interface ThemesStateOptions {
  fetchFn?: FetchLike;
  setMessage?: (message: string | null) => void;
  onThemesChanged?: () => void | Promise<void>;
}

export interface ThemesState {
  themes: ThemeSummary[];
  themeManagerOpen: boolean;
  themeManagerLoading: boolean;
  themeManagerSaving: boolean;
  themeManagerDeletingThemeId: string | null;
  themeManagerErrorMessage: string | null;
  themeEditorOpen: boolean;
  themeEditorMode: "create" | "edit";
  editingTheme: ThemeDetail | null;
  readonly themeManagerState: ThemeManagerState;
  loadThemes: () => Promise<boolean>;
  openThemeManager: () => void;
  closeThemeManager: () => void;
  openCreateThemeEditor: () => void;
  openEditThemeEditor: (themeId: string) => Promise<void>;
  closeThemeEditor: () => void;
  saveThemeFromEditor: (payload: ThemeEditorPayload) => Promise<void>;
  deleteTheme: (themeId: string, confirmFn: (themeId: string, label: string) => void) => void;
  confirmDeleteTheme: (themeId: string, label: string) => Promise<void>;
}

export const createThemesState = (options: ThemesStateOptions = {}): ThemesState => {
  const fetchFn = options.fetchFn ?? fetch;
  const setMessage = options.setMessage ?? (() => undefined);
  const onThemesChanged = options.onThemesChanged;

  let themes = $state<ThemeSummary[]>([]);
  let themeManagerOpen = $state(false);
  let themeManagerLoading = $state(false);
  let themeManagerSaving = $state(false);
  let themeManagerDeletingThemeId = $state<string | null>(null);
  let themeManagerErrorMessage = $state<string | null>(null);
  let themeEditorOpen = $state(false);
  let themeEditorMode = $state<"create" | "edit">("create");
  let editingTheme = $state<ThemeDetail | null>(null);

  const themeManagerState = $derived.by(
    (): ThemeManagerState => ({
      themes,
      loading: themeManagerLoading,
      deletingThemeId: themeManagerDeletingThemeId,
      saving: themeManagerSaving,
      errorMessage: themeManagerErrorMessage,
      editorOpen: themeEditorOpen,
      editorMode: themeEditorMode,
      editingTheme
    })
  );

  const loadThemes = async (): Promise<boolean> => {
    themeManagerLoading = true;

    try {
      const response = await fetchFn(themesEndpoint, {
        headers: {
          accept: "application/json"
        }
      });

      if (!response.ok) {
        throw new Error(`Failed to load themes (${response.status})`);
      }

      const payload = (await readJsonSafely(response)) as {
        themes?: unknown[];
      } | null;

      themes = (payload?.themes ?? []).map((theme) => parseThemeSummary(theme)).filter((theme): theme is ThemeSummary => theme !== null);

      if (themeManagerOpen) {
        themeManagerErrorMessage = null;
      }

      return true;
    } catch (error) {
      themes = [];

      if (themeManagerOpen) {
        themeManagerErrorMessage = error instanceof Error ? error.message : "Could not load themes.";
      }

      return false;
    } finally {
      themeManagerLoading = false;
    }
  };

  const loadThemeDetailById = async (themeId: string): Promise<ThemeDetail | null> => {
    try {
      const response = await fetchFn(`${themesEndpoint}/${themeId}`, {
        headers: {
          accept: "application/json"
        }
      });

      if (!response.ok) {
        const errorMessage = await parseErrorMessage(response, `Failed to load theme (${response.status})`);
        throw new Error(errorMessage);
      }

      const payload = await readJsonSafely(response);
      const parsed = parseThemeDetail(payload);

      if (!parsed) {
        throw new Error("Theme payload was malformed.");
      }

      return parsed;
    } catch (error) {
      themeManagerErrorMessage = error instanceof Error ? error.message : "Could not load theme details.";
      return null;
    }
  };

  const closeThemeEditor = () => {
    if (themeManagerSaving) {
      return;
    }

    themeEditorOpen = false;
    themeEditorMode = "create";
    editingTheme = null;
  };

  const openThemeManager = () => {
    themeManagerOpen = true;
    themeManagerErrorMessage = null;
    void loadThemes();
  };

  const closeThemeManager = () => {
    if (themeManagerSaving || themeManagerLoading) {
      return;
    }

    themeEditorOpen = false;
    themeEditorMode = "create";
    editingTheme = null;
    themeManagerOpen = false;
    themeManagerErrorMessage = null;
  };

  const openCreateThemeEditor = () => {
    themeEditorMode = "create";
    editingTheme = null;
    themeEditorOpen = true;
    themeManagerErrorMessage = null;
  };

  const openEditThemeEditor = async (themeId: string) => {
    if (themeManagerSaving) {
      return;
    }

    themeManagerErrorMessage = null;
    const detail = await loadThemeDetailById(themeId);

    if (!detail) {
      return;
    }

    editingTheme = detail;
    themeEditorMode = "edit";
    themeEditorOpen = true;
  };

  const saveThemeFromEditor = async (payload: ThemeEditorPayload) => {
    if (themeManagerSaving) {
      return;
    }

    themeManagerSaving = true;
    themeManagerErrorMessage = null;

    try {
      const editingThemeId = themeEditorMode === "edit" ? editingTheme?.id ?? null : null;
      const isEditing = editingThemeId !== null;
      const endpoint = isEditing ? `${themesEndpoint}/${editingThemeId}` : themesEndpoint;
      const method = isEditing ? "PUT" : "POST";

      const response = await fetchFn(endpoint, {
        method,
        headers: {
          accept: "application/json",
          "content-type": "application/json"
        },
        body: JSON.stringify(payload)
      });

      if (!response.ok) {
        const errorMessage = await parseErrorMessage(response, `Failed to save theme (${response.status})`);
        throw new Error(errorMessage);
      }

      closeThemeEditor();
      await loadThemes();
      await onThemesChanged?.();

      setMessage(isEditing ? "Theme updated." : "Theme created.");
    } catch (error) {
      themeManagerErrorMessage = error instanceof Error ? error.message : "Could not save theme.";
    } finally {
      themeManagerSaving = false;
    }
  };

  const confirmDeleteTheme = async (themeId: string, label: string) => {
    themeManagerDeletingThemeId = themeId;
    themeManagerErrorMessage = null;

    try {
      const response = await fetchFn(`${themesEndpoint}/${themeId}`, {
        method: "DELETE",
        headers: {
          accept: "application/json"
        }
      });

      if (!response.ok) {
        const errorMessage = await parseErrorMessage(response, `Failed to delete theme (${response.status})`);
        throw new Error(errorMessage);
      }

      if (themeEditorOpen && editingTheme?.id === themeId) {
        closeThemeEditor();
      }

      await loadThemes();
      await onThemesChanged?.();

      setMessage(`Deleted ${label}.`);
    } catch (error) {
      themeManagerErrorMessage = error instanceof Error ? error.message : "Could not delete theme.";
    } finally {
      themeManagerDeletingThemeId = null;
    }
  };

  const deleteTheme = (themeId: string, confirmFn: (themeId: string, label: string) => void) => {
    if (themeManagerSaving || themeManagerDeletingThemeId) {
      return;
    }

    const existing = themes.find((theme) => theme.id === themeId);
    const label = existing?.name ?? "this theme";

    confirmFn(themeId, label);
  };

  return {
    get themes() {
      return themes;
    },
    get themeManagerOpen() {
      return themeManagerOpen;
    },
    get themeManagerLoading() {
      return themeManagerLoading;
    },
    get themeManagerSaving() {
      return themeManagerSaving;
    },
    get themeManagerDeletingThemeId() {
      return themeManagerDeletingThemeId;
    },
    get themeManagerErrorMessage() {
      return themeManagerErrorMessage;
    },
    get themeEditorOpen() {
      return themeEditorOpen;
    },
    get themeEditorMode() {
      return themeEditorMode;
    },
    get editingTheme() {
      return editingTheme;
    },
    get themeManagerState() {
      return themeManagerState;
    },
    loadThemes,
    openThemeManager,
    closeThemeManager,
    openCreateThemeEditor,
    openEditThemeEditor,
    closeThemeEditor,
    saveThemeFromEditor,
    deleteTheme,
    confirmDeleteTheme
  };
};
