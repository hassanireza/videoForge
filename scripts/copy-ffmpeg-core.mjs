// Copies the ffmpeg.wasm single-thread core from node_modules into public/ffmpeg
// so it is served from our own origin (offline-capable, no CDN dependency).
import { cpSync, existsSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const src = join(root, "node_modules", "@ffmpeg", "core", "dist", "esm");
const dest = join(root, "public", "ffmpeg");

if (!existsSync(src)) {
  console.error("[copy-ffmpeg-core] @ffmpeg/core not installed. Run `npm install` first.");
  process.exit(1);
}
mkdirSync(dest, { recursive: true });
for (const f of ["ffmpeg-core.js", "ffmpeg-core.wasm"]) cpSync(join(src, f), join(dest, f));
console.log("[copy-ffmpeg-core] copied ffmpeg-core.{js,wasm} to public/ffmpeg");
