import { readFileSync } from "node:fs";
import { networkInterfaces } from "node:os";
import { defineConfig } from "vite";
import { sveltekit } from "@sveltejs/kit/vite";
import { svelteTesting } from "@testing-library/svelte/vite";
import { resolveDisplayShellResponse } from "./src/lib/utils/display-shell";

const displayShellHtml = readFileSync(new URL("../display/public/index.html", import.meta.url), "utf8");

const DISPLAY_UPSTREAM_URL = "http://localhost:4100/display";

const manualChunksForClientBuild = (id: string) => {
  if (
    id.includes("node_modules/svelte/src/index-client.js") ||
    id.includes("node_modules/svelte/src/internal/client/")
  ) {
    return "svelte-client";
  }

  return undefined;
};

const resolveLanShareHost = (): string | null => {
  const interfaces = networkInterfaces();

  for (const addresses of Object.values(interfaces)) {
    for (const address of addresses ?? []) {
      if (address.internal || address.family !== "IPv4") {
        continue;
      }

      if (address.address.startsWith("169.254.")) {
        continue;
      }

      return address.address;
    }
  }

  return null;
};

const proxyDisplayShell = async (requestMethod: string | undefined, requestUrl: string | undefined) => {
  return resolveDisplayShellResponse({
    requestMethod,
    requestUrl,
    fallbackHtml: displayShellHtml,
    fetchUpstream: () =>
      fetch(DISPLAY_UPSTREAM_URL, {
        headers: { accept: "text/html" },
        signal: AbortSignal.timeout(750)
      })
  });
};

const createDisplayShellPlugin = () => ({
  name: "worship-presenter-display-shell",
  configureServer(server: { middlewares: { use: (handler: (req: { method?: string; url?: string }, res: { statusCode?: number; setHeader: (name: string, value: string) => void; end: (body: string) => void }, next: () => void) => void | Promise<void>) => void } }) {
    server.middlewares.use(async (req, res, next) => {
      const response = await proxyDisplayShell(req.method, req.url);

      if (!response) {
        next();
        return;
      }

      res.statusCode = response.status;
      res.setHeader("content-type", response.contentType);
      res.end(response.body);
    });
  },
  configurePreviewServer(server: { middlewares: { use: (handler: (req: { method?: string; url?: string }, res: { statusCode?: number; setHeader: (name: string, value: string) => void; end: (body: string) => void }, next: () => void) => void | Promise<void>) => void } }) {
    server.middlewares.use(async (req, res, next) => {
      const response = await proxyDisplayShell(req.method, req.url);

      if (!response) {
        next();
        return;
      }

      res.statusCode = response.status;
      res.setHeader("content-type", response.contentType);
      res.end(response.body);
    });
  }
});

export default defineConfig({
  build: {
    rollupOptions: {
      output: {
        manualChunks: manualChunksForClientBuild
      }
    }
  },
  define: {
    __WORSHIP_PRESENTER_DEV_LAN_HOST__: JSON.stringify(resolveLanShareHost())
  },
  plugins: [sveltekit(), svelteTesting(), createDisplayShellPlugin()],
  server: {
    host: true,
    port: 4101,
    strictPort: true,
    proxy: {
      "/api": {
        target: "http://localhost:4100",
        changeOrigin: true
      },
      "/media": {
        target: "http://localhost:4100",
        changeOrigin: true
      },
      "/ws": {
        target: "ws://localhost:4100",
        ws: true,
        changeOrigin: true
      }
    }
  },
  preview: {
    host: true,
    port: 4101,
    strictPort: true
  }
});
