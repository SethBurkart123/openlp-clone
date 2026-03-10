import { afterEach, describe, expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createApp } from "../src/app";
import { initializeDatabase } from "../src/db/migrate";
import { createScreenStore } from "../src/screens/store";

const testArtifacts: Array<{ dir: string; close: () => void }> = [];

const createTempDbPath = () => {
  const dir = mkdtempSync(join(tmpdir(), "wp-screen-persistence-"));
  const dbPath = join(dir, "app.sqlite");
  return { dir, dbPath };
};

const createSocket = () => ({
  send() {
    // no-op for route tests
  },
  close() {
    // no-op for route tests
  }
});

const createDatabaseBackedScreenApp = (dbPath: string) => {
  const connection = initializeDatabase(dbPath);

  return {
    ...createApp({
      screenStore: createScreenStore(connection.db)
    }),
    close: () => connection.sqlite.close()
  };
};

afterEach(() => {
  for (const artifact of testArtifacts.splice(0, testArtifacts.length)) {
    artifact.close();
    rmSync(artifact.dir, { recursive: true, force: true });
  }
});

describe("screen persistence across app restarts", () => {
  test("reuses the same friendly display identity after a full app restart", async () => {
    const { dir, dbPath } = createTempDbPath();
    const firstRun = createDatabaseBackedScreenApp(dbPath);

    testArtifacts.push({ dir, close: firstRun.close });

    const originalDisplay = createSocket();
    firstRun.syncEngine.handleOpen(originalDisplay, {
      connectionType: "display",
      requestedClientId: "display-restart"
    });
    firstRun.syncEngine.handleClose(originalDisplay);
    firstRun.close();

    const secondRun = createDatabaseBackedScreenApp(dbPath);
    testArtifacts[0] = { dir, close: secondRun.close };

    const reconnectedDisplay = createSocket();
    secondRun.syncEngine.handleOpen(reconnectedDisplay, {
      connectionType: "display",
      requestedClientId: "display-restart"
    });

    const newDisplay = createSocket();
    secondRun.syncEngine.handleOpen(newDisplay, {
      connectionType: "display",
      requestedClientId: "display-new-after-restart"
    });

    const response = await secondRun.app.request("/api/screens");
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
        screenId: "display-restart",
        screenName: "Display 1",
        assignedTemplate: "main-projector",
        connectionStatus: "online",
        clientId: "display-restart"
      },
      {
        screenId: "display-new-after-restart",
        screenName: "Display 2",
        assignedTemplate: "main-projector",
        connectionStatus: "online",
        clientId: "display-new-after-restart"
      }
    ]);
  });

  test("preserves renamed screen records across a full app restart", async () => {
    const { dir, dbPath } = createTempDbPath();
    const firstRun = createDatabaseBackedScreenApp(dbPath);

    testArtifacts.push({ dir, close: firstRun.close });

    const originalDisplay = createSocket();
    firstRun.syncEngine.handleOpen(originalDisplay, {
      connectionType: "display",
      requestedClientId: "display-main-projector"
    });

    await firstRun.app.request("/api/screens/display-main-projector/name", {
      method: "PUT",
      headers: {
        "content-type": "application/json"
      },
      body: JSON.stringify({
        screenName: "Main Projector"
      })
    });

    await firstRun.app.request("/api/screens/display-main-projector/template", {
      method: "PUT",
      headers: {
        "content-type": "application/json"
      },
      body: JSON.stringify({
        assignedTemplate: "stage-monitor"
      })
    });

    firstRun.syncEngine.handleClose(originalDisplay);
    firstRun.close();

    const secondRun = createDatabaseBackedScreenApp(dbPath);
    testArtifacts[0] = { dir, close: secondRun.close };

    const reconnectedDisplay = createSocket();
    secondRun.syncEngine.handleOpen(reconnectedDisplay, {
      connectionType: "display",
      requestedClientId: "display-main-projector"
    });

    const additionalDisplay = createSocket();
    secondRun.syncEngine.handleOpen(additionalDisplay, {
      connectionType: "display",
      requestedClientId: "display-stage-left"
    });

    const response = await secondRun.app.request("/api/screens");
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
        screenId: "display-stage-left",
        screenName: "Display 2",
        assignedTemplate: "main-projector",
        connectionStatus: "online",
        clientId: "display-stage-left"
      },
      {
        screenId: "display-main-projector",
        screenName: "Main Projector",
        assignedTemplate: "stage-monitor",
        connectionStatus: "online",
        clientId: "display-main-projector"
      }
    ]);
  });
});
