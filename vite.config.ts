import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  // Served from the domain root (treyhakanson.com).
  base: "/",
  plugins: [react()],
  build: {
    outDir: "dist",
    emptyOutDir: true,
    // public/assets holds the legacy pages' images and audio, served at
    // /assets. Keep Vite's hashed bundles out of that folder.
    assetsDir: "static",
  },
  server: {
    port: 5174,
  },
});
