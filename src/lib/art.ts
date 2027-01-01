import { ActiveDuel, ActiveEvent, EndingInfo, RegionId, WorldState } from "../sim/types";

export type ArtAsset =
  | "ruined-shrine.jpg"
  | "protagonist.jpg"
  | "disguised-evil.jpg"
  | "herb-cultivator.jpg"
  | "cave-dwelling.jpg"
  | "herb-battle.jpg"
  | "qi-tribulation.jpg";

export function getEventArt(state: WorldState, evt: ActiveEvent): ArtAsset {
  if (evt.isOpening || evt.sceneArt === "ruined-shrine") return "ruined-shrine.jpg";
  const tpl = evt.templateId;

  if (tpl === "herb_contention" || tpl === "echo_ambush") return "herb-battle.jpg";
  if (tpl === "cave_whisper" || tpl === "echo_merchant_tip") return "cave-dwelling.jpg";
  if (tpl === "tribulation_omen" || tpl === "secret_auction" || tpl === "bounty_board") {
    return "qi-tribulation.jpg";
  }
  if (tpl === "echo_jade_tracker" || tpl === "echo_ally_betrayal") {
    return "disguised-evil.jpg";
  }
  if (tpl === "injured_stranger" || tpl === "echo_lin_repay" || tpl === "echo_wounded_repay") {
    return "herb-cultivator.jpg";
  }
  if (tpl === "npc_encounter") {
    const npcId = String(evt.payload?.npcId || evt.npcIds[0] || "");
    const npc = npcId ? state.npcs[npcId] : undefined;
    // Anti-spoiler rule: only show shadowy lantern art if player already suspects or confirmed hostile!
    if (npc && (npc.observedMask.suspicion >= 35 || npc.observedMask.confirmedHostile)) {
      return "disguised-evil.jpg";
    }
    return "herb-cultivator.jpg";
  }
  if (tpl === "serene_insight") return "protagonist.jpg";
  return getRegionArt(evt.regionId);
}

export function getDuelArt(state: WorldState, duel: ActiveDuel): ArtAsset {
  const npc = state.npcs[duel.npcId];
  if (
    npc &&
    (duel.disguiseCracked ||
      npc.observedMask.suspicion >= 45 ||
      (npc.observedMask.confirmedHostile && npc.trueProfile.disguise !== "none"))
  ) {
    return "disguised-evil.jpg";
  }
  return "herb-battle.jpg";
}

export function getRegionArt(regionId: RegionId): ArtAsset {
  switch (regionId) {
    case "broken_temple":
      return "ruined-shrine.jpg";
    case "mist_valley":
      return "herb-cultivator.jpg";
    case "red_cliff":
      return "cave-dwelling.jpg";
    case "bamboo_market":
      return "protagonist.jpg";
    case "cold_river":
      return "qi-tribulation.jpg";
  }
}

export function getEndingArt(ending: EndingInfo): ArtAsset {
  if (ending.id === "ascend_foundation") return "qi-tribulation.jpg";
  if (ending.id === "recluse_peace") return "protagonist.jpg";
  return "ruined-shrine.jpg";
}
