export type RegionId =
  | "broken_temple"
  | "bamboo_market"
  | "mist_valley"
  | "red_cliff"
  | "cold_river";

export type Weather = "晴岚" | "细雨" | "浓雾" | "灵潮" | "血煞";

export interface LuckVector {
  /** 天命: 奇遇、古修传承、绝境转机 */
  destiny: number;
  /** 福缘: 宝物、善缘、化解敌意 */
  fortune: number;
  /** 劫数: 争夺、背叛、暗算、雷劫 */
  tribulation: number;
  /** 遮蔽: 匿踪、识破伪装、降低天道关注 */
  veil: number;
}

export type RealmName =
  | "凡人"
  | "炼气一层"
  | "炼气二层"
  | "炼气三层"
  | "炼气四层"
  | "炼气五层"
  | "炼气六层"
  | "炼气七层"
  | "炼气八层"
  | "炼气九层"
  | "筑基初期"
  | "筑基中期"
  | "筑基圆满";

export const REALMS: RealmName[] = [
  "凡人",
  "炼气一层",
  "炼气二层",
  "炼气三层",
  "炼气四层",
  "炼气五层",
  "炼气六层",
  "炼气七层",
  "炼气八层",
  "炼气九层",
  "筑基初期",
  "筑基中期",
  "筑基圆满",
];

export const REALM_MAX_CULT: number[] = [
  30, 50, 70, 95, 125, 160, 200, 250, 310, 380, 500, 650, 999,
];

export type ResourceRarity = "common" | "rare" | "mythic";
export type ResourceKind = "herb" | "pill" | "manual" | "cave" | "relic";

export interface WorldResource {
  id: string;
  name: string;
  kind: ResourceKind;
  rarity: ResourceRarity;
  regionId: RegionId;
  value: number;
  spawnDay: number;
  /** 剩余成熟天数（0 表示可立即争夺） */
  maturingDays: number;
  contenders: string[];
  description: string;
}

export interface InventoryItem {
  id: string;
  name: string;
  kind: ResourceKind | "token";
  rarity: ResourceRarity;
  qty: number;
  effectHint: string;
  usable?: boolean;
}

export type NpcAlignment = "righteous" | "selfish" | "evil" | "opportunist";
export type NpcDisguise =
  | "none"
  | "gentle_scholar"
  | "kind_elder"
  | "shy_herb_girl"
  | "cold_loner";

export type NpcGoal =
  | "seek_herb"
  | "cultivate"
  | "hunt_rival"
  | "trade"
  | "explore_cave"
  | "rest"
  | "flee";

/** 底层真实人格 —— 严禁直接渲染给玩家看 */
export interface NpcTrueProfile {
  alignment: NpcAlignment;
  disguise: NpcDisguise;
  ambition: number; // 0..100
  greed: number; // 0..100
  loyalty: number; // 0..100
  deception: number; // 0..100
  vendettaTargetId?: string;
}

/** 玩家可见的表层印象与亲历线索 */
export interface NpcObservedMask {
  title: string;
  apparentAura: "温润" | "清冷" | "古朴" | "潦倒" | "凌厉" | "怯懦";
  rumoredTags: string[];
  /** 玩家察觉其表里不一的程度 0..100 */
  suspicion: number;
  /** 仅当玩家亲眼目睹恶行/背叛或彻底识破时才写入 */
  witnessedNotes: string[];
  confirmedHostile: boolean;
  confirmedTrustworthy: boolean;
}

export interface NpcState {
  id: string;
  name: string;
  sect: string;
  realmIdx: number;
  cultivation: number;
  hp: number;
  maxHp: number;
  power: number;
  spiritStones: number;
  locationId: RegionId;
  goal: NpcGoal;
  alive: boolean;
  deathDay?: number;
  deathReason?: string;
  bag: string[];
  grudges: Record<string, number>;
  allies: string[];
  trueProfile: NpcTrueProfile;
  observedMask: NpcObservedMask;
  lastActionText: string;
}

export interface RelationMemory {
  trust: number; // -100..100
  fear: number; // 0..100
  debt: number; // 正数代表对方欠你，负数代表你欠对方
  met: boolean;
  lastSeenDay: number;
  lastSeenRegion: RegionId;
}

export interface DelayedConsequence {
  id: string;
  dueDay: number;
  /** 仅用于世记页的模糊预兆，不剧透具体事件 */
  omenText: string;
  kind:
    | "jade_tracker"
    | "lin_debt_repay"
    | "merchant_tip"
    | "ambush_retaliation"
    | "cave_key_signal"
    | "herb_rot_rumor"
    | "disguise_reveal"
    | "sky_warning"
    | "ally_betrayal"
    | "wounded_repay"
    | "bounty_notice";
  payload?: {
    npcId?: string;
    regionId?: RegionId;
    itemName?: string;
    intensity?: number;
  };
}

