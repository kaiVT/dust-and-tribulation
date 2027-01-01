import { createInitialWorld } from "./worldGen";
import {
  applyChoice,
  performAction,
  performDuelAftermath,
  performDuelMove,
  performRefinePill,
} from "./engine";

function runSoak(seed: number, days: number) {
  let state = createInitialWorld(seed);
  let guard = 0;
  while (state.activeEvent?.isOpening && guard++ < 10) {
    state = applyChoice(state, state.activeEvent.choices[0].id);
  }

  // Test starter alchemy once
  state = performRefinePill(state, "condense_qi");

  let eventsHandled = 0;
  let duelsCompleted = 0;
  let loops = 0;
  while (state.day < days && state.player.alive && !state.player.ending && loops++ < 300) {
    if (state.activeDuel) {
      if (state.activeDuel.phase === "fighting") {
        const mv = state.activeDuel.round % 2 === 1 ? "guard" : "strike";
        state = performDuelMove(state, mv);
      } else {
        const act = duelsCompleted % 3 === 0 ? "recruit" : duelsCompleted % 3 === 1 ? "spare" : "loot";
        state = performDuelAftermath(state, act);
        duelsCompleted += 1;
      }
    } else if (state.activeEvent) {
      const choice = state.activeEvent.choices[eventsHandled % state.activeEvent.choices.length];
      state = applyChoice(state, choice.id);
      eventsHandled += 1;
    } else {
      state = performAction(state, { type: "simulate", days: 3 });
    }
  }

  const aliveNpcs = Object.values(state.npcs).filter((n) => n.alive).length;
  const deadNpcs = Object.values(state.npcs).filter((n) => !n.alive);
  const betrayals = state.chronicle.filter((c) => c.title.includes("背盟")).length;

  return {
    seed,
    finalDay: state.day,
    playerAlive: state.player.alive,
    realmIdx: state.player.realmIdx,
    alchemySkill: state.player.alchemySkill,
    eventsHandled,
    duelsCompleted,
    allies: state.player.allies.length,
    aliveNpcs,
    deadCount: deadNpcs.length,
    betrayals,
    bountyActive: Boolean(state.activeBounty),
    ending: state.player.ending?.title || "ongoing",
  };
}

for (const seed of [102488, 773192, 459012, 881234]) {
  console.log(JSON.stringify(runSoak(seed, 50)));
}
