import {
  ActiveEvent,
  ChoiceEffectHint,
  ChronicleEntry,
  DelayedConsequence,
  DuelAftermath,
  DuelMove,
  InventoryItem,
  NpcState,
  OfflineSummary,
  PlayerAction,
  REALMS,
  REALM_MAX_CULT,
  RegionId,
  ResolutionBanner,
  Weather,
  WorldResource,
  WorldState,
} from "./types";
import { clamp, nextRand, pick, randInt, uid, weightedPick } from "./rng";
import { buildOpeningNode } from "./worldGen";
import { createDuel, DuelCallbacks, resolveDuelAftermath, stepDuelRound } from "./combat";
import { refinePill } from "./alchemy";

const RESOURCE_POOL: Omit<WorldResource, "id" | "regionId" | "spawnDay" | "contenders">[] = [
  { name: "凝露灵草", kind: "herb", rarity: "common", value: 18, maturingDays: 0, description: "晨雾凝结的寻常灵药，炼气期常用来稳固气机。" },
  { name: "赤纹火参", kind: "herb", rarity: "rare", value: 44, maturingDays: 2, description: "根须微灼，颇受丹修与魔修觊觎。" },
  { name: "百年青芝", kind: "herb", rarity: "rare", value: 58, maturingDays: 3, description: "药香能飘出半里，一旦成熟势必引来争夺。" },
  { name: "残破护身符", kind: "relic", rarity: "common", value: 26, maturingDays: 0, description: "不知哪位陨落修士遗落之物，尚留三分灵性。" },
  { name: "古修养气丹", kind: "pill", rarity: "rare", value: 48, maturingDays: 1, description: "封蜡尚完好，服下可大幅推进修为。" },
  { name: "太阴残卷", kind: "manual", rarity: "mythic", value: 96, maturingDays: 3, description: "残缺的隐匿与吐纳心法，能稍稍遮蔽天道耳目。" },
  { name: "塌陷石府秘室", kind: "cave", rarity: "mythic", value: 120, maturingDays: 4, description: "地脉微震露出的古修洞口，内里禁制半坏。" },
  { name: "紫电雷击木", kind: "relic", rarity: "rare", value: 62, maturingDays: 2, description: "雷劫余烬所凝，既能助威亦易招劫数。" },
];

const WEATHERS: Weather[] = ["晴岚", "细雨", "浓雾", "灵潮", "血煞"];

function cloneState<T>(s: T): T {
  return JSON.parse(JSON.stringify(s));
}

export function addChronicle(
  state: WorldState,
  entry: Omit<ChronicleEntry, "id" | "day">
) {
  state.chronicle.unshift({
    ...entry,
    id: uid(state, "chr"),
    day: state.day,
  });
  if (state.chronicle.length > 140) {
    state.chronicle.length = 140;
  }
}

function addKarma(state: WorldState, tag: string) {
  if (!state.player.karmaTags.includes(tag)) {
    state.player.karmaTags.push(tag);
  }
}

function addItem(state: WorldState, item: Omit<InventoryItem, "qty">, qty = 1) {
  const existing = state.player.inventory.find((i) => i.name === item.name);
  if (existing) {
    existing.qty += qty;
  } else {
    state.player.inventory.push({ ...item, qty });
  }
}

function scheduleEcho(
  state: WorldState,
  delayDays: number,
  omenText: string,
  kind: DelayedConsequence["kind"],
  payload?: DelayedConsequence["payload"]
) {
  state.pendingQueue.push({
    id: uid(state, "echo"),
    dueDay: state.day + delayDays,
    omenText,
    kind,
    payload,
  });
}

function shiftLuck(
  state: WorldState,
  delta: Partial<WorldState["player"]["luck"]>
) {
  const l = state.player.luck;
  if (delta.destiny) l.destiny = clamp(l.destiny + delta.destiny, 5, 98);
  if (delta.fortune) l.fortune = clamp(l.fortune + delta.fortune, 5, 98);
  if (delta.tribulation) l.tribulation = clamp(l.tribulation + delta.tribulation, 5, 98);
  if (delta.veil) l.veil = clamp(l.veil + delta.veil, 5, 98);
}

function touchNpcRelation(
  state: WorldState,
  npcId: string,
  delta: { trust?: number; fear?: number; debt?: number; suspicion?: number; note?: string; hostile?: boolean; trustworthy?: boolean }
) {
  const npc = state.npcs[npcId];
  const rel = state.player.relations[npcId];
  if (!npc || !rel) return;
  rel.met = true;
  rel.lastSeenDay = state.day;
  rel.lastSeenRegion = npc.locationId;
  if (delta.trust) rel.trust = clamp(rel.trust + delta.trust, -100, 100);
  if (delta.fear) rel.fear = clamp(rel.fear + delta.fear, 0, 100);
  if (delta.debt) rel.debt += delta.debt;
  if (delta.suspicion) {
    npc.observedMask.suspicion = clamp(npc.observedMask.suspicion + delta.suspicion, 0, 100);
  }
  if (delta.note && !npc.observedMask.witnessedNotes.includes(delta.note)) {
    npc.observedMask.witnessedNotes.push(delta.note);
  }
  if (delta.hostile) npc.observedMask.confirmedHostile = true;
  if (delta.trustworthy) npc.observedMask.confirmedTrustworthy = true;
}

function gainCultivation(state: WorldState, amount: number): string | null {
  const p = state.player;
  p.cultivation += amount;
  let msg: string | null = null;
  while (p.realmIdx < REALMS.length - 1 && p.cultivation >= REALM_MAX_CULT[p.realmIdx]) {
    p.cultivation -= REALM_MAX_CULT[p.realmIdx];
    p.realmIdx += 1;
    p.maxHp += 24;
    p.hp = Math.min(p.maxHp, p.hp + 30);
    p.maxQi += 18;
    p.qi = p.maxQi;
    p.skyAttention = clamp(p.skyAttention + 6, 0, 100);
    msg = `突破至【${REALMS[p.realmIdx]}】`;
    addChronicle(state, {
      scope: "self",
      tone: "jade",
      title: `破境：${REALMS[p.realmIdx]}`,
      text: `灵气贯通周身，你正式踏入【${REALMS[p.realmIdx]}】。气机微动，天道关注也随之抬高一分。`,
      regionId: p.locationId,
    });
    if (p.realmIdx >= 10) {
      p.ending = {
        id: "ascend_foundation",
        title: "初成筑基 · 大道方启",
        subtitle: "第一卷通关结局",
        summary: `历时 ${state.day} 日，你于五方暗流与群修争抢之中凝就道基，摆脱凡俗寿数桎梏。此间恩怨，已足够写就一段散修传奇。`,
        day: state.day,
      };
    }
  }
  return msg;
}

function damagePlayer(state: WorldState, amount: number, source: string) {
  const p = state.player;
  p.hp = Math.max(0, p.hp - amount);
  if (p.hp <= 0) {
    if (!p.rebirthUsed && p.luck.destiny >= 70 && nextRand(state) < 0.45) {
      p.rebirthUsed = true;
      p.hp = Math.round(p.maxHp * 0.4);
      shiftLuck(state, { destiny: -14, tribulation: 12 });
      addKarma(state, "劫火余生");
      addChronicle(state, {
        scope: "self",
        tone: "amber",
        title: "劫火余生",
        text: `本应葬身【${source}】，胸口微弱命火却骤然复燃，残躯顺着暗流捡回一命。`,
        regionId: p.locationId,
      });
    } else {
      p.alive = false;
      p.ending = {
        id: "died_in_dust",
        title: "身死道消 · 归于尘土",
        subtitle: "道途折戟",
        summary: `第 ${state.day} 日，你陨落于【${source}】。然而山河依旧运转，旁人的恩怨与灵芝花落，无人为你停步。`,
        day: state.day,
      };
      addChronicle(state, {
        scope: "self",
        tone: "cinnabar",
        title: "身死道消",
        text: `你最终没能挺过【${source}】，魂归天地。`,
        regionId: p.locationId,
      });
    }
  }
}

export function getPlayerPower(state: WorldState): number {
  const p = state.player;
  const relicBonus = p.inventory.reduce(
    (sum, i) => sum + (i.rarity === "mythic" ? 16 : i.rarity === "rare" ? 7 : 2) * i.qty,
    0
  );
  return 18 + p.realmIdx * 19 + Math.floor(p.cultivation * 0.15) + Math.min(35, relicBonus) + (p.hp / p.maxHp) * 10;
}

export function getLuckAuraSummary(state: WorldState): {
  destiny: string;
  fortune: string;
  tribulation: string;
  veil: string;
} {
  const { destiny, fortune, tribulation, veil } = state.player.luck;
  const tide = state.luckTide;
  const dEff = destiny + tide * 0.35;
  const fEff = fortune + tide * 0.25;
  const tEff = tribulation - tide * 0.25 + state.player.skyAttention * 0.18;
  return {
    destiny: dEff >= 66 ? "星辉微显" : dEff >= 44 ? "潜渊未明" : "命数晦涩",
    fortune: fEff >= 66 ? "清风拂袖" : fEff >= 44 ? "平波淡烟" : "缘分薄浅",
    tribulation: tEff >= 64 ? "劫云压顶" : tEff >= 42 ? "暗流隐动" : "风平浪静",
    veil: veil >= 66 ? "藏锋入雾" : veil >= 44 ? "半掩其形" : "气机外露",
  };
}

function stepRegions(state: WorldState) {
  if (state.day >= state.nextTideShiftDay) {
    state.luckTide = randInt(state, -16, 16);
    state.nextTideShiftDay = state.day + randInt(state, 7, 13);
    if (Math.abs(state.luckTide) >= 12) {
      addChronicle(state, {
        scope: "rumor",
        tone: state.luckTide > 0 ? "jade" : "cinnabar",
        title: state.luckTide > 0 ? "天机清朗" : "劫气暗浮",
        text:
          state.luckTide > 0
            ? "坊市卦摊传言，近数日天地灵气微暖，山中奇遇频生。"
            : "夜观天象云色发暗，各地散修争端渐起，行路须谨慎。",
      });
    }
  }

  for (const reg of Object.values(state.regions)) {
    // Weather drift
    if (nextRand(state) < 0.26) {
      reg.weather =
        reg.id === "red_cliff"
          ? pick(state, ["浓雾", "血煞", "晴岚", "灵潮"])
          : pick(state, WEATHERS);
    }
    // Gentle drift of heat & danger
    reg.rumorHeat = clamp(reg.rumorHeat + randInt(state, -4, 4), 10, 95);
    const baseDanger =
      reg.id === "broken_temple"
        ? 18
        : reg.id === "bamboo_market"
        ? 28
        : reg.id === "cold_river"
        ? 42
        : reg.id === "mist_valley"
        ? 48
        : 70;
    const weatherMod = reg.weather === "血煞" ? 12 : reg.weather === "灵潮" ? 6 : 0;
    reg.danger = clamp(Math.round(reg.danger * 0.8 + (baseDanger + weatherMod) * 0.2 + randInt(state, -2, 3)), 8, 95);

    // Mature existing resources
    for (const res of reg.resources) {
      if (res.maturingDays > 0) {
        res.maturingDays -= 1;
        if (res.maturingDays === 0 && res.rarity !== "common") {
          reg.rumorHeat = clamp(reg.rumorHeat + 14, 0, 100);
          addChronicle(state, {
            scope: "rumor",
            tone: res.rarity === "mythic" ? "amber" : "jade",
            title: `${reg.name} · ${res.name}将熟`,
            text: `有行商带回风声：${reg.name}的【${res.name}】已彻底显世，恐将引来多方争夺。`,
            regionId: reg.id,
          });
        }
      }
    }

    // Spawn new random resources
    const maxRes = reg.id === "red_cliff" || reg.id === "mist_valley" ? 4 : 3;
    const spawnChance = reg.weather === "灵潮" ? 0.44 : 0.25;
    if (reg.resources.length < maxRes && nextRand(state) < spawnChance) {
      const tpl = weightedPick(
        state,
        RESOURCE_POOL.map((r) => ({
          value: r,
          weight:
            r.rarity === "common"
              ? 55
              : r.rarity === "rare"
              ? reg.qiDensity >= 45
                ? 42
                : 24
              : reg.danger >= 50
              ? 20
              : 6,
        }))
      );
      if (tpl) {
        reg.resources.push({
          ...tpl,
          id: uid(state, "res"),
          regionId: reg.id,
          spawnDay: state.day,
          contenders: [],
        });
      }
    }
  }
}

