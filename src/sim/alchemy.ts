import { AlchemyRecipe, AlchemyResult, WorldState } from "./types";
import { clamp, nextRand, randInt } from "./rng";

export const ALCHEMY_RECIPES: AlchemyRecipe[] = [
  {
    id: "condense_qi",
    name: "凝气丹",
    desc: "以灵草凝练精纯药力，稳固增进道行。",
    herbKeywords: ["石苔", "灵草", "青芝", "火参"],
    stoneCost: 3,
    difficulty: 28,
    resultKind: "cultivation",
  },
  {
    id: "mend_meridian",
    name: "温脉疗伤散",
    desc: "专愈斗法与雷劫暗伤，关键时刻可救一命。",
    herbKeywords: ["石苔", "玉露", "灵草", "青芝"],
    stoneCost: 2,
    difficulty: 22,
    resultKind: "heal",
  },
  {
    id: "veil_pill",
    name: "敛息匿影丹",
    desc: "遮掩气机波动，压低天道关注与劫数。",
    herbKeywords: ["玉露", "残卷", "灵草", "青铜", "青灵玉"],
    stoneCost: 6,
    difficulty: 48,
    resultKind: "veil",
  },
  {
    id: "breakthrough_pill",
    name: "破障淬骨丹",
    desc: "借稀世灵材强冲瓶颈，成则一步登天，败则炸炉伤身。",
    herbKeywords: ["青芝", "火参", "雷击木", "残卷", "丹"],
    stoneCost: 10,
    difficulty: 66,
    resultKind: "breakthrough",
  },
];

export function findMatchingHerb(state: WorldState, recipe: AlchemyRecipe) {
  return state.player.inventory.find(
    (item) =>
      item.qty > 0 &&
      item.kind !== "token" &&
      !item.name.includes("止血") &&
      recipe.herbKeywords.some((kw) => item.name.includes(kw))
  );
}

export function getAlchemyRiskLabel(state: WorldState, recipe: AlchemyRecipe): {
  label: string;
  tone: "jade" | "amber" | "cinnabar";
  chance: number;
} {
  const reg = state.regions[state.player.locationId];
  const mentorHere =
    state.npcs["lu_qingshan"]?.alive &&
    state.npcs["lu_qingshan"].locationId === state.player.locationId &&
    (state.player.relations["lu_qingshan"]?.trust || 0) >= 12;
  const valleyBonus = reg.id === "mist_valley" ? 12 : 0;
  const chance = clamp(
    52 +
      state.player.alchemySkill * 0.48 +
      state.player.realmIdx * 3 +
      state.player.luck.fortune * 0.16 +
      valleyBonus +
      (mentorHere ? 16 : 0) -
      recipe.difficulty * 0.58,
    18,
    94
  );
  if (chance >= 72) return { label: "火候微稳", tone: "jade", chance };
  if (chance >= 48) return { label: "成败半参", tone: "amber", chance };
  return { label: "易炸炉伤身", tone: "cinnabar", chance };
}

export function refinePill(
  raw: WorldState,
  recipeId: string,
  addChronicle: (state: WorldState, entry: { scope: "self" | "world" | "rumor"; tone: "normal" | "jade" | "cinnabar" | "amber"; title: string; text: string; regionId?: WorldState["player"]["locationId"] }) => void,
  damagePlayer: (state: WorldState, amount: number, source: string) => void
): WorldState {
  const state: WorldState = JSON.parse(JSON.stringify(raw));
  const recipe = ALCHEMY_RECIPES.find((r) => r.id === recipeId);
  if (!recipe || !state.player.alive || state.activeDuel) return state;

  const herb = findMatchingHerb(state, recipe);
  if (!herb || state.player.spiritStones < recipe.stoneCost) return state;

  const p = state.player;
  const { chance } = getAlchemyRiskLabel(state, recipe);

  // Consume materials
  herb.qty -= 1;
  if (herb.qty <= 0) {
    p.inventory = p.inventory.filter((i) => i.qty > 0);
  }
  p.spiritStones -= recipe.stoneCost;
  p.alchemySkill = clamp(p.alchemySkill + randInt(state, 4, 8), 0, 100);

  const roll = nextRand(state) * 100;
  let result: AlchemyResult;

  if (roll > chance) {
    const boom = recipe.difficulty >= 60 ? randInt(state, 10, 20) : randInt(state, 4, 10);
    damagePlayer(state, boom, `炼制${recipe.name}炸炉`);
    result = {
      recipeName: recipe.name,
      grade: "废丹",
      narrative: `炉火忽青忽暗，药气散逸爆鸣！${herb.name}化作焦灰，气血反震 -${boom}。`,
      hints: [{ tone: "cinnabar", label: `炸炉 -${boom} 血` }, { tone: "ink", label: "炼丹心得微增" }],
      day: state.day,
    };
  } else {
    const supreme = roll < chance * 0.24 + p.luck.destiny * 0.08;
    const good = roll < chance * 0.62;
    const grade: AlchemyResult["grade"] = supreme ? "极品" : good ? "良品" : "下品";
    const prefix = supreme ? "极品·" : good ? "良品·" : "";
    const itemName = `${prefix}${recipe.name}`;
    const existing = p.inventory.find((i) => i.name === itemName);
    if (existing) {
      existing.qty += 1;
    } else {
      p.inventory.push({
        id: `pill-${state.day}-${recipe.id}-${grade}`,
        name: itemName,
        kind: "pill",
        rarity: supreme ? "mythic" : good ? "rare" : "common",
        qty: 1,
        effectHint:
          recipe.resultKind === "heal"
            ? supreme
              ? "服下大幅恢复气血 65"
              : good
              ? "服下恢复气血 48"
              : "服下恢复气血 32"
            : recipe.resultKind === "veil"
            ? supreme
              ? "遮蔽大增，天道关注骤降"
              : "隐匿气机，压低劫数"
            : recipe.resultKind === "breakthrough"
            ? supreme
              ? "药韵天成，道行暴涨 90"
              : good
              ? "道行大进 68"
              : "道行精进 46"
            : supreme
            ? "道行精进 48"
            : good
            ? "道行精进 34"
            : "道行精进 22",
        usable: true,
      });
    }

    if (supreme) {
      p.skyAttention = clamp(p.skyAttention + 4, 0, 100);
      addChronicle(state, {
        scope: "self",
        tone: "amber",
        title: `成丹异象：${itemName}`,
        text: `炉盖掀开时清香萦绕数丈，竟炼出了难得一见的${itemName}！`,
        regionId: p.locationId,
      });
    }

    result = {
      recipeName: recipe.name,
      grade,
      narrative: supreme
        ? `紫烟凝盖，丹纹自成！你炼出了【${itemName}】，连四周山雾都似被药香染亮。`
        : `控火收丹有惊无险，顺利炼得【${itemName}】。`,
      hints: [
        { tone: supreme ? "amber" : "jade", label: `得【${itemName}】` },
        { tone: "ink", label: "炼丹技艺提升" },
      ],
      day: state.day,
    };
  }

  state.lastAlchemy = result;
  state.lastResolution = {
    title: `丹炉 · ${result.recipeName}（${result.grade}）`,
    narrative: result.narrative,
    hints: result.hints,
    day: state.day,
  };
  return state;
}
