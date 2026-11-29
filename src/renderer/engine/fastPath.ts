import {
  ALL_FORMATS,
  BlobSource,
  BufferTarget,
  Conversion,
  Input,
  Mp4OutputFormat,
  Output,
  QUALITY_HIGH,
  QUALITY_LOW,
  QUALITY_MEDIUM,
  QUALITY_VERY_HIGH,
  WebMOutputFormat,
  canEncodeVideo,
} from "mediabunny";
import type { ConvertOptions, MediaProbe, OperationOptions } from "../../shared/types";

/**
 * Hardware path: WebCodecs uses the phone's video encoder chip, which is
 * 10-50x faster than WebAssembly and barely warms the battery. Only simple
 * jobs go this way (Convert, Mute). Anything unsupported returns `null` from
 * `tryFast()` and the caller transparently falls back to ffmpeg.wasm.
 */

export interface FastResult {
  blob: Blob;
  ext: string;
  mime: string;
}

const QUALITY = { "1": QUALITY_LOW, "2": QUALITY_MEDIUM, "3": QUALITY_HIGH, "4": QUALITY_VERY_HIGH } as const;

const CODEC: Record<string, { video: "avc" | "hevc" | "vp9" | "av1"; webm: boolean } | undefined> = {
  h264: { video: "avc", webm: false },
  h265: { video: "hevc", webm: false },
  vp9: { video: "vp9", webm: true },
  av1: { video: "av1", webm: true },
};

export const FAST_SUPPORTED = typeof VideoEncoder !== "undefined" && typeof VideoDecoder !== "undefined";

/** Can this device hardware-encode the requested convert format? */
export async function canFastEncode(format: ConvertOptions["format"]): Promise<boolean> {
  const c = CODEC[format];
  if (!FAST_SUPPORTED || !c) return false;
  try {
    return await canEncodeVideo(c.video);
  } catch {
    return false;
  }
}

export function wantsFast(opts: OperationOptions): boolean {
  if (!FAST_SUPPORTED) return false;
  if (opts.kind === "muteVideo") return true;
  if (opts.kind === "convert") return !!CODEC[opts.format];
  return false;
}

export class FastUnavailable extends Error {}

export async function runFast(
  file: File,
  opts: OperationOptions,
  probe: MediaProbe,
  inputExt: string,
  onProgress: (percent: number) => void,
  signal: AbortSignal
): Promise<FastResult> {
  let webm: boolean;
  let conversionOpts: Record<string, unknown>;

  if (opts.kind === "muteVideo") {
    webm = inputExt === "webm";
    conversionOpts = { audio: { discard: true } };
  } else if (opts.kind === "convert") {
    const c = CODEC[opts.format];
    if (!c) throw new FastUnavailable("format");
    if (!(await canFastEncode(opts.format))) throw new FastUnavailable("no encoder");
    webm = c.webm;
    conversionOpts = { video: { codec: c.video, bitrate: QUALITY[opts.preset] } };
  } else {
    throw new FastUnavailable("operation");
  }

  const input = new Input({ source: new BlobSource(file), formats: ALL_FORMATS });
  const output = new Output({
    format: webm ? new WebMOutputFormat() : new Mp4OutputFormat({ fastStart: "in-memory" }),
    target: new BufferTarget(),
  });

  try {
    const conversion = await Conversion.init({ input, output, ...conversionOpts } as never);
    const c = conversion as unknown as {
      isValid: boolean;
      discardedTracks: { reason: string }[];
      onProgress?: (p: number) => void;
      execute(): Promise<void>;
      cancel(): Promise<void>;
    };
    if (!c.isValid) throw new FastUnavailable("invalid");
    // Something the user did not ask to drop (e.g. audio the phone cannot encode) => let ffmpeg.wasm handle it.
    if (c.discardedTracks.some((t) => t.reason !== "discarded_by_user")) throw new FastUnavailable("discarded");

    c.onProgress = (p) => onProgress(Math.min(99, Math.round(p * 100)));
    const onAbort = () => void c.cancel();
    signal.addEventListener("abort", onAbort, { once: true });
    try {
      await c.execute();
    } finally {
      signal.removeEventListener("abort", onAbort);
    }
    if (signal.aborted) throw new Error("Cancelled");

    const buffer = (output.target as BufferTarget).buffer;
    if (!buffer || buffer.byteLength === 0) throw new FastUnavailable("empty");
    const ext = webm ? "webm" : "mp4";
    void probe;
    return { blob: new Blob([buffer], { type: webm ? "video/webm" : "video/mp4" }), ext, mime: webm ? "video/webm" : "video/mp4" };
  } catch (e) {
    if (signal.aborted) throw new Error("Cancelled");
    if (e instanceof FastUnavailable) throw e;
    // Any WebCodecs failure (decoder error, unsupported profile, memory) => fallback.
    throw new FastUnavailable(e instanceof Error ? e.message : "failed");
  }
}