function stepNpcCombat(
  state: WorldState,
  a: NpcState,
  b: NpcState,
  regionName: string,
  reason: string
): NpcState {
  const aScore = a.power + randInt(state, -16, 22) + (a.hp / a.maxHp) * 14;
  const bScore = b.power + randInt(state, -16, 22) + (b.hp / b.maxHp) * 14;
  const winner = aScore >= bScore ? a : b;
  const loser = winner === a ? b : a;

  const dmgToWinner = randInt(state, 10, 24);
  const evilBonus = winner.trueProfile.alignment === "evil" ? 12 : 0;
  const dmgToLoser = randInt(state, 28, 52) + winner.realmIdx * 5 + evilBonus;
  winner.hp = Math.max(12, winner.hp - dmgToWinner);
  loser.hp = Math.max(0, loser.hp - dmgToLoser);
  winner.spiritStones += Math.min(loser.spiritStones, randInt(state, 8, 28));
  loser.spiritStones = Math.max(0, loser.spiritStones - 18);
  loser.grudges[winner.id] = clamp((loser.grudges[winner.id] || 0) + 45, 0, 100);
  winner.grudges[loser.id] = clamp((winner.grudges[loser.id] || 0) + 15, 0, 100);

  const playerHere = state.player.locationId === a.locationId;

  if (loser.hp <= 0) {
    // Chance to escape unless evil opponent finishes them off
    const lethal =
      winner.trueProfile.alignment === "evil"
        ? nextRand(state) < 0.6
        : nextRand(state) < 0.25;
    if (lethal) {
      loser.alive = false;
      loser.deathDay = state.day;
      loser.deathReason = `在${regionName}因${reason}丧命于${winner.name}之手`;
      winner.lastActionText = `于${regionName}斩杀${loser.name}`;
      if (playerHere) {
        touchNpcRelation(state, winner.id, {
          suspicion: winner.trueProfile.disguise !== "none" ? 38 : 10,
          hostile: winner.trueProfile.alignment === "evil",
          note: `亲眼见其为${reason}痛下杀手，斩杀${loser.name}`,
        });
      }
      addChronicle(state, {
        scope: playerHere ? "self" : "world",
        tone: "cinnabar",
        title: `${loser.name}陨落`,
        text: `因${reason}，${winner.name}与${loser.name}在${regionName}死斗，${loser.name}终究没能逃脱。`,
        regionId: a.locationId,
        npcIds: [winner.id, loser.id],
      });
      state.regions[a.locationId].danger = clamp(state.regions[a.locationId].danger + 6, 8, 95);
    } else {
      loser.hp = Math.round(loser.maxHp * 0.22);
      loser.locationId = pick(state, state.regions[a.locationId].adjacent);
      loser.goal = "flee";
      loser.lastActionText = `重伤逃往${state.regions[loser.locationId].name}`;
      addChronicle(state, {
        scope: "rumor",
        tone: "normal",
        title: `${regionName}夜斗`,
        text: `${winner.name}为${reason}击退${loser.name}，后者带伤遁走。`,
        regionId: a.locationId,
        npcIds: [winner.id, loser.id],
      });
    }
  } else {
    winner.lastActionText = `在${regionName}争胜${loser.name}`;
    loser.lastActionText = `受创退避，记下旧怨`;
    if (playerHere && winner.trueProfile.alignment === "evil" && winner.trueProfile.disguise !== "none") {
      touchNpcRelation(state, winner.id, {
        suspicion: 22,
        note: `曾见其在${regionName}出手极狠，与平日温厚形象颇有出入`,
      });
    }
  }
  return winner;
}

function stepNpcs(state: WorldState, highlights: string[]) {
  const living = Object.values(state.npcs).filter((n) => n.alive);

  // Movement & solo activity
  for (const npc of living) {
    npc.hp = Math.min(npc.maxHp, npc.hp + (npc.goal === "rest" ? 18 : 6));
    if (npc.hp < npc.maxHp * 0.45) {
      npc.goal = "rest";
      npc.lastActionText = `在${state.regions[npc.locationId].name}疗伤调息`;
      continue;
    }

    const reg = state.regions[npc.locationId];
    // Decide whether to travel
    const moveChance = npc.goal === "flee" ? 0.85 : npc.trueProfile.ambition >= 70 ? 0.42 : 0.26;
    if (nextRand(state) < moveChance) {
      // Slightly prefer adjacent regions with mature rare resources or rival
      const options = reg.adjacent.map((id) => {
        const target = state.regions[id];
        let w = 20 + target.resources.length * 14;
        if (npc.trueProfile.vendettaTargetId) {
          const rival = state.npcs[npc.trueProfile.vendettaTargetId];
          if (rival && rival.alive && rival.locationId === id) w += 45;
        }
        if (npc.trueProfile.alignment === "righteous" && target.danger > 65) w -= 12;
        return { value: id, weight: Math.max(5, w) };
      });
      const dest = weightedPick(state, options);
      if (dest) {
        npc.locationId = dest;
        npc.lastActionText = `动身前往${state.regions[dest].name}`;
      }
    }

    // Slow autonomous cultivation
    const gain = Math.round(state.regions[npc.locationId].qiDensity * 0.14 + randInt(state, 2, 7));
    npc.cultivation += gain;
    if (npc.realmIdx < 9 && npc.cultivation >= REALM_MAX_CULT[npc.realmIdx] * 0.85) {
      npc.cultivation = 0;
      npc.realmIdx += 1;
      npc.maxHp += 24;
      npc.hp = npc.maxHp;
      npc.power += 18;
      if (npc.realmIdx >= 5) {
        addChronicle(state, {
          scope: "world",
          tone: "jade",
          title: `${npc.name}破境`,
          text: `${npc.name}近日于${state.regions[npc.locationId].name}悄然踏入${REALMS[npc.realmIdx]}，声势更盛。`,
          regionId: npc.locationId,
          npcIds: [npc.id],
        });
      }
    }
  }

  // Per-region resource contention & grudge clashes
  for (const reg of Object.values(state.regions)) {
    const here = Object.values(state.npcs).filter((n) => n.alive && n.locationId === reg.id);
    if (here.length === 0) continue;

    // Resource competition
    const mature = reg.resources.filter((r) => r.maturingDays <= 0);
    if (mature.length > 0 && nextRand(state) < 0.45) {
      const target = mature[0];
      target.contenders = here.map((n) => n.id);
      if (here.length === 1) {
        const lone = here[0];
        if (nextRand(state) < 0.55) {
          lone.bag.push(target.name);
          lone.spiritStones += Math.round(target.value * 0.45);
          lone.cultivation += Math.round(target.value * 0.35);
          lone.lastActionText = `独自收入【${target.name}】`;
          reg.resources = reg.resources.filter((r) => r.id !== target.id);
          if (target.rarity !== "common") {
            const msg = `${lone.name}趁无人察觉，在${reg.name}取走了【${target.name}】。`;
            highlights.push(msg);
            addChronicle(state, {
              scope: "world",
              tone: "amber",
              title: `${target.name}易主`,
              text: msg,
              regionId: reg.id,
              npcIds: [lone.id],
            });
          }
        }
      } else {
        // Multi-NPC clash (including alliance cooperation & betrayal!)
        const a = pick(state, here);
        const others = here.filter((n) => n.id !== a.id);
        const b = pick(state, others);
        const wereAllies = a.allies.includes(b.id) || b.allies.includes(a.id);
        const betrayer =
          wereAllies &&
          target.rarity !== "common" &&
          (a.trueProfile.deception >= 70 && nextRand(state) < 0.48
            ? a
            : b.trueProfile.deception >= 70 && nextRand(state) < 0.48
            ? b
            : null);

        if (betrayer) {
          const victim = betrayer === a ? b : a;
          a.allies = a.allies.filter((id) => id !== b.id);
          b.allies = b.allies.filter((id) => id !== a.id);
          victim.hp = Math.max(8, victim.hp - randInt(state, 28, 48));
          victim.grudges[betrayer.id] = 95;
          betrayer.bag.push(target.name);
          betrayer.lastActionText = `背盟暗算${victim.name}，独吞【${target.name}】`;
          victim.lastActionText = `遭昔日同道${betrayer.name}背后反噬`;
          reg.resources = reg.resources.filter((r) => r.id !== target.id);
          const msg = `${betrayer.name}竟在${reg.name}背弃盟约暗算${victim.name}，独吞了【${target.name}】！`;
          highlights.push(msg);
          addChronicle(state, {
            scope: "world",
            tone: "cinnabar",
            title: `${reg.name} · 背盟反噬`,
            text: msg,
            regionId: reg.id,
            npcIds: [betrayer.id, victim.id],
          });
          if (state.player.locationId === reg.id) {
            touchNpcRelation(state, betrayer.id, {
              suspicion: 55,
              hostile: true,
              note: `亲眼见其背弃盟约暗算${victim.name}`,
            });
          }
        } else {
          const righteousPeace =
            a.trueProfile.alignment === "righteous" &&
            b.trueProfile.alignment === "righteous" &&
            nextRand(state) < 0.65;

          if (righteousPeace) {
            a.allies = Array.from(new Set([...a.allies, b.id]));
            b.allies = Array.from(new Set([...b.allies, a.id]));
            a.lastActionText = `与${b.name}共分【${target.name}】`;
            b.lastActionText = `与${a.name}结下微薄善缘`;
            reg.resources = reg.resources.filter((r) => r.id !== target.id);
            addChronicle(state, {
              scope: "world",
              tone: "jade",
              title: `${reg.name} · 礼让成盟`,
              text: `${a.name}与${b.name}同遇【${target.name}】，未动干戈，反而各取所需暂结同行。`,
              regionId: reg.id,
              npcIds: [a.id, b.id],
            });
          } else {
            const winner = stepNpcCombat(state, a, b, reg.name, `争夺【${target.name}】`);
            winner.bag.push(target.name);
            reg.resources = reg.resources.filter((r) => r.id !== target.id);
            const msg = `${a.name}与${b.name}在${reg.name}争夺【${target.name}】，最终由${winner.name}夺得。`;
            highlights.push(msg);
            if (target.rarity !== "common") {
              addChronicle(state, {
                scope: "world",
                tone: "cinnabar",
                title: `${reg.name} · 夺宝`,
                text: msg,
                regionId: reg.id,
                npcIds: [a.id, b.id],
              });
            }
          }
        }
      }
    }

    // Direct vendetta clash
    if (here.length >= 2 && nextRand(state) < 0.25) {
      for (const n of here) {
        const rival = here.find((m) => m.id !== n.id && (n.grudges[m.id] || 0) >= 60);
        if (rival) {
          stepNpcCombat(state, n, rival, reg.name, "旧怨清算");
          break;
        }
      }
    }
  }
}

