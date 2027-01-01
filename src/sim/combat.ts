import {
  ActiveDuel,
  ChoiceEffectHint,
  DuelAftermath,
  DuelMove,
  NpcState,
  REALMS,
  WorldState,
} from "./types";
import { clamp, nextRand, randInt } from "./rng";

export function createDuel(
  state: WorldState,
  npc: NpcState,
  reason: string,
  stakes?: ActiveDuel["stakes"]
): ActiveDuel {
  return {
    id: `duel-${state.day}-${npc.id}`,
    npcId: npc.id,
    npcName: npc.name,
    npcRealm: REALMS[npc.realmIdx],
    npcTitle: npc.observedMask.title,
    npcHp: Math.max(24, Math.round(npc.hp)),
    npcMaxHp: npc.maxHp,
    npcPower: npc.power,
    npcStance: "平衡",
    reason,
    round: 1,
    log: [`你与${npc.name}（${REALMS[npc.realmIdx]}）因「${reason}」兵刃相向，杀气骤起。`],
    phase: "fighting",
    disguiseCracked: false,
    stakes,
  };
}

export interface DuelCallbacks {
  addChronicle: (state: WorldState, entry: { scope: "self" | "world" | "rumor"; tone: "normal" | "jade" | "cinnabar" | "amber"; title: string; text: string; regionId?: WorldState["player"]["locationId"]; npcIds?: string[] }) => void;
  addItem: (state: WorldState, item: { id: string; name: string; kind: "herb" | "pill" | "manual" | "cave" | "relic" | "token"; rarity: "common" | "rare" | "mythic"; effectHint: string; usable?: boolean }, qty?: number) => void;
  gainCultivation: (state: WorldState, amount: number) => string | null;
  damagePlayer: (state: WorldState, amount: number, source: string) => void;
  shiftLuck: (state: WorldState, delta: Partial<WorldState["player"]["luck"]>) => void;
  touchNpcRelation: (state: WorldState, npcId: string, delta: { trust?: number; fear?: number; debt?: number; suspicion?: number; note?: string; hostile?: boolean; trustworthy?: boolean }) => void;
  getPlayerPower: (state: WorldState) => number;
}

