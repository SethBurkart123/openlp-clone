import { describe, expect, test, vi } from "vitest";
import { createThemesState } from "./themes.svelte";

const createMockFetch = (handler: (url: string, method: string, body?: string) => { status: number; body: unknown }) => {
  return vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const method = init?.method ?? "GET";
    const bodyText = typeof init?.body === "string" ? init.body : undefined;
    const result = handler(url, method, bodyText);

    return new Response(JSON.stringify(result.body), {
      status: result.status,
      headers: { "content-type": "application/json" }
    });
  });
};

describe("createThemesState", () => {
  test("loadThemes populates themes list", async () => {
    const fetchFn = createMockFetch((url, method) => {
      if (url === "/api/themes" && method === "GET") {
        return {
          status: 200,
          body: {
            themes: [
              { id: "1", name: "Default" },
              { id: "2", name: "Evening" }
            ]
          }
        };
      }

      return { status: 404, body: { error: "Not found" } };
    });

    const state = createThemesState({ fetchFn });
    const result = await state.loadThemes();

    expect(result).toBe(true);
    expect(state.themes).toHaveLength(2);
    expect(state.themes[0]?.name).toBe("Default");
    expect(state.themes[1]?.name).toBe("Evening");
  });

  test("loadThemes clears themes and sets error on failure when manager is open", async () => {
    const fetchFn = createMockFetch(() => ({
      status: 500,
      body: { error: "Server error" }
    }));

    const state = createThemesState({ fetchFn });
    state.openThemeManager();

    const result = await state.loadThemes();

    expect(result).toBe(false);
    expect(state.themes).toHaveLength(0);
    expect(state.themeManagerErrorMessage).toBeTruthy();
  });

  test("openThemeManager sets open state and triggers load", async () => {
    const fetchFn = createMockFetch((url, method) => {
      if (url === "/api/themes" && method === "GET") {
        return { status: 200, body: { themes: [{ id: "1", name: "Test" }] } };
      }
      return { status: 404, body: {} };
    });

    const state = createThemesState({ fetchFn });
    state.openThemeManager();

    expect(state.themeManagerOpen).toBe(true);
    expect(state.themeManagerErrorMessage).toBeNull();
  });

  test("closeThemeManager resets all state when not saving or loading", async () => {
    const fetchFn = createMockFetch((url, method) => {
      if (url === "/api/themes" && method === "GET") {
        return { status: 200, body: { themes: [] } };
      }
      return { status: 404, body: {} };
    });

    const state = createThemesState({ fetchFn });

    state.openThemeManager();
    expect(state.themeManagerOpen).toBe(true);

    // Wait for the loadThemes triggered by openThemeManager to complete
    await new Promise((resolve) => setTimeout(resolve, 10));

    state.closeThemeManager();
    expect(state.themeManagerOpen).toBe(false);
    expect(state.themeEditorOpen).toBe(false);
    expect(state.themeManagerErrorMessage).toBeNull();
  });

  test("deleteTheme calls confirm function with correct label", () => {
    const fetchFn = createMockFetch((url, method) => {
      if (url === "/api/themes" && method === "GET") {
        return {
          status: 200,
          body: { themes: [{ id: "1", name: "My Theme" }] }
        };
      }
      return { status: 404, body: {} };
    });

    const state = createThemesState({ fetchFn });

    // Simulate themes already loaded
    void state.loadThemes().then(() => {
      let capturedLabel = "";
      state.deleteTheme("1", (_id, label) => {
        capturedLabel = label;
      });

      expect(capturedLabel).toBe("My Theme");
    });
  });

  test("confirmDeleteTheme calls API and notifies on success", async () => {
    const messages: (string | null)[] = [];
    let themesChangedCalled = false;

    const fetchFn = createMockFetch((url, method) => {
      if (url === "/api/themes/1" && method === "DELETE") {
        return { status: 200, body: { ok: true } };
      }

      if (url === "/api/themes" && method === "GET") {
        return { status: 200, body: { themes: [] } };
      }

      return { status: 404, body: {} };
    });

    const state = createThemesState({
      fetchFn,
      setMessage: (msg) => messages.push(msg),
      onThemesChanged: () => {
        themesChangedCalled = true;
      }
    });

    await state.confirmDeleteTheme("1", "My Theme");

    expect(messages.some((m) => m?.includes("Deleted My Theme"))).toBe(true);
    expect(themesChangedCalled).toBe(true);
  });
});