function popDueConsequence(state: WorldState): ActiveEvent | null {
  const idx = state.pendingQueue.findIndex((c) => c.dueDay <= state.day);
  if (idx === -1) return null;
  const echo = state.pendingQueue.splice(idx, 1)[0];
  const regId = state.player.locationId;

  if (echo.kind === "jade_tracker") {
    return {
      id: uid(state, "evt"),
      templateId: "echo_jade_tracker",
      eyebrow: "因果应验 · 昔日残玉",
      title: "夜雾叩门 · 追玉人至",
      regionId: regId,
      npcIds: ["shen_qinghe"],
      isMajor: true,
      body:
        "你正收功吐纳，怀中或记忆里的那缕青玉微光忽地一颤。院外脚步极轻，有人以竹枝挑开帘角——正是雨夜里见过的沈清河。他依旧笑容温雅，可袖口却多了一道暗红血渍：\n\n「小友别来无恙？当初那枚裂玉，沈某可是想得紧。」",
      choices: [
        { id: "confront_reveal", label: "点破他袖底腥气与旧日破绽", sublabel: "隐匿/洞察越高越能镇住他" },
        { id: "feint_trade", label: "假意周旋，抛出一枚灵石拖延", costHint: "需 8 灵石" },
        { id: "flee_shadow", label: "借地形与夜色立刻遁走", sublabel: "宁失一处安身地，不落陷阱" },
        { id: "strike_first", label: "先发制人，硬拼一记", sublabel: "生死各半，胜则彻底斩断此劫" },
      ],
    };
  }

  if (echo.kind === "lin_debt_repay") {
    const lin = state.npcs["lin_wuyou"];
    if (!lin || !lin.alive) return null;
    return {
      id: uid(state, "evt"),
      templateId: "echo_lin_repay",
      eyebrow: "善缘回响 · 旧诺兑现",
      title: "雨夜孤剑 · 报恩而来",
      regionId: regId,
      npcIds: ["lin_wuyou"],
      isMajor: true,
      body:
        "冷风拂过门廊，断剑女修林无忧不知何时立在檐下。她肩伤已愈，递来一只粗糙布囊：\n\n「青雨庙那一夜的因果，林某记着。这里有一枚温脉丹与一则关于沈清河的真消息——他并非什么竹烟茶客，实乃专猎落单散修的『青衫煞』。」",
      choices: [
        { id: "accept_alliance", label: "收下丹药，与她约定守望相助", sublabel: "日后遇劫多一份照应" },
        { id: "ask_technique", label: "婉拒丹药，请她指点几招保命剑意", sublabel: "修为与战意皆有提升" },
        { id: "keep_distance", label: "谢过消息，却劝她莫再卷入是非", sublabel: "清减自身劫数与天道关注" },
      ],
    };
  }

  if (echo.kind === "merchant_tip") {
    return {
      id: uid(state, "evt"),
      templateId: "echo_merchant_tip",
      eyebrow: "市井暗线 · 旧闻成真",
      title: "无名竹简 · 密藏将开",
      regionId: regId,
      npcIds: [],
      isMajor: false,
      body:
        "茶摊小厮悄悄塞给你一只蜡封竹筒，言称是某位老熟人托付。里面只写着一行淡墨小字：赤崖东壁半月禁制松动，子时雾散可见入口。",
      choices: [
        { id: "mark_clue", label: "收好竹简，亲自去赤崖查探", sublabel: "增加一次大机缘触发几率" },
        { id: "sell_clue", label: "高价转卖给坊市其他散修", sublabel: "稳落灵石，却把风浪推给旁人" },
      ],
    };
  }

  if (echo.kind === "ambush_retaliation") {
    return {
      id: uid(state, "evt"),
      templateId: "echo_ambush",
      eyebrow: "旧怨反扑 · 劫数显形",
      title: "暗巷冷矢 · 有人索命",
      regionId: regId,
      npcIds: [echo.payload?.npcId || "han_tie"],
      isMajor: true,
      body:
        "数日前你在山野留下的痕迹，终究被人摸到了门前。一道阴冷目光自瓦檐落下，对方似乎收了谁的定金，誓要拿你身上之物去复命。",
      choices: [
        { id: "fight_ambush", label: "拔刃迎战，绝不退半步" },
        { id: "bribe_exit", label: "掷出灵石买一条生路", costHint: "需 12 灵石" },
        { id: "smoke_escape", label: "引动随身符气强行突围" },
      ],
    };
  }

  if (echo.kind === "ally_betrayal") {
    const npc = echo.payload?.npcId ? state.npcs[echo.payload.npcId] : undefined;
    if (!npc || !npc.alive) return null;
    return {
      id: uid(state, "evt"),
      templateId: "echo_ally_betrayal",
      eyebrow: "同道反水 · 心魔誓破",
      title: `${npc.name}突然对你发难`,
      regionId: regId,
      npcIds: [npc.id],
      isMajor: true,
      payload: { npcId: npc.id },
      body:
        `夜色微沉，原本与你约定守望相助的【${npc.name}】竟悄然封住退路！他冷冷一笑：\n\n「乱世求仙，哪有永远的盟友？交出身上的灵石与灵材，我留你全尸。」`,
      choices: [
        { id: "duel_betrayer", label: "冷笑迎战，清理门户", sublabel: "进入多回合斗法" },
        { id: "bribe_betrayer", label: "抛下 12 灵石换得脱身", costHint: "需 12 灵石" },
        { id: "bluff_betrayer", label: "虚张声势，点破他身后似有追兵", sublabel: "靠遮蔽与运气骇退对方" },
      ],
    };
  }

  if (echo.kind === "wounded_repay") {
    const npc = echo.payload?.npcId ? state.npcs[echo.payload.npcId] : undefined;
    if (!npc || !npc.alive) return null;
    return {
      id: uid(state, "evt"),
      templateId: "echo_wounded_repay",
      eyebrow: "善念回声 · 投桃报李",
      title: `${npc.name}登门还恩`,
      regionId: regId,
      npcIds: [npc.id],
      isMajor: false,
      payload: { npcId: npc.id },
      body:
        `当初你在山野随手相助的【${npc.name}】已然伤愈。他郑重抱拳，奉上一枚罕见灵材与几块碎灵石，愿与你结下真正的同道之谊。`,
      choices: [
        { id: "accept_gift", label: "坦然收下，结为真正盟友", sublabel: "得灵石与灵草，并添一名可信同道" },
        { id: "ask_alchemy", label: "换作请教几手控火炼丹心得", sublabel: "大幅提升炼丹技艺" },
      ],
    };
  }

  return null;
}

