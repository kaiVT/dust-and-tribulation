import { EquippedGear } from "../lib/wardrobe";

interface CharacterPortraitProps {
  equipped: EquippedGear;
  size?: "avatar" | "full";
  realmIdx?: number;
}

const ROBE_PALETTE: Record<string, { main: string; trim: string; inner: string; sash: string }> = {
  robe_linen: { main: "#d5cec0", trim: "#7c776b", inner: "#f4efe2", sash: "#5f5c54" },
  robe_bamboo: { main: "#6f9289", trim: "#3e5c55", inner: "#f0eee4", sash: "#364f49" },
  robe_herbal: { main: "#8eaa95", trim: "#58735e", inner: "#f6f3e8", sash: "#a8762c" },
  robe_taoist: { main: "#42525c", trim: "#c7bc9e", inner: "#f4efe2", sash: "#8d6b32" },
  robe_ember: { main: "#2c282b", trim: "#b94437", inner: "#e6d7cb", sash: "#b94437" },
};

export function CharacterPortrait({ equipped, size = "full", realmIdx = 0 }: CharacterPortraitProps) {
  const pal = ROBE_PALETTE[equipped.robeId] || ROBE_PALETTE.robe_linen;
  const isAvatar = size === "avatar";

  return (
    <svg
      viewBox={isAvatar ? "22 10 56 56" : "0 0 100 120"}
      className={isAvatar ? "portrait-svg-avatar" : "portrait-svg-full"}
      role="img"
      aria-label="人物立绘"
    >
      <defs>
        <radialGradient id={`halo-${size}`} cx="50%" cy="38%" r="48%">
          <stop offset="0%" stopColor={equipped.crownId === "crown_halo" ? "#e4c271" : "#78b3a8"} stopOpacity="0.32" />
          <stop offset="100%" stopColor="#f6f2e8" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={`bg-${size}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#eef0e8" />
          <stop offset="100%" stopColor="#d8e0d8" />
        </linearGradient>
      </defs>

      {/* Soft ink-wash backdrop medallion */}
      <rect x="0" y="0" width="100" height="120" fill={`url(#bg-${size})`} />
      <circle cx="50" cy="46" r="38" fill={`url(#halo-${size})`} />

      {/* Distant mist lines */}
      {!isAvatar && (
        <>
          <path d="M8 94 Q28 84 52 92 T96 86 L96 120 L0 120 Z" fill="#b7c6be" opacity="0.45" />
          <path d="M0 104 Q32 96 60 104 T100 100 L100 120 L0 120 Z" fill="#8ea39a" opacity="0.35" />
        </>
      )}

      {/* Spirit aura ribbons for high crown/realm */}
      {(equipped.crownId === "crown_halo" || realmIdx >= 4) && !isAvatar && (
        <g opacity="0.72" fill="none" strokeWidth="1.2">
          <path d="M18 68 C22 40, 78 40, 82 68" stroke="#c89e4b" strokeDasharray="3 2" />
          <path d="M24 34 Q50 10 76 34" stroke="#6aa399" />
          <circle cx="24" cy="34" r="1.4" fill="#d9b25f" />
          <circle cx="76" cy="34" r="1.4" fill="#6aa399" />
        </g>
      )}

      {/* Long flowing dark hair behind shoulders */}
      <path d="M36 32 Q32 54 30 78 Q38 72 44 68 L56 68 Q62 72 70 78 Q68 54 64 32 Z" fill="#282b2e" />

      {/* Shoulders & Outer Robe */}
      <path
        d="M25 112 L28 66 Q33 56 44 54 L56 54 Q67 56 72 66 L75 112 Z"
        fill={pal.main}
        stroke="#2b3033"
        strokeWidth="0.9"
      />
      {/* Wide Flowing Sleeves */}
      <path d="M28 66 Q18 76 20 96 L32 92 L32 70 Z" fill={pal.main} stroke="#2b3033" strokeWidth="0.8" />
      <path d="M72 66 Q82 76 80 96 L68 92 L68 70 Z" fill={pal.main} stroke="#2b3033" strokeWidth="0.8" />
      {/* Inner collar V-neck */}
      <path d="M43 54 L50 72 L57 54 Z" fill={pal.inner} />
      <path d="M42 54 L50 76 L58 54" fill="none" stroke={pal.trim} strokeWidth="1.9" />
      {/* Crossed robe lap seam */}
      <path d="M50 76 L44 112" stroke={pal.trim} strokeWidth="1.2" opacity="0.85" />
      {/* Waist Sash */}
      <rect x="33" y="80" width="34" height="5.5" rx="1.6" fill={pal.sash} />
      <path d="M46 85 L43 103" stroke={pal.sash} strokeWidth="2.6" strokeLinecap="round" />
      <path d="M54 85 L56 101" stroke={pal.trim} strokeWidth="1.6" strokeLinecap="round" />

      {/* Neck & Face */}
      <rect x="46" y="47" width="8" height="9" rx="3" fill="#ebd6c3" />
      <ellipse cx="50" cy="36" rx="11.5" ry="13.5" fill="#f3e1cf" stroke="#3a332d" strokeWidth="0.6" />
      {/* Calm expressive brows & eyes */}
      <path d="M42 34 Q45 32.5 47.5 34" fill="none" stroke="#2c2d2e" strokeWidth="0.9" strokeLinecap="round" />
      <path d="M52.5 34 Q55 32.5 58 34" fill="none" stroke="#2c2d2e" strokeWidth="0.9" strokeLinecap="round" />
      <circle cx="45" cy="37.2" r="1.15" fill="#232629" />
      <circle cx="55" cy="37.2" r="1.15" fill="#232629" />
      {/* Quiet faint smile */}
      <path d="M48 43.5 Q50 44.8 52 43.5" fill="none" stroke="#9e6d5f" strokeWidth="0.85" strokeLinecap="round" />

      {/* Hair Bangs & Topknot */}
      <path
        d="M37.5 34 Q38 20 50 19.5 Q62 20 62.5 34 Q59 27 53 26.5 Q50 28 46 26.5 Q41 28 37.5 34 Z"
        fill="#222528"
      />
      <ellipse cx="50" cy="17.5" rx="6.2" ry="5" fill="#222528" />

      {/* Crown / Hairpiece Layer */}
      {equipped.crownId === "crown_pin" && (
        <line x1="40" y1="18" x2="61" y2="15.5" stroke="#8f6b47" strokeWidth="1.5" strokeLinecap="round" />
      )}
      {equipped.crownId === "crown_jade" && (
        <g>
          <line x1="39" y1="17.5" x2="62" y2="15" stroke="#5b9b8e" strokeWidth="1.8" strokeLinecap="round" />
          <circle cx="62" cy="15" r="2.1" fill="#8ad4c7" />
        </g>
      )}
      {equipped.crownId === "crown_halo" && (
        <g>
          <path d="M43 18 L46 11 L50 14 L54 11 L57 18 Z" fill="#d9b25f" stroke="#7c5d22" strokeWidth="0.6" />
          <circle cx="50" cy="10.5" r="1.4" fill="#fff3c9" />
        </g>
      )}
      {equipped.crownId === "crown_hat" && (
        <g>
          <path d="M22 25 L50 8 L78 25 Z" fill="#c8b07b" stroke="#6d5c3b" strokeWidth="0.9" />
          <path d="M31 20 Q50 16 69 20" fill="none" stroke="#8a744a" strokeWidth="0.7" />
          <path d="M24 25 Q50 28 76 25" fill="none" stroke="#6d5c3b" strokeWidth="0.9" />
          {/* Soft mist veil hanging slightly */}
          <path d="M26 25 L29 36 M74 25 L71 36" stroke="#f6f2e8" strokeWidth="1.1" opacity="0.55" />
        </g>
      )}

      {/* Waist Accessory Layer */}
      {!isAvatar && equipped.accessoryId === "acc_jade" && (
        <g>
          <line x1="59" y1="84" x2="60" y2="91" stroke="#3c5e56" strokeWidth="0.9" />
          <rect x="57" y="90" width="6" height="9" rx="1.6" fill="#7ec9bd" stroke="#2d5b53" strokeWidth="0.6" />
          <path d="M58 92 L61 95 L59 98" fill="none" stroke="#e9fffb" strokeWidth="0.6" />
          <circle cx="60" cy="94" r="7" fill="#7ec9bd" opacity="0.18" />
        </g>
      )}
      {!isAvatar && equipped.accessoryId === "acc_bell" && (
        <g>
          <line x1="59" y1="84" x2="60" y2="91" stroke="#855a27" strokeWidth="0.9" />
          <path d="M56.5 96 L63.5 96 L62 91 L58 91 Z" fill="#d49e46" stroke="#6e4b16" strokeWidth="0.6" />
          <circle cx="60" cy="97" r="1.1" fill="#6e4b16" />
        </g>
      )}
      {!isAvatar && equipped.accessoryId === "acc_seal" && (
        <g>
          <line x1="59" y1="84" x2="60" y2="90" stroke="#7c5d22" strokeWidth="0.9" />
          <rect x="56.5" y="90" width="7" height="7" rx="1" fill="#5b8a82" stroke="#2e4a45" strokeWidth="0.7" />
          <rect x="58.5" y="92" width="3" height="3" fill="#c2483a" />
        </g>
      )}
      {!isAvatar && equipped.accessoryId === "acc_token" && (
        <g>
          <line x1="59" y1="84" x2="60" y2="91" stroke="#30353a" strokeWidth="0.9" />
          <rect x="57.5" y="91" width="5" height="9" rx="0.8" fill="#464d54" stroke="#1e242b" strokeWidth="0.6" />
          <line x1="60" y1="93" x2="60" y2="98" stroke="#c7d0d4" strokeWidth="0.7" />
        </g>
      )}
    </svg>
  );
}
