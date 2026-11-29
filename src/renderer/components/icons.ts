import { ArrowLeftRight, AudioLines, Crop, Gauge, Music, VolumeX, type LucideIcon } from "lucide-react";
import type { OperationKind } from "../../shared/types";

export const OP_ICONS: Record<OperationKind, LucideIcon> = {
  convert: ArrowLeftRight,
  changeSpeed: Gauge,
  panCrop: Crop,
  mergeMusic: Music,
  muteVideo: VolumeX,
  extractAudio: AudioLines,
};
