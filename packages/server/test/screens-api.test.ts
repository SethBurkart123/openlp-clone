import { describe, expect, test } from "bun:test";
import type { Plugin } from "@worship-presenter/core";
import { createApp } from "../src/app";
import { createInMemoryServiceStore } from "../src/services/store";
import { createInMemoryThemeStore, createThemeEngine } from "../src/themes/store";
import { createInMemoryCustomSlidesStore } from "../src/plugins/custom-slides-store";
import { createInMemoryMediaStore } from "../src/plugins/media-store";
import { PluginManager } from "../src/plugin-manager";

const createScreensApiApp = async () => {
  const themeStore = createInMemoryThemeStore();
  await themeStore.ensureDefaultTheme();

  const serviceStore = createInMemoryServiceStore();
  const customSlidesStore = createInMemoryCustomSlidesStore();
  const mediaStore = createInMemoryMediaStore();

  await customSlidesStore.createSlideSet({
    title: "Welcome",
    slides: [{ text: "Line 1" }]
  });

  const pluginManager = new PluginManager({
    db: {},
    themeEngine: createThemeEngine(themeStore)
  });

  const resolverPlugin: Plugin = {
    name: "screens-test-plugin",
    version: "1.0.0",
    initialize(context) {
      context.registerSlideResolver("custom-slides", async () => {
        return [{ id: "1", title: "Welcome", text: "Line 1" }];
      });
    },
    destroy() {
      // no-op
    }
  };

  await pluginManager.registerPlugin(resolverPlugin);

  return createApp({
    themeStore,
    serviceStore,
    customSlidesStore,
    mediaStore,
    pluginManager
  });
};

