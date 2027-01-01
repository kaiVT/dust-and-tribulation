import { useState } from "react";
import { MapPin, Sparkles, AlertTriangle, Navigation, Users } from "lucide-react";
import { REALMS, RegionId, WorldState } from "../sim/types";

interface WorldMapViewProps {
  state: WorldState;
  onTravel: (target: RegionId) => void;
  travelLocked: boolean;
}

const EDGES: [RegionId, RegionId][] = [
  ["broken_temple", "bamboo_market"],
  ["broken_temple", "mist_valley"],
  ["broken_temple", "cold_river"],
  ["bamboo_market", "mist_valley"],
  ["bamboo_market", "red_cliff"],
  ["bamboo_market", "cold_river"],
  ["mist_valley", "red_cliff"],
  ["red_cliff", "cold_river"],
];

export function WorldMapView({ state, onTravel, travelLocked }: WorldMapViewProps) {
  const [selectedId, setSelectedId] = useState<RegionId>(state.player.locationId);
  const selected = state.regions[selectedId];
  const here = state.player.locationId;
  const npcsInSelected = Object.values(state.npcs).filter(
    (n) => n.alive && n.locationId === selectedId
  );

  return (
    <section className="tab-section">
      <div className="section-head">
        <div>
          <span className="eyebrow">五方山河</span>
          <h2 className="page-title">云岚地势图</h2>
        </div>
        <span className="pill-subtle">
          <MapPin size={13} /> {state.regions[here].name}
        </span>
      </div>

      {/* Interactive SVG Ink-Wash Region Graph */}
      <div className="glass-card map-canvas-card">
        <svg
          viewBox="0 0 100 100"
          className="ink-map-svg"
          role="img"
          aria-label="五方修仙地势图"
        >
          {/* Soft mist contour rings */}
          <ellipse cx="32" cy="26" rx="22" ry="13" className="mist-ring" />
          <ellipse cx="74" cy="28" rx="20" ry="14" className="mist-ring" />
          <ellipse cx="52" cy="60" rx="28" ry="16" className="mist-ring" />

          {/* Curved ink paths between regions */}
          {EDGES.map(([a, b]) => {
            const ra = state.regions[a];
            const rb = state.regions[b];
            const mx = (ra.coords.x + rb.coords.x) / 2;
            const my = (ra.coords.y + rb.coords.y) / 2 - 4;
            const isHighlighted = a === selectedId || b === selectedId;
            return (
              <path
                key={`${a}-${b}`}
                d={`M ${ra.coords.x} ${ra.coords.y} Q ${mx} ${my} ${rb.coords.x} ${rb.coords.y}`}
                className={`map-edge ${isHighlighted ? "is-active" : ""}`}
              />
            );
          })}

          {/* Region nodes */}
          {Object.values(state.regions).map((reg) => {
            const isHere = reg.id === here;
            const isSel = reg.id === selectedId;
            const npcCount = Object.values(state.npcs).filter(
              (n) => n.alive && n.locationId === reg.id
            ).length;
            const hasMythic = reg.resources.some((r) => r.rarity === "mythic");
            const dangerColor =
              reg.danger >= 65
                ? "#C2483A"
                : reg.danger >= 40
                ? "#B88438"
                : "#4E7D75";

            return (
              <g
                key={reg.id}
                className="map-node-group"
                onClick={() => setSelectedId(reg.id)}
                role="button"
                tabIndex={0}
                aria-label={`${reg.name}，危险度${reg.danger}，修士${npcCount}人`}
              >
                {isHere && (
                  <circle
                    cx={reg.coords.x}
                    cy={reg.coords.y}
                    r="6.2"
                    className="map-node-pulse"
                  />
                )}
                <circle
                  cx={reg.coords.x}
                  cy={reg.coords.y}
                  r={isSel ? 4.4 : 3.6}
                  fill={isHere ? "#1E242B" : "#F6F2E8"}
                  stroke={isSel ? "#4E7D75" : dangerColor}
                  strokeWidth={isSel ? "1.1" : "0.75"}
                />
                {hasMythic && (
                  <circle
                    cx={reg.coords.x + 3.4}
                    cy={reg.coords.y - 3.2}
                    r="1.3"
                    fill="#B88438"
                  />
                )}
                <text
                  x={reg.coords.x}
                  y={reg.coords.y + 8.6}
                  textAnchor="middle"
                  className={`map-node-label ${isSel ? "is-sel" : ""}`}
                >
                  {reg.name}
                </text>
                <text
                  x={reg.coords.x}
                  y={reg.coords.y + 12.6}
                  textAnchor="middle"
                  className="map-node-meta"
                >
                  {reg.weather} · {npcCount}人
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      {/* Selected Region Detail Card */}
      <div className="glass-card region-detail-card">
        <div className="region-detail-top">
          <div>
            <span className="eyebrow">{selected.subtitle}</span>
            <h3 className="card-title">{selected.name}</h3>
          </div>
          <span className={`seal-tag ${selected.danger >= 65 ? "is-danger" : selected.danger >= 40 ? "is-warn" : "is-calm"}`}>
            <AlertTriangle size={12} /> 凶险 {selected.danger}
          </span>
        </div>
        <p className="prose-muted">{selected.description}</p>

        <div className="mini-stat-row">
          <div className="mini-stat">
            <span>灵气</span>
            <strong>{selected.qiDensity}</strong>
          </div>
          <div className="mini-stat">
            <span>天象</span>
            <strong>{selected.weather}</strong>
          </div>
          <div className="mini-stat">
            <span>风声</span>
            <strong>{selected.rumorHeat}</strong>
          </div>
          <div className="mini-stat">
            <span>修士</span>
            <strong>{npcsInSelected.length}</strong>
          </div>
        </div>

        {/* Active Resources */}
        <div className="sub-block">
          <div className="sub-block-title">
            <Sparkles size={13} /> 当前显露灵物
          </div>
          {selected.resources.length === 0 ? (
            <p className="empty-hint">此处灵机已被各方采撷一空，静待下次灵潮。</p>
          ) : (
            <div className="resource-list">
              {selected.resources.map((res) => (
                <div key={res.id} className="resource-row">
                  <div>
                    <div className="res-name">
                      <span className={`rarity-dot is-${res.rarity}`} />
                      {res.name}
                    </div>
                    <div className="res-desc">{res.description}</div>
                  </div>
                  <span className={`res-state ${res.maturingDays === 0 ? "is-ready" : ""}`}>
                    {res.maturingDays === 0 ? "可争夺" : `${res.maturingDays}日后熟`}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* NPCs Currently Seen Here */}
        <div className="sub-block">
          <div className="sub-block-title">
            <Users size={13} /> 活跃修士（仅表层印象）
          </div>
          {npcsInSelected.length === 0 ? (
            <p className="empty-hint">此刻山道静谧，未见其他修士踪迹。</p>
          ) : (
            <div className="chip-row">
              {npcsInSelected.map((n) => (
                <span key={n.id} className="npc-pill">
                  {n.name} · {REALMS[n.realmIdx]}
                </span>
              ))}
            </div>
          )}
        </div>

        {selectedId !== here ? (
          <button
            type="button"
            className="primary-cta full-btn"
            disabled={travelLocked}
            onClick={() => onTravel(selectedId)}
          >
            <Navigation size={15} />
            {travelLocked ? "请先完成当前抉择" : `动身前往${selected.name}（耗 1 日）`}
          </button>
        ) : (
          <div className="here-banner">你此刻正身处此地</div>
        )}
      </div>
    </section>
  );
}
