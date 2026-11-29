import type {
  ChangeSpeedOptions,
  ConvertOptions,
  ExtractAudioOptions,
  MediaProbe,
  OperationOptions,
  PanCropOptions,
} from "../../shared/types";

/** Names inside ffmpeg's virtual filesystem (never the user's file names). */
export const IN_MAIN = "in0";
export const IN_MUSIC = "in1";

export interface BuiltJob {
  /** Arguments excluding the leading "-y"/input; full list ready for exec(). */
  args: (inputs: { main: string; music?: string }, out: string) => string[];
  /** Duration of the *output*, used for progress. */
  outDurationSec: number;
  /** Extension of the output without dot. */
  ext: string;
  mime: string;
  needsAudio?: boolean;
}

const BASE_CRF: Record<string, number> = { h265: 24, h264: 21, vp9: 32 };
const CRF_OFFSET: Record<string, number> = { "1": 4, "2": 0, "3": -4, "4": -8 };
const AUDIO_BITRATE: Record<string, string> = { "1": "96k", "2": "128k", "3": "192k", "4": "256k" };

/**
 * Phones encode in WebAssembly on one thread, so the x264/x265 presets are
 * tuned for speed rather than the desktop "slow" defaults.
 */
const WASM_PRESET: Record<string, string> = { "1": "faster", "2": "veryfast", "3": "veryfast", "4": "faster" };

function buildAtempoChain(rate: number): string {
  const stages: number[] = [];
  let remaining = rate;
  while (remaining < 0.5 || remaining > 2) {
    if (remaining > 2) {
      stages.push(2);
      remaining /= 2;
    } else {
      stages.push(0.5);
      remaining /= 0.5;
    }
  }
  stages.push(remaining);
  return stages.map((s) => `atempo=${s.toFixed(6)}`).join(",");
}

function even(n: number): number {
  const r = Math.round(n);
  return r % 2 === 0 ? r : r - 1;
}

export function buildJob(opts: OperationOptions, probe: MediaProbe, inputExt: string): BuiltJob {
  switch (opts.kind) {
    case "convert":
      return buildConvert(opts, probe);
    case "extractAudio":
      return buildExtract(opts, probe);
    case "muteVideo": {
      if (!probe.hasVideo) throw new Error("No video stream found in this file.");
      const webm = inputExt === "webm";
      return {
        ext: webm ? "webm" : "mp4",
        mime: webm ? "video/webm" : "video/mp4",
        outDurationSec: probe.durationSec,
        args: (i, o) => ["-y", "-i", i.main, "-map", "0:v:0", "-c:v", "copy", "-an", ...(webm ? [] : ["-movflags", "+faststart"]), o],
      };
    }
    case "changeSpeed":
      return buildSpeed(opts, probe);
    case "panCrop":
      return buildPanCrop(opts, probe);
    case "mergeMusic": {
      if (!probe.hasVideo) throw new Error("No video stream found in this file.");
      if (!opts.music) throw new Error("Choose a music file first.");
      const d = probe.durationSec;
      if (!d) throw new Error("Could not read the video duration.");
      return {
        ext: "mp4",
        mime: "video/mp4",
        outDurationSec: d,
        args: (i, o) => [
          "-y", "-i", i.main, "-i", i.music!,
          "-filter_complex", "[1:a]apad[aud]",
          "-map", "0:v:0", "-map", "[aud]",
          "-c:v", "copy", "-c:a", "aac", "-b:a", "192k",
          "-t", d.toFixed(3), "-shortest",
          "-movflags", "+faststart", o,
        ],
      };
    }
  }
}

function buildConvert(opts: ConvertOptions, probe: MediaProbe): BuiltJob {
  if (!probe.hasVideo) throw new Error("No video stream found in this file.");
  const audio = probe.hasAudio;
  const ab = AUDIO_BITRATE[opts.preset];
  const preset = WASM_PRESET[opts.preset];
  const common = (i: { main: string }) => ["-y", "-i", i.main, "-map", "0:v:0", ...(audio ? ["-map", "0:a:0?"] : [])];
  const dur = probe.durationSec;

  switch (opts.format) {
    case "h265": {
      const crf = Math.max(0, BASE_CRF.h265 + CRF_OFFSET[opts.preset]);
      return { ext: "mp4", mime: "video/mp4", outDurationSec: dur, args: (i, o) => [
        ...common(i), "-c:v", "libx265", "-crf", String(crf), "-preset", preset, "-tag:v", "hvc1",
        "-pix_fmt", "yuv420p", "-movflags", "+faststart",
        ...(audio ? ["-c:a", "aac", "-b:a", ab] : []), o] };
    }
    case "h264": {
      const crf = Math.max(0, BASE_CRF.h264 + CRF_OFFSET[opts.preset]);
      return { ext: "mp4", mime: "video/mp4", outDurationSec: dur, args: (i, o) => [
        ...common(i), "-c:v", "libx264", "-crf", String(crf), "-preset", preset,
        "-pix_fmt", "yuv420p", "-movflags", "+faststart",
        ...(audio ? ["-c:a", "aac", "-b:a", ab] : []), o] };
    }
    case "vp9": {
      const crf = Math.max(0, BASE_CRF.vp9 + CRF_OFFSET[opts.preset]);
      return { ext: "webm", mime: "video/webm", outDurationSec: dur, args: (i, o) => [
        ...common(i), "-c:v", "libvpx-vp9", "-crf", String(crf), "-b:v", "0",
        "-deadline", "realtime", "-cpu-used", "8", "-row-mt", "1", "-pix_fmt", "yuv420p",
        ...(audio ? ["-c:a", "libopus", "-b:a", ab] : []), o] };
    }
    case "av1":
      throw new Error("AV1 needs a hardware encoder, which this phone does not offer. Pick H.265 or VP9.");
    case "webp":
      return { ext: "webp", mime: "image/webp", outDurationSec: dur, args: (i, o) => [
        "-y", "-i", i.main, "-an", "-vf", "fps=12,scale='min(480,iw)':-2:flags=lanczos",
        "-c:v", "libwebp", "-lossless", "0", "-q:v", opts.preset === "1" ? "55" : opts.preset === "2" ? "70" : "85",
        "-loop", "0", "-preset", "picture", o] };
    case "gif":
      return { ext: "gif", mime: "image/gif", outDurationSec: dur, args: (i, o) => [
        "-y", "-i", i.main, "-an", "-filter_complex",
        "fps=15,scale='min(540,iw)':-2:flags=lanczos,split[s0][s1];[s0]palettegen=stats_mode=diff[p];[s1][p]paletteuse=dither=bayer",
        o] };
  }
}

