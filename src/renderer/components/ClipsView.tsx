import { useRef } from "react";
import { Check, Film, Music, Plus, X } from "lucide-react";
import { useClipLibrary } from "../state/hooks";
import { clipLibrary } from "../state/ClipLibrary";
import { formatBytes, formatDuration } from "../format";

export const VIDEO_ACCEPT = "video/*,.mkv,.mov,.m4v,.webm,.avi,.mp4";

export function ClipsView({ onNext }: { onNext: () => void }) {
  const { clips, selected } = useClipLibrary();
  const input = useRef<HTMLInputElement>(null);
  const pick = () => input.current?.click();

  return (
    <div className="view">
      <input
        ref={input}
        type="file"
        multiple
        accept={VIDEO_ACCEPT}
        hidden
        onChange={(e) => {
          const files = Array.from(e.target.files ?? []);
          e.target.value = "";
          void clipLibrary.addFiles(files);
        }}
      />
      <h2 className="view-title">Clips</h2>
      <p className="view-lead">Files stay on your phone. Nothing is uploaded.</p>

      {clips.length === 0 ? (
        <div className="empty">
          <Film size={40} strokeWidth={1.2} />
          <h2>Add your videos</h2>
          <p>Pick one or many from your camera roll or Files.</p>
          <button className="btn primary" onClick={pick}>
            <Plus size={18} strokeWidth={1.6} /> Add videos
          </button>
        </div>
      ) : (
        <>
          <div className="toolbar">
            <span className="eyebrow">
              {selected.size} of {clips.length} selected
            </span>
            <button className="linkbtn" onClick={() => (selected.size === clips.length ? clipLibrary.clearSelection() : clipLibrary.selectAll())}>
              {selected.size === clips.length ? "Select none" : "Select all"}
            </button>
          </div>
          <div className="list">
            {clips.map((c) => {
              const p = c.probe;
              const meta = c.probing
                ? "Reading…"
                : c.probeFailed
                  ? "Unreadable metadata"
                  : [formatDuration(p!.durationSec), p!.width ? `${p!.width}×${p!.height}` : null, formatBytes(c.file.size), p!.hasVideo && !p!.hasAudio ? "no audio" : null]
                      .filter(Boolean)
                      .join(" · ");
              return (
                <div key={c.id} className="card" style={{ display: "flex", alignItems: "center" }}>
                  <button className="clip" style={{ border: 0, flex: 1, minWidth: 0 }} aria-pressed={selected.has(c.id)} onClick={() => clipLibrary.toggleSelected(c.id)}>
                    <span className="thumb">
                      {p && !p.hasVideo ? <Music size={22} strokeWidth={1.3} /> : <video src={`${c.url}#t=0.1`} preload="metadata" muted playsInline />}
                    </span>
                    <span className="clip-body">
                      <div className="clip-name">{c.file.name}</div>
                      <div className="clip-meta">{meta}</div>
                    </span>
                    <span className="check">
                      <Check size={14} strokeWidth={2.2} />
                    </span>
                  </button>
                  <button className="icon-btn" aria-label={`Remove ${c.file.name}`} onClick={() => clipLibrary.remove(c.id)}>
                    <X size={18} strokeWidth={1.4} />
                  </button>
                </div>
              );
            })}
          </div>
          <button className="btn primary fab" onClick={selected.size ? onNext : pick}>
            {selected.size ? "Choose a tool" : <><Plus size={18} /> Add</>}
          </button>
          <button className="btn small" style={{ marginTop: 16 }} onClick={pick}>
            <Plus size={16} strokeWidth={1.6} /> Add more
          </button>
        </>
      )}
    </div>
  );
}