function maybeGeneratePlayerEvent(state: WorldState): ActiveEvent | null {
  if (!state.player.alive || state.player.ending) return null;

  // Priority 1: Due causal echoes
  const echoEvt = popDueConsequence(state);
  if (echoEvt) return echoEvt;

  const p = state.player;
  const reg = state.regions[p.locationId];
  const hereNpcs = Object.values(state.npcs).filter((n) => n.alive && n.locationId === reg.id);
  const mature = reg.resources.filter((r) => r.maturingDays <= 0);
  const woundedNpc = Object.values(state.npcs).find(
    (n) => n.alive && n.hp < n.maxHp * 0.72 && n.locationId === reg.id
  );
  const notoriousKiller = Object.values(state.npcs).find(
    (n) =>
      n.alive &&
      (n.trueProfile.alignment === "evil" ||
        state.chronicle.some((c) => c.title.includes("陨落") && c.npcIds?.includes(n.id)))
  );

  // Trigger chance influenced by luck, danger, and skyAttention
  const baseChance = 0.44 + reg.danger * 0.003 + p.luck.tribulation * 0.002 + p.luck.destiny * 0.002;
  if (nextRand(state) > Math.min(0.9, baseChance)) return null;

  const candidates: { value: string; weight: number }[] = [
    { value: "herb_contention", weight: mature.length > 0 ? 34 + reg.rumorHeat * 0.35 : 0 },
    { value: "npc_encounter", weight: hereNpcs.length > 0 ? 32 : 0 },
    { value: "injured_stranger", weight: woundedNpc ? 28 : 0 },
    { value: "secret_auction", weight: reg.id === "bamboo_market" || reg.id === "cold_river" ? 26 : 6 },
    { value: "bounty_board", weight: !state.activeBounty && notoriousKiller && (reg.id === "bamboo_market" || reg.id === "cold_river") ? 24 : 0 },
    { value: "cave_whisper", weight: reg.id === "red_cliff" || p.luck.destiny >= 58 ? 22 : 8 },
    { value: "market_rumor", weight: reg.id === "bamboo_market" || reg.id === "cold_river" ? 24 : 10 },
    { value: "tribulation_omen", weight: p.skyAttention >= 30 || p.luck.tribulation >= 55 ? 20 + p.skyAttention * 0.4 : 4 },
    { value: "serene_insight", weight: 16 + p.luck.fortune * 0.25 },
  ];

  const picked = weightedPick(state, candidates);
  if (!picked) return null;

  if (picked === "injured_stranger" && woundedNpc) {
    return {
      id: uid(state, "evt"),
      templateId: "injured_stranger",
      eyebrow: `${reg.name} · 血迹未干`,
      title: `石壁下的重伤修士`,
      regionId: reg.id,
      npcIds: [woundedNpc.id],
      isMajor: false,
      payload: { npcId: woundedNpc.id },
      body: `松林下靠着负伤的【${woundedNpc.name}】（${REALMS[woundedNpc.realmIdx]}），衣襟浸血，眼神警惕。`,
      choices: [
        { id: "heal_stranger", label: "赠药护法片刻", costHint: "需 6 灵石", sublabel: "或结真盟，或遇狼心" },
        { id: "rob_wounded", label: "趁火打劫搜身", sublabel: "来财快，结死仇" },
        { id: "leave_quietly", label: "佯装未见离开", sublabel: "不沾是非" },
      ],
    };
  }

  if (picked === "secret_auction") {
    const lotName = pick(state, ["百年青芝", "紫电雷击木", "太阴残卷", "赤纹火参"]);
    const bidder = hereNpcs.length > 0 ? pick(state, hereNpcs).name : "斗笠客";
    return {
      id: uid(state, "evt"),
      templateId: "secret_auction",
      eyebrow: `${reg.name} · 子夜暗拍`,
      title: `雾灯夜拍：【${lotName}】`,
      regionId: reg.id,
      npcIds: [],
      isMajor: false,
      payload: { lotName },
      body: `石庭压轴拍出【${lotName}】，台下【${bidder}】等数人盯得死紧。出门怕有尾随。`,
      choices: [
        { id: "bid_normal", label: "出价 12 灵石竞拍", costHint: "需 12 灵石", sublabel: "捡漏或遭抬价" },
        { id: "bid_high", label: "砸 18 灵石强拿", costHint: "需 18 灵石", sublabel: "稳得，易招尾随" },
        { id: "observe_auction", label: "隐于后排观望", sublabel: "省钱，涨眼力" },
      ],
    };
  }

  if (picked === "bounty_board" && notoriousKiller) {
    const reward = randInt(state, 24, 42);
    return {
      id: uid(state, "evt"),
      templateId: "bounty_board",
      eyebrow: `${reg.name} · 暗榜悬赏`,
      title: `追缉【${notoriousKiller.name}】`,
      regionId: reg.id,
      npcIds: [notoriousKiller.id],
      isMajor: false,
      payload: { npcId: notoriousKiller.id, reward },
      body: `墙角贴着朱笔榜：【${notoriousKiller.name}】血债累累，击败搜身赏 ${reward} 灵石。`,
      choices: [
        { id: "take_bounty", label: `揭榜追缉（${reward} 灵石）`, sublabel: "相遇击败即可兑奖" },
        { id: "ignore_bounty", label: "转身离开", sublabel: "保命要紧" },
      ],
    };
  }

  if (picked === "herb_contention" && mature.length > 0) {
    const res = mature[0];
    const rival = hereNpcs.length > 0 ? pick(state, hereNpcs) : null;
    const rivalText = rival
      ? `${rival.name}（${REALMS[rival.realmIdx]}）亦在雾外觊觎`
      : "雾外草木微动，另有来人";
    return {
      id: uid(state, "evt"),
      templateId: "herb_contention",
      eyebrow: `${reg.name} · 灵机显世`,
      title: `争夺【${res.name}】`,
      regionId: reg.id,
      npcIds: rival ? [rival.id] : [],
      isMajor: res.rarity === "mythic",
      payload: { resourceId: res.id, npcId: rival?.id || "" },
      body: `【${res.name}】灵韵外溢，${rivalText}。`,
      choices: [
        { id: "rush_grab", label: "直扑抢夺", sublabel: "开打斗法" },
        { id: "wait_ambush", label: "潜伏伺机截胡", sublabel: "靠遮蔽坐收渔利" },
        { id: "offer_split", label: "提议平分补偿", sublabel: "善修和解，恶修偷袭" },
        { id: "walk_away", label: "转身退避", sublabel: "降劫保命" },
      ],
    };
  }

  if (picked === "npc_encounter" && hereNpcs.length > 0) {
    const npc = pick(state, hereNpcs);
    const suspicionHint =
      npc.observedMask.suspicion >= 40 || p.luck.veil >= 68
        ? "你隐觉其指尖灵息虚浮。"
        : "神态如常，难辨真伪。";
    return {
      id: uid(state, "evt"),
      templateId: "npc_encounter",
      eyebrow: `${reg.name} · 偶遇`,
      title: `${npc.name}邀你同行`,
      regionId: reg.id,
      npcIds: [npc.id],
      isMajor: false,
      payload: { npcId: npc.id },
      body: `【${npc.name}】（${npc.observedMask.apparentAura}，${REALMS[npc.realmIdx]}）压低声音：「前有隐泉，同往厚报。」\n\n${suspicionHint}`,
      choices: [
        { id: "accept_coop", label: "欣然同行", sublabel: "真善缘厚报，伪善反水" },
        { id: "probe_first", label: "套问试探", sublabel: "识破伪装破绽" },
        { id: "fund_small", label: "留 6 灵石结缘", costHint: "需 6 灵石" },
        { id: "decline_politely", label: "拱手辞谢", sublabel: "稳妥错过" },
      ],
    };
  }

  if (picked === "cave_whisper") {
    return {
      id: uid(state, "evt"),
      templateId: "cave_whisper",
      eyebrow: `${reg.name} · 古修遗痕`,
      title: "崖壁阵纹乍明乍灭",
      regionId: reg.id,
      npcIds: [],
      isMajor: true,
      body: "青铜门缝渗出檀香与冷冽阵意——或是重宝，或是绝阵。",
      choices: [
        { id: "enter_deep", label: "踏入深处一探", sublabel: "高风险高回报" },
        { id: "study_seal", label: "外围参悟残纹", sublabel: "稳涨修为遮蔽" },
        { id: "leave_mark", label: "售卖洞府消息", sublabel: "稳赚 20 灵石" },
      ],
    };
  }

  if (picked === "tribulation_omen") {
    return {
      id: uid(state, "evt"),
      templateId: "tribulation_omen",
      eyebrow: "天道垂眸",
      title: "夜梦雷音 · 因果索债",
      regionId: reg.id,
      npcIds: [],
      isMajor: true,
      body: "耳畔骤响沉闷雷音，气海滞涩，似有天机盯上了你。",
      choices: [
        { id: "endure_thunder", label: "硬受劫音淬体", sublabel: "成大进，败重伤" },
        { id: "hide_aura", label: "敛锋散压避目", sublabel: "降关注与劫数" },
        { id: "offer_stone", label: "灵石布避煞阵", costHint: "需 10 灵石" },
      ],
    };
  }

  if (picked === "market_rumor") {
    return {
      id: uid(state, "evt"),
      templateId: "market_rumor",
      eyebrow: `${reg.name} · 坊间旧摊`,
      title: "雾里旧摊 · 半真半假",
      regionId: reg.id,
      npcIds: [],
      isMajor: false,
      body: "竹笠老摊主摆着铜铃与残图：「不问来历，各凭眼力。」",
      choices: [
        { id: "buy_bell", label: "花 8 灵石买下温热铜铃", costHint: "需 8 灵石" },
        { id: "buy_map", label: "花 10 灵石买下缺角兽皮图", costHint: "需 10 灵石" },
        { id: "just_listen", label: "不买东西，坐茶摊听风声", sublabel: "免费收集一条线索或人物动向" },
      ],
    };
  }

  return {
    id: uid(state, "evt"),
    templateId: "serene_insight",
    eyebrow: `${reg.name} · 幽微顿悟`,
    title: "山岚穿松 · 一瞬空明",
    regionId: reg.id,
    npcIds: [],
    isMajor: false,
    body: "云散风止的刹那，你忽然看清露珠坠入青苔的轨迹，呼吸竟自然与山势呼应起来。这样的片刻在修仙界可遇而不可求。",
    choices: [
      { id: "absorb_qi", label: "顺势吐纳，尽数化为修为", sublabel: "稳固增进当前境界" },
      { id: "temper_mind", label: "凝神内观，洗去些许心魔与劫气", sublabel: "压低劫数，提升遮蔽" },
    ],
  };
}

function advanceSingleDay(state: WorldState, highlights: string[]) {
  state.day += 1;
  state.player.qi = Math.min(state.player.maxQi, state.player.qi + 6);
  state.player.hp = Math.min(state.player.maxHp, state.player.hp + 4);
  state.player.skyAttention = clamp(state.player.skyAttention - 0.5, 0, 100);

  stepRegions(state);
  stepNpcs(state, highlights);
}