export function stepDuelRound(
  raw: WorldState,
  move: DuelMove,
  cb: DuelCallbacks
): WorldState {
  const state: WorldState = JSON.parse(JSON.stringify(raw));
  const duel = state.activeDuel;
  if (!duel || duel.phase !== "fighting" || !state.player.alive) return state;

  const p = state.player;
  const npc = state.npcs[duel.npcId];
  const playerPower = cb.getPlayerPower(state);
  const veilBonus = p.luck.veil * 0.14;
  const enemyPower = duel.npcPower + (npc?.trueProfile.alignment === "evil" ? 6 : 0);

  let dmgToEnemy = 0;
  let dmgToPlayer = 0;
  let guardRatio = 1;
  let logLine = "";

  // Check if player can crack enemy disguise mid-duel
  const canCrack =
    npc &&
    npc.trueProfile.disguise !== "none" &&
    !duel.disguiseCracked &&
    (move === "guard" || move === "feint");

  if (move === "strike") {
    const qiCost = Math.min(p.qi, 8);
    p.qi -= qiCost;
    dmgToEnemy = Math.round(playerPower * 0.56 + qiCost * 2.2 + randInt(state, 4, 14));
    p.skyAttention = clamp(p.skyAttention + 1.5, 0, 100);
    logLine = `你催动【蓄气凝剑】，凌厉一击斩落对方 ${dmgToEnemy} 气血！`;
    duel.npcStance = nextRand(state) < 0.45 ? "狂攻" : "戒备";
  } else if (move === "guard") {
    guardRatio = 0.42;
    p.qi = Math.min(p.maxQi, p.qi + 7);
    dmgToEnemy = Math.round(playerPower * 0.16 + randInt(state, 2, 6));
    logLine = `你运起【御气护身】，稳稳泄去大半劲力，并趁隙回气 7 点。`;
    if (canCrack && npc) {
      duel.disguiseCracked = true;
      cb.touchNpcRelation(state, npc.id, {
        suspicion: 45,
        hostile: npc.trueProfile.alignment === "evil",
        note: `交手之际看破其招式阴鸷，绝非表层那般${npc.observedMask.apparentAura}`,
      });
      logLine += ` 交锋间你猛然觉察${npc.name}气息虚浮阴冷，伪装竟露出一道裂痕！`;
    }
    duel.npcStance = "试探";
  } else if (move === "feint") {
    const ok = nextRand(state) < clamp(0.45 + veilBonus * 0.025, 0.35, 0.85);
    if (ok) {
      dmgToEnemy = Math.round(playerPower * 0.48 + veilBonus + randInt(state, 6, 16));
      guardRatio = 0.65;
      logLine = `你踏出【诡步暗算】，绕至侧翼抢先命中 ${dmgToEnemy} 伤害，对方招式微乱！`;
      if (canCrack && npc) {
        duel.disguiseCracked = true;
        cb.touchNpcRelation(state, npc.id, {
          suspicion: 35,
          note: `逼得其仓促回防时露出藏于袖底的暗手`,
        });
      }
    } else {
      dmgToEnemy = Math.round(playerPower * 0.12);
      guardRatio = 1.25;
      logLine = `诡步被${duel.npcName}冷眼看穿，反手一震震得你胸口发闷！`;
    }
    duel.npcStance = "恼怒";
  } else if (move === "escape") {
    const stonesCost = p.spiritStones >= 6 ? 6 : 0;
    const escChance = clamp(
      0.46 + p.luck.veil * 0.004 + (stonesCost > 0 ? 0.22 : 0),
      0.35,
      0.92
    );
    if (stonesCost > 0) p.spiritStones -= stonesCost;
    if (nextRand(state) < escChance) {
      duel.log.push(
        stonesCost > 0
          ? `你反手撒出 ${stonesCost} 灵石扰乱对方视线，借雾遁走！`
          : `你拼着衣袂被划破，借地形死角险险脱身！`
      );
      if (npc) {
        npc.hp = Math.max(12, duel.npcHp);
        npc.grudges[duel.npcId] = clamp((npc.grudges[duel.npcId] || 0) + 20, 0, 100);
        cb.touchNpcRelation(state, npc.id, { trust: -15 });
      }
      state.activeDuel = null;
      state.lastResolution = {
        title: "金蝉脱壳",
        narrative: `你成功从与${duel.npcName}的斗法中抽身退开${stonesCost > 0 ? `，损耗 ${stonesCost} 灵石` : ""}。`,
        hints: [{ tone: "amber", label: "成功脱离战局" }],
        day: state.day,
      };
      cb.addChronicle(state, {
        scope: "self",
        tone: "amber",
        title: `自${duel.npcName}手下遁走`,
        text: `因「${duel.reason}」短暂交手后，你果断抽身离开。`,
        regionId: p.locationId,
        npcIds: [duel.npcId],
      });
      return state;
    } else {
      guardRatio = 1.05;
      logLine = `退路一时被封，没能甩开${duel.npcName}的追击！`;
    }
  }

  duel.npcHp = Math.max(0, duel.npcHp - dmgToEnemy);
  duel.log.push(logLine);

  // If NPC defeated, enter aftermath phase
  if (duel.npcHp <= 0) {
    duel.phase = "victory";
    duel.log.push(`${duel.npcName}闷哼跪地，已失再战之力。如何处置？`);
    return state;
  }

  // NPC counter-attack
  const stanceMul = duel.npcStance === "狂攻" ? 1.18 : duel.npcStance === "戒备" ? 0.78 : 1;
  dmgToPlayer = Math.max(
    3,
    Math.round((enemyPower * 0.26 + randInt(state, 2, 8)) * guardRatio * stanceMul)
  );
  cb.damagePlayer(state, dmgToPlayer, `与${duel.npcName}斗法`);
  duel.log.push(`${duel.npcName}回手反击，你受创 ${dmgToPlayer} 气血。`);
  duel.round += 1;

  if (!state.player.alive) {
    state.activeDuel = null;
    return state;
  }

  // Safety cap: after 6 rounds enemy retreats if both exhausted
  if (duel.round > 6 && duel.npcHp < duel.npcMaxHp * 0.6) {
    if (npc) npc.hp = Math.max(12, duel.npcHp);
    state.activeDuel = null;
    state.lastResolution = {
      title: "僵持罢斗",
      narrative: `激战六合难分高下，雾外忽有异动，${duel.npcName}忌惮渔翁得利，先行退入雾里。`,
      hints: [{ tone: "amber", label: "各自负伤退避" }],
      day: state.day,
    };
    return state;
  }

  return state;
}

