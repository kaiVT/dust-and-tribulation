import { useState } from "react";
import { Eye, Skull, ShieldCheck, AlertCircle, Swords, Handshake } from "lucide-react";
import { REALMS, WorldState } from "../sim/types";

interface NpcRosterViewProps {
  state: WorldState;
  onChallenge: (npcId: string) => void;
  challengeDisabled?: boolean;
}

type FilterId = "all" | "local" | "met" | "dead";

function relationLabel(trust: number, met: boolean, alive: boolean): { text: string; tone: string } {
  if (!alive) return { text: "已陨落", tone: "dead" };
  if (!met) return { text: "未曾谋面", tone: "ink" };
  if (trust >= 35) return { text: "可托后背", tone: "jade" };
  if (trust >= 12) return { text: "略有善缘", tone: "jade" };
  if (trust <= -30) return { text: "暗藏杀意", tone: "cinnabar" };
  if (trust <= -10) return { text: "心生嫌隙", tone: "amber" };
  return { text: "萍水相逢", tone: "ink" };
}

export function NpcRosterView({ state, onChallenge, challengeDisabled }: NpcRosterViewProps) {
  const [filter, setFilter] = useState<FilterId>("all");
  const npcs = Object.values(state.npcs);
  const aliveCount = npcs.filter((n) => n.alive).length;

  const filtered = npcs.filter((n) => {
    const rel = state.player.relations[n.id];
    if (filter === "local") return n.alive && n.locationId === state.player.locationId;
    if (filter === "met") return rel?.met;
    if (filter === "dead") return !n.alive;
    return true;
  });

  return (
    <section className="tab-section">
      <div className="section-head">
        <div>
          <span className="eyebrow">众生百态 · 仅示表象</span>
          <h2 className="page-title">江湖录</h2>
        </div>
        <span className="pill-subtle">
          存世 {aliveCount}/{npcs.length}
        </span>
      </div>

      {state.activeBounty && (
        <div className="resolution-banner bounty-strip">
          <div className="res-banner-title">
            <span>暗榜悬赏：{state.npcs[state.activeBounty.targetNpcId]?.name}</span>
            <span className="hint-pill is-amber">赏金 {state.activeBounty.rewardStones} 灵石</span>
          </div>
          <p className="res-banner-text">
            行至同地即可发起追缉，击败并搜身后自动兑付赏金。
          </p>
        </div>
      )}

      <div className="segmented-bar" role="tablist" aria-label="人物筛选">
        {(
          [
            ["all", "全部"],
            ["local", "同地"],
            ["met", "已识"],
            ["dead", "陨落"],
          ] as [FilterId, string][]
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={filter === id}
            className={`seg-btn ${filter === id ? "is-active" : ""}`}
            onClick={() => setFilter(id)}
          >
            {label}
          </button>
        ))}
      </div>

      <p className="quiet-note">
        <Eye size={13} /> 世间修士多有伪装，此处仅记你亲耳听闻与亲眼所见之印象，绝不窥破人心。
      </p>

      <div className="card-stack">
        {filtered.length === 0 ? (
          <div className="glass-card empty-card">当前筛选下暂无对应修士。</div>
        ) : (
          filtered.map((npc) => {
            const rel = state.player.relations[npc.id];
            const relBadge = relationLabel(rel?.trust || 0, rel?.met || false, npc.alive);
            const region = state.regions[npc.locationId];
            const isAlly = state.player.allies.includes(npc.id);
            const isBounty = state.activeBounty?.targetNpcId === npc.id;
            const isLocal = npc.alive && npc.locationId === state.player.locationId;
            return (
              <article
                key={npc.id}
                className={`glass-card npc-card ${!npc.alive ? "is-dead" : ""}`}
              >
                <div className="npc-card-top">
                  <div>
                    <div className="npc-name-line">
                      <h3 className="npc-name">{npc.name}</h3>
                      <span className="npc-realm">{REALMS[npc.realmIdx]}</span>
                    </div>
                    <div className="npc-sub">
                      {npc.observedMask.title} · {npc.sect}
                    </div>
                  </div>
                  <span className={`rel-badge is-${relBadge.tone}`}>
                    {!npc.alive && <Skull size={12} />}
                    {relBadge.text}
                  </span>
                </div>

                <div className="npc-meta-row">
                  <span>气质：{npc.observedMask.apparentAura}</span>
                  <span>位置：{region?.name || "未知"}</span>
                  {npc.observedMask.suspicion >= 25 && npc.alive && (
                    <span className="suspicion-flag">
                      <AlertCircle size={12} /> 破绽 {npc.observedMask.suspicion}%
                    </span>
                  )}
                  {npc.observedMask.confirmedTrustworthy && npc.alive && (
                    <span className="trust-flag">
                      <ShieldCheck size={12} /> 亲证重诺
                    </span>
                  )}
                </div>

                <div className="chip-row">
                  {npc.observedMask.rumoredTags.map((tag) => (
                    <span key={tag} className="tiny-tag">
                      {tag}
                    </span>
                  ))}
                  {isAlly && npc.alive && (
                    <span className="tiny-tag is-jade">
                      <Handshake size={11} style={{ verticalAlign: "-1px", marginRight: 2 }} />
                      同道盟友
                    </span>
                  )}
                  {isBounty && npc.alive && (
                    <span className="tiny-tag is-danger">暗榜目标</span>
                  )}
                  {rel && rel.debt > 0 && (
                    <span className="tiny-tag is-jade">欠你人情</span>
                  )}
                  {npc.observedMask.confirmedHostile && (
                    <span className="tiny-tag is-danger">已露敌意</span>
                  )}
                </div>

                {npc.alive ? (
                  <p className="npc-last-action">近况：{npc.lastActionText}</p>
                ) : (
                  <p className="npc-last-action is-dead">
                    第 {npc.deathDay} 日 · {npc.deathReason}
                  </p>
                )}

                {npc.observedMask.witnessedNotes.length > 0 && (
                  <ul className="clue-list">
                    {npc.observedMask.witnessedNotes.slice(-2).map((note) => (
                      <li key={note}>“{note}”</li>
                    ))}
                  </ul>
                )}

                {isLocal && !challengeDisabled && (
                  <div className="npc-action-row">
                    <button
                      type="button"
                      className={`icon-pill-btn ${isBounty ? "is-danger-pill" : ""}`}
                      onClick={() => onChallenge(npc.id)}
                    >
                      <Swords size={13} /> {isBounty ? "追缉出手" : "切磋 / 出手"}
                    </button>
                  </div>
                )}
              </article>
            );
          })
        )}
      </div>
    </section>
  );
}
