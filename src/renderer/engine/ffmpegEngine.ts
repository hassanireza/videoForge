import { FFmpeg } from "@ffmpeg/ffmpeg";
import { toBlobURL } from "@ffmpeg/util";
import type { MediaProbe } from "../../shared/types";

/**
 * ffmpeg.wasm (single-thread core). It needs no SharedArrayBuffer / COOP+COEP
 * headers, so it works on GitHub Pages and inside iOS Safari PWAs.
 *
 * Memory policy: the WebAssembly heap never shrinks, so every job gets a fresh
 * instance and `terminate()` throws the whole worker (and its heap) away.
 * The *files* for the core are fetched once and cached as blob URLs.
 */

let coreURLs: Promise<{ coreURL: string; wasmURL: string }> | null = null;

function loadCoreURLs(onStatus?: (s: string) => void) {
  if (!coreURLs) {
    const base = new URL("ffmpeg/", document.baseURI).href;
    onStatus?.("Downloading video engine (first time only)…");
    coreURLs = (async () => ({
      coreURL: await toBlobURL(base + "ffmpeg-core.js", "text/javascript"),
      wasmURL: await toBlobURL(base + "ffmpeg-core.wasm", "application/wasm"),
    }))().catch((e) => {
      coreURLs = null;
      throw new Error("Could not load the video engine. Check your connection and try again.");
    });
  }
  return coreURLs;
}

export interface WasmRunOptions {
  inputs: { name: string; file: File }[];
  args: string[];
  outName: string;
  mime: string;
  totalSec: number;
  onProgress: (percent: number) => void;
  onStatus?: (s: string) => void;
  signal: AbortSignal;
}

function withName(file: File, name: string): File {
  // Wrapping a File in a File is zero-copy (blob reference), no RAM duplication.
  return new File([file], name, { type: file.type });
}

async function boot(onStatus?: (s: string) => void): Promise<FFmpeg> {
  const urls = await loadCoreURLs(onStatus);
  const ff = new FFmpeg();
  await ff.load(urls);
  return ff;
}

export async function runWasm(o: WasmRunOptions): Promise<Blob> {
  const ff = await boot(o.onStatus);
  const abort = () => ff.terminate();
  if (o.signal.aborted) {
    ff.terminate();
    throw new Error("Cancelled");
  }
  o.signal.addEventListener("abort", abort, { once: true });
  try {
    ff.on("progress", ({ progress, time }) => {
      const byTime = o.totalSec > 0 && time > 0 ? time / 1_000_000 / o.totalSec : 0;
      const p = Math.max(byTime, progress > 0 && progress <= 1 ? progress : 0);
      o.onProgress(Math.min(99, Math.round(p * 100)));
    });
    await ff.createDir("/in");
    // WORKERFS reads straight from the File on disk: a 2 GB video does not need 2 GB of RAM.
    await ff.mount("WORKERFS" as never, { files: o.inputs.map((i) => withName(i.file, i.name)) }, "/in");
    const rewritten = o.args.map((a) => (o.inputs.some((i) => i.name === a) ? `/in/${a}` : a));
    o.onStatus?.("Encoding…");
    const code = await ff.exec(rewritten);
    if (o.signal.aborted) throw new Error("Cancelled");
    if (code !== 0) throw new Error("ffmpeg could not process this file (exit " + code + ").");
    const data = await ff.readFile(o.outName);
    if (typeof data === "string" || data.byteLength === 0) throw new Error("The engine produced an empty file.");
    return new Blob([data as BlobPart], { type: o.mime });
  } catch (e) {
    if (o.signal.aborted) throw new Error("Cancelled");
    throw e instanceof Error ? e : new Error(String(e));
  } finally {
    o.signal.removeEventListener("abort", abort);
    ff.terminate();
  }
}

/** Fallback probe: parse the banner ffmpeg prints for `-i file`. */
export async function probeWithFfmpeg(file: File): Promise<MediaProbe | null> {
  let ff: FFmpeg | null = null;
  try {
    ff = await boot();
    const lines: string[] = [];
    ff.on("log", ({ message }) => lines.push(message));
    await ff.createDir("/in");
    await ff.mount("WORKERFS" as never, { files: [withName(file, "probe")] }, "/in");
    await ff.exec(["-hide_banner", "-i", "/in/probe"]).catch(() => 1);
    const text = lines.join("\n");
    const dur = /Duration:\s*(\d+):(\d+):(\d+(?:\.\d+)?)/.exec(text);
    const vid = /Stream #\d+:\d+.*?Video:\s*([\w]+).*?(\d{2,5})x(\d{2,5})/.exec(text);
    const hasAudio = /Stream #\d+:\d+.*?Audio:/.test(text);
    if (!dur && !vid && !hasAudio) return null;
    return {
      durationSec: dur ? +dur[1] * 3600 + +dur[2] * 60 + +dur[3] : 0,
      width: vid ? +vid[2] : 0,
      height: vid ? +vid[3] : 0,
      hasVideo: !!vid,
      hasAudio,
      videoCodec: vid ? vid[1] : "",
    };
  } catch {
    return null;
  } finally {
    ff?.terminate();
  }
}
