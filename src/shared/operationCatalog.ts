import type { OperationKind } from "./types";

export interface OperationMeta {
  kind: OperationKind;
  title: string;
  desc: string;
  suffix: string;
  /** Output extension incl. dot, or null when it depends on the options. */
  defaultExt: string | null;
  needsSecondFile: boolean;
  supportsBatch: boolean;
}

export const OPERATIONS: OperationMeta[] = [
  { kind: "convert", title: "Convert", desc: "H.265, H.264, VP9, AV1, WebP or GIF", suffix: "_converted", defaultExt: null, needsSecondFile: false, supportsBatch: true },
  { kind: "changeSpeed", title: "Speed", desc: "Slow down or speed up, pitch preserved", suffix: "_speed", defaultExt: ".mp4", needsSecondFile: false, supportsBatch: true },
  { kind: "panCrop", title: "Pan & Crop", desc: "Reframe to 9:16, 1:1… with an animated pan", suffix: "_panned", defaultExt: ".mp4", needsSecondFile: false, supportsBatch: true },
  { kind: "mergeMusic", title: "Add Music", desc: "Lay a track under the video", suffix: "_with_music", defaultExt: ".mp4", needsSecondFile: true, supportsBatch: false },
  { kind: "muteVideo", title: "Mute", desc: "Remove the audio track", suffix: "_no_audio", defaultExt: ".mp4", needsSecondFile: false, supportsBatch: true },
  { kind: "extractAudio", title: "Extract Audio", desc: "Pull a clean MP3 out of a video", suffix: "", defaultExt: ".mp3", needsSecondFile: false, supportsBatch: true },
];

export function operationMeta(kind: OperationKind): OperationMeta {
  return OPERATIONS.find((o) => o.kind === kind)!;
}
