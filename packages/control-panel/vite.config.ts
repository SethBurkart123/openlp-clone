import { defineConfig } from "vite";
import { sveltekit } from "@sveltejs/kit/vite";
import { svelteTesting } from "@testing-library/svelte/vite";

export default defineConfig({
  plugins: [sveltekit(), svelteTesting()],
  server: {
    port: 4101,
    strictPort: true,
    proxy: {
      "/api": {
        target: "http://localhost:4100",
        changeOrigin: true
      },
      "/ws": {
        target: "ws://localhost:4100",
        ws: true,
        changeOrigin: true
      },
      "/display": {
        target: "http://localhost:4100",
        changeOrigin: true
      }
    }
  },
  preview: {
    port: 4101,
    strictPort: true
  }
});
