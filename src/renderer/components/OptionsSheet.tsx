import { useEffect, useRef, useState } from "react";
import { Music, Zap, Cpu } from "lucide-react";
import { CONVERT_FORMATS, CONVERT_PRESETS, type OperationKind, type OperationOptions } from "../../shared/types";
import { operationMeta } from "../../shared/operationCatalog";
import { defaultOptionsFor } from "../defaultOptions";
import { canFastEncode, wantsFast } from "../engine/fastPath";
import { clipLibrary } from "../state/ClipLibrary";
import { jobQueue } from "../state/JobQueueStore";
import { useClipLibrary } from "../state/hooks";
import { Chips, Field, Segmented, Switch } from "./ui";
import { Sheet } from "./Sheet";

const SPEED_PRESETS = [25, 50, 75, 100, 150, 200, 400];
const ASPECTS = ["9:16", "4:5", "1:1", "16:9"];

export function OptionsSheet({ kind, onClose, onSubmitted }: { kind: OperationKind; onClose: () => void; onSubmitted: (n: number) => void }) {
  const meta = operationMeta(kind);
  const { clips, selected } = useClipLibrary();
  const [opts, setOpts] = useState<OperationOptions>(() => defaultOptionsFor(kind));
  const [hw, setHw] = useState<Record<string, boolean>>({});
  const musicInput = useRef<HTMLInputElement>(null);
  const picked = clips.filter((c) => selected.has(c.id));
  const reading = picked.some((c) => c.probing);

  useEffect(() => {
    let alive = true;
    (async () => {
      const r: Record<string, boolean> = {};
      for (const f of ["h264", "h265", "vp9", "av1"] as const) r[f] = await canFastEncode(f);
      if (alive) setHw(r);
    })();
    return () => {
      alive = false;
    };
  }, []);

  let problem = "";
  if (picked.length === 0) problem = "Select at least one clip.";
  else if (!meta.supportsBatch && picked.length !== 1) problem = "This tool works on exactly one clip.";
  else if (opts.kind === "mergeMusic" && !opts.music) problem = "Choose a music file.";
  else if (opts.kind === "convert" && opts.format === "av1" && !hw.av1) problem = "This phone has no AV1 encoder. Pick another format.";
  else if (opts.kind === "changeSpeed" && !(opts.rate > 0)) problem = "Enter a speed above 0.";

  const run = () => {
    jobQueue.submit(picked.map((c) => ({ file: c.file, probe: c.probe, options: opts })));
    clipLibrary.clearSelection();
    onSubmitted(picked.length);
  };

  const engineTag =
    wantsFast(opts) && (opts.kind === "muteVideo" || hw[(opts as { format?: string }).format ?? ""]) ? (
      <span className="tag"><Zap size={10} /> Hardware</span>
    ) : (
      <span className="tag"><Cpu size={10} /> Compatible mode</span>
    );

  return (
    <Sheet
      title={meta.title}
      onClose={onClose}
      footer={
        <>
          {problem && <p className="hint warn" style={{ margin: "0 0 10px" }}>{problem}</p>}
          <button className="btn primary block" disabled={!!problem || reading} onClick={run}>
            {reading ? "Reading clips…" : `Run on ${picked.length} clip${picked.length === 1 ? "" : "s"}`}
          </button>
        </>
      }
    >
      <div style={{ margin: "4px 0 0" }}>{engineTag}</div>

      {opts.kind === "convert" && (
        <>
          <Field label="Format" hint={CONVERT_FORMATS.find((f) => f.key === opts.format)?.hint}>
            <Chips
              value={opts.format}
              onChange={(format) => setOpts({ ...opts, format })}
              options={CONVERT_FORMATS.map((f) => ({ value: f.key, label: f.label, disabled: f.key === "av1" && hw.av1 === false }))}
            />
          </Field>
          <Field label="Quality" hint={CONVERT_PRESETS.find((p) => p.key === opts.preset)?.hint}>
            <Chips value={opts.preset} onChange={(preset) => setOpts({ ...opts, preset })} options={CONVERT_PRESETS.map((p) => ({ value: p.key, label: p.label }))} />
          </Field>
        </>
      )}

      {opts.kind === "changeSpeed" && (
        <>
          <Field label="Speed">
            <div className="speed-readout">{Math.round(opts.rate * 100)}%</div>
            <input className="range" type="range" min={10} max={800} step={5} value={Math.round(opts.rate * 100)} onChange={(e) => setOpts({ ...opts, rate: +e.target.value / 100 })} aria-label="Speed percent" />
            <div style={{ height: 8 }} />
            <Chips value={Math.round(opts.rate * 100)} onChange={(v) => setOpts({ ...opts, rate: v / 100 })} options={SPEED_PRESETS.map((v) => ({ value: v, label: `${v}%` }))} />
          </Field>
          <Switch checked={opts.preservePitch} onChange={(preservePitch) => setOpts({ ...opts, preservePitch })} label="Keep voice pitch" hint="Off gives the tape-speed chipmunk effect." />
        </>
      )}

      {opts.kind === "panCrop" && (
        <>
          <Field label="Aspect ratio">
            <Chips value={opts.aspect} onChange={(aspect) => setOpts({ ...opts, aspect })} options={ASPECTS.map((a) => ({ value: a, label: a }))} />
          </Field>
          <Field label="Pan direction">
            <Segmented value={opts.direction} onChange={(direction) => setOpts({ ...opts, direction })} options={[{ value: "ltr", label: "Left → Right / Top → Bottom" }, { value: "rtl", label: "Reverse" }]} />
          </Field>
          <Field label="Output height" hint="Higher takes much longer in compatible mode.">
            <Chips value={opts.height} onChange={(height) => setOpts({ ...opts, height })} options={[720, 1080, 1920].map((h) => ({ value: h, label: `${h}p` }))} />
          </Field>
          <Field label="Quality">
            <Segmented value={opts.quality} onChange={(quality) => setOpts({ ...opts, quality })} options={[{ value: "fast", label: "Fast" }, { value: "balanced", label: "Balanced" }, { value: "best", label: "Best" }]} />
          </Field>
        </>
      )}

      {opts.kind === "mergeMusic" && (
        <Field label="Music track" hint="Trimmed to the video length; padded with silence if shorter.">
          <input ref={musicInput} type="file" accept="audio/*,.mp3,.m4a,.wav,.aac,.ogg,.flac" hidden onChange={(e) => { const f = e.target.files?.[0] ?? null; e.target.value = ""; setOpts({ ...opts, music: f }); }} />
          <button className="btn block" onClick={() => musicInput.current?.click()}>
            <Music size={18} strokeWidth={1.4} /> {opts.music ? opts.music.name : "Choose audio file"}
          </button>
        </Field>
      )}

      {opts.kind === "extractAudio" && (
        <>
          <Field label="MP3 bitrate">
            <Chips value={opts.bitrate} onChange={(bitrate) => setOpts({ ...opts, bitrate })} options={(["96k", "128k", "192k", "256k", "320k"] as const).map((b) => ({ value: b, label: b.replace("k", " kbps") }))} />
          </Field>
          <Switch checked={opts.mono} onChange={(mono) => setOpts({ ...opts, mono })} label="Mono" />
        </>
      )}

      {opts.kind === "muteVideo" && <p className="hint">Removes the audio track. When the format allows, the video is copied without re-encoding, so it is near-instant and lossless.</p>}
    </Sheet>
  );
}
