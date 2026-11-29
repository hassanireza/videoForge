import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { fileURLToPath } from "node:url";

export default defineConfig({
  root: "src/renderer",
  // Relative base works on GitHub Pages sub-paths, custom domains and localhost.
  base: "./",
  publicDir: fileURLToPath(new URL("./public", import.meta.url)),
  plugins: [react()],
  // ffmpeg.wasm spawns its own module worker; pre-bundling breaks its URL resolution.
  optimizeDeps: { exclude: ["@ffmpeg/ffmpeg", "@ffmpeg/util"] },
  worker: { format: "es" },
  server: { port: 5173, host: true },
  build: { outDir: "../../dist", emptyOutDir: true, target: "es2022" },
});