export function applyChoice(raw: WorldState, choiceId: string): WorldState {
  const state = cloneState(raw);
  const evt = state.activeEvent;
  if (!evt || !state.player.alive) return state;

  state.player.choicesMade += 1;
  const p = state.player;
  const reg = state.regions[evt.regionId];
  const hints: ChoiceEffectHint[] = [];
  let title = evt.title;
  let narrative = "";

  // ===== OPENING CHAIN =====
  if (evt.isOpening) {
    if (p.openingStep === 0) {
      if (choiceId === "take_jade") {
        addKarma(state, "碎玉在身");
        addItem(state, { id: "item-cracked-jade", name: "裂纹青灵玉", kind: "relic", rarity: "rare", effectHint: "蕴含微弱牵引，似乎在呼应某位追寻者" });
        shiftLuck(state, { destiny: 12, tribulation: 10, veil: -8 });
        p.skyAttention = clamp(p.skyAttention + 5, 0, 100);
        const br = gainCultivation(state, 18);
        scheduleEcho(state, randInt(state, 5, 8), "怀中裂玉偶尔微微发烫，仿佛远山有人在循迹。", "jade_tracker");
        narrative = `青玉入掌，一股清凉气机直窜眉心。你瞬间跨过凡人感知门槛${br ? `，${br}` : ""}，却也在黑暗中点亮了一盏隐形的灯。`;
        hints.push({ tone: "jade", label: "得【裂纹青灵玉】" }, { tone: "cinnabar", label: "劫数暗涨" }, { tone: "amber", label: "埋下远期因果" });
      } else if (choiceId === "leave_bait") {
        addKarma(state, "设局观变");
        shiftLuck(state, { veil: 10, tribulation: 4, destiny: 4 });
        gainCultivation(state, 8);
        narrative = "你冷静退入梁柱阴影，以湿泥盖住半枚灵玉。无论待会来的是谁，都得先踏进你的视野。";
        hints.push({ tone: "jade", label: "遮蔽提升" }, { tone: "ink", label: "看破先机" });
      } else if (choiceId === "bury_jade") {
        addKarma(state, "掩玉避锋");
        shiftLuck(state, { veil: 12, fortune: 8, tribulation: -8 });
        narrative = "你将灵玉深埋青苔之下，抹平指痕。机缘或有迟到，但性命与主动权还牢牢握在自己手里。";
        hints.push({ tone: "jade", label: "福缘与遮蔽提升" }, { tone: "jade", label: "劫数平复" });
      } else {
        addKarma(state, "庙龛遗札");
        addItem(state, { id: "item-warning-slip", name: "染灰警言符", kind: "token", rarity: "common", effectHint: "上书：勿信提灯青衫人" });
        p.spiritStones += 6;
        shiftLuck(state, { fortune: 10, veil: 8 });
        narrative = "供桌暗格里躺着几块碎灵石与一张残破符纸，上面潦草写着一行警告：「勿信提灯青衫人」。你心头猛地一紧。";
        hints.push({ tone: "amber", label: "得【染灰警言符】" }, { tone: "jade", label: "灵石 +6" });
      }
      p.openingStep = 1;
      state.activeEvent = buildOpeningNode(1, state);
    } else if (p.openingStep === 1) {
      if (choiceId === "greet_honest") {
        touchNpcRelation(state, "shen_qinghe", { trust: 20 });
        shiftLuck(state, { fortune: 6, tribulation: 8, veil: -6 });
        narrative = "沈清河眼底掠过一丝难以察觉的满意，笑意更温厚了几分：「小友爽快。」你却没留意到，他的影子里似乎多了一道淡薄灰雾。";
        hints.push({ tone: "ink", label: "沈清河态度缓和" }, { tone: "cinnabar", label: "气机外露" });
      } else if (choiceId === "stay_guarded") {
        const spot = p.karmaTags.includes("庙龛遗札") || p.luck.veil >= 54;
        touchNpcRelation(state, "shen_qinghe", { suspicion: spot ? 35 : 15, note: spot ? "雨夜试探时，察觉其衣襟干爽反常，袖中有隐晦腥气" : "言辞虽温，目光总扫向石阶" });
        shiftLuck(state, { veil: 8 });
        narrative = spot
          ? "你不动声色借话锋试探，果然嗅到他袖口极淡的血腥与腐息——此人绝非寻常茶客！"
          : "你压低呼吸虚与委蛇，沈清河眼中闪过微不可察的审视，未再多言。";
        hints.push({ tone: "amber", label: spot ? "察觉沈清河破绽" : "对方对你起疑" }, { tone: "jade", label: "遮蔽 +微" });
      } else if (choiceId === "offer_clue") {
        p.spiritStones += 10;
        gainCultivation(state, 12);
        touchNpcRelation(state, "shen_qinghe", { trust: 10, debt: -1 });
        narrative = "沈清河痛快甩出一册薄薄的引气口诀与十块碎灵石，只淡淡道：「来日坊市再聚。」你隐约觉着这买卖便宜得蹊跷。";
        hints.push({ tone: "jade", label: "灵石 +10，修为精进" }, { tone: "cinnabar", label: "因果牵绊加深" });
        scheduleEcho(state, randInt(state, 7, 11), "夜风偶带灰白腐息，似有旧识未曾走远。", "jade_tracker");
      } else {
        shiftLuck(state, { veil: 10, destiny: 4 });
        p.qi = Math.max(0, p.qi - 4);
        narrative = "你吹灭油灯借风声翻窗而出，伏在湿冷松影里——正看见庙外那位「温润」散修脸上的笑意瞬间冷了下来。";
        touchNpcRelation(state, "shen_qinghe", { suspicion: 42, note: "灯灭瞬间，其温润笑意尽散，神色阴鸷" });
        hints.push({ tone: "amber", label: "亲眼目睹沈清河变脸" }, { tone: "jade", label: "遮蔽提升" });
      }
      p.openingStep = 2;
      state.activeEvent = buildOpeningNode(2, state);
    } else if (p.openingStep === 2) {
      if (choiceId === "help_wounded") {
        addKarma(state, "雨夜救孤");
        const poultice = p.inventory.find((i) => i.name === "凡俗止血散");
        if (poultice && poultice.qty > 0) {
          poultice.qty -= 1;
          if (poultice.qty <= 0) p.inventory = p.inventory.filter((i) => i.qty > 0);
        }
        touchNpcRelation(state, "lin_wuyou", { trust: 48, debt: 2, trustworthy: true, note: "雨夜共退，硬骨女修记下你的恩情" });
        touchNpcRelation(state, "shen_qinghe", { trust: -30, suspicion: 30, note: "你替林无忧解围后，沈清河冷眼望来" });
        shiftLuck(state, { fortune: 10, tribulation: 6 });
        scheduleEcho(state, randInt(state, 8, 12), "似有一缕冷冽剑意在远山回荡，不知是敌是友。", "lin_debt_repay");
        narrative = "你掷出止血散护住林无忧，借松雾错身退开。她虽一言未发，临走却深深记住了你的眉眼；而沈清河的目光，也彻底冷了下来。";
        hints.push({ tone: "jade", label: "林无忧欠你人情" }, { tone: "cinnabar", label: "沈清河结怨" }, { tone: "amber", label: "种下善缘回响" });
      } else if (choiceId === "pit_two") {
        addKarma(state, "借势渔利");
        shiftLuck(state, { destiny: 8, tribulation: 10, veil: 6 });
        p.spiritStones += 12;
        gainCultivation(state, 10);
        state.npcs["shen_qinghe"].hp -= 20;
        state.npcs["lin_wuyou"].hp -= 12;
        narrative = "残玉异光在二人之间炸开！双方瞬息交锋一记，趁灵雾翻卷，你卷走散落的两枚碎灵石悄然远遁。";
        hints.push({ tone: "jade", label: "灵石 +12" }, { tone: "cinnabar", label: "二人皆记恨异变" });
      } else if (choiceId === "side_shen") {
        touchNpcRelation(state, "shen_qinghe", { trust: 25 });
        touchNpcRelation(state, "lin_wuyou", { trust: -40 });
        shiftLuck(state, { fortune: -6, tribulation: 14 });
        p.spiritStones += 8;
        narrative = "沈清河微笑着将林无忧逼入雨雾，随手丢给你一只灵石袋。只是袋口隐约散发着一股令人胃里发寒的腥味。";
        hints.push({ tone: "jade", label: "灵石 +8" }, { tone: "cinnabar", label: "劫数骤升" });
      } else {
        shiftLuck(state, { veil: 12, fortune: 4 });
        narrative = "你熄灯蜷在神台下屏息装作凡人。两人交错三招各自负伤散去，而你记下了林无忧断剑的弧度，与沈清河袖底那抹邪门灰雾。";
        touchNpcRelation(state, "shen_qinghe", { suspicion: 28, note: "交手时袖底溢出邪异灰雾" });
        hints.push({ tone: "jade", label: "全身而退" }, { tone: "amber", label: "洞悉双方虚实" });
      }
      p.openingStep = 3;
      state.activeEvent = buildOpeningNode(3, state);
    } else {
      // Node 3 -> enter open world!
      let dest: RegionId = "broken_temple";
      if (choiceId === "go_market") dest = "bamboo_market";
      else if (choiceId === "go_valley") dest = "mist_valley";
      else if (choiceId === "go_river") dest = "cold_river";
      p.locationId = dest;
      p.openingStep = 4;
      gainCultivation(state, dest === "broken_temple" ? 20 : 10);
      if (dest === "bamboo_market") {
        scheduleEcho(state, randInt(state, 4, 7), "竹烟坊市的茶摊里似乎藏着一封无人认领的密信。", "merchant_tip");
      }
      state.activeEvent = null;
      narrative = `天色微明，你正式离开序章雨夜，踏入【${state.regions[dest].name}】。从此以后，五方灵药、十二散修与你的命运皆由风浪推演。`;
      hints.push({ tone: "jade", label: `启程至${state.regions[dest].name}` }, { tone: "ink", label: "世界模拟全面开启" });
      addChronicle(state, {
        scope: "self",
        tone: "jade",
        title: "踏入修仙尘世",
        text: narrative,
        regionId: dest,
      });
    }
  } else {
    // ===== ONGOING WORLD EVENTS =====
    const tpl = evt.templateId;
    const npcId = String(evt.payload?.npcId || evt.npcIds[0] || "");
    const npc = npcId ? state.npcs[npcId] : undefined;

    if (tpl === "herb_contention") {
      const resId = String(evt.payload?.resourceId || "");
      const res = reg.resources.find((r) => r.id === resId);
      if (choiceId === "walk_away") {
        shiftLuck(state, { veil: 5, tribulation: -4 });
        narrative = "你收敛呼吸悄然离开雾口，把那场不知几人流血的争夺留给了后来者。";
        hints.push({ tone: "jade", label: "劫数微降" });
      } else if (choiceId === "offer_split" && npc) {
        if (npc.trueProfile.alignment === "righteous") {
          const reward = res ? Math.round(res.value * 0.6) : 20;
          gainCultivation(state, reward);
          p.spiritStones += 8;
          touchNpcRelation(state, npc.id, { trust: 26, trustworthy: true, note: "共分灵机，行事坦荡" });
          reg.resources = reg.resources.filter((r) => r.id !== resId);
          narrative = `${npc.name}稍作思量，竟点头同意平分药力，另赠你八块灵石作为补偿。一段难得的善缘就此结下。`;
          hints.push({ tone: "jade", label: `与${npc.name}平分机缘` });
        } else {
          const dmg = randInt(state, 12, 24);
          damagePlayer(state, dmg, npc.name);
          touchNpcRelation(state, npc.id, { trust: -25, suspicion: 35, hostile: npc.trueProfile.alignment === "evil", note: "提议平分却遭对方突然出手偷袭" });
          narrative = `你刚亮出和解之意，${npc.name}笑容骤冷，反手一击袭来！你踉跄退开受创 ${dmg}，终于看清其面目。`;
          hints.push({ tone: "cinnabar", label: `遭${npc.name}偷袭 -${dmg} 血` });
        }
      } else if (choiceId === "wait_ambush") {
        const success = nextRand(state) < (0.35 + p.luck.veil * 0.006);
        if (success && res) {
          gainCultivation(state, Math.round(res.value * 0.9));
          p.spiritStones += Math.round(res.value * 0.4);
          addItem(state, { id: res.id, name: res.name, kind: res.kind, rarity: res.rarity, effectHint: "自争夺余波中截取的灵物", usable: res.kind === "herb" || res.kind === "pill" });
          reg.resources = reg.resources.filter((r) => r.id !== resId);
          p.skyAttention = clamp(p.skyAttention + 6, 0, 100);
          narrative = `雾中厮杀甫定，你如狸猫般掠出，顺手截走了【${res.name}】！`;
          hints.push({ tone: "jade", label: `截胡【${res.name}】` }, { tone: "cinnabar", label: "天道关注上升" });
        } else {
          shiftLuck(state, { fortune: -4 });
          narrative = "你按捺太久，等雾散时灵物早已被旁人抢空，只余满地碎叶与微腥血迹。";
          hints.push({ tone: "ink", label: "慢了一步，空手而归" });
        }
      } else {
        // rush_grab -> interactive duel when rival is present!
        if (npc && npc.alive && res) {
          state.activeDuel = createDuel(state, npc, `争夺【${res.name}】`, {
            resourceId: res.id,
            bonusStones: Math.round(res.value * 0.35),
          });
          state.activeEvent = null;
          state.lastResolution = null;
          return state;
        }
        const chance = 0.45 + getPlayerPower(state) / 180 + p.luck.fortune * 0.002;
        if (res && nextRand(state) < clamp(chance, 0.25, 0.88)) {
          p.battlesWon += 1;
          addItem(state, { id: res.id, name: res.name, kind: res.kind, rarity: res.rarity, effectHint: "冒险夺得的灵物，可入丹炉或直接炼化", usable: res.kind === "herb" || res.kind === "pill" });
          reg.resources = reg.resources.filter((r) => r.id !== resId);
          p.skyAttention = clamp(p.skyAttention + 6, 0, 100);
          shiftLuck(state, { tribulation: 5 });
          narrative = `电光火石间你抢先一步摄走【${res.name}】！`;
          hints.push({ tone: "jade", label: `夺得【${res.name}】` });
        } else {
          const dmg = randInt(state, 12, 24);
          damagePlayer(state, dmg, `${reg.name}夺宝冲突`);
          narrative = `抢夺之中禁制劲风倒卷，你受创 ${dmg}，未能拿到灵物。`;
          hints.push({ tone: "cinnabar", label: `夺宝受创 -${dmg} 血` });
        }
      }
    } else if (tpl === "npc_encounter" && npc) {
      if (choiceId === "accept_coop") {
        if (npc.trueProfile.alignment === "righteous") {
          const br = gainCultivation(state, 28);
          p.spiritStones += 14;
          if (!p.allies.includes(npc.id)) p.allies.push(npc.id);
          touchNpcRelation(state, npc.id, { trust: 28, trustworthy: true, note: "共探灵泉信守承诺，分润极公道" });
          narrative = `此行出奇顺利。${npc.name}果真重诺，不仅分你半数灵石，还替你护法吐纳${br ? `，${br}` : ""}。`;
          hints.push({ tone: "jade", label: "善缘回报：灵石 +14，结为同道" });
        } else if (npc.trueProfile.alignment === "evil") {
          touchNpcRelation(state, npc.id, { trust: -60, suspicion: 75, hostile: true, note: "引你入谷实为设局劫掠，已撕破伪装" });
          state.activeDuel = createDuel(state, npc, "识破邪修设局反击", { bonusStones: 20 });
          state.activeEvent = null;
          state.lastResolution = null;
          return state;
        } else {
          // opportunist/selfish
          if (nextRand(state) < 0.52) {
            p.spiritStones += 10;
            gainCultivation(state, 14);
            touchNpcRelation(state, npc.id, { trust: 10 });
            if (npc.trueProfile.deception >= 68) {
              scheduleEcho(state, randInt(state, 6, 12), `与${npc.name}分别后，总觉得背后偶有窥视。`, "ally_betrayal", { npcId: npc.id });
            }
            narrative = `途中险象环生，${npc.name}虽算计得精细，却也算各自得了些实惠。`;
            hints.push({ tone: "amber", label: "各取所需：灵石 +10" });
          } else {
            const lost = Math.min(p.spiritStones, 8);
            p.spiritStones -= lost;
            touchNpcRelation(state, npc.id, { suspicion: 28, note: "遇险便撇下同行者先逃，不可深交" });
            narrative = `妖风突起时${npc.name}竟直接卷走财物先溜了，害你平白损耗 ${lost} 灵石。`;
            hints.push({ tone: "cinnabar", label: `遭弃逃，失 ${lost} 灵石` });
          }
        }
      } else if (choiceId === "probe_first") {
        const revealed = p.luck.veil + npc.observedMask.suspicion >= 72 || nextRand(state) < 0.45;
        if (revealed && npc.trueProfile.disguise !== "none") {
          touchNpcRelation(state, npc.id, { suspicion: 45, note: "言辞试探下露出破绽，表里未必如一" });
          shiftLuck(state, { veil: 6 });
          narrative = `几句细问之下，${npc.name}答复前后微有出入，眼神陡然闪躲——你悄悄记下了这份戒心。`;
          hints.push({ tone: "amber", label: `识破${npc.name}一丝破绽` });
        } else {
          touchNpcRelation(state, npc.id, { trust: 6 });
          narrative = `${npc.name}对答如流，一时难辨真伪。不过多留个心眼总不会错。`;
          hints.push({ tone: "ink", label: "未见明显破绽" });
        }
      } else if (choiceId === "fund_small" && p.spiritStones >= 6) {
        p.spiritStones -= 6;
        touchNpcRelation(state, npc.id, { trust: 18, debt: 1 });
        shiftLuck(state, { fortune: 6 });
        narrative = `你留下 6 灵石便潇洒转身。${npc.name}微愣，将这份小恩记在了心头。`;
        hints.push({ tone: "jade", label: "结下微薄善缘" });
      } else {
        shiftLuck(state, { veil: 3 });
        narrative = `你拱手婉拒，各自转身隐入云雾。`;
        hints.push({ tone: "ink", label: "安稳错过" });
      }
    } else if (tpl === "echo_jade_tracker") {
      if (choiceId === "confront_reveal" && p.luck.veil >= 56) {
        touchNpcRelation(state, "shen_qinghe", { fear: 35, suspicion: 40, hostile: true, note: "被你当众点破破绽，忌惮退去" });
        shiftLuck(state, { destiny: 8, veil: 6 });
        narrative = "你冷声说出雨夜细节与林无忧的传闻，沈清河瞳孔微缩，怀疑附近已有埋伏，冷哼一声化雾退去。";
        hints.push({ tone: "jade", label: "成功震慑沈清河" });
      } else if (choiceId === "feint_trade" && p.spiritStones >= 8) {
        p.spiritStones -= 8;
        shiftLuck(state, { tribulation: -6 });
        narrative = "你抛出灵石假意约定三日后再谈，趁他低眸一刹转身没入暗巷。";
        hints.push({ tone: "amber", label: "破财消灾 -8 灵石" });
      } else if (choiceId === "strike_first") {
        const shen = state.npcs["shen_qinghe"];
        if (shen && shen.alive) {
          state.activeDuel = createDuel(state, shen, "夜雾反杀追玉人", { bonusStones: 26 });
          state.activeEvent = null;
          state.lastResolution = null;
          return state;
        }
        narrative = "你抢先出招，却扑了个空。";
        hints.push({ tone: "ink", label: "对手已遁" });
      } else {
        const dmg = randInt(state, 8, 16);
        damagePlayer(state, dmg, "夜雾逃遁");
        p.locationId = pick(state, reg.adjacent);
        narrative = `你头也不回翻墙远遁至【${state.regions[p.locationId].name}】，虽擦伤少许，总算摆脱了那道阴冷目光。`;
        hints.push({ tone: "amber", label: `遁至${state.regions[p.locationId].name}` });
      }
    } else if (tpl === "echo_lin_repay") {
      touchNpcRelation(state, "lin_wuyou", {
        trust: 30,
        trustworthy: true,
        note: "果真重诺，亲来揭露沈清河实为「青衫煞」",
      });
      touchNpcRelation(state, "shen_qinghe", {
        suspicion: 100,
        hostile: true,
        note: "经林无忧证实：其真实面目乃专猎散修的邪修「青衫煞」",
      });
      if (choiceId === "accept_alliance") {
        if (!p.allies.includes("lin_wuyou")) p.allies.push("lin_wuyou");
        addItem(state, { id: "item-warm-pill", name: "温脉丹", kind: "pill", rarity: "rare", effectHint: "服下可大增修为并愈伤", usable: true });
        shiftLuck(state, { fortune: 10 });
        narrative = "你收下温脉丹，与这位断剑女修在檐下击掌为约。乱世求仙，能有一位可信之人已是莫大幸事。";
        hints.push({ tone: "jade", label: "得【温脉丹】，林无忧结盟" }, { tone: "amber", label: "揭穿沈清河真面目" });
      } else if (choiceId === "ask_technique") {
        gainCultivation(state, 35);
        shiftLuck(state, { destiny: 6 });
        narrative = "林无忧沉默片刻，拔剑在湿石上划出三道凌厉折痕。你观剑一夜，对斗法与破绽有了全新体会。";
        hints.push({ tone: "jade", label: "修为大进" }, { tone: "amber", label: "揭穿沈清河真面目" });
      } else {
        shiftLuck(state, { veil: 10, tribulation: -10 });
        p.skyAttention = clamp(p.skyAttention - 6, 0, 100);
        narrative = "你谢过她的一片赤诚，却劝她莫再被仇恨拖累。她默然良久，留下一句「保重」，隐入青雾。";
        hints.push({ tone: "jade", label: "劫数与关注明显回落" });
      }
    } else if (tpl === "echo_merchant_tip") {
      if (choiceId === "mark_clue") {
        shiftLuck(state, { destiny: 10 });
        p.locationId = "red_cliff";
        narrative = "你循着简中密讯连夜赶往【赤崖残窟】，山壁禁制果然在子时微颤。";
        hints.push({ tone: "jade", label: "天命上升，抵达赤崖残窟" });
      } else {
        p.spiritStones += 18;
        state.regions["red_cliff"].rumorHeat = clamp(state.regions["red_cliff"].rumorHeat + 20, 0, 100);
        narrative = "消息转手卖出 18 灵石。次日起，赤崖方向便多出了几道急匆匆的遁光。";
        hints.push({ tone: "jade", label: "灵石 +18" }, { tone: "amber", label: "赤崖传闻暴涨" });
      }
    } else if (tpl === "echo_ambush") {
      if (choiceId === "bribe_exit" && p.spiritStones >= 12) {
        p.spiritStones -= 12;
        shiftLuck(state, { tribulation: -6 });
        narrative = "对方掂了掂灵石冷哼一声，挥袖放你离去。";
        hints.push({ tone: "amber", label: "失 12 灵石换平安" });
      } else if (choiceId === "smoke_escape") {
        shiftLuck(state, { veil: 5 });
        p.hp = Math.max(10, p.hp - 8);
        narrative = "你震碎灵符借烟雾翻墙脱身，只被冷风划伤了手臂。";
        hints.push({ tone: "amber", label: "险境突围 -8 血" });
      } else {
        const attacker = npc && npc.alive ? npc : state.npcs["han_tie"];
        if (attacker && attacker.alive) {
          state.activeDuel = createDuel(state, attacker, "暗巷迎击伏击者", { bonusStones: 18 });
          state.activeEvent = null;
          state.lastResolution = null;
          return state;
        }
        narrative = "伏击者见势不妙，转身消失在夜雾之中。";
        hints.push({ tone: "jade", label: "敌影遁去" });
      }
    } else if (tpl === "echo_ally_betrayal" && npc) {
      p.allies = p.allies.filter((id) => id !== npc.id);
      touchNpcRelation(state, npc.id, { trust: -70, suspicion: 100, hostile: true, note: "背弃誓言背后反水" });
      if (choiceId === "bribe_betrayer" && p.spiritStones >= 12) {
        p.spiritStones -= 12;
        narrative = `你冷冷掷下 12 灵石脱身而去，也将${npc.name}记上了必报之账。`;
        hints.push({ tone: "cinnabar", label: "破盟 -12 灵石" });
      } else if (choiceId === "bluff_betrayer" && nextRand(state) < 0.42 + p.luck.veil * 0.005) {
        shiftLuck(state, { veil: 6 });
        narrative = `你镇定自若点破远处林中气息异动，${npc.name}生怕中伏，骂骂咧咧闪身退走！`;
        hints.push({ tone: "jade", label: "惊退叛徒" });
      } else {
        state.activeDuel = createDuel(state, npc, "清理背盟叛徒", { bonusStones: 24 });
        state.activeEvent = null;
        state.lastResolution = null;
        return state;
      }
    } else if (tpl === "echo_wounded_repay" && npc) {
      if (choiceId === "ask_alchemy") {
        p.alchemySkill = clamp(p.alchemySkill + 18, 0, 100);
        narrative = `${npc.name}倾囊相授控火收丹之法，你受益匪浅。`;
        hints.push({ tone: "jade", label: "炼丹技艺 +18" });
      } else {
        p.spiritStones += 16;
        addItem(state, { id: uid(state, "herb"), name: "百年青芝", kind: "herb", rarity: "rare", effectHint: "极佳的破障炼丹主材", usable: false });
        if (!p.allies.includes(npc.id)) p.allies.push(npc.id);
        touchNpcRelation(state, npc.id, { trust: 36, trustworthy: true, note: "伤愈登门重谢，愿结生死之谊" });
        narrative = `你收下【百年青芝】与 16 灵石，从此山野之中又多了一位可信的同道。`;
        hints.push({ tone: "jade", label: "得【百年青芝】、灵石 +16" });
      }
    } else if (tpl === "injured_stranger" && npc) {
      if (choiceId === "heal_stranger" && p.spiritStones >= 6) {
        p.spiritStones -= 6;
        npc.hp = Math.min(npc.maxHp, npc.hp + 30);
        shiftLuck(state, { fortune: 8 });
        touchNpcRelation(state, npc.id, { trust: 26, debt: 1, note: "危难之际得你出手相助" });
        if (npc.trueProfile.alignment === "righteous") {
          scheduleEcho(state, randInt(state, 5, 9), `似有故人念及你的救命之恩，正四处打听你的下落。`, "wounded_repay", { npcId: npc.id });
        } else if (npc.trueProfile.alignment === "evil") {
          scheduleEcho(state, randInt(state, 6, 10), `那位被你救起的修士眼底藏着一丝冷意，恐非善类。`, "ally_betrayal", { npcId: npc.id });
        }
        narrative = `你替${npc.name}止住伤势，他眼神复杂地深深望了你一眼，抱拳消失在松雾中。`;
        hints.push({ tone: "jade", label: "耗 6 灵石施援" }, { tone: "amber", label: "种下未知因果" });
      } else if (choiceId === "rob_wounded") {
        touchNpcRelation(state, npc.id, { trust: -65, hostile: true, note: "曾趁其重伤出手劫掠" });
        shiftLuck(state, { tribulation: 10 });
        p.skyAttention = clamp(p.skyAttention + 6, 0, 100);
        const stones = randInt(state, 10, 22);
        p.spiritStones += stones;
        narrative = `你冷面搜刮走 ${stones} 灵石，对方捂着伤口死死盯住你的背影。`;
        hints.push({ tone: "amber", label: `得灵石 +${stones}` }, { tone: "cinnabar", label: "劫数骤涨" });
      } else {
        narrative = "你收敛气息绕道而去，没有沾染这场是非。";
        hints.push({ tone: "ink", label: "明哲保身" });
      }
    } else if (tpl === "secret_auction") {
      const lotName = String(evt.payload?.lotName || "百年青芝");
      if (choiceId === "bid_high" && p.spiritStones >= 18) {
        p.spiritStones -= 18;
        addItem(state, { id: uid(state, "lot"), name: lotName, kind: lotName.includes("残卷") ? "manual" : "herb", rarity: "rare", effectHint: "子夜暗拍重金购得的罕见灵材", usable: false });
        p.skyAttention = clamp(p.skyAttention + 6, 0, 100);
        scheduleEcho(state, randInt(state, 4, 8), `暗拍散场时，似乎有人远远记住了你的斗笠轮廓。`, "ambush_retaliation");
        narrative = `一锤定音！你耗费 18 灵石强压全场收入【${lotName}】，但也惹来了几道不怀好意的目光。`;
        hints.push({ tone: "jade", label: `拍得【${lotName}】` }, { tone: "cinnabar", label: "财露白，恐招尾随" });
      } else if (choiceId === "bid_normal" && p.spiritStones >= 12) {
        if (nextRand(state) < 0.56 + p.luck.fortune * 0.003) {
          p.spiritStones -= 12;
          addItem(state, { id: uid(state, "lot"), name: lotName, kind: lotName.includes("残卷") ? "manual" : "herb", rarity: "rare", effectHint: "子夜暗拍捡漏所得灵材", usable: false });
          narrative = `意外冷门！只花 12 灵石便稳稳将【${lotName}】收入囊中。`;
          hints.push({ tone: "jade", label: `捡漏【${lotName}】` });
        } else {
          narrative = "有人在最后一息恶意抬价，你权衡之下及时收手。";
          hints.push({ tone: "ink", label: "未曾拍得，保全灵石" });
        }
      } else {
        shiftLuck(state, { veil: 5 });
        narrative = "你缩在阴影里静观全场，虽未出手，却看清了几位常客的脾性。";
        hints.push({ tone: "jade", label: "遮蔽微升" });
      }
    } else if (tpl === "bounty_board" && npc) {
      const reward = Number(evt.payload?.reward || 28);
      if (choiceId === "take_bounty") {
        state.activeBounty = {
          targetNpcId: npc.id,
          posterName: "匿名字号",
          rewardStones: reward,
          postedDay: state.day,
          reason: "山野血债悬赏",
        };
        narrative = `你揭下朱笔悬赏。今后若在五方相遇【${npc.name}】，前往「众生」页发起挑战或迎战击败并搜身，即可领取 ${reward} 灵石赏金！`;
        hints.push({ tone: "amber", label: `接取悬赏：${npc.name}（${reward} 灵石）` });
      } else {
        narrative = "你扫过告示便转身离去。";
        hints.push({ tone: "ink", label: "未揭榜文" });
      }
    } else if (tpl === "cave_whisper") {
      if (choiceId === "enter_deep") {
        if (nextRand(state) < 0.42 + p.luck.destiny * 0.004) {
          const br = gainCultivation(state, 46);
          p.spiritStones += 28;
          addItem(state, { id: uid(state, "relic"), name: "古修青铜印", kind: "relic", rarity: "mythic", effectHint: "镇守气海，暗助斗法与破境" });
          p.skyAttention = clamp(p.skyAttention + 10, 0, 100);
          narrative = `穿过三道残破禁制，石室中央果真悬着一尊古修青铜印与灵石堆${br ? `，${br}` : ""}！`;
          hints.push({ tone: "amber", label: "大机缘！得【古修青铜印】" }, { tone: "jade", label: "灵石 +28" });
        } else {
          const dmg = randInt(state, 20, 34);
          damagePlayer(state, dmg, "古修残阵");
          narrative = "你刚踏过门槛，旧阵残留的冷火猛地炸开！你狼狈退出，气血大损。";
          hints.push({ tone: "cinnabar", label: `触动残阵 -${dmg} 血` });
        }
      } else if (choiceId === "study_seal") {
        const br = gainCultivation(state, 22);
        shiftLuck(state, { veil: 6 });
        narrative = `你没有贪心入内，只在石阶外参悟半日残纹，受益颇多${br ? `，${br}` : ""}。`;
        hints.push({ tone: "jade", label: "修为与遮蔽稳步增长" });
      } else {
        p.spiritStones += 20;
        reg.rumorHeat = clamp(reg.rumorHeat + 22, 0, 100);
        narrative = "把坐标卖给数名急功近利的散修后，你揣着 20 灵石转身下了山。";
        hints.push({ tone: "jade", label: "灵石 +20" });
      }
    } else if (tpl === "tribulation_omen") {
      if (choiceId === "endure_thunder") {
        if (nextRand(state) < 0.55) {
          gainCultivation(state, 36);
          shiftLuck(state, { destiny: 8, tribulation: -8 });
          narrative = "你盘膝硬扛雷意冲刷，浑身酥麻之后气海反倒澄澈了一倍！";
          hints.push({ tone: "jade", label: "淬炼成功：修为大涨" });
        } else {
          const dmg = randInt(state, 18, 28);
          damagePlayer(state, dmg, "心魔雷音");
          narrative = "杂念反噬，气血一阵翻涌，你呕出一口浊血才勉强稳住神智。";
          hints.push({ tone: "cinnabar", label: `劫音震伤 -${dmg} 血` });
        }
      } else if (choiceId === "offer_stone" && p.spiritStones >= 10) {
        p.spiritStones -= 10;
        p.skyAttention = clamp(p.skyAttention - 10, 0, 100);
        shiftLuck(state, { tribulation: -10 });
        narrative = "几块灵石碎裂成阵，无声散去了头顶那缕压抑的灰云。";
        hints.push({ tone: "jade", label: "天道关注与劫数显著消退" });
      } else {
        p.skyAttention = clamp(p.skyAttention - 8, 0, 100);
        shiftLuck(state, { veil: 8, tribulation: -6 });
        narrative = "你主动散去三分张扬灵压，静守一念虚无，天上目光渐渐挪开了。";
        hints.push({ tone: "jade", label: "敛锋藏形" });
      }
    } else if (tpl === "market_rumor") {
      if (choiceId === "buy_bell" && p.spiritStones >= 8) {
        p.spiritStones -= 8;
        addItem(state, { id: uid(state, "bell"), name: "温心铜铃", kind: "relic", rarity: "rare", effectHint: "隐隐护持神智，逢险预警" });
        shiftLuck(state, { fortune: 8, veil: 6 });
        narrative = "袖中铜铃轻轻一鸣，四周浊气似乎退开半寸，看来捡了个小漏。";
        hints.push({ tone: "jade", label: "得【温心铜铃】" });
      } else if (choiceId === "buy_map" && p.spiritStones >= 10) {
        p.spiritStones -= 10;
        scheduleEcho(state, randInt(state, 3, 6), "缺角兽皮图上的墨痕夜里微微发亮。", "merchant_tip");
        narrative = "你收起兽皮图，隐约能拼出一座临崖山窟的轮廓。";
        hints.push({ tone: "amber", label: "获得古府线索" });
      } else {
        const gossip = state.chronicle.find((c) => c.scope !== "self");
        shiftLuck(state, { veil: 4 });
        narrative = gossip
          ? `茶摊议论纷纷：「听说了吗？${gossip.text}」你默默记在心里。`
          : "虽无惊天秘闻，却摸清了各处山道近来还算安稳。";
        hints.push({ tone: "ink", label: "闻得一条市井风声" });
      }
    } else if (tpl === "serene_insight") {
      if (choiceId === "absorb_qi") {
        const br = gainCultivation(state, 24);
        narrative = `周天运行圆融无碍${br ? `，${br}` : ""}，丹田暖意久久不散。`;
        hints.push({ tone: "jade", label: "修为稳步增长" });
      } else {
        shiftLuck(state, { tribulation: -10, veil: 8 });
        p.hp = Math.min(p.maxHp, p.hp + 15);
        narrative = "心绪如古井澄波，先前积攒的些许戾气与不安悄然消散。";
        hints.push({ tone: "jade", label: "劫数回落，气血恢复" });
      }
    }

    state.activeEvent = null;
    addChronicle(state, {
      scope: "self",
      tone: hints.some((h) => h.tone === "cinnabar") ? "cinnabar" : hints.some((h) => h.tone === "amber") ? "amber" : "jade",
      title,
      text: narrative,
      regionId: reg.id,
      npcIds: evt.npcIds,
    });
  }

  state.lastResolution = { title, narrative, hints, day: state.day };
  state.offlineSummary = null;
  return state;
}

