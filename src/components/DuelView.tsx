import { Swords, Shield, Sparkles, Wind, Trophy } from "lucide-react";
import { ActiveDuel, DuelAftermath, DuelMove, WorldState } from "../sim/types";
import { getDuelArt } from "../lib/art";

interface DuelViewProps {
  state: WorldState;
  duel: ActiveDuel;
  onMove: (move: DuelMove) => void;
  onAftermath: (action: DuelAftermath) => void;
}

const BASE = import.meta.env.BASE_URL;

export function DuelView({ state, duel, onMove, onAftermath }: DuelViewProps) {
  const p = state.player;
  const enemyPct = Math.max(0, Math.min(100, Math.round((duel.npcHp / duel.npcMaxHp) * 100)));
  const playerPct = Math.max(0, Math.min(100, Math.round((p.hp / p.maxHp) * 100)));
  const artFile = getDuelArt(state, duel);

  return (
    <article className="hero-event-card">
      <div className="hero-art-wrap duel-art-wrap">
        <img
          src={`${BASE}art/${artFile}`}
          alt={duel.reason}
          className="hero-art-img"
        />
        <div className="hero-art-scrim" />
        <span className="hero-art-eyebrow">
          第 {duel.round} 回合 · {duel.reason}
        </span>
      </div>

      <div className="duel-body">
        <div className="duel-header">
          <div>
            <h2 className="card-title">{duel.npcName}</h2>
            <div className="npc-sub">
              {duel.npcTitle} · {duel.npcRealm} · 气势「{duel.npcStance}」
            </div>
          </div>
          <span className={`seal-tag ${duel.phase === "victory" ? "is-calm" : "is-danger"}`}>
            {duel.phase === "victory" ? <Trophy size={12} /> : <Swords size={12} />}
            {duel.phase === "victory" ? "已制敌" : "交锋中"}
          </span>
        </div>

        {/* Duel HP Bars */}
        <div className="duel-bars">
          <div className="duel-bar-block">
            <div className="duel-bar-label">
              <span>{duel.npcName}</span>
              <strong>{duel.npcHp}/{duel.npcMaxHp}</strong>
            </div>
            <div className="duel-track">
              <div className="duel-fill is-enemy" style={{ width: `${enemyPct}%` }} />
            </div>
          </div>

          <div className="duel-bar-block">
            <div className="duel-bar-label">
              <span>你（灵息 {p.qi}/{p.maxQi}）</span>
              <strong>{p.hp}/{p.maxHp}</strong>
            </div>
            <div className="duel-track">
              <div className="duel-fill is-player" style={{ width: `${playerPct}%` }} />
            </div>
          </div>
        </div>

        {/* Recent Battle Log */}
        <div className="duel-log">
          {duel.log.slice(-4).map((line, idx) => (
            <p key={`${duel.round}-${idx}`} className="duel-log-line">
              {line}
            </p>
          ))}
        </div>

        {/* Fighting Moves or Victory Aftermath */}
        {duel.phase === "fighting" ? (
          <div className="duel-actions">
            <button type="button" className="duel-btn is-primary" onClick={() => onMove("strike")}>
              <Swords size={15} />
              <div>
                <strong>蓄气凝剑</strong>
                <span>耗灵息重击</span>
              </div>
            </button>
            <button type="button" className="duel-btn" onClick={() => onMove("guard")}>
              <Shield size={15} />
              <div>
                <strong>御气护身</strong>
                <span>减伤回气·探破绽</span>
              </div>
            </button>
            <button type="button" className="duel-btn" onClick={() => onMove("feint")}>
              <Sparkles size={15} />
              <div>
                <strong>诡步暗算</strong>
                <span>依遮蔽奇袭</span>
              </div>
            </button>
            <button type="button" className="duel-btn" onClick={() => onMove("escape")}>
              <Wind size={15} />
              <div>
                <strong>金蝉脱壳</strong>
                <span>{p.spiritStones >= 6 ? "撒 6 灵石易遁" : "冒险强遁"}</span>
              </div>
            </button>
          </div>
        ) : (
          <div className="choices-list">
            <button type="button" className="choice-btn" onClick={() => onAftermath("loot")}>
              <div>
                <div className="choice-main">搜身取宝，绝不姑息</div>
                <div className="choice-sub">尽数收取战利品与赏金，劫数与关注上升</div>
              </div>
            </button>
            <button type="button" className="choice-btn" onClick={() => onAftermath("spare")}>
              <div>
                <div className="choice-main">收剑放归，留一线余地</div>
                <div className="choice-sub">积攒福缘、压低劫数，对方可能暗记生恩</div>
              </div>
            </button>
            <button type="button" className="choice-btn" onClick={() => onAftermath("recruit")}>
              <div>
                <div className="choice-main">立心魔小誓，收作暂盟</div>
                <div className="choice-sub">多一份助力，但难保日后反水</div>
              </div>
            </button>
          </div>
        )}
      </div>
    </article>
  );
}
