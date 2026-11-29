import { Store } from "./Store";
import type { EngineKind, MediaProbe, OperationKind, OperationOptions } from "../../shared/types";
import { operationMeta } from "../../shared/operationCatalog";
import { extOf, stripExt } from "../format";
import { buildJob, IN_MAIN, IN_MUSIC } from "../engine/args";
import { runWasm } from "../engine/ffmpegEngine";
import { FastUnavailable, runFast, wantsFast } from "../engine/fastPath";

export type JobStatus = "queued" | "running" | "done" | "error" | "cancelled";

export interface JobViewState {
  id: string;
  label: string;
  kind: OperationKind;
  status: JobStatus;
  percent: number;
  stage: string;
  engine: EngineKind | null;
  error?: string;
  outName: string;
  outMime?: string;
  result?: Blob;
  sizeBefore: number;
  sizeAfter?: number;
}

interface JobInput {
  file: File;
  probe: MediaProbe | null;
  options: OperationOptions;
}

interface QueueState {
  jobs: JobViewState[];
}

let seq = 0;

/**
 * One job at a time. A phone has one video encoder and a few hundred MB of
 * usable heap, so running jobs in parallel would just get the tab killed.
 */
class JobQueueStore extends Store<QueueState> {
  private inputs = new Map<string, JobInput>();
  private controllers = new Map<string, AbortController>();
  private running = false;
  private wakeLock: { release(): Promise<void> } | null = null;

  constructor() {
    super({ jobs: [] });
  }

  submit(items: { file: File; probe: MediaProbe | null; options: OperationOptions }[]): void {
    const used = new Set(this.state.jobs.map((j) => j.outName));
    const added: JobViewState[] = items.map((it) => {
      const meta = operationMeta(it.options.kind);
      const ext = meta.defaultExt?.slice(1) ?? "mp4";
      let outName = `${stripExt(it.file.name)}${meta.suffix}.${ext}`;
      let n = 2;
      while (used.has(outName)) outName = `${stripExt(it.file.name)}${meta.suffix}_${n++}.${ext}`;
      used.add(outName);
      const id = `j${Date.now().toString(36)}${(seq++).toString(36)}`;
      this.inputs.set(id, it);
      return {
        id,
        label: meta.title,
        kind: it.options.kind,
        status: "queued",
        percent: 0,
        stage: "Waiting",
        engine: null,
        outName,
        sizeBefore: it.file.size,
      };
    });
    this.setState((s) => ({ jobs: [...s.jobs, ...added] }));
    void this.pump();
  }

  cancel(id: string): void {
    const job = this.state.jobs.find((j) => j.id === id);
    if (!job) return;
    if (job.status === "queued") {
      this.patch(id, { status: "cancelled", stage: "Cancelled" });
      this.inputs.delete(id);
    } else if (job.status === "running") {
      this.controllers.get(id)?.abort();
    }
  }

  retry(id: string): void {
    const job = this.state.jobs.find((j) => j.id === id);
    if (!job || !this.inputs.has(id)) return;
    this.patch(id, { status: "queued", percent: 0, stage: "Waiting", error: undefined, result: undefined });
    void this.pump();
  }

  remove(id: string): void {
    this.cancel(id);
    this.inputs.delete(id);
    this.setState((s) => ({ jobs: s.jobs.filter((j) => j.id !== id) }));
  }

  clearFinished(): void {
    const keep = this.state.jobs.filter((j) => j.status === "queued" || j.status === "running");
    for (const j of this.state.jobs) if (!keep.includes(j)) this.inputs.delete(j.id);
    this.setState(() => ({ jobs: keep }));
  }

  private patch(id: string, p: Partial<JobViewState>): void {
    this.setState((s) => ({ jobs: s.jobs.map((j) => (j.id === id ? { ...j, ...p } : j)) }));
  }

  private async pump(): Promise<void> {
    if (this.running) return;
    this.running = true;
    await this.acquireWakeLock();
    try {
      for (;;) {
        const next = this.state.jobs.find((j) => j.status === "queued");
        if (!next) break;
        await this.runOne(next.id);
      }
    } finally {
      this.running = false;
      void this.wakeLock?.release().catch(() => undefined);
      this.wakeLock = null;
    }
  }

  private async acquireWakeLock(): Promise<void> {
    try {
      const nav = navigator as unknown as { wakeLock?: { request(t: "screen"): Promise<{ release(): Promise<void> }> } };
      this.wakeLock = (await nav.wakeLock?.request("screen")) ?? null;
    } catch {
      this.wakeLock = null;
    }
  }

  private async runOne(id: string): Promise<void> {
    const input = this.inputs.get(id);
    if (!input) return this.patch(id, { status: "error", error: "Source file is gone." });
    const ctrl = new AbortController();
    this.controllers.set(id, ctrl);
    this.patch(id, { status: "running", percent: 0, stage: "Preparing" });

    try {
      const { file, options } = input;
      const probe = input.probe ?? { durationSec: 0, width: 0, height: 0, hasVideo: true, hasAudio: true, videoCodec: "" };
      const inExt = extOf(file.name);
      const progress = (p: number) => this.patch(id, { percent: p });

      let blob: Blob | null = null;
      let outMime = "";
      let outExt = "";
      let engine: EngineKind = "wasm";

      if (wantsFast(options)) {
        try {
          this.patch(id, { engine: "fast", stage: "Converting (hardware)" });
          const r = await runFast(file, options, probe, inExt, progress, ctrl.signal);
          blob = r.blob;
          outMime = r.mime;
          outExt = r.ext;
          engine = "fast";
        } catch (e) {
          if (ctrl.signal.aborted) throw e;
          if (!(e instanceof FastUnavailable)) throw e;
          this.patch(id, { percent: 0 });
        }
      }

      if (!blob) {
        const built = buildJob(options, probe, inExt);
        this.patch(id, { engine: "wasm", stage: "Starting engine" });
        const inputs = [{ name: IN_MAIN, file }];
        if (options.kind === "mergeMusic" && options.music) inputs.push({ name: IN_MUSIC, file: options.music });
        const outName = `out.${built.ext}`;
        blob = await runWasm({
          inputs,
          args: built.args({ main: IN_MAIN, music: IN_MUSIC }, outName),
          outName,
          mime: built.mime,
          totalSec: built.outDurationSec,
          onProgress: progress,
          onStatus: (s) => this.patch(id, { stage: s }),
          signal: ctrl.signal,
        });
        outMime = built.mime;
        outExt = built.ext;
        engine = "wasm";
      }

      const base = this.state.jobs.find((j) => j.id === id)!.outName;
      const outName = `${stripExt(base)}.${outExt}`;
      this.patch(id, {
        status: "done",
        percent: 100,
        stage: "Done",
        engine,
        result: blob,
        outMime,
        outName,
        sizeAfter: blob.size,
      });
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      if (msg === "Cancelled") this.patch(id, { status: "cancelled", stage: "Cancelled" });
      else this.patch(id, { status: "error", stage: "Failed", error: friendly(msg) });
    } finally {
      this.controllers.delete(id);
    }
  }
}

function friendly(msg: string): string {
  if (/memory|alloc|out of bounds|RangeError/i.test(msg)) {
    return "The phone ran out of memory. Try a shorter clip or a lower quality setting, and close other tabs.";
  }
  return msg;
}

export const jobQueue = new JobQueueStore();
