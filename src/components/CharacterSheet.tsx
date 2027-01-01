import { useState } from "react";
import { Lock, Check, X } from "lucide-react";
import { REALMS, WorldState } from "../sim/types";
import { EquipSlot, getEquipped, getUnlockedCount, WARDROBE } from "../lib/wardrobe";
import { CharacterPortrait } from "./CharacterPortrait";

interface CharacterSheetProps {
  state: WorldState;
  onEquip: (slot: EquipSlot, id: string) => void;
  onClose: () => void;
}

const SLOT_LABELS: [EquipSlot, string][] = [
  ["robe", "衣袍"],
  ["accessory", "配饰"],
  ["crown", "头冠"],
];

export function CharacterSheet({ state, onEquip, onClose }: CharacterSheetProps) {
  const [slot, setSlot] = useState<EquipSlot>("robe");
  const p = state.player;
  const equipped = getEquipped(state);
  const items = WARDROBE.filter((i) => i.slot === slot);
  const unlockedTotal = getUnlockedCount(state);

  const activeId =
    slot === "robe"
      ? equipped.robeId
      : slot === "accessory"
      ? equipped.accessoryId
      : equipped.crownId;

  return (
    <div
      className="sheet-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="人物换装"
      onClick={onClose}
    >
      <div className="sheet-panel char-sheet" onClick={(e) => e.stopPropagation()}>
        <div className="sheet-handle" />
        <div className="region-detail-top" style={{ marginBottom: 0 }}>
          <div>
            <span className="eyebrow">
              {REALMS[p.realmIdx]} · 已解锁 {unlockedTotal}/{WARDROBE.length}
            </span>
            <h3 className="card-title">{p.name}</h3>
          </div>
          <button type="button" className="icon-pill-btn" onClick={onClose} aria-label="关闭人物">
            <X size={14} /> 收起
          </button>
        </div>

        {/* Live Layered Character Preview */}
        <div className="char-stage">
          <div className="char-frame">
            <CharacterPortrait equipped={equipped} size="full" realmIdx={p.realmIdx} />
          </div>
          <div className="char-summary">
            <div className="char-stat-line">
              <span>衣袍</span>
              <strong>{WARDROBE.find((w) => w.id === equipped.robeId)?.name}</strong>
            </div>
            <div className="char-stat-line">
              <span>配饰</span>
              <strong>{WARDROBE.find((w) => w.id === equipped.accessoryId)?.name}</strong>
            </div>
            <div className="char-stat-line">
              <span>头冠</span>
              <strong>{WARDROBE.find((w) => w.id === equipped.crownId)?.name}</strong>
            </div>
            <div className="char-stat-line">
              <span>胜场 / 同道</span>
              <strong>
                {p.battlesWon} / {p.allies.length}
              </strong>
            </div>
          </div>
        </div>

        {/* Slot Tabs */}
        <div className="segmented-bar" style={{ gridTemplateColumns: "repeat(3, 1fr)" }}>
          {SLOT_LABELS.map(([id, label]) => (
            <button
              key={id}
              type="button"
              className={`seg-btn ${slot === id ? "is-active" : ""}`}
              onClick={() => setSlot(id)}
            >
              {label}
            </button>
          ))}
        </div>

        {/* Cosmetic Items List */}
        <div className="wardrobe-grid">
          {items.map((item) => {
            const unlocked = item.checkUnlocked(state);
            const isWearing = activeId === item.id;
            return (
              <button
                key={item.id}
                type="button"
                disabled={!unlocked}
                className={`wardrobe-card ${isWearing ? "is-wearing" : ""} ${!unlocked ? "is-locked" : ""}`}
                onClick={() => onEquip(item.slot, item.id)}
              >
                <div className="wardrobe-top">
                  <span className="res-name">
                    <span className={`rarity-dot is-${item.rarity}`} />
                    {item.name}
                  </span>
                  {isWearing ? (
                    <Check size={14} color="#48776f" />
                  ) : !unlocked ? (
                    <Lock size={13} color="#848e91" />
                  ) : null}
                </div>
                <span className="wardrobe-bonus">{unlocked ? item.bonusText : item.unlockHint}</span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
