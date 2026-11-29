import { useCallback, useEffect, useRef, useState } from "react";
import { Cpu, Film, ListChecks, SlidersHorizontal, Zap } from "lucide-react";
import type { OperationKind } from "../shared/types";
import { FAST_SUPPORTED } from "./engine/fastPath";
import { useJobQueue } from "./state/hooks";
import { ClipsView } from "./components/ClipsView";
import { ToolsView } from "./components/ToolsView";
import { QueueView } from "./components/QueueView";
import { OptionsSheet } from "./components/OptionsSheet";

type Tab = "clips" | "tools" | "queue";

export default function App() {
  const [tab, setTab] = useState<Tab>("clips");
  const [op, setOp] = useState<OperationKind | null>(null);
  const [toastMsg, setToastMsg] = useState("");
  const timer = useRef<number>(0);
  const { jobs } = useJobQueue();
  const active = jobs.filter((j) => j.status === "running" || j.status === "queued").length;

  const toast = useCallback((m: string) => {
    setToastMsg(m);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setToastMsg(""), 2600);
  }, []);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  return (
    <div className="app">
      <header className="appbar">
        <img className="logo" src="icon.svg" alt="" />
        <div className="grow">
          <h1>VideoForge</h1>
          <div className="sub">Private · on-device</div>
        </div>
        <span className={`pill${FAST_SUPPORTED ? " on" : ""}`}>
          {FAST_SUPPORTED ? <Zap size={12} /> : <Cpu size={12} />} {FAST_SUPPORTED ? "Hardware" : "Compatible"}
        </span>
      </header>

      <main className="main">
        {tab === "clips" && <ClipsView onNext={() => setTab("tools")} />}
        {tab === "tools" && <ToolsView onPick={setOp} onGoClips={() => setTab("clips")} />}
        {tab === "queue" && <QueueView toast={toast} />}
      </main>

      <nav className="tabbar" aria-label="Sections">
        {([["clips", "Clips", Film], ["tools", "Tools", SlidersHorizontal], ["queue", "Queue", ListChecks]] as const).map(([id, label, Icon]) => (
          <button key={id} className="tab" aria-current={tab === id ? "page" : undefined} onClick={() => setTab(id)}>
            <Icon size={22} strokeWidth={1.4} />
            {label}
            {id === "queue" && active > 0 && <span className="badge">{active}</span>}
          </button>
        ))}
      </nav>

      {op && (
        <OptionsSheet
          kind={op}
          onClose={() => setOp(null)}
          onSubmitted={(n) => {
            setOp(null);
            setTab("queue");
            toast(`${n} job${n > 1 ? "s" : ""} queued`);
          }}
        />
      )}
      {toastMsg && <div className="toast" role="status">{toastMsg}</div>}
    </div>
  );
}
