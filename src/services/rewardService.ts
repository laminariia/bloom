import type { ActionId, GardenState, PlantKind, PlantStage, Plot } from "@/types";
import { earnFarmDrops } from "./farm";

export const COST = { plant: 3, water: 2, plot: 10 } as const;
export const WATER_PER_STAGE = 2;

export const KINDS: { kind: PlantKind; name: string; cost: number }[] = [
  { kind: "chamomile", name: "Ромашка", cost: 0 },
  { kind: "tulip", name: "Тюльпан", cost: 0 },
  { kind: "cornflower", name: "Василёк", cost: 8 },
  { kind: "sunflower", name: "Подсолнух", cost: 12 },
];
export const kindName = (k: PlantKind) => KINDS.find((x) => x.kind === k)!.name;

export interface RewardEvent {
  action: ActionId | null;
  drops: number;
  change: string;
}

const growing = (p: Plot) => p.plant && p.plant.stage < 2;
export const growingPlot = (s: GardenState) =>
  s.plots.find((p) => p.id === s.highlightPlot && growing(p)) ?? s.plots.find(growing) ?? null;

function water(s: GardenState, plotId: number): { s: GardenState; bloomed: boolean } {
  let bloomed = false;
  const plots = s.plots.map((p) => {
    if (p.id !== plotId || !p.plant || p.plant.stage === 2) return p;
    let stage: PlantStage = p.plant.stage;
    let water = p.plant.water + 1;
    if (water >= WATER_PER_STAGE) {
      stage = (stage + 1) as PlantStage;
      water = 0;
      bloomed = stage === 2;
    }
    return { ...p, plant: { ...p.plant, stage, water } };
  });
  return { s: { ...s, plots, plantsGrown: s.plantsGrown + (bloomed ? 1 : 0), highlightPlot: plotId }, bloomed };
}

function plant(s: GardenState, plotId: number, kind: PlantKind): GardenState {
  return {
    ...s,
    highlightPlot: plotId,
    plots: s.plots.map((p) => (p.id === plotId ? { ...p, plant: { kind, stage: 0, water: 0 } } : p)),
  };
}

const CHANGE: Record<ActionId, string> = {
  drink: "Чашка у губ. Движение выполнено",
  water: "Движение с лейкой выполнено",
  apple: "Движение с корзиной выполнено",
  leaf: "Движение с листьями выполнено",
  belt: "Лямка рюкзака на месте",
};

export function completeTask(s: GardenState, action: ActionId): { state: GardenState; event: RewardEvent } {
  const farm = earnFarmDrops(s.farm, Date.now());
  return {
    state: { ...s, farm, tasksCompleted: s.tasksCompleted + 1 },
    event: { action, drops: farm.drops - s.farm.drops, change: CHANGE[action] },
  };
}

export function completeScenario(drops: number): RewardEvent {
  return { action: null, drops, change: drops ? "Капли можно обменять на семя в саду" : "Разминка завершена" };
}

/* Действия в саду за капли. Возвращают null, если капель не хватает. */

export function buyWater(s: GardenState, plotId: number): GardenState | null {
  const p = s.plots.find((x) => x.id === plotId);
  if (!p || !growing(p) || s.drops < COST.water) return null;
  return water({ ...s, drops: s.drops - COST.water }, plotId).s;
}

export function buyPlant(s: GardenState, plotId: number, kind: PlantKind): GardenState | null {
  const p = s.plots.find((x) => x.id === plotId);
  if (!p || !p.unlocked || p.plant || s.drops < COST.plant || !s.unlockedKinds.includes(kind)) return null;
  return plant({ ...s, drops: s.drops - COST.plant }, plotId, kind);
}

export function buyPlot(s: GardenState, plotId: number): GardenState | null {
  const p = s.plots.find((x) => x.id === plotId);
  if (!p || p.unlocked || s.drops < COST.plot) return null;
  return {
    ...s,
    drops: s.drops - COST.plot,
    highlightPlot: plotId,
    plots: s.plots.map((x) => (x.id === plotId ? { ...x, unlocked: true } : x)),
  };
}

export function buyKind(s: GardenState, kind: PlantKind): GardenState | null {
  const k = KINDS.find((x) => x.kind === kind)!;
  if (s.unlockedKinds.includes(kind) || s.drops < k.cost) return null;
  return { ...s, drops: s.drops - k.cost, unlockedKinds: [...s.unlockedKinds, kind] };
}
