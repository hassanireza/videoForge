import { useState } from "react";
import { Cpu, Download, Play, RotateCcw, Share2, Trash2, X, Zap, ListChecks } from "lucide-react";
import { useJobQueue } from "../state/hooks";
import { jobQueue, type JobViewState } from "../state/JobQueueStore";
import { formatBytes } from "../format";
import { canShareFile, download, shareFile } from "../engine/share";
import { Sheet } from "./Sheet";
import { useEffect } from "react";

export function QueueView({ toast }: { toast: (m: string) => void }) {
  const { jobs } = useJobQueue();
  const [preview, setPreview] = useState<JobViewState | null>(null);
  const finished = jobs.filter((j) => j.status !== "queued" && j.status !== "running").length;

  return (
    <div className="view">
      <h2 className="view-title">Queue</h2>
      <p className="view-lead">Jobs run one at a time. Keep this screen open while encoding.</p>
      {jobs.length === 0 ? (
        <div className="empty">
          <ListChecks size={40} strokeWidth={1.2} />
          <h2>Nothing yet</h2>
          <p>Pick clips, choose a tool, and your results appear here.</p>
        </div>
      ) : (
        <>
          {finished > 0 && (
            <div className="toolbar">
              <span className="eyebrow">{jobs.length} jobs</span>
              <button className="linkbtn" onClick={() => jobQueue.clearFinished()}>Clear finished</button>
            </div>
          )}
          <div className="list">
            {[...jobs].reverse().map((j) => (
              <JobCard key={j.id} job={j} onPreview={() => setPreview(j)} toast={toast} />
            ))}
          </div>
        </>
      )}
      {preview?.result && <PreviewSheet job={preview} onClose={() => setPreview(null)} />}
    </div>
  );
}

function JobCard({ job: j, onPreview, toast }: { job: JobViewState; onPreview: () => void; toast: (m: string) => void }) {
  const active = j.status === "running" || j.status === "queued";
  const indet = j.status === "running" && j.percent === 0;
  const save = () => j.result && download(j.result, j.outName);
  const share = async () => {
    if (!j.result) return;
    const ok = await shareFile(j.result, j.outName);
    if (!ok) toast("Sharing is not available. Use Save.");
  };
  return (
    <div className="card job">
      <div className="job-head">
        <div style={{ minWidth: 0 }}>
          <div className="job-title">{j.outName}</div>
          <div className="job-sub">{j.label}</div>
        </div>
        {j.engine && (
          <span className="tag">{j.engine === "fast" ? <Zap size={10} /> : <Cpu size={10} />}{j.engine === "fast" ? "Hardware" : "Compatible"}</span>
        )}
      </div>
      {active && (
        <>
          <div className={`bar${indet ? " indet" : ""}`}><i style={{ width: `${j.percent}%` }} /></div>
          <div className="job-line"><span>{j.stage}</span><span>{j.status === "running" ? `${j.percent}%` : ""}</span></div>
        </>
      )}
      {j.status === "done" && (
        <div className="sizes" style={{ marginTop: 10 }}>
          {formatBytes(j.sizeBefore)} → <b>{formatBytes(j.sizeAfter)}</b>
        </div>
      )}
      {j.status === "error" && <div className="err">{j.error}</div>}
      {j.status === "cancelled" && <div className="job-sub" style={{ marginTop: 8 }}>Cancelled</div>}
      <div className="job-actions">
        {j.status === "done" && (
          <>
            <button className="btn small primary" onClick={save}><Download size={16} /> Save</button>
            {j.result && canShareFile(j.result, j.outName) && <button className="btn small" onClick={share}><Share2 size={16} /> Share</button>}
            <button className="btn small" onClick={onPreview}><Play size={16} /> Preview</button>
          </>
        )}
        {active && <button className="btn small" onClick={() => jobQueue.cancel(j.id)}><X size={16} /> Cancel</button>}
        {(j.status === "error" || j.status === "cancelled") && <button className="btn small" onClick={() => jobQueue.retry(j.id)}><RotateCcw size={16} /> Retry</button>}
        {!active && <button className="icon-btn" aria-label="Remove" onClick={() => jobQueue.remove(j.id)}><Trash2 size={18} strokeWidth={1.4} /></button>}
      </div>
    </div>
  );
}

function PreviewSheet({ job, onClose }: { job: JobViewState; onClose: () => void }) {
  const [url, setUrl] = useState("");
  useEffect(() => {
    const u = URL.createObjectURL(job.result!);
    setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [job.result]);
  const mime = job.outMime ?? "";
  return (
    <Sheet title="Preview" onClose={onClose}>
      {!url ? null : mime.startsWith("image/") ? (
        <img src={url} alt={job.outName} className="preview" />
      ) : mime.startsWith("audio/") ? (
        <audio src={url} controls style={{ width: "100%" }} />
      ) : (
        <video src={url} className="preview" controls playsInline />
      )}
    </Sheet>
  );
}
