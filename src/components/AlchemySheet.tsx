import { Flame, X } from "lucide-react";
import { ALCHEMY_RECIPES, findMatchingHerb, getAlchemyRiskLabel } from "../sim/alchemy";
import { WorldState } from "../sim/types";

interface AlchemySheetProps {
  state: WorldState;
  onRefine: (recipeId: string) => void;
  onClose: () => void;
}

export function AlchemySheet({ state, onRefine, onClose }: AlchemySheetProps) {
  const p = state.player;
  const mentorHere =
    state.npcs["lu_qingshan"]?.alive &&
    state.npcs["lu_qingshan"].locationId === p.locationId &&
    (p.relations["lu_qingshan"]?.trust || 0) >= 12;

  return (
    <div
      className="sheet-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="丹炉炼丹"
      onClick={onClose}
    >
      <div className="sheet-panel alchemy-sheet" onClick={(e) => e.stopPropagation()}>
        <div className="sheet-handle" />
        <div className="region-detail-top" style={{ marginBottom: 0 }}>
          <div>
            <span className="eyebrow">
              火候 {p.alchemySkill}/100 · {p.locationId === "mist_valley" ? "药谷灵火加成" : mentorHere ? "陆青山在侧指点" : "寻常地火"}
            </span>
            <h3 className="card-title">开炉炼丹</h3>
          </div>
          <button type="button" className="icon-pill-btn" onClick={onClose} aria-label="关闭丹炉">
            <X size={14} /> 收炉
          </button>
        </div>

        <p className="prose-muted" style={{ marginBottom: 0 }}>
          灵材入炉随气运与火候凝成【废丹 / 下品 / 良品 / 极品】。极品成丹会有异象，也略微抬升天道关注。
        </p>

        <div className="recipe-list">
          {ALCHEMY_RECIPES.map((recipe) => {
            const herb = findMatchingHerb(state, recipe);
            const risk = getAlchemyRiskLabel(state, recipe);
            const canRefine = Boolean(herb) && p.spiritStones >= recipe.stoneCost;
            return (
              <div key={recipe.id} className="recipe-card">
                <div className="recipe-top">
                  <div>
                    <div className="res-name">
                      <Flame size={13} color={risk.tone === "cinnabar" ? "#b94437" : "#a8762c"} />
                      {recipe.name}
                    </div>
                    <div className="res-desc">{recipe.desc}</div>
                  </div>
                  <span className={`seal-tag is-${risk.tone === "jade" ? "calm" : risk.tone === "amber" ? "warn" : "danger"}`}>
                    {risk.label}
                  </span>
                </div>

                <div className="recipe-footer">
                  <span className="kpi-label">
                    灵材：{herb ? `${herb.name} ×${herb.qty}` : "缺对应灵草"} · {recipe.stoneCost} 灵石
                  </span>
                  <button
                    type="button"
                    className={`refine-btn ${canRefine ? "" : "is-disabled"}`}
                    disabled={!canRefine}
                    onClick={() => onRefine(recipe.id)}
                  >
                    开炉
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
