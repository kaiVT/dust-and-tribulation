import { WorldState } from "../sim/types";

export type EquipSlot = "robe" | "accessory" | "crown";

export interface CosmeticItem {
  id: string;
  slot: EquipSlot;
  name: string;
  rarity: "common" | "rare" | "mythic";
  bonusText: string;
  unlockHint: string;
  checkUnlocked: (state: WorldState) => boolean;
}

export interface EquippedGear {
  robeId: string;
  accessoryId: string;
  crownId: string;
}

export const DEFAULT_EQUIPPED: EquippedGear = {
  robeId: "robe_linen",
  accessoryId: "acc_none",
  crownId: "crown_pin",
};

function hasItem(state: WorldState, keyword: string): boolean {
  return state.player.inventory.some((i) => i.name.includes(keyword) && i.qty > 0);
}

export const WARDROBE: CosmeticItem[] = [
  // ===== 衣袍 (Robes) =====
  {
    id: "robe_linen",
    slot: "robe",
    name: "素麻行衣",
    rarity: "common",
    bonusText: "轻便凡衣",
    unlockHint: "初始穿戴",
    checkUnlocked: () => true,
  },
  {
    id: "robe_bamboo",
    slot: "robe",
    name: "竹烟青衫",
    rarity: "common",
    bonusText: "福缘微增",
    unlockHint: "至竹烟坊市或灵石≥16",
    checkUnlocked: (s) =>
      s.player.locationId === "bamboo_market" ||
      s.player.spiritStones >= 16 ||
      s.chronicle.some((c) => c.regionId === "bamboo_market"),
  },
  {
    id: "robe_herbal",
    slot: "robe",
    name: "云栖药裳",
    rarity: "rare",
    bonusText: "炼丹火候稳",
    unlockHint: "至云栖药谷或炼丹一次",
    checkUnlocked: (s) =>
      s.player.locationId === "mist_valley" ||
      s.player.alchemySkill >= 14 ||
      hasItem(s, "青芝") ||
      hasItem(s, "凝气丹"),
  },
  {
    id: "robe_taoist",
    slot: "robe",
    name: "苍玄道袍",
    rarity: "rare",
    bonusText: "道心稳固",
    unlockHint: "踏入炼气一层以上",
    checkUnlocked: (s) => s.player.realmIdx >= 1,
  },
  {
    id: "robe_ember",
    slot: "robe",
    name: "劫火玄衣",
    rarity: "mythic",
    bonusText: "斗法威压↑",
    unlockHint: "胜2场或获赤崖古物",
    checkUnlocked: (s) =>
      s.player.battlesWon >= 2 ||
      s.player.karmaTags.includes("劫火余生") ||
      hasItem(s, "青铜印"),
  },

  // ===== 配饰 (Accessories) =====
  {
    id: "acc_none",
    slot: "accessory",
    name: "素绳无佩",
    rarity: "common",
    bonusText: "返璞归真",
    unlockHint: "初始",
    checkUnlocked: () => true,
  },
  {
    id: "acc_jade",
    slot: "accessory",
    name: "裂纹青灵玉",
    rarity: "rare",
    bonusText: "天命微显",
    unlockHint: "得【裂纹青灵玉】",
    checkUnlocked: (s) => hasItem(s, "青灵玉") || s.player.karmaTags.includes("碎玉在身"),
  },
  {
    id: "acc_bell",
    slot: "accessory",
    name: "温心铜铃",
    rarity: "rare",
    bonusText: "辟邪凝神",
    unlockHint: "得【温心铜铃】",
    checkUnlocked: (s) => hasItem(s, "铜铃"),
  },
  {
    id: "acc_seal",
    slot: "accessory",
    name: "古修青铜印",
    rarity: "mythic",
    bonusText: "镇海破境↑",
    unlockHint: "得【古修青铜印】",
    checkUnlocked: (s) => hasItem(s, "青铜印"),
  },
  {
    id: "acc_token",
    slot: "accessory",
    name: "断剑铁令",
    rarity: "rare",
    bonusText: "林无忧信物",
    unlockHint: "雨夜救孤结善缘",
    checkUnlocked: (s) =>
      s.player.karmaTags.includes("雨夜救孤") || s.player.allies.includes("lin_wuyou"),
  },

  // ===== 头冠 / 气韵 (Crowns & Auras) =====
  {
    id: "crown_pin",
    slot: "crown",
    name: "素木发簪",
    rarity: "common",
    bonusText: "山野常服",
    unlockHint: "初始",
    checkUnlocked: () => true,
  },
  {
    id: "crown_hat",
    slot: "crown",
    name: "隐雾竹笠",
    rarity: "rare",
    bonusText: "遮蔽气机↑",
    unlockHint: "避锋/设局或遮蔽≥60",
    checkUnlocked: (s) =>
      s.player.karmaTags.includes("掩玉避锋") ||
      s.player.karmaTags.includes("设局观变") ||
      s.player.luck.veil >= 60,
  },
  {
    id: "crown_jade",
    slot: "crown",
    name: "清岚玉簪",
    rarity: "rare",
    bonusText: "灵息轻盈",
    unlockHint: "炼气二层以上",
    checkUnlocked: (s) => s.player.realmIdx >= 2,
  },
  {
    id: "crown_halo",
    slot: "crown",
    name: "星辉灵韵",
    rarity: "mythic",
    bonusText: "大道初显",
    unlockHint: "极品成丹或炼气五层",
    checkUnlocked: (s) =>
      s.player.realmIdx >= 5 || s.chronicle.some((c) => c.title.includes("极品")),
  },
];

export function getEquipped(state: WorldState): EquippedGear {
  return state.player.equipped || DEFAULT_EQUIPPED;
}

export function getUnlockedCount(state: WorldState): number {
  return WARDROBE.filter((w) => w.checkUnlocked(state)).length;
}
