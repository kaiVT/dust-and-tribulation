import { useEffect, useState } from "react";
import {
  Wind,
  Moon,
  Compass,
  Clock,
  ChevronRight,
  Sparkles,
  Flame,
  RotateCcw,
  Volume2,
  VolumeX,
} from "lucide-react";
import {
  applyChoice,
  clearSavedWorld,
  getLuckAuraSummary,
  loadSavedWorld,
  performAction,
  performDuelAftermath,
  performDuelMove,
  performRefinePill,
  saveWorld,
} from "./sim/engine";
import { createInitialWorld } from "./sim/worldGen";
import { DuelAftermath, DuelMove, REALMS, REALM_MAX_CULT, RegionId, WorldState } from "./sim/types";
import { FloatingDock, TabId } from "./components/FloatingDock";
import { RollingNumber } from "./components/RollingNumber";
import { WorldMapView } from "./components/WorldMapView";
import { NpcRosterView } from "./components/NpcRosterView";
import { ChronicleView } from "./components/ChronicleView";
import { DuelView } from "./components/DuelView";
import { AlchemySheet } from "./components/AlchemySheet";
import { CharacterSheet } from "./components/CharacterSheet";
import { CharacterPortrait } from "./components/CharacterPortrait";
import { getEndingArt, getEventArt, getRegionArt } from "./lib/art";
import { EquipSlot, getEquipped } from "./lib/wardrobe";
import {
  isSoundMuted,
  playBreakthrough,
  playChoice,
  playOmen,
  playPillChime,
  playSword,
  playTap,
  setSoundMuted,
  startAmbientBgm,
} from "./lib/sound";

const BASE = import.meta.env.BASE_URL;

function formatAway(mins?: number): string {
  if (!mins || mins < 60) return `${mins || 0} 分钟`;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return m > 0 ? `${h} 小时 ${m} 分` : `${h} 小时`;
}