export function performAction(raw: WorldState, action: PlayerAction): WorldState {
  const state = cloneState(raw);
  if (!state.player.alive || state.player.ending) return state;
  if ((state.activeEvent || state.activeDuel) && action.type !== "use_item") return state;

  const p = state.player;
  const reg = state.regions[p.locationId];
  state.offlineSummary = null;

  if (action.type === "challenge_npc") {
    const npc = state.npcs[action.npcId];
    if (!npc || !npc.alive || npc.locationId !== p.locationId) return state;
    const isBounty = state.activeBounty?.targetNpcId === npc.id;
    state.activeDuel = createDuel(
      state,
      npc,
      isBounty ? "追缉悬赏要犯" : "切磋试探",
      { bonusStones: isBounty ? 20 : 14 }
    );
    state.lastResolution = null;
    return state;
  }

  if (action.type === "use_item") {
    const item = p.inventory.find((i) => i.id === action.itemId);
    if (!item || !item.usable || item.qty <= 0) return state;
    item.qty -= 1;
    if (item.qty <= 0) p.inventory = p.inventory.filter((i) => i.id !== item.id);
    const isSupreme = item.name.includes("极品");
    const isGood = item.name.includes("良品");
    if (item.name.includes("止血") || item.name.includes("温脉疗伤")) {
      const amt = item.name.includes("止血") ? 28 : isSupreme ? 65 : isGood ? 48 : 32;
      p.hp = Math.min(p.maxHp, p.hp + amt);
      state.lastResolution = { title: `敷用【${item.name}】`, narrative: `伤口凉意散开，气血恢复了 ${amt} 点。`, hints: [{ tone: "jade", label: `气血 +${amt}` }], day: state.day };
    } else if (item.name.includes("敛息匿影")) {
      const vGain = isSupreme ? 18 : isGood ? 12 : 8;
      const aDrop = isSupreme ? 16 : isGood ? 11 : 7;
      shiftLuck(state, { veil: vGain, tribulation: -aDrop });
      p.skyAttention = clamp(p.skyAttention - aDrop, 0, 100);
      state.lastResolution = { title: `服食【${item.name}】`, narrative: `周身灵压如云入水，外人再难窥探你的踪迹与深浅。`, hints: [{ tone: "jade", label: `遮蔽大增，关注 -${aDrop}` }], day: state.day };
    } else if (item.name.includes("破障淬骨")) {
      const gain = isSupreme ? 90 : isGood ? 68 : 46;
      const br = gainCultivation(state, gain);
      p.hp = Math.min(p.maxHp, p.hp + 20);
      state.lastResolution = { title: `炼化【${item.name}】`, narrative: `磅礴药力直冲气海瓶颈${br ? `，当场${br}` : ""}！`, hints: [{ tone: "amber", label: `道行 +${gain}` }], day: state.day };
    } else if (item.name.includes("凝气丹")) {
      const gain = isSupreme ? 48 : isGood ? 34 : 22;
      const br = gainCultivation(state, gain);
      state.lastResolution = { title: `服食【${item.name}】`, narrative: `清凉药气循经脉走过一周天${br ? `，顺势${br}` : ""}。`, hints: [{ tone: "jade", label: `道行 +${gain}` }], day: state.day };
    } else {
      p.hp = Math.min(p.maxHp, p.hp + 24);
      const br = gainCultivation(state, 32);
      state.lastResolution = { title: `炼化【${item.name}】`, narrative: `药力融汇周天，气血恢复且修为大进${br ? `，${br}` : ""}。`, hints: [{ tone: "jade", label: "修为大进，气血 +24" }], day: state.day };
    }
    return state;
  }

  if (action.type === "seclude_ending") {
    p.ending = {
      id: "recluse_peace",
      title: "隐遁青峰 · 忘却尘劫",
      subtitle: "中途归隐结局",
      summary: `第 ${state.day} 日，你收起锋芒隐入无名山谷，不再过问灵草归属与仙门血债。虽未证长生，却得一生清安。`,
      day: state.day,
    };
    addChronicle(state, {
      scope: "self",
      tone: "jade",
      title: "隐遁凡尘",
      text: p.ending.summary,
      regionId: p.locationId,
    });
    return state;
  }

  if (action.type === "travel") {
    if (action.target === p.locationId) return state;
    p.locationId = action.target;
    const dest = state.regions[action.target];
    const highlights: string[] = [];
    advanceSingleDay(state, highlights);
    const evt = maybeGeneratePlayerEvent(state);
    state.activeEvent = evt;
    state.lastResolution = {
      title: `行抵【${dest.name}】`,
      narrative: `跋涉一日抵达${dest.name}。此刻${dest.weather}，${dest.description}`,
      hints: [{ tone: "ink", label: `耗去 1 日 · ${dest.weather}` }],
      day: state.day,
    };
    return state;
  }

  if (action.type === "meditate") {
    const gain = Math.round(reg.qiDensity * 0.28 + randInt(state, 4, 10) + p.luck.fortune * 0.06);
    const br = gainCultivation(state, gain);
    p.skyAttention = clamp(p.skyAttention + 1.5, 0, 100);
    const highlights: string[] = [];
    advanceSingleDay(state, highlights);
    const evt = maybeGeneratePlayerEvent(state);
    state.activeEvent = evt;
    state.lastResolution = {
      title: "静坐吐纳",
      narrative: `借${reg.name}的${reg.weather}之气运行周天，修为进境明显${br ? `，并${br}` : ""}。`,
      hints: [{ tone: "jade", label: `修为 +${gain}` }],
      day: state.day,
    };
    return state;
  }

  if (action.type === "rest") {
    const heal = randInt(state, 18, 28);
    p.hp = Math.min(p.maxHp, p.hp + heal);
    p.qi = p.maxQi;
    p.skyAttention = clamp(p.skyAttention - 4, 0, 100);
    shiftLuck(state, { tribulation: -3, veil: 2 });
    const highlights: string[] = [];
    advanceSingleDay(state, highlights);
    const evt = maybeGeneratePlayerEvent(state);
    state.activeEvent = evt;
    state.lastResolution = {
      title: "息心养神",
      narrative: `寻一处背风角落闭目休整，伤势渐稳，焦躁的心神也跟着沉静下来。`,
      hints: [{ tone: "jade", label: `气血 +${heal}` }, { tone: "ink", label: "劫数微降" }],
      day: state.day,
    };
    return state;
  }

  if (action.type === "scavenge") {
    const highlights: string[] = [];
    advanceSingleDay(state, highlights);
    const roll = nextRand(state);
    if (roll < 0.42) {
      const stones = randInt(state, 4, 12);
      p.spiritStones += stones;
      state.lastResolution = {
        title: "搜山探查",
        narrative: `沿山道仔细翻寻，意外在石缝间摸出些许散落的碎灵石。`,
        hints: [{ tone: "jade", label: `灵石 +${stones}` }],
        day: state.day,
      };
    } else if (roll < 0.72) {
      const br = gainCultivation(state, 10);
      shiftLuck(state, { veil: 3 });
      state.lastResolution = {
        title: "勘察地势",
        narrative: `虽无重宝，却记熟了当地暗道与灵气走向${br ? `，${br}` : ""}。`,
        hints: [{ tone: "ink", label: "遮蔽微升，修为 +10" }],
        day: state.day,
      };
    } else {
      state.lastResolution = {
        title: "踏雾探寻",
        narrative: "山雾愈浓，似乎有什么动静在林深处悄然逼近。",
        hints: [{ tone: "amber", label: "引动机缘/事件" }],
        day: state.day,
      };
    }
    state.activeEvent = maybeGeneratePlayerEvent(state);
    return state;
  }

  if (action.type === "simulate") {
    const fromDay = state.day;
    const targetDays = clamp(Math.floor(action.days), 1, 14);
    const highlights: string[] = [];
    const deathsBefore = new Set(
      Object.values(state.npcs)
        .filter((n) => !n.alive)
        .map((n) => n.id)
    );
    let stoppedReason: string | undefined;

    for (let i = 0; i < targetDays; i++) {
      advanceSingleDay(state, highlights);
      // Light passive meditation while time passes
      const cultGain = Math.round(reg.qiDensity * 0.12 + 3);
      const br = gainCultivation(state, cultGain);
      if (br) {
        highlights.push(`闭关期间你${br}`);
      }
      if (p.ending) {
        stoppedReason = `触发结局：${p.ending.title}`;
        break;
      }
      const evt = maybeGeneratePlayerEvent(state);
      if (evt) {
        state.activeEvent = evt;
        if (evt.isMajor) {
          stoppedReason = `第 ${state.day} 日突发重要事件「${evt.title}」，已自动暂停推演`;
          break;
        } else {
          // Stop on last day or any player event so player can interact
          stoppedReason = `第 ${state.day} 日遇「${evt.title}」，请亲手抉择`;
          break;
        }
      }
    }

    const npcDeaths = Object.values(state.npcs)
      .filter((n) => !n.alive && !deathsBefore.has(n.id))
      .map((n) => `${n.name}（${n.deathReason || "陨落"}）`);

    const summary: OfflineSummary = {
      fromDay,
      toDay: state.day,
      daysElapsed: state.day - fromDay,
      stoppedReason,
      highlights: highlights.slice(0, 6),
      npcDeaths,
      resourcesChanged: Object.values(state.regions).reduce(
        (sum, r) => sum + r.resources.filter((res) => res.spawnDay > fromDay).length,
        0
      ),
    };
    state.offlineSummary = summary;
    return state;
  }

  return state;
}

