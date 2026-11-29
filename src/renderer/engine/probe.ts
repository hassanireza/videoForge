import { ALL_FORMATS, BlobSource, Input } from "mediabunny";
import type { MediaProbe } from "../../shared/types";
import { probeWithFfmpeg } from "./ffmpegEngine";

/**
 * Reads container metadata without decoding anything and without loading
 * the heavy ffmpeg core. Falls back to ffmpeg's own banner for formats the
 * lightweight parser does not know.
 */
export async function probeFile(file: File): Promise<MediaProbe | null> {
  const input = new Input({ source: new BlobSource(file), formats: ALL_FORMATS });
  try {
    const [v, a, dur] = await Promise.all([
      input.getPrimaryVideoTrack(),
      input.getPrimaryAudioTrack(),
      input.computeDuration(),
    ]);
    if (!v && !a) throw new Error("no tracks");
    return {
      durationSec: Number.isFinite(dur) ? dur : 0,
      width: v ? v.displayWidth : 0,
      height: v ? v.displayHeight : 0,
      hasVideo: !!v,
      hasAudio: !!a,
      videoCodec: v?.codec ?? "",
    };
  } catch {
    return probeWithFfmpeg(file);
  } finally {
    try {
      (input as unknown as { dispose?: () => void }).dispose?.();
    } catch {
      /* older versions have no dispose */
    }
  }
}