export default function App() {
  const [state, setState] = useState<WorldState>(() => loadSavedWorld() || createInitialWorld());
  const [tab, setTab] = useState<TabId>("story");
  const [simSheetOpen, setSimSheetOpen] = useState(false);
  const [alchemyOpen, setAlchemyOpen] = useState(false);
  const [charOpen, setCharOpen] = useState(false);
  const [muted, setMuted] = useState<boolean>(() => isSoundMuted());

  useEffect(() => {
    saveWorld(state);
  }, [state]);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "instant" as ScrollBehavior });
  }, [tab, state.activeEvent?.id, state.activeDuel?.id, state.player.ending?.id]);

  // Auto-start gentle ambient guqin BGM on first user gesture (unless muted)
  useEffect(() => {
    const unlock = () => {
      if (!isSoundMuted()) {
        startAmbientBgm();
      }
    };
    window.addEventListener("pointerdown", unlock, { once: true });
    return () => window.removeEventListener("pointerdown", unlock);
  }, []);

  const p = state.player;
  const reg = state.regions[p.locationId];
  const aura = getLuckAuraSummary(state);
  const equipped = getEquipped(state);
  const maxCult = REALM_MAX_CULT[p.realmIdx] || 100;
  const cultPct = Math.min(100, Math.round((p.cultivation / maxCult) * 100));
  const blockingAction = Boolean(state.activeEvent || state.activeDuel) || !p.alive || Boolean(p.ending);

  const toggleSound = () => {
    const next = !muted;
    setMuted(next);
    setSoundMuted(next);
    if (!next) playChoice(2);
  };

  const handleTab = (next: TabId) => {
    playTap();
    setTab(next);
  };

  const handleChoice = (choiceId: string) => {
    setState((prev) => {
      const next = applyChoice(prev, choiceId);
      if (next.player.realmIdx > prev.player.realmIdx) playBreakthrough();
      else if (next.activeDuel) playOmen();
      else playChoice(next.player.choicesMade);
      return next;
    });
  };

  const handleDuelMove = (move: DuelMove) => {
    playSword();
    setState((prev) => performDuelMove(prev, move));
  };

  const handleDuelAftermath = (action: DuelAftermath) => {
    playChoice(action === "loot" ? 0 : action === "spare" ? 3 : 4);
    setState((prev) => performDuelAftermath(prev, action));
  };

  const handleRefine = (recipeId: string) => {
    setState((prev) => {
      const next = performRefinePill(prev, recipeId);
      const grade = next.lastAlchemy?.grade;
      if (grade === "废丹") playOmen();
      else playPillChime(grade === "极品");
      return next;
    });
    setAlchemyOpen(false);
  };

  const handleEquip = (slot: EquipSlot, id: string) => {
    playTap();
    setState((prev) => {
      const cur = getEquipped(prev);
      const updated = {
        ...cur,
        ...(slot === "robe" ? { robeId: id } : slot === "accessory" ? { accessoryId: id } : { crownId: id }),
      };
      return { ...prev, player: { ...prev.player, equipped: updated } };
    });
  };

  const handleChallenge = (npcId: string) => {
    playOmen();
    setState((prev) => performAction(prev, { type: "challenge_npc", npcId }));
    setTab("story");
  };

  const handleTravel = (target: RegionId) => {
    playChoice(1);
    setState((prev) => performAction(prev, { type: "travel", target }));
    setTab("story");
  };

  const handleSimulate = (days: number) => {
    playTap();
    setSimSheetOpen(false);
    setState((prev) => {
      const next = performAction(prev, { type: "simulate", days });
      if (next.player.realmIdx > prev.player.realmIdx) playBreakthrough();
      else if (next.activeEvent?.isMajor) playOmen();
      return next;
    });
    setTab("story");
  };

  const handleNewRun = (seed?: number) => {
    playChoice(0);
    clearSavedWorld();
    setState(createInitialWorld(seed));
    setTab("story");
  };

  return (
    <div className="app-viewport">
      <div className="shanshui-backdrop" aria-hidden="true" />

      <main className="app-shell">
        {/* Compact Top Status Header */}
        <header className="status-bar">
          <div className="status-row-top">
            <div className="brand-group">
              <button
                type="button"
                className="avatar-btn"
                onClick={() => {
                  playTap();
                  setCharOpen(true);
                }}
                aria-label="人物换装"
                title="查看人物与换装"
              >
                <CharacterPortrait equipped={equipped} size="avatar" realmIdx={p.realmIdx} />
              </button>
              <div className="brand-stack">
                <div className="brand-name-line">
                  <h1 className="brand-title">尘劫录</h1>
                  <span className="realm-chip">{REALMS[p.realmIdx]}</span>
                </div>
                <span className="day-badge">
                  <Clock size={11} /> 第 <RollingNumber value={state.day} /> 日 · {reg.name}
                </span>
              </div>
            </div>

            <button
              type="button"
              className={`sound-toggle-btn ${muted ? "is-muted" : ""}`}
              onClick={toggleSound}
              aria-label={muted ? "开启背景音乐" : "静音背景音乐"}
              title={muted ? "开启古琴背景音乐" : "关闭背景音乐"}
            >
              {muted ? <VolumeX size={16} /> : <Volume2 size={16} />}
            </button>
          </div>

          <div className="kpi-strip">
            <div className="kpi-item">
              <span className="kpi-label">气血</span>
              <strong className={`kpi-val ${p.hp <= p.maxHp * 0.35 ? "is-danger" : ""}`}>
                <RollingNumber value={p.hp} />/{p.maxHp}
              </strong>
            </div>
            <div className="kpi-item">
              <span className="kpi-label">灵息</span>
              <strong className="kpi-val">
                <RollingNumber value={p.qi} />/{p.maxQi}
              </strong>
            </div>
            <div className="kpi-item">
              <span className="kpi-label">灵石</span>
              <strong className="kpi-val">
                <RollingNumber value={p.spiritStones} />
              </strong>
            </div>
            <div className="kpi-item">
              <span className="kpi-label">道行</span>
              <strong className="kpi-val">
                <RollingNumber key={p.realmIdx} value={cultPct} suffix="%" />
              </strong>
            </div>
          </div>

          <div className="cult-track" aria-label={`修为进度 ${cultPct}%`}>
            <div className="cult-fill" style={{ width: `${cultPct}%` }} />
          </div>
        </header>

        {/* ===== TAB 1: 道途 (Story / Action / Duel) ===== */}
        {tab === "story" && (
          <section className="tab-section">
            {/* Ending Card */}
            {p.ending && (
              <div className="hero-event-card">
                <div className="hero-art-wrap">
                  <img
                    src={`${BASE}art/${getEndingArt(p.ending)}`}
                    alt={p.ending.title}
                    className="hero-art-img"
                  />
                  <div className="hero-art-scrim" />
                  <span className="hero-art-eyebrow">{p.ending.subtitle}</span>
                </div>
                <div className="hero-event-body">
                  <h2 className="card-title">{p.ending.title}</h2>
                  <p className="event-prose">{p.ending.summary}</p>
                  <button
                    type="button"
                    className="primary-cta full-btn"
                    onClick={() => handleNewRun()}
                  >
                    <RotateCcw size={15} /> 再入轮回
                  </button>
                </div>
              </div>
            )}

            {/* Active Multi-Round Duel */}
            {!p.ending && state.activeDuel && (
              <DuelView
                state={state}
                duel={state.activeDuel}
                onMove={handleDuelMove}
                onAftermath={handleDuelAftermath}
              />
            )}

            {/* Offline Simulation Digest */}
            {!p.ending && !state.activeDuel && state.offlineSummary && (
              <div className="resolution-banner">
                <div className="res-banner-title">
                  <span>
                    {state.offlineSummary.awayMinutes
                      ? `阔别 ${formatAway(state.offlineSummary.awayMinutes)} · 历 ${state.offlineSummary.daysElapsed} 日`
                      : `推演 · 第 ${state.offlineSummary.fromDay} → ${state.offlineSummary.toDay} 日`}
                  </span>
                  <span className="hint-pill is-ink">
                    {state.offlineSummary.daysElapsed} 日
                  </span>
                </div>
                {state.offlineSummary.stoppedReason && (
                  <p className="res-banner-text">{state.offlineSummary.stoppedReason}</p>
                )}
                {state.offlineSummary.npcDeaths.length > 0 && (
                  <div className="hint-row">
                    {state.offlineSummary.npcDeaths.map((d) => (
                      <span key={d} className="hint-pill is-cinnabar">
                        陨落：{d}
                      </span>
                    ))}
                  </div>
                )}
                {state.offlineSummary.highlights.length > 0 && (
                  <ul className="clue-list">
                    {state.offlineSummary.highlights.slice(0, 3).map((h) => (
                      <li key={h}>{h}</li>
                    ))}
                  </ul>
                )}
              </div>
            )}

            {/* Previous Choice Resolution Banner */}
            {!p.ending && !state.activeDuel && !state.offlineSummary && state.lastResolution && (
              <div className="resolution-banner">
                <div className="res-banner-title">
                  <span>{state.lastResolution.title}</span>
                  <span className="kpi-label">第 {state.lastResolution.day} 日</span>
                </div>
                <p className="res-banner-text">{state.lastResolution.narrative}</p>
                {state.lastResolution.hints.length > 0 && (
                  <div className="hint-row">
                    {state.lastResolution.hints.map((h, i) => (
                      <span key={`${h.label}-${i}`} className={`hint-pill is-${h.tone}`}>
                        {h.label}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Active Event Card */}
            {!p.ending && !state.activeDuel && state.activeEvent && (
              <article className="hero-event-card">
                <div className="hero-art-wrap">
                  <img
                    src={`${BASE}art/${getEventArt(state, state.activeEvent)}`}
                    alt={state.activeEvent.title}
                    className="hero-art-img"
                  />
                  <div className="hero-art-scrim" />
                  <span className="hero-art-eyebrow">{state.activeEvent.eyebrow}</span>
                </div>
                <div className="hero-event-body">
                  <h2 className="card-title">{state.activeEvent.title}</h2>
                  <p className="event-prose">{state.activeEvent.body}</p>

                  <div className="choices-list">
                    {state.activeEvent.choices.map((c) => {
                      const costMatch = c.costHint?.match(/(\d+)/);
                      const costNum = costMatch ? Number(costMatch[1]) : 0;
                      const lackStones = costNum > 0 && p.spiritStones < costNum;
                      return (
                        <button
                          key={c.id}
                          type="button"
                          className="choice-btn"
                          disabled={c.disabled || lackStones}
                          style={lackStones ? { opacity: 0.48 } : undefined}
                          onClick={() => handleChoice(c.id)}
                        >
                          <div>
                            <div className="choice-main">{c.label}</div>
                            {c.sublabel && <div className="choice-sub">{c.sublabel}</div>}
                          </div>
                          {c.costHint ? (
                            <span className="choice-cost">{c.costHint}</span>
                          ) : (
                            <ChevronRight size={16} color="#848e91" />
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </article>
            )}

            {/* Quiet Free-Play Action Deck */}
            {!p.ending && !state.activeDuel && !state.activeEvent && (
              <div className="hero-event-card">
                <div className="hero-art-wrap region-strip-wrap">
                  <img
                    src={`${BASE}art/${getRegionArt(reg.id)}`}
                    alt={reg.name}
                    className="hero-art-img"
                  />
                  <div className="hero-art-scrim" />
                  <span className="hero-art-eyebrow">
                    {reg.weather} · 凶险 {reg.danger}
                  </span>
                </div>
                <div className="region-card-body">
                  <div className="region-detail-top">
                    <h2 className="card-title">{reg.name}</h2>
                    <span className="pill-subtle">灵气 {reg.qiDensity}</span>
                  </div>

                  <div className="action-grid" style={{ marginTop: 8 }}>
                    <button
                      type="button"
                      className="action-tile"
                      onClick={() => {
                        playChoice(1);
                        setState((prev) => performAction(prev, { type: "meditate" }));
                      }}
                    >
                      <strong>
                        <Wind size={15} color="#48776f" /> 静坐吐纳
                      </strong>
                      <span>耗 1 日 · 涨道行</span>
                    </button>
                    <button
                      type="button"
                      className="action-tile"
                      onClick={() => {
                        playChoice(2);
                        setState((prev) => performAction(prev, { type: "scavenge" }));
                      }}
                    >
                      <strong>
                        <Compass size={15} color="#a8762c" /> 探查灵机
                      </strong>
                      <span>耗 1 日 · 寻灵石奇遇</span>
                    </button>
                    <button
                      type="button"
                      className="action-tile"
                      onClick={() => {
                        playChoice(4);
                        setState((prev) => performAction(prev, { type: "rest" }));
                      }}
                    >
                      <strong>
                        <Moon size={15} color="#556066" /> 息心养神
                      </strong>
                      <span>耗 1 日 · 愈伤降劫</span>
                    </button>
                    <button
                      type="button"
                      className="action-tile"
                      onClick={() => {
                        playTap();
                        setAlchemyOpen(true);
                      }}
                    >
                      <strong>
                        <Flame size={15} color="#b94437" /> 开炉炼丹
                      </strong>
                      <span>火候 {p.alchemySkill} · 炼灵草</span>
                    </button>
                  </div>

                  <button
                    type="button"
                    className="primary-cta full-btn"
                    onClick={() => {
                      playTap();
                      setSimSheetOpen(true);
                    }}
                  >
                    <Sparkles size={15} /> 闭关推演时间
                  </button>
                </div>
              </div>
            )}

            {/* Qualitative 4D Luck Aura Card */}
            <div className="glass-card">
              <div className="sub-block-title" style={{ marginBottom: 8 }}>
                <Sparkles size={13} /> 模糊天机
              </div>
              <div className="aura-grid">
                <div className="aura-cell">
                  <span className="aura-k">天命</span>
                  <span className="aura-v">{aura.destiny}</span>
                </div>
                <div className="aura-cell">
                  <span className="aura-k">福缘</span>
                  <span className="aura-v">{aura.fortune}</span>
                </div>
                <div className="aura-cell">
                  <span className="aura-k">劫数</span>
                  <span className="aura-v">{aura.tribulation}</span>
                </div>
                <div className="aura-cell">
                  <span className="aura-k">遮蔽</span>
                  <span className="aura-v">{aura.veil}</span>
                </div>
              </div>
            </div>

            {/* Compact Inventory Card */}
            {p.inventory.length > 0 && (
              <div className="glass-card">
                <div className="region-detail-top" style={{ marginBottom: 8 }}>
                  <div className="sub-block-title">随身行囊</div>
                  {!blockingAction && (
                    <button
                      type="button"
                      className="icon-pill-btn"
                      onClick={() => {
                        playTap();
                        setAlchemyOpen(true);
                      }}
                    >
                      <Flame size={12} color="#b94437" /> 丹炉
                    </button>
                  )}
                </div>
                <div className="inv-list">
                  {p.inventory.map((item) => (
                    <div key={item.id} className="inv-row">
                      <div>
                        <div className="inv-name">
                          <span className={`rarity-dot is-${item.rarity}`} />
                          {item.name} ×{item.qty}
                        </div>
                        <div className="inv-hint">{item.effectHint}</div>
                      </div>
                      {item.usable && p.alive && (
                        <button
                          type="button"
                          className="icon-pill-btn"
                          onClick={() => {
                            playPillChime(false);
                            setState((prev) =>
                              performAction(prev, { type: "use_item", itemId: item.id })
                            );
                          }}
                        >
                          使用
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </section>
        )}

        {/* ===== TAB 2: 山河 (Map) ===== */}
        {tab === "map" && (
          <WorldMapView
            state={state}
            onTravel={handleTravel}
            travelLocked={blockingAction}
          />
        )}

        {/* ===== TAB 3: 众生 (NPCs) ===== */}
        {tab === "npcs" && (
          <NpcRosterView
            state={state}
            onChallenge={handleChallenge}
            challengeDisabled={blockingAction}
          />
        )}

        {/* ===== TAB 4: 世记 (Chronicle) ===== */}
        {tab === "chronicle" && <ChronicleView state={state} onNewRun={handleNewRun} />}
      </main>

      {/* Floating Liquid Glass Capsule Dock */}
      <FloatingDock
        active={tab}
        onChange={handleTab}
        onOpenSim={() => {
          playTap();
          setSimSheetOpen(true);
        }}
        simDisabled={blockingAction}
        hasEventBadge={Boolean(state.activeEvent || state.activeDuel)}
      />

      {/* Offline Simulation Sheet */}
      {simSheetOpen && (
        <div
          className="sheet-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="闭关推演"
          onClick={() => setSimSheetOpen(false)}
        >
          <div className="sheet-panel" onClick={(e) => e.stopPropagation()}>
            <div className="sheet-handle" />
            <div className="region-detail-top" style={{ marginBottom: 0 }}>
              <div>
                <span className="eyebrow">每离开 30 分钟 = 1 游戏日</span>
                <h3 className="card-title">闭关推演</h3>
              </div>
              <button
                type="button"
                className="icon-pill-btn"
                onClick={() =>
                  setState((prev) => ({
                    ...prev,
                    offlineClockEnabled: !prev.offlineClockEnabled,
                  }))
                }
              >
                离线时钟：{state.offlineClockEnabled ? "开启" : "暂停"}
              </button>
            </div>
            <div className="sim-options">
              <button type="button" className="sim-choice" onClick={() => handleSimulate(3)}>
                <strong>3 日</strong>
                <span>轻度吐纳</span>
              </button>
              <button type="button" className="sim-choice" onClick={() => handleSimulate(7)}>
                <strong>7 日</strong>
                <span>观风云变</span>
              </button>
              <button type="button" className="sim-choice" onClick={() => handleSimulate(14)}>
                <strong>14 日</strong>
                <span>半月沧桑</span>
              </button>
            </div>
            <button
              type="button"
              className="secondary-btn"
              onClick={() => {
                setSimSheetOpen(false);
                setState((prev) => performAction(prev, { type: "seclude_ending" }));
              }}
            >
              就此隐遁山林（中途结局）
            </button>
          </div>
        </div>
      )}

      {/* Alchemy Refining Sheet */}
      {alchemyOpen && (
        <AlchemySheet
          state={state}
          onRefine={handleRefine}
          onClose={() => setAlchemyOpen(false)}
        />
      )}

      {/* Character Wardrobe Sheet */}
      {charOpen && (
        <CharacterSheet
          state={state}
          onEquip={handleEquip}
          onClose={() => setCharOpen(false)}
        />
      )}
    </div>
  );
}