const DUEL_CBS: DuelCallbacks = {
  addChronicle,
  addItem,
  gainCultivation,
  damagePlayer,
  shiftLuck,
  touchNpcRelation,
  getPlayerPower,
};

export function performDuelMove(state: WorldState, move: DuelMove): WorldState {
  return stepDuelRound(state, move, DUEL_CBS);
}

export function performDuelAftermath(state: WorldState, action: DuelAftermath): WorldState {
  return resolveDuelAftermath(state, action, DUEL_CBS);
}

export function performRefinePill(state: WorldState, recipeId: string): WorldState {
  return refinePill(state, recipeId, addChronicle, damagePlayer);
}

const REAL_MS_PER_GAME_DAY = 30 * 60 * 1000; // 30 real minutes = 1 game day

export function applyOfflineElapsed(raw: WorldState, nowMs = Date.now()): WorldState {
  if (
    !raw.offlineClockEnabled ||
    raw.player.openingStep < 4 ||
    !raw.player.alive ||
    raw.player.ending ||
    raw.activeEvent ||
    raw.activeDuel
  ) {
    return { ...raw, lastSavedAt: nowMs };
  }
  const elapsedMs = Math.max(0, nowMs - (raw.lastSavedAt || nowMs));
  const awayMinutes = Math.floor(elapsedMs / 60000);
  const days = Math.min(14, Math.floor(elapsedMs / REAL_MS_PER_GAME_DAY));
  if (days < 1) {
    return { ...raw, lastSavedAt: nowMs };
  }
  const next = performAction(raw, { type: "simulate", days });
  next.lastSavedAt = nowMs;
  if (next.offlineSummary) {
    next.offlineSummary.awayMinutes = awayMinutes;
  }
  return next;
}

