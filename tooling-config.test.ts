import { describe, expect, test } from "bun:test";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const repoRoot = import.meta.dir;

const readText = (relativePath: string) => readFileSync(join(repoRoot, relativePath), "utf8");
const readJson = <T>(relativePath: string): T => JSON.parse(readText(relativePath)) as T;

const resolveBuildTsconfigPath = (buildScript: string): string | null => {
  const match = buildScript.match(/tsc -p\s+(\S+)/);

  return match ? match[1] : null;
};

const hasBuildSurface = (relativeDir: string): boolean => {
  if (existsSync(join(repoRoot, relativeDir, "vite.config.ts"))) {
    return true;
  }

  const tsconfigPath = join(repoRoot, relativeDir, "tsconfig.json");

  if (!existsSync(tsconfigPath)) {
    return false;
  }

  const tsconfig = JSON.parse(readFileSync(tsconfigPath, "utf8")) as {
    compilerOptions?: { outDir?: string };
  };

  return typeof tsconfig.compilerOptions?.outDir === "string" && tsconfig.compilerOptions.outDir.length > 0;
};

const listWorkspacePackageJsonPaths = () => {
  const packageDirs = ["packages", "packages/plugins"];

  return packageDirs.flatMap((relativeDir) => {
    const absoluteDir = join(repoRoot, relativeDir);

    return readdirSync(absoluteDir, { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .map((entry) => join(relativeDir, entry.name, "package.json"))
      .filter((packageJsonPath) => existsSync(join(repoRoot, packageJsonPath)));
  });
};

const hasTestFiles = (relativeDir: string): boolean => {
  const absoluteDir = join(repoRoot, relativeDir);

  for (const entry of readdirSync(absoluteDir, { withFileTypes: true })) {
    const relativePath = join(relativeDir, entry.name);

    if (entry.isDirectory()) {
      if (hasTestFiles(relativePath)) {
        return true;
      }

      continue;
    }

    if (entry.name.endsWith(".test.ts") || entry.name.endsWith(".vitest.ts")) {
      return true;
    }
  }

  return false;
};

describe("developer tooling configuration", () => {
  test("root package scripts expose workspace tooling commands", () => {
    const packageJson = readJson<{
      scripts?: Record<string, string>;
      devDependencies?: Record<string, string>;
    }>("package.json");
    const testScript = packageJson.scripts?.test ?? "";

    expect(packageJson.devDependencies?.turbo).toBeString();
    expect(packageJson.scripts).toMatchObject({
      dev: expect.any(String),
      build: expect.any(String),
      test: expect.any(String),
      typecheck: expect.any(String),
      lint: expect.any(String),
      setup: expect.any(String),
      "dev:server": expect.any(String),
      "dev:control-panel": expect.any(String)
    });

    expect(testScript).toContain("tooling-config.test.ts");
    expect(testScript).toContain("turbo run test");
  });

  test("turbo.json defines the required monorepo tasks", () => {
    const turboJson = readJson<{
      tasks?: Record<string, unknown>;
      pipeline?: Record<string, unknown>;
    }>("turbo.json");

    const tasks = turboJson.tasks ?? turboJson.pipeline ?? {};

    expect(tasks).toMatchObject({
      dev: expect.any(Object),
      build: expect.any(Object),
      test: expect.any(Object),
      typecheck: expect.any(Object),
      lint: expect.any(Object)
    });
  });

  test("developer-facing scripts stay portable and workspace-oriented", () => {
    const packageJsonText = readText("package.json");
    const initScript = readText(".factory/init.sh");
    const servicesManifest = readText(".factory/services.yaml");

    for (const text of [packageJsonText, initScript, servicesManifest]) {
      expect(text).not.toContain("/Users/");
      expect(text).not.toContain("/home/");
    }

    expect(initScript).toContain("repo_root");
    expect(initScript).toContain("mkdir -p");
    expect(initScript).toContain("db:migrate");
    expect(initScript).not.toContain("|| true");

    expect(servicesManifest).toContain("setup:");
    expect(servicesManifest).toContain("bun run dev:server");
    expect(servicesManifest).toContain("bun run dev:control-panel");
    expect(servicesManifest).toContain("python3 ./.factory/scripts/stop-dev-server.py 4100");
    expect(servicesManifest).toContain("http://localhost:4100/health");
    expect(servicesManifest).toContain("http://localhost:4101");
    expect(servicesManifest).not.toContain("lsof -ti :4100 | xargs kill");
  });

  test("buildable workspace packages expose turbo-compatible build, test, and lint scripts", () => {
    const buildablePackages: string[] = [];

    for (const packageJsonPath of listWorkspacePackageJsonPaths()) {
      const packageJson = readJson<{ scripts?: Record<string, string> }>(packageJsonPath);
      const packageDir = packageJsonPath.replace(/\/package\.json$/, "");

      expect(packageJson.scripts?.typecheck).toBeString();
      expect(packageJson.scripts?.lint).toBeString();

      if (hasBuildSurface(packageDir)) {
        buildablePackages.push(packageDir);
        expect(packageJson.scripts?.build).toBeString();
      }

      if (hasTestFiles(packageDir)) {
        expect(packageJson.scripts?.test).toBeString();
      }
    }

    expect(buildablePackages).toContain("packages/control-panel");
    expect(buildablePackages.length).toBeGreaterThan(1);
  });

  test("tsc-based package builds keep test files out of dist outputs", () => {
    for (const packageJsonPath of listWorkspacePackageJsonPaths()) {
      const packageJson = readJson<{ scripts?: Record<string, string> }>(packageJsonPath);
      const packageDir = packageJsonPath.replace(/\/package\.json$/, "");
      const buildScript = packageJson.scripts?.build;

      if (!buildScript?.startsWith("tsc -p ") || !hasTestFiles(packageDir)) {
        continue;
      }

      const buildTsconfigPath = resolveBuildTsconfigPath(buildScript);

      expect(buildTsconfigPath).toBe("tsconfig.build.json");

      const buildTsconfig = readJson<{
        include?: string[];
        exclude?: string[];
      }>(join(packageDir, buildTsconfigPath!));

      const excludes = buildTsconfig.exclude ?? [];
      const includes = buildTsconfig.include ?? [];

      expect(
        excludes.some((pattern) => pattern.includes(".test.")) ||
          excludes.some((pattern) => pattern.includes(".vitest.")) ||
          excludes.some((pattern) => pattern.startsWith("test/")) ||
          includes.every((pattern) => !pattern.startsWith("test/"))
      ).toBe(true);
    }
  });

  test("control-panel test script uses the Node-backed Vitest entrypoint", () => {
    const controlPanelPackageJson = readJson<{ scripts?: Record<string, string> }>("packages/control-panel/package.json");

    expect(controlPanelPackageJson.scripts?.test).toBe(
      "node ../../node_modules/vitest/vitest.mjs run --config ./vitest.config.ts"
    );
  });

  test("control-panel build keeps Svelte client internals in one client chunk", () => {
    const viteConfigText = readText("packages/control-panel/vite.config.ts");

    expect(viteConfigText).toContain("manualChunksForClientBuild");
    expect(viteConfigText).toContain("node_modules/svelte/src/index-client.js");
    expect(viteConfigText).toContain("node_modules/svelte/src/internal/client/");
    expect(viteConfigText).toContain("manualChunks: manualChunksForClientBuild");
  });
});