export function resolveDuelAftermath(
  raw: WorldState,
  action: DuelAftermath,
  cb: DuelCallbacks
): WorldState {
  const state: WorldState = JSON.parse(JSON.stringify(raw));
  const duel = state.activeDuel;
  if (!duel || duel.phase !== "victory") return state;

  const p = state.player;
  const npc = state.npcs[duel.npcId];
  const hints: ChoiceEffectHint[] = [];
  let narrative = "";

  p.battlesWon += 1;

  // Claim resource stakes if any
  if (duel.stakes?.resourceId) {
    const reg = state.regions[p.locationId];
    const res = reg.resources.find((r) => r.id === duel.stakes?.resourceId);
    if (res) {
      cb.addItem(
        state,
        {
          id: res.id,
          name: res.name,
          kind: res.kind,
          rarity: res.rarity,
          effectHint: "斗法夺得的灵物，可入丹炉或直接炼化",
          usable: res.kind === "herb" || res.kind === "pill",
        },
        1
      );
      reg.resources = reg.resources.filter((r) => r.id !== res.id);
      hints.push({ tone: "jade", label: `夺得【${res.name}】` });
    }
  }

  const lootStones = Math.max(8, duel.stakes?.bonusStones || randInt(state, 12, 26));

  if (action === "loot") {
    p.spiritStones += lootStones;
    cb.gainCultivation(state, 20);
    p.skyAttention = clamp(p.skyAttention + 7, 0, 100);
    cb.shiftLuck(state, { tribulation: 7 });
    if (npc) {
      npc.hp = Math.round(npc.maxHp * 0.2);
      npc.spiritStones = Math.max(0, npc.spiritStones - lootStones);
      cb.touchNpcRelation(state, npc.id, {
        trust: -55,
        fear: 45,
        hostile: true,
        note: "败于你手并遭搜刮灵石",
      });
    }
    // Check bounty claim!
    if (state.activeBounty && state.activeBounty.targetNpcId === duel.npcId) {
      p.spiritStones += state.activeBounty.rewardStones;
      p.bountyClaims += 1;
      hints.push({ tone: "amber", label: `领悬赏 +${state.activeBounty.rewardStones} 灵石` });
      state.activeBounty = null;
    }
    narrative = `你干脆利落收走${duel.npcName}随身的 ${lootStones} 灵石与战利品。胜负已分，只是天道与旧怨都在暗处记下了一笔。`;
    hints.push({ tone: "jade", label: `灵石 +${lootStones}` }, { tone: "cinnabar", label: "劫数上升" });
  } else if (action === "spare") {
    cb.gainCultivation(state, 14);
    cb.shiftLuck(state, { fortune: 8, tribulation: -6 });
    if (npc) {
      npc.hp = Math.round(npc.maxHp * 0.35);
      const respects = npc.trueProfile.alignment === "righteous" || npc.trueProfile.loyalty >= 55;
      cb.touchNpcRelation(state, npc.id, {
        trust: respects ? 32 : -10,
        debt: respects ? 2 : 0,
        fear: 28,
        note: respects ? "你手下留情，对方暗记生恩" : "虽放归一条生路，难保他不记恨",
      });
    }
    narrative = `你收剑退开三步，未下死手。${duel.npcName}沉默抱拳离去，山风似乎清朗了一分。`;
    hints.push({ tone: "jade", label: "福缘上升，劫数微降" });
  } else {
    // recruit / coerce ally
    const ok = npc
      ? npc.trueProfile.alignment !== "evil" || p.luck.veil >= 62 || nextRand(state) < 0.45
      : false;
    if (ok && npc) {
      if (!p.allies.includes(npc.id)) p.allies.push(npc.id);
      npc.hp = Math.round(npc.maxHp * 0.4);
      cb.touchNpcRelation(state, npc.id, {
        trust: 18,
        fear: 50,
        note: "立誓暂作同道/眼线，然人心难测",
      });
      narrative = `在剑锋之下，${duel.npcName}咬牙立下心魔小誓，暂作你的同行照应之人。只是这份盟约究竟能撑几日，谁也说不准。`;
      hints.push({ tone: "amber", label: `【${npc.name}】暂入同道` });
      if (npc.trueProfile.deception >= 65) {
        state.pendingQueue.push({
          id: `echo-betray-${state.day}-${npc.id}`,
          dueDay: state.day + randInt(state, 5, 11),
          omenText: `与${npc.name}传音时，总觉对方笑意淡了几分。`,
          kind: "ally_betrayal",
          payload: { npcId: npc.id },
        });
      }
    } else {
      p.spiritStones += Math.round(lootStones * 0.6);
      narrative = `${duel.npcName}宁折不弯，趁隙掷出烟符遁走，仅落下些许灵石。`;
      hints.push({ tone: "ink", label: `招揽失败，拾得 ${Math.round(lootStones * 0.6)} 灵石` });
    }
  }

  state.activeDuel = null;
  state.lastResolution = {
    title: `胜：${duel.npcName}`,
    narrative,
    hints,
    day: state.day,
  };
  cb.addChronicle(state, {
    scope: "self",
    tone: "jade",
    title: `斗法胜${duel.npcName}`,
    text: narrative,
    regionId: p.locationId,
    npcIds: [duel.npcId],
  });
  return state;
}