const STORAGE_KEY = "dust_and_tribulation_save_v1";

export function loadSavedWorld(): WorldState | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as WorldState;
    if (!parsed || parsed.version !== 1 || !parsed.player || !parsed.regions) return null;
    // Migrate Week 1/2 saves safely
    if (parsed.activeDuel === undefined) parsed.activeDuel = null;
    if (parsed.activeBounty === undefined) parsed.activeBounty = null;
    if (parsed.lastAlchemy === undefined) parsed.lastAlchemy = null;
    if (parsed.player.alchemySkill === undefined) parsed.player.alchemySkill = 10;
    if (!Array.isArray(parsed.player.allies)) parsed.player.allies = [];
    if (parsed.player.bountyClaims === undefined) parsed.player.bountyClaims = 0;
    if (parsed.offlineClockEnabled === undefined) parsed.offlineClockEnabled = true;
    if (typeof parsed.lastSavedAt !== "number") parsed.lastSavedAt = Date.now();
    return applyOfflineElapsed(parsed, Date.now());
  } catch {
    return null;
  }
}

export function saveWorld(state: WorldState) {
  try {
    const stamped = { ...state, lastSavedAt: Date.now() };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(stamped));
  } catch {
    // ignore quota errors
  }
}

export function clearSavedWorld() {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    // ignore
  }
}
