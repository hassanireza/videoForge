/**
 * Shared contracts for VideoForge (mobile web edition).
 * Everything runs in the browser: inputs are `File` objects, outputs are `Blob`s.
 */

export type OperationKind =
  | "convert"
  | "extractAudio"
  | "muteVideo"
  | "panCrop"
  | "mergeMusic"
  | "changeSpeed";

export interface MediaProbe {
  durationSec: number;
  width: number;
  height: number;
  hasVideo: boolean;
  hasAudio: boolean;
  videoCodec: string;
}

/**
 * Output choices. AV1 is only offered through the phone's hardware encoder
 * (WebCodecs) and AVIF was replaced by animated WebP, because the WebAssembly
 * ffmpeg build ships libwebp but no AV1 encoder.
 */
export const CONVERT_FORMATS = [
  { key: "h265", label: "H.265 · MP4", hint: "Smallest files, modern phones" },
  { key: "h264", label: "H.264 · MP4", hint: "Plays everywhere" },
  { key: "vp9", label: "VP9 · WebM", hint: "Open codec for the web" },
  { key: "av1", label: "AV1 · WebM", hint: "Best compression, needs hardware support" },
  { key: "webp", label: "Animated WebP", hint: "Small looping image, no audio" },
  { key: "gif", label: "GIF", hint: "Legacy loop, big files, no audio" },
] as const;
export type ConvertFormatKey = (typeof CONVERT_FORMATS)[number]["key"];

export const CONVERT_PRESETS = [
  { key: "1", label: "Ultra compress", hint: "Smallest file" },
  { key: "2", label: "Balanced", hint: "Recommended" },
  { key: "3", label: "High quality", hint: "Minimal loss" },
  { key: "4", label: "Near lossless", hint: "Largest file" },
] as const;
export type ConvertPresetKey = (typeof CONVERT_PRESETS)[number]["key"];

export type PanDirection = "ltr" | "rtl";

export interface ConvertOptions {
  kind: "convert";
  format: ConvertFormatKey;
  preset: ConvertPresetKey;
}
export interface ExtractAudioOptions {
  kind: "extractAudio";
  bitrate: "96k" | "128k" | "192k" | "256k" | "320k";
  mono: boolean;
}
export interface MuteVideoOptions {
  kind: "muteVideo";
}
export interface PanCropOptions {
  kind: "panCrop";
  aspect: string;
  direction: PanDirection;
  /** Output height in px. Phones encode in WebAssembly, so 1080 is the default. */
  height: number;
  quality: "fast" | "balanced" | "best";
}
export interface MergeMusicOptions {
  kind: "mergeMusic";
  music: File | null;
}
export interface ChangeSpeedOptions {
  kind: "changeSpeed";
  rate: number;
  preservePitch: boolean;
}

export type OperationOptions =
  | ConvertOptions
  | ExtractAudioOptions
  | MuteVideoOptions
  | PanCropOptions
  | MergeMusicOptions
  | ChangeSpeedOptions;

export type EngineKind = "fast" | "wasm";