describe("screen routes", () => {
  test("GET /api/screens lists known display screens with status", async () => {
    const { app, syncEngine } = await createScreensApiApp();

    const socket = {
      send() {
        // no-op
      },
      close() {
        // no-op
      }
    };

    syncEngine.handleOpen(socket,
      {
        connectionType: "display",
        requestedClientId: "display-main"
      }
    );

    const response = await app.request("/api/screens");

    expect(response.status).toBe(200);

    const body = (await response.json()) as {
      screens: Array<{
        screenId: string;
        screenName: string;
        assignedTemplate: string;
        connectionStatus: string;
      }>;
    };

    expect(body.screens).toHaveLength(1);
    expect(body.screens[0]).toMatchObject({
      screenId: "display-main",
      screenName: "Screen display-main",
      assignedTemplate: "main-projector",
      connectionStatus: "online"
    });
  });

  test("PUT /api/screens/:id/template updates template assignment", async () => {
    const { app, syncEngine } = await createScreensApiApp();

    const socket = {
      send() {
        // no-op
      },
      close() {
        // no-op
      }
    };

    syncEngine.handleOpen(socket,
      {
        connectionType: "display",
        requestedClientId: "display-template"
      }
    );

    const response = await app.request("/api/screens/display-template/template", {
      method: "PUT",
      headers: {
        "content-type": "application/json"
      },
      body: JSON.stringify({
        assignedTemplate: "stage-monitor"
      })
    });

    expect(response.status).toBe(200);

    const body = (await response.json()) as {
      screenId: string;
      assignedTemplate: string;
      connectionStatus: string;
    };

    expect(body).toMatchObject({
      screenId: "display-template",
      assignedTemplate: "stage-monitor",
      connectionStatus: "online"
    });
  });

  test("PUT /api/screens/:id/name renames a screen", async () => {
    const { app, syncEngine } = await createScreensApiApp();

    const socket = {
      send() {
        // no-op
      },
      close() {
        // no-op
      }
    };

    syncEngine.handleOpen(socket,
      {
        connectionType: "display",
        requestedClientId: "display-rename"
      }
    );

    const response = await app.request("/api/screens/display-rename/name", {
      method: "PUT",
      headers: {
        "content-type": "application/json"
      },
      body: JSON.stringify({
        screenName: "Sanctuary Left"
      })
    });

    expect(response.status).toBe(200);

    const body = (await response.json()) as {
      screenId: string;
      screenName: string;
      connectionStatus: string;
    };

    expect(body).toMatchObject({
      screenId: "display-rename",
      screenName: "Sanctuary Left",
      connectionStatus: "online"
    });
  });

  test("PUT /api/screens/:id/template validates payload", async () => {
    const { app, syncEngine } = await createScreensApiApp();

    const socket = {
      send() {
        // no-op
      },
      close() {
        // no-op
      }
    };

    syncEngine.handleOpen(socket,
      {
        connectionType: "display",
        requestedClientId: "display-template-invalid"
      }
    );

    const emptyTemplateResponse = await app.request("/api/screens/display-template-invalid/template", {
      method: "PUT",
      headers: {
        "content-type": "application/json"
      },
      body: JSON.stringify({
        assignedTemplate: ""
      })
    });

    const unknownTemplateResponse = await app.request("/api/screens/display-template-invalid/template", {
      method: "PUT",
      headers: {
        "content-type": "application/json"
      },
      body: JSON.stringify({
        assignedTemplate: "unknown-template"
      })
    });

    expect(emptyTemplateResponse.status).toBe(400);
    expect(unknownTemplateResponse.status).toBe(400);
  });

  test("PUT /api/screens/:id/name validates payload", async () => {
    const { app, syncEngine } = await createScreensApiApp();

    const socket = {
      send() {
        // no-op
      },
      close() {
        // no-op
      }
    };

    syncEngine.handleOpen(socket,
      {
        connectionType: "display",
        requestedClientId: "display-name-invalid"
      }
    );

    const response = await app.request("/api/screens/display-name-invalid/name", {
      method: "PUT",
      headers: {
        "content-type": "application/json"
      },
      body: JSON.stringify({
        screenName: "   "
      })
    });

    expect(response.status).toBe(400);
  });

  test("reconnected screen keeps renamed name and assigned template", async () => {
    const { app, syncEngine } = await createScreensApiApp();

    const firstSocket = {
      send() {
        // no-op
      },
      close() {
        // no-op
      }
    };

    syncEngine.handleOpen(firstSocket, {
      connectionType: "display",
      requestedClientId: "display-reconnect"
    });

    await app.request("/api/screens/display-reconnect/name", {
      method: "PUT",
      headers: {
        "content-type": "application/json"
      },
      body: JSON.stringify({
        screenName: "Balcony"
      })
    });

    await app.request("/api/screens/display-reconnect/template", {
      method: "PUT",
      headers: {
        "content-type": "application/json"
      },
      body: JSON.stringify({
        assignedTemplate: "stage-monitor"
      })
    });

    syncEngine.handleClose(firstSocket);

    const secondSocket = {
      send() {
        // no-op
      },
      close() {
        // no-op
      }
    };

    syncEngine.handleOpen(secondSocket, {
      connectionType: "display",
      requestedClientId: "display-reconnect"
    });

    const response = await app.request("/api/screens");
    const body = (await response.json()) as {
      screens: Array<{
        screenId: string;
        screenName: string;
        assignedTemplate: string;
        connectionStatus: string;
        clientId: string | null;
      }>;
    };

    expect(body.screens).toEqual([
      {
        screenId: "display-reconnect",
        screenName: "Balcony",
        assignedTemplate: "stage-monitor",
        connectionStatus: "online",
        clientId: "display-reconnect"
      }
    ]);
  });

  test("PUT /api/screens/:id/* returns 404 for unknown screens", async () => {
    const { app } = await createScreensApiApp();

    const templateResponse = await app.request("/api/screens/missing/template", {
      method: "PUT",
      headers: {
        "content-type": "application/json"
      },
      body: JSON.stringify({
        assignedTemplate: "lyrics-only"
      })
    });

    const nameResponse = await app.request("/api/screens/missing/name", {
      method: "PUT",
      headers: {
        "content-type": "application/json"
      },
      body: JSON.stringify({
        screenName: "Lobby"
      })
    });

    expect(templateResponse.status).toBe(404);
    expect(nameResponse.status).toBe(404);
  });

  test("disconnected screens remain listed as offline with template assignment", async () => {
    const { app, syncEngine } = await createScreensApiApp();

    const socket = {
      send() {
        // no-op
      },
      close() {
        // no-op
      }
    };

    syncEngine.handleOpen(socket, {
      connectionType: "display",
      requestedClientId: "display-offline"
    });

    await app.request("/api/screens/display-offline/template", {
      method: "PUT",
      headers: {
        "content-type": "application/json"
      },
      body: JSON.stringify({
        assignedTemplate: "lyrics-only"
      })
    });

    syncEngine.handleClose(socket);

    const response = await app.request("/api/screens");
    const body = (await response.json()) as {
      screens: Array<{
        screenId: string;
        screenName: string;
        assignedTemplate: string;
        connectionStatus: string;
        clientId: string | null;
      }>;
    };

    expect(response.status).toBe(200);
    expect(body.screens).toEqual([
      {
        screenId: "display-offline",
        screenName: "Screen display-offline",
        assignedTemplate: "lyrics-only",
        connectionStatus: "offline",
        clientId: null
      }
    ]);
  });
});
