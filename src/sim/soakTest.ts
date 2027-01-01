import { createInitialWorld } from "./worldGen";
import { applyChoice, performAction } from "./engine";

function runSoak(seed: number, days: number) {
  let state = createInitialWorld(seed);
  // Step through opening deterministically
  let guard = 0;
  while (state.activeEvent?.isOpening && guard++ < 10) {
    state = applyChoice(state, state.activeEvent.choices[0].id);
  }

  let eventsHandled = 0;
  while (state.day < days && state.player.alive && !state.player.ending) {
    if (state.activeEvent) {
      const choice = state.activeEvent.choices[eventsHandled % state.activeEvent.choices.length];
      state = applyChoice(state, choice.id);
      eventsHandled += 1;
    } else {
      state = performAction(state, { type: "simulate", days: 3 });
    }
  }

  const aliveNpcs = Object.values(state.npcs).filter((n) => n.alive).length;
  const deadNpcs = Object.values(state.npcs).filter((n) => !n.alive);
  const totalResources = Object.values(state.regions).reduce((s, r) => s + r.resources.length, 0);

  return {
    seed,
    finalDay: state.day,
    playerAlive: state.player.alive,
    realmIdx: state.player.realmIdx,
    eventsHandled,
    aliveNpcs,
    deadCount: deadNpcs.length,
    totalResources,
    chronicleCount: state.chronicle.length,
    pendingEchoes: state.pendingQueue.length,
    ending: state.player.ending?.title || "ongoing",
  };
}

for (const seed of [102488, 773192, 459012]) {
  console.log(JSON.stringify(runSoak(seed, 50)));
}
