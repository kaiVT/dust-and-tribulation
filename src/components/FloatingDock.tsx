import { Compass, Map, ScrollText, Users, FastForward } from "lucide-react";

export type TabId = "story" | "map" | "npcs" | "chronicle";

interface FloatingDockProps {
  active: TabId;
  onChange: (tab: TabId) => void;
  onOpenSim: () => void;
  simDisabled?: boolean;
  hasEventBadge?: boolean;
}

const ITEMS: { id: TabId; label: string; Icon: typeof Compass }[] = [
  { id: "story", label: "道途", Icon: Compass },
  { id: "map", label: "山河", Icon: Map },
  { id: "npcs", label: "众生", Icon: Users },
  { id: "chronicle", label: "世记", Icon: ScrollText },
];

export function FloatingDock({
  active,
  onChange,
  onOpenSim,
  simDisabled,
  hasEventBadge,
}: FloatingDockProps) {
  return (
    <nav className="floating-dock-wrap" aria-label="主导航">
      <div className="glass-capsule">
        {ITEMS.map(({ id, label, Icon }) => {
          const isActive = active === id;
          return (
            <button
              key={id}
              type="button"
              className={`dock-item ${isActive ? "is-active" : ""}`}
              onClick={() => onChange(id)}
              aria-label={label}
              aria-current={isActive ? "page" : undefined}
            >
              <span className="dock-icon-wrap">
                <Icon size={19} strokeWidth={isActive ? 2.1 : 1.75} />
                {id === "story" && hasEventBadge && !isActive && (
                  <span className="dock-dot" aria-hidden="true" />
                )}
              </span>
              {isActive && <span className="dock-label">{label}</span>}
            </button>
          );
        })}
      </div>

      <button
        type="button"
        className="glass-action-circle"
        onClick={onOpenSim}
        disabled={simDisabled}
        aria-label="闭关推演"
        title="闭关推演时间"
      >
        <FastForward size={19} strokeWidth={1.9} />
      </button>
    </nav>
  );
}
