import { afterEach, describe, expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createApp } from "../src/app";
import { closeDatabaseConnection } from "../src/db/client";
import { initializeDatabase } from "../src/db/migrate";
import { createThemeStore } from "../src/themes/store";

interface TestArtifact {
  dir: string;
  close: () => void;
}

const testArtifacts: TestArtifact[] = [];

const createThemeApp = () => {
  const dir = mkdtempSync(join(tmpdir(), "wp-theme-api-"));
  const dbPath = join(dir, "app.sqlite");

  const connection = initializeDatabase(dbPath);
  const themeStore = createThemeStore(connection.db);
  const { app } = createApp({ themeStore });

  testArtifacts.push({
    dir,
    close: () => closeDatabaseConnection(connection)
  });

  return app;
};

afterEach(() => {
  for (const artifact of testArtifacts.splice(0, testArtifacts.length)) {
    artifact.close();
    rmSync(artifact.dir, { recursive: true, force: true });
  }
});

describe("theme routes", () => {
  test("GET /api/themes returns seeded default theme", async () => {
    const app = createThemeApp();

    const response = await app.request("/api/themes");
    expect(response.status).toBe(200);

    const body = (await response.json()) as { themes: Array<{ isDefault: boolean }> };
    expect(body.themes.length).toBe(1);
    expect(body.themes[0]?.isDefault).toBe(true);
  });

  test("POST /api/themes creates solid theme", async () => {
    const app = createThemeApp();

    const response = await app.request("/api/themes", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        name: "Solid Theme",
        backgroundType: "solid",
        backgroundColor: "#102030",
        fontFamily: "Inter",
        fontSize: 48,
        fontColor: "#ffffff",
        textAlign: "center",
        isDefault: false
      })
    });

    expect(response.status).toBe(201);

    const body = (await response.json()) as { name: string; backgroundType: string };
    expect(body.name).toBe("Solid Theme");
    expect(body.backgroundType).toBe("solid");
  });

  test("POST /api/themes supports gradient backgrounds", async () => {
    const app = createThemeApp();

    const response = await app.request("/api/themes", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        name: "Gradient Theme",
        backgroundType: "gradient",
        backgroundGradient: {
          type: "linear",
          colors: ["#111111", "#222222"],
          angle: 60
        },
        fontFamily: "Inter",
        fontSize: 44,
        fontColor: "#ffffff",
        textAlign: "left",
        isDefault: false
      })
    });

    expect(response.status).toBe(201);

    const body = (await response.json()) as {
      backgroundGradient: { type: string; colors: string[]; angle?: number };
    };
    expect(body.backgroundGradient.type).toBe("linear");
    expect(body.backgroundGradient.colors).toEqual(["#111111", "#222222"]);
    expect(body.backgroundGradient.angle).toBe(60);
  });

  test("GET /api/themes/:id returns created theme", async () => {
    const app = createThemeApp();

    const createResponse = await app.request("/api/themes", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        name: "Lookup Theme",
        backgroundType: "image",
        backgroundImage: "https://example.com/background.jpg",
        fontFamily: "Inter",
        fontSize: 42,
        fontColor: "#ffffff",
        textAlign: "center",
        isDefault: false
      })
    });

    const created = (await createResponse.json()) as { id: string; backgroundImage: string };

    const response = await app.request(`/api/themes/${created.id}`);
    expect(response.status).toBe(200);

    const body = (await response.json()) as { id: string; backgroundImage: string };
    expect(body.id).toBe(created.id);
    expect(body.backgroundImage).toBe("https://example.com/background.jpg");
  });

  test("PUT /api/themes/:id can promote a theme to default and keeps exactly one default", async () => {
    const app = createThemeApp();

    const createResponse = await app.request("/api/themes", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        name: "Promoted Theme",
        backgroundType: "solid",
        backgroundColor: "#151515",
        fontFamily: "Inter",
        fontSize: 40,
        fontColor: "#ffffff",
        textAlign: "center",
        isDefault: false
      })
    });

    const created = (await createResponse.json()) as { id: string };

    const updateResponse = await app.request(`/api/themes/${created.id}`, {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        name: "Promoted Theme",
        backgroundType: "solid",
        backgroundColor: "#151515",
        fontFamily: "Inter",
        fontSize: 40,
        fontColor: "#ffffff",
        textAlign: "center",
        isDefault: true
      })
    });

    expect(updateResponse.status).toBe(200);

    const listResponse = await app.request("/api/themes");
    const listBody = (await listResponse.json()) as { themes: Array<{ id: string; isDefault: boolean }> };

    const defaultThemes = listBody.themes.filter((theme) => theme.isDefault);
    expect(defaultThemes).toHaveLength(1);
    expect(defaultThemes[0]?.id).toBe(created.id);
  });

  test("DELETE /api/themes/:id reassigns default when deleting current default", async () => {
    const app = createThemeApp();

    const createResponse = await app.request("/api/themes", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        name: "Secondary Theme",
        backgroundType: "solid",
        backgroundColor: "#1a1a1a",
        fontFamily: "Inter",
        fontSize: 42,
        fontColor: "#ffffff",
        textAlign: "center",
        isDefault: false
      })
    });

    expect(createResponse.status).toBe(201);

    const initialListResponse = await app.request("/api/themes");
    const initialList = (await initialListResponse.json()) as { themes: Array<{ id: string; isDefault: boolean }> };

    const defaultTheme = initialList.themes.find((theme) => theme.isDefault);
    if (!defaultTheme) {
      throw new Error("Expected default theme to exist");
    }

    const deleteResponse = await app.request(`/api/themes/${defaultTheme.id}`, {
      method: "DELETE"
    });

    expect(deleteResponse.status).toBe(200);

    const listResponse = await app.request("/api/themes");
    const listBody = (await listResponse.json()) as { themes: Array<{ id: string; isDefault: boolean }> };

    const defaultThemes = listBody.themes.filter((theme) => theme.isDefault);
    expect(defaultThemes).toHaveLength(1);
  });

  test("DELETE /api/themes/:id reseeds a default theme if last theme is deleted", async () => {
    const app = createThemeApp();

    const listResponse = await app.request("/api/themes");
    const listBody = (await listResponse.json()) as { themes: Array<{ id: string; isDefault: boolean }> };

    const onlyTheme = listBody.themes[0];
    if (!onlyTheme) {
      throw new Error("Expected seeded default theme");
    }

    const deleteResponse = await app.request(`/api/themes/${onlyTheme.id}`, {
      method: "DELETE"
    });
    expect(deleteResponse.status).toBe(200);

    const reseededResponse = await app.request("/api/themes");
    const reseededBody = (await reseededResponse.json()) as { themes: Array<{ isDefault: boolean }> };
    expect(reseededBody.themes).toHaveLength(1);
    expect(reseededBody.themes[0]?.isDefault).toBe(true);
  });

  test("GET /api/themes/:id rejects malformed id", async () => {
    const app = createThemeApp();

    const response = await app.request("/api/themes/1abc");

    expect(response.status).toBe(400);

    const body = (await response.json()) as { error: string };
    expect(body.error).toBe("Invalid theme id");
  });

  test("PUT /api/themes/:id rejects malformed id", async () => {
    const app = createThemeApp();

    const response = await app.request("/api/themes/1abc", {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        name: "Malformed",
        backgroundType: "solid",
        backgroundColor: "#151515",
        fontFamily: "Inter",
        fontSize: 40,
        fontColor: "#ffffff",
        textAlign: "center",
        isDefault: false
      })
    });

    expect(response.status).toBe(400);

    const body = (await response.json()) as { error: string };
    expect(body.error).toBe("Invalid theme id");
  });

  test("DELETE /api/themes/:id rejects malformed id", async () => {
    const app = createThemeApp();

    const response = await app.request("/api/themes/1abc", {
      method: "DELETE"
    });

    expect(response.status).toBe(400);

    const body = (await response.json()) as { error: string };
    expect(body.error).toBe("Invalid theme id");
  });

  test("invalid theme payload returns 400", async () => {
    const app = createThemeApp();

    const response = await app.request("/api/themes", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        name: "Broken Theme",
        backgroundType: "gradient",
        fontFamily: "Inter",
        fontSize: 44,
        fontColor: "#ffffff",
        textAlign: "center"
      })
    });

    expect(response.status).toBe(400);
  });
});
