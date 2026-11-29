import { ChevronRight } from "lucide-react";
import { OPERATIONS } from "../../shared/operationCatalog";
import type { OperationKind } from "../../shared/types";
import { useClipLibrary } from "../state/hooks";
import { OP_ICONS } from "./icons";

export function ToolsView({ onPick, onGoClips }: { onPick: (k: OperationKind) => void; onGoClips: () => void }) {
  const { selected } = useClipLibrary();
  const n = selected.size;
  return (
    <div className="view">
      <h2 className="view-title">Tools</h2>
      <p className="view-lead">Everything runs on this phone.</p>
      <div className="card selbar">
        <span>{n === 0 ? "No clips selected" : `${n} clip${n > 1 ? "s" : ""} selected`}</span>
        <button className="linkbtn" onClick={onGoClips}>{n === 0 ? "Pick clips" : "Change"}</button>
      </div>
      <div className="list">
        {OPERATIONS.map((o) => {
          const Icon = OP_ICONS[o.kind];
          return (
            <button key={o.kind} className="card op" disabled={n === 0} onClick={() => onPick(o.kind)}>
              <span className="op-ico"><Icon size={22} strokeWidth={1.4} /></span>
              <span style={{ flex: 1, minWidth: 0 }}>
                <div className="op-title">{o.title}</div>
                <div className="op-desc">{o.desc}</div>
              </span>
              <ChevronRight size={18} strokeWidth={1.4} color="var(--text-3)" />
            </button>
          );
        })}
      </div>
    </div>
  );
}
