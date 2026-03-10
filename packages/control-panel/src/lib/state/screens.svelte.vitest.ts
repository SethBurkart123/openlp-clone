import { describe, expect, test, vi } from "vitest";
import { createScreensState } from "./screens.svelte";

const createMockFetch = (responses: Record<string, { status: number; body: unknown }> = {}) => {
  return vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const method = init?.method ?? "GET";
    const key = `${method}:${url}`;

    const match = responses[key] ?? responses[url];

    if (match) {
      return new Response(JSON.stringify(match.body), {
        status: match.status,
        headers: { "content-type": "application/json" }
      });
    }

    return new Response(JSON.stringify({ error: "Not found" }), {
      status: 404,
      headers: { "content-type": "application/json" }
    });
  });
};

describe("createScreensState", () => {
  test("loadScreens populates screens sorted alphabetically", async () => {
    const fetchFn = createMockFetch({
      "/api/screens": {
        status: 200,
        body: {
          screens: [
            { screenId: "b", screenName: "Zeta", assignedTemplate: "main-projector", connectionStatus: "online", clientId: "b" },
            { screenId: "a", screenName: "Alpha", assignedTemplate: "lyrics-only", connectionStatus: "offline", clientId: null }
          ]
        }
      }
    });

    const state = createScreensState({ fetchFn });
    const result = await state.loadScreens();

    expect(result).toBe(true);
    expect(state.screens).toHaveLength(2);
    expect(state.screens[0]?.screenName).toBe("Alpha");
    expect(state.screens[1]?.screenName).toBe("Zeta");
  });

  test("loadScreens surfaces errors when requested", async () => {
    const messages: (string | null)[] = [];
    const fetchFn = createMockFetch({
      "/api/screens": { status: 500, body: { error: "Server error" } }
    });

    const state = createScreensState({
      fetchFn,
      setMessage: (msg) => messages.push(msg)
    });

    const result = await state.loadScreens({ surfaceErrors: true });

    expect(result).toBe(false);
    expect(messages.length).toBeGreaterThan(0);
    expect(messages[0]).toContain("Failed to load screens");
  });

  test("updateScreenTemplate performs optimistic update and rolls back on failure", async () => {
    const messages: (string | null)[] = [];
    let callCount = 0;
    const fetchFn = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const method = init?.method ?? "GET";

      if (url === "/api/screens" && method === "GET") {
        return new Response(
          JSON.stringify({
            screens: [
              { screenId: "s1", screenName: "Main", assignedTemplate: "main-projector", connectionStatus: "online", clientId: "s1" }
            ]
          }),
          { status: 200, headers: { "content-type": "application/json" } }
        );
      }

      if (url.includes("/template") && method === "PUT") {
        callCount++;
        return new Response(JSON.stringify({ error: "Server error" }), {
          status: 500,
          headers: { "content-type": "application/json" }
        });
      }

      return new Response(JSON.stringify({}), { status: 404 });
    });

    const state = createScreensState({
      fetchFn,
      setMessage: (msg) => messages.push(msg)
    });

    await state.loadScreens();
    expect(state.screens[0]?.assignedTemplate).toBe("main-projector");

    await state.updateScreenTemplate("s1", "lyrics-only");

    // Should have rolled back
    expect(state.screens[0]?.assignedTemplate).toBe("main-projector");
    expect(messages.some((m) => m !== null && m.length > 0)).toBe(true);
  });

  test("renameScreen performs optimistic update and rolls back on failure", async () => {
    const messages: (string | null)[] = [];
    const fetchFn = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const method = init?.method ?? "GET";

      if (url === "/api/screens" && method === "GET") {
        return new Response(
          JSON.stringify({
            screens: [
              { screenId: "s2", screenName: "Stage", assignedTemplate: "main-projector", connectionStatus: "online", clientId: "s2" }
            ]
          }),
          { status: 200, headers: { "content-type": "application/json" } }
        );
      }

      if (url.includes("/name") && method === "PUT") {
        return new Response(JSON.stringify({ error: "Server error" }), {
          status: 500,
          headers: { "content-type": "application/json" }
        });
      }

      return new Response(JSON.stringify({}), { status: 404 });
    });

    const state = createScreensState({
      fetchFn,
      setMessage: (msg) => messages.push(msg)
    });

    await state.loadScreens();
    expect(state.screens[0]?.screenName).toBe("Stage");

    await state.renameScreen("s2", "New Name");

    // Should have rolled back
    expect(state.screens[0]?.screenName).toBe("Stage");
    expect(messages.some((m) => m !== null && m.length > 0)).toBe(true);
  });

  test("updateScreenTemplate is guarded against concurrent calls", async () => {
    let updateCalls = 0;
    const fetchFn = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const method = init?.method ?? "GET";

      if (url === "/api/screens" && method === "GET") {
        return new Response(
          JSON.stringify({
            screens: [
              { screenId: "s1", screenName: "Main", assignedTemplate: "main-projector", connectionStatus: "online", clientId: "s1" }
            ]
          }),
          { status: 200, headers: { "content-type": "application/json" } }
        );
      }

      if (url.includes("/template") && method === "PUT") {
        updateCalls++;
        return new Response(
          JSON.stringify({ screenId: "s1", screenName: "Main", assignedTemplate: "lyrics-only", connectionStatus: "online", clientId: "s1" }),
          { status: 200, headers: { "content-type": "application/json" } }
        );
      }

      return new Response(JSON.stringify({}), { status: 404 });
    });

    const state = createScreensState({ fetchFn });
    await state.loadScreens();

    await Promise.all([
      state.updateScreenTemplate("s1", "lyrics-only"),
      state.updateScreenTemplate("s1", "stage-monitor")
    ]);

    expect(updateCalls).toBe(1);
  });

  test("renameScreen is guarded against concurrent calls", async () => {
    let renameCalls = 0;
    const fetchFn = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const method = init?.method ?? "GET";

      if (url === "/api/screens" && method === "GET") {
        return new Response(
          JSON.stringify({
            screens: [
              { screenId: "s1", screenName: "Main", assignedTemplate: "main-projector", connectionStatus: "online", clientId: "s1" }
            ]
          }),
          { status: 200, headers: { "content-type": "application/json" } }
        );
      }

      if (url.includes("/name") && method === "PUT") {
        renameCalls++;
        return new Response(
          JSON.stringify({ screenId: "s1", screenName: "New Name", assignedTemplate: "main-projector", connectionStatus: "online", clientId: "s1" }),
          { status: 200, headers: { "content-type": "application/json" } }
        );
      }

      return new Response(JSON.stringify({}), { status: 404 });
    });

    const state = createScreensState({ fetchFn });
    await state.loadScreens();

    await Promise.all([
      state.renameScreen("s1", "Name A"),
      state.renameScreen("s1", "Name B")
    ]);

    expect(renameCalls).toBe(1);
  });

  test("loadScreens handles empty response gracefully", async () => {
    const fetchFn = createMockFetch({
      "/api/screens": { status: 200, body: {} }
    });

    const state = createScreensState({ fetchFn });
    const result = await state.loadScreens();

    expect(result).toBe(true);
    expect(state.screens).toHaveLength(0);
  });

  test("loadScreens does not surface errors by default", async () => {
    const messages: (string | null)[] = [];
    const fetchFn = createMockFetch({
      "/api/screens": { status: 500, body: { error: "Server error" } }
    });

    const state = createScreensState({
      fetchFn,
      setMessage: (msg) => messages.push(msg)
    });

    const result = await state.loadScreens();

    expect(result).toBe(false);
    expect(messages).toHaveLength(0);
  });

  test("loadViewTemplates parses valid templates", async () => {
    const fetchFn = createMockFetch({
      "/api/view-templates": {
        status: 200,
        body: {
          templates: [
            { id: "custom-1", name: "Custom View", description: "A custom template", previewHtml: "<div>Custom</div>" }
          ]
        }
      }
    });

    const state = createScreensState({ fetchFn });
    await state.loadViewTemplates();

    expect(state.viewTemplates).toHaveLength(1);
    expect(state.viewTemplates[0]?.id).toBe("custom-1");
    expect(state.viewTemplates[0]?.label).toBe("Custom View");
  });

  test("loadViewTemplates falls back to defaults on error", async () => {
    const fetchFn = createMockFetch({
      "/api/view-templates": { status: 500, body: { error: "fail" } }
    });

    const state = createScreensState({ fetchFn });
    await state.loadViewTemplates();

    expect(state.viewTemplates.length).toBeGreaterThan(0);
    expect(state.viewTemplates[0]?.id).toBe("main-projector");
  });
});