function buildExtract(opts: ExtractAudioOptions, probe: MediaProbe): BuiltJob {
  if (!probe.hasAudio) throw new Error("This file has no audio track.");
  return {
    ext: "mp3",
    mime: "audio/mpeg",
    outDurationSec: probe.durationSec,
    args: (i, o) => [
      "-y", "-i", i.main, "-vn", "-map", "0:a:0",
      "-c:a", "libmp3lame", "-b:a", opts.bitrate, "-ar", "44100",
      "-map_metadata", "0", "-id3v2_version", "3", "-ac", opts.mono ? "1" : "2", o],
  };
}

function buildSpeed(opts: ChangeSpeedOptions, probe: MediaProbe): BuiltJob {
  if (!probe.hasVideo) throw new Error("No video stream found in this file.");
  if (!opts.rate || opts.rate <= 0) throw new Error("Speed must be greater than 0.");
  const v = `setpts=${(1 / opts.rate).toFixed(6)}*PTS`;
  let fc: string;
  let map: string[];
  if (probe.hasAudio && opts.preservePitch) {
    fc = `[0:v]${v}[v];[0:a]${buildAtempoChain(opts.rate)}[a]`;
    map = ["-map", "[v]", "-map", "[a]"];
  } else if (probe.hasAudio) {
    fc = `[0:v]${v}[v];[0:a]asetrate=44100*${opts.rate.toFixed(6)},aresample=44100[a]`;
    map = ["-map", "[v]", "-map", "[a]"];
  } else {
    fc = `[0:v]${v}[v]`;
    map = ["-map", "[v]"];
  }
  return {
    ext: "mp4",
    mime: "video/mp4",
    outDurationSec: probe.durationSec / opts.rate,
    args: (i, o) => [
      "-y", "-i", i.main, "-filter_complex", fc, ...map,
      "-c:v", "libx264", "-preset", "veryfast", "-crf", "20", "-pix_fmt", "yuv420p",
      ...(probe.hasAudio ? ["-c:a", "aac", "-b:a", "192k"] : []),
      "-movflags", "+faststart", o],
  };
}

function buildPanCrop(opts: PanCropOptions, probe: MediaProbe): BuiltJob {
  if (!probe.hasVideo || !probe.width || !probe.height) throw new Error("No video stream found in this file.");
  const duration = probe.durationSec;
  if (!duration) throw new Error("Could not read the video duration.");
  const [aw, ah] = opts.aspect.split(":").map(Number);
  if (!aw || !ah) throw new Error(`Invalid aspect ratio '${opts.aspect}'.`);
  const target = aw / ah;
  const src = probe.width / probe.height;
  const h = even(opts.height);
  const w = even(h * target);
  const horizontal = src > target;
  const scale = horizontal ? `scale=-2:${h}` : `scale=${w}:-2`;
  const t = `min(t,${duration})`;
  const p = opts.direction === "ltr" ? `(${t}/${duration})` : `(1-(${t}/${duration}))`;
  const crop = horizontal
    ? `crop=w=${w}:h=${h}:x='(iw-ow)*${p}':y='(ih-oh)/2'`
    : `crop=w=${w}:h=${h}:x='(iw-ow)/2':y='(ih-oh)*${p}'`;
  const q = { fast: ["veryfast", "23"], balanced: ["fast", "21"], best: ["medium", "18"] }[opts.quality];
  return {
    ext: "mp4",
    mime: "video/mp4",
    outDurationSec: duration,
    args: (i, o) => [
      "-y", "-i", i.main, "-vf", `${scale},${crop},setsar=1`,
      "-c:v", "libx264", "-preset", q[0], "-crf", q[1], "-pix_fmt", "yuv420p",
      "-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart", o],
  };
}