export interface RegionState {
  id: RegionId;
  name: string;
  subtitle: string;
  description: string;
  qiDensity: number; // 10..100
  danger: number; // 5..95
  rumorHeat: number; // 0..100
  weather: Weather;
  coords: { x: number; y: number };
  adjacent: RegionId[];
  resources: WorldResource[];
}

export interface ChoiceEffectHint {
  tone: "jade" | "cinnabar" | "amber" | "ink";
  label: string;
}

export interface EventChoice {
  id: string;
  label: string;
  sublabel?: string;
  costHint?: string;
  disabled?: boolean;
}

export interface ActiveEvent {
  id: string;
  templateId: string;
  title: string;
  eyebrow: string;
  sceneArt?: "ruined-shrine" | "shanshui-bg";
  body: string;
  regionId: RegionId;
  npcIds: string[];
  choices: EventChoice[];
  isOpening?: boolean;
  isMajor?: boolean;
  payload?: Record<string, string | number | boolean>;
}

export interface ResolutionBanner {
  title: string;
  narrative: string;
  hints: ChoiceEffectHint[];
  day: number;
}

export interface ChronicleEntry {
  id: string;
  day: number;
  scope: "self" | "world" | "rumor";
  tone: "normal" | "jade" | "cinnabar" | "amber";
  title: string;
  text: string;
  regionId?: RegionId;
  npcIds?: string[];
}

export interface EndingInfo {
  id: "ascend_foundation" | "died_in_dust" | "recluse_peace" | "rebirth_ember";
  title: string;
  subtitle: string;
  summary: string;
  day: number;
}

export interface OfflineSummary {
  fromDay: number;
  toDay: number;
  daysElapsed: number;
  awayMinutes?: number;
  stoppedReason?: string;
  highlights: string[];
  npcDeaths: string[];
  resourcesChanged: number;
}

export type DuelMove = "strike" | "guard" | "feint" | "escape";
export type DuelAftermath = "loot" | "spare" | "recruit";

export interface ActiveDuel {
  id: string;
  npcId: string;
  npcName: string;
  npcRealm: string;
  npcTitle: string;
  npcHp: number;
  npcMaxHp: number;
  npcPower: number;
  npcStance: string;
  reason: string;
  round: number;
  log: string[];
  phase: "fighting" | "victory";
  disguiseCracked: boolean;
  stakes?: {
    resourceId?: string;
    bonusStones?: number;
  };
}

export interface AlchemyRecipe {
  id: string;
  name: string;
  desc: string;
  herbKeywords: string[];
  stoneCost: number;
  difficulty: number;
  resultKind: "cultivation" | "heal" | "veil" | "breakthrough";
}

export interface AlchemyResult {
  recipeName: string;
  grade: "废丹" | "下品" | "良品" | "极品";
  narrative: string;
  hints: ChoiceEffectHint[];
  day: number;
}

export interface ActiveBounty {
  targetNpcId: string;
  posterName: string;
  rewardStones: number;
  postedDay: number;
  reason: string;
}

export interface PlayerState {
  name: string;
  realmIdx: number;
  cultivation: number;
  hp: number;
  maxHp: number;
  qi: number;
  maxQi: number;
  spiritStones: number;
  locationId: RegionId;
  luck: LuckVector;
  karmaTags: string[];
  inventory: InventoryItem[];
  relations: Record<string, RelationMemory>;
  skyAttention: number; // 0..100
  alive: boolean;
  rebirthUsed: boolean;
  openingStep: number; // 0..3 during opening chain, 4+ when free
  ending: EndingInfo | null;
  battlesWon: number;
  choicesMade: number;
  alchemySkill: number; // 0..100
  allies: string[];
  bountyClaims: number;
  equipped?: {
    robeId: string;
    accessoryId: string;
    crownId: string;
  };
}

export interface WorldState {
  version: number;
  seed: number;
  rngState: number;
  day: number;
  /** 隐藏的天道气运潮汐 (-18..+18) */
  luckTide: number;
  nextTideShiftDay: number;
  regions: Record<RegionId, RegionState>;
  npcs: Record<string, NpcState>;
  player: PlayerState;
  pendingQueue: DelayedConsequence[];
  chronicle: ChronicleEntry[];
  activeEvent: ActiveEvent | null;
  activeDuel: ActiveDuel | null;
  activeBounty: ActiveBounty | null;
  lastAlchemy: AlchemyResult | null;
  lastResolution: ResolutionBanner | null;
  offlineSummary: OfflineSummary | null;
  lastSavedAt: number;
  offlineClockEnabled: boolean;
}

export type PlayerAction =
  | { type: "meditate" }
  | { type: "rest" }
  | { type: "scavenge" }
  | { type: "travel"; target: RegionId }
  | { type: "use_item"; itemId: string }
  | { type: "simulate"; days: number }
  | { type: "seclude_ending" }
  | { type: "challenge_npc"; npcId: string };
