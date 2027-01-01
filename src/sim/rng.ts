import { WorldState } from "./types";

/** 确定性 Mulberry32 PRNG */
export function nextRand(state: WorldState): number {
  let t = (state.rngState += 0x6d2b79f5);
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  state.rngState = t >>> 0;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

export function randInt(state: WorldState, min: number, max: number): number {
  return Math.floor(nextRand(state) * (max - min + 1)) + min;
}

export function pick<T>(state: WorldState, list: readonly T[]): T {
  return list[Math.floor(nextRand(state) * list.length)];
}

export function weightedPick<T>(
  state: WorldState,
  items: { value: T; weight: number }[]
): T | null {
  const valid = items.filter((i) => i.weight > 0);
  if (valid.length === 0) return null;
  const total = valid.reduce((sum, i) => sum + i.weight, 0);
  let r = nextRand(state) * total;
  for (const item of valid) {
    r -= item.weight;
    if (r <= 0) return item.value;
  }
  return valid[valid.length - 1].value;
}

export function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

export function uid(state: WorldState, prefix: string): string {
  const n = Math.floor(nextRand(state) * 0xffffff)
    .toString(16)
    .padStart(6, "0");
  return `${prefix}-${state.day}-${n}`;
}
