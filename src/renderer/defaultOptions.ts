import type { OperationKind, OperationOptions } from "../shared/types";

export function defaultOptionsFor(kind: OperationKind): OperationOptions {
  switch (kind) {
    case "convert":
      return { kind, format: "h264", preset: "2" };
    case "changeSpeed":
      return { kind, rate: 1, preservePitch: true };
    case "panCrop":
      return { kind, aspect: "9:16", direction: "ltr", height: 1080, quality: "fast" };
    case "mergeMusic":
      return { kind, music: null };
    case "muteVideo":
      return { kind };
    case "extractAudio":
      return { kind, bitrate: "192k", mono: false };
  }
}
