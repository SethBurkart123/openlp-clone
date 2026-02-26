import { defineConfig } from "vite";
import { sveltekit } from "@sveltejs/kit/vite";

export default defineConfig({
  plugins: [sveltekit()],
  server: {
    port: 4101,
    strictPort: true
  },
  preview: {
    port: 4101,
    strictPort: true
  }
});
