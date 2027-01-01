import { useState } from "react";
import { RotateCcw, Download, Sparkles, Clock } from "lucide-react";
import { WorldState } from "../sim/types";

interface ChronicleViewProps {
  state: WorldState;
  onNewRun: (seed?: number) => void;
}

type ScopeFilter = "all" | "self" | "world" | "rumor";

export function ChronicleView({ state, onNewRun }: ChronicleViewProps) {
  const [scope, setScope] = useState<ScopeFilter>("all");
  const [seedDraft, setSeedDraft] = useState("");

  const entries = state.chronicle.filter((c) => scope === "all" || c.scope === scope);

  const handleExport = () => {
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `dust-tribulation-seed-${state.seed}-day-${state.day}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <section className="tab-section">
      <div className="section-head">
        <div>
          <span className="eyebrow">世界长卷 · 种子 #{state.seed}</span>
          <h2 className="page-title">尘劫世记</h2>
        </div>
        <button type="button" className="icon-pill-btn" onClick={handleExport} aria-label="导出存档">
          <Download size={14} /> 存档
        </button>
      </div>

      {/* Pending Vague Omens */}
      {state.pendingQueue.length > 0 && (
        <div className="glass-card omen-card">
          <div className="sub-block-title">
            <Clock size={13} /> 隐约预兆（{state.pendingQueue.length} 缕未应之因果）
          </div>
          <ul className="omen-list">
            {state.pendingQueue.slice(0, 4).map((o) => (
              <li key={o.id}>{o.omenText}</li>
            ))}
          </ul>
        </div>
      )}

      {/* Karma Tags */}
      {state.player.karmaTags.length > 0 && (
        <div className="glass-card karma-card">
          <div className="sub-block-title">
            <Sparkles size={13} /> 身负因果印记
          </div>
          <div className="chip-row">
            {state.player.karmaTags.map((tag) => (
              <span key={tag} className="tiny-tag is-jade">
                {tag}
              </span>
            ))}
          </div>
        </div>
      )}

      {/* Filter Bar */}
      <div className="segmented-bar" role="tablist" aria-label="日志筛选">
        {(
          [
            ["all", "全部"],
            ["self", "自身"],
            ["world", "天下"],
            ["rumor", "传闻"],
          ] as [ScopeFilter, string][]
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={scope === id}
            className={`seg-btn ${scope === id ? "is-active" : ""}`}
            onClick={() => setScope(id)}
          >
            {label}
          </button>
        ))}
      </div>

      <div className="timeline-list">
        {entries.map((e) => (
          <article key={e.id} className={`timeline-item tone-${e.tone}`}>
            <div className="timeline-day">第 {e.day} 日</div>
            <div className="timeline-body">
              <div className="timeline-title">{e.title}</div>
              <p className="timeline-text">{e.text}</p>
            </div>
          </article>
        ))}
      </div>

      {/* Seed & Reset Panel */}
      <div className="glass-card seed-panel">
        <div className="sub-block-title">重开一局 · 命盘种子</div>
        <div className="seed-form">
          <input
            type="number"
            inputMode="numeric"
            placeholder="留空随机，或输入数字种子"
            value={seedDraft}
            onChange={(e) => setSeedDraft(e.target.value)}
            className="seed-input"
          />
          <button
            type="button"
            className="secondary-btn"
            onClick={() => {
              const parsed = seedDraft.trim() ? Number(seedDraft.trim()) : undefined;
              onNewRun(parsed);
              setSeedDraft("");
            }}
          >
            <RotateCcw size={14} /> 重启尘世
          </button>
        </div>
      </div>
    </section>
  );
}
