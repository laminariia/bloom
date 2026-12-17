export const FARM_CROPS = {
  strawberry: { name: "Клубника", rarity: "Обычное", weight: 40, growMs: 20_000, value: 12 },
  starfruit: { name: "Звёздный плод", rarity: "Обычное", weight: 40, growMs: 45_000, value: 16 },
  sunflower: { name: "Подсолнух", rarity: "Необычное", weight: 12, growMs: 600_000, value: 43 },
  lantern: { name: "Гриб-фонарь", rarity: "Редкое", weight: 3.5, growMs: 3_600_000, value: 90 },
  frost: { name: "Ледяная роза", rarity: "Редкое", weight: 4, growMs: 7_200_000, value: 110 },
  orbit: { name: "Садовая туманность", rarity: "Мифическое", weight: 0.5, growMs: 21_600_000, value: 240 },
} as const;

export type FarmCropId = keyof typeof FARM_CROPS;
export const FARM_CROP_IDS = ["strawberry", "starfruit", "sunflower", "lantern", "frost", "orbit"] as const;
export const FARM_PLOT_PRICES = [0, 0, 0, 35, 80, 160, 300, 550] as const;
export const FARM_LUCK_PRICES = [45, 115, 260] as const;
export const FARM_PACK_COST = 10;
export const FARM_MARKET_SLOT_PRICES = [0, 0, 0, 65, 140, 280] as const;
const MARKET_SLOT_IDS = ["starter", "choice", "boost", "extra1", "extra2", "extra3"] as const;
const FREE_MARKET_SLOTS = 3;

const plural = new Intl.PluralRules("ru");
export function coins(n: number) {
  const form = plural.select(n);
  return n.toLocaleString("ru-RU") + (form === "one" ? " монета" : form === "few" ? " монеты" : " монет");
}

export interface FarmPlant {
  kind: FarmCropId;
  plantedAt: number;
  readyAt: number;
}

export interface FarmState {
  drops: number;
  coins: number;
  luck: number;
  seeds: Record<FarmCropId, number>;
  discovered: FarmCropId[];
  plots: (FarmPlant | null)[];
  unlocked: number;
  boosts: number;
  marketSlots: number;
  purchased: { day: string; ids: string[] };
  reward: { day: string; earned: number };
}

type OldPlot = { unlocked?: unknown; plant?: { kind?: unknown; stage?: unknown } | null };
const isCrop = (kind: unknown): kind is FarmCropId =>
  typeof kind === "string" && Object.hasOwn(FARM_CROPS, kind);
function restoreCrop(kind: unknown): FarmCropId | null {
  if (isCrop(kind)) return kind;
  if (kind === "chamomile" || kind === "daisy") return "strawberry";
  if (kind === "carrot") return "starfruit";
  if (kind === "tulip") return "frost";
  if (kind === "cornflower") return "lantern";
  return null;
}
const count = (v: unknown, fallback = 0, max = Number.MAX_SAFE_INTEGER) =>
  typeof v === "number" && Number.isSafeInteger(v) && v >= 0 ? Math.min(v, max) : fallback;
const dayStamp = (value: unknown) => typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : "";

export function farmDay(now: number) {
  const d = new Date(now);
  return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((part) => String(part).padStart(2, "0")).join("-");
}

function makePlant(kind: FarmCropId, now: number, progress = 0): FarmPlant {
  const duration = FARM_CROPS[kind].growMs;
  const plantedAt = now - Math.round(duration * progress);
  return { kind, plantedAt, readyAt: plantedAt + duration };
}

function farmDiscoveries(seeds: FarmState["seeds"], plots: FarmState["plots"], recorded?: unknown): FarmCropId[] {
  const known = new Set(Array.isArray(recorded) ? recorded.filter(isCrop) : []);
  return FARM_CROP_IDS.filter((kind) => known.has(kind) || seeds[kind] > 0 || plots.some((plant) => plant?.kind === kind));
}

export function createFarm(now = Date.now(), demo = false): FarmState {
  const seeds = { strawberry: 1, starfruit: 0, sunflower: 0, lantern: 0, frost: demo ? 1 : 0, orbit: 0 };
  const plots = demo
    ? [makePlant("lantern", now, 1), makePlant("sunflower", now, 1), makePlant("orbit", now, 1),
      makePlant("frost", now, 1), makePlant("starfruit", now, .5), null, null, null]
    : [makePlant("strawberry", now, 1), makePlant("starfruit", now, 1), null, null, null, null, null, null];
  return {
    drops: demo ? 30 : 10,
    coins: demo ? 115 : 15,
    luck: demo ? 1 : 0,
    seeds,
    plots,
    discovered: farmDiscoveries(seeds, plots),
    unlocked: demo ? 6 : 3,
    boosts: demo ? 1 : 0,
    marketSlots: FREE_MARKET_SLOTS,
    purchased: { day: "", ids: [] },
    reward: { day: "", earned: 0 },
  };
}

export function restoreFarm(raw: unknown, oldPlots: unknown, oldDrops: unknown, now: number): FarmState {
  const base = createFarm(now);
  if (!raw || typeof raw !== "object") {
    if (!Array.isArray(oldPlots) || oldPlots.length !== FARM_PLOT_PRICES.length) return base;
    const open = (oldPlots as OldPlot[]).filter((plot) => plot?.unlocked === true);
    if (!open.length) return base;
    const plots = Array.from({ length: FARM_PLOT_PRICES.length }, (_, index) => {
      const plant = open[index]?.plant;
      const kind = restoreCrop(plant?.kind);
      return kind ? makePlant(kind, now, count(plant?.stage, 0, 2) / 2) : null;
    });
    return {
      ...base,
      drops: Math.max(base.drops, count(oldDrops)),
      unlocked: Math.max(base.unlocked, open.length),
      plots,
      discovered: farmDiscoveries(base.seeds, plots),
    };
  }
  const farm = raw as Partial<Omit<FarmState, "seeds">> & { seeds?: Partial<Record<FarmCropId | "daisy" | "tulip" | "carrot", number>> };
  const marketSlots = Math.max(FREE_MARKET_SLOTS, count(farm.marketSlots, FREE_MARKET_SLOTS, FARM_MARKET_SLOT_PRICES.length));
  const unlocked = Math.max(3, count(farm.unlocked, base.unlocked, FARM_PLOT_PRICES.length));
  const savedPlots = Array.isArray(farm.plots) ? farm.plots : base.plots;
  const seeds = {
    strawberry: count(farm.seeds?.strawberry, count(farm.seeds?.daisy, base.seeds.strawberry)),
    starfruit: count(farm.seeds?.starfruit, count(farm.seeds?.carrot)),
    sunflower: count(farm.seeds?.sunflower),
    lantern: count(farm.seeds?.lantern),
    frost: count(farm.seeds?.frost, count(farm.seeds?.tulip)),
    orbit: count(farm.seeds?.orbit),
  };
  const plots = Array.from({ length: FARM_PLOT_PRICES.length }, (_, index) => {
    const plant = savedPlots[index];
    const kind = restoreCrop(plant?.kind);
    if (index >= unlocked || !plant || !kind) return null;
    const plantedAt = count(plant.plantedAt, -1);
    const readyAt = count(plant.readyAt, -1);
    return plantedAt >= 0 && readyAt >= plantedAt ? { kind, plantedAt, readyAt } : null;
  });
  return {
    drops: count(farm.drops, base.drops),
    coins: count(farm.coins, base.coins),
    luck: count(farm.luck, base.luck, FARM_LUCK_PRICES.length),
    unlocked,
    seeds,
    plots,
    discovered: farmDiscoveries(seeds, plots, farm.discovered),
    boosts: count(farm.boosts),
    marketSlots,
    purchased: {
      day: dayStamp(farm.purchased?.day),
      ids: Array.isArray(farm.purchased?.ids) ? [...new Set(farm.purchased.ids.filter(id =>
        MARKET_SLOT_IDS.slice(0, marketSlots).some(slot => slot === id)))] : [],
    },
    reward: { day: dayStamp(farm.reward?.day), earned: count(farm.reward?.earned, 0, FARM_PACK_COST) },
  };
}

export function earnFarmDrops(farm: FarmState, now: number): FarmState {
  const day = farmDay(now);
  if (farm.reward.day >= day) return farm;
  return { ...farm, drops: farm.drops + FARM_PACK_COST, reward: { day, earned: FARM_PACK_COST } };
}

export function farmChances(luck: number): Record<FarmCropId, number> {
  const level = count(luck, 0, FARM_LUCK_PRICES.length);
  const bonus = [1, 1.5, 2, 3][level];
  const rareWeight = FARM_CROPS.sunflower.weight + FARM_CROPS.lantern.weight + FARM_CROPS.frost.weight + FARM_CROPS.orbit.weight;
  const ordinary = (100 - rareWeight * bonus) / (FARM_CROPS.strawberry.weight + FARM_CROPS.starfruit.weight);
  return {
    strawberry: FARM_CROPS.strawberry.weight * ordinary,
    starfruit: FARM_CROPS.starfruit.weight * ordinary,
    sunflower: FARM_CROPS.sunflower.weight * bonus,
    lantern: FARM_CROPS.lantern.weight * bonus,
    frost: FARM_CROPS.frost.weight * bonus,
    orbit: FARM_CROPS.orbit.weight * bonus,
  };
}

const rarityGroups = [
  { id: "common", rarity: "Обычное", label: "Обычные" },
  { id: "uncommon", rarity: "Необычное", label: "Необычные" },
  { id: "rare", rarity: "Редкое", label: "Редкие" },
  { id: "mythic", rarity: "Мифическое", label: "Мифические" },
] as const;

export function farmRarityGroups(luck: number) {
  const chances = farmChances(luck);
  return rarityGroups.map((group) => {
    const kinds = FARM_CROP_IDS.filter((kind) => FARM_CROPS[kind].rarity === group.rarity);
    return { ...group, kinds, chance: kinds.reduce((total, kind) => total + chances[kind], 0) };
  });
}

export function grantFarmSeed(farm: FarmState, kind: FarmCropId): FarmState {
  const seeds = { ...farm.seeds, [kind]: farm.seeds[kind] + 1 };
  return { ...farm, seeds, discovered: farmDiscoveries(seeds, farm.plots, farm.discovered) };
}

export function rollFarmSeed(farm: FarmState, random = Math.random) {
  if (farm.drops < FARM_PACK_COST) return null;
  const chances = farmChances(farm.luck);
  let roll = random() * 100;
  const kind = FARM_CROP_IDS.find((id) => (roll -= chances[id]) < 0) ?? "orbit";
  return {
    kind,
    farm: grantFarmSeed({ ...farm, drops: farm.drops - FARM_PACK_COST }, kind),
  };
}

export function farmStage(plant: FarmPlant, now: number): 0 | 1 | 2 {
  if (now >= plant.readyAt) return 2;
  return now - plant.plantedAt < (plant.readyAt - plant.plantedAt) / 3 ? 0 : 1;
}

export function plantFarmSeed(farm: FarmState, index: number, kind: FarmCropId, now: number): FarmState | null {
  if (index < 0 || index >= farm.unlocked || farm.plots[index] !== null || !isCrop(kind) || farm.seeds[kind] < 1) return null;
  const plots = [...farm.plots];
  plots[index] = makePlant(kind, now);
  return { ...farm, plots, seeds: { ...farm.seeds, [kind]: farm.seeds[kind] - 1 } };
}

export function harvestFarmPlot(farm: FarmState, index: number, now: number): FarmState | null {
  const plant = farm.plots[index];
  if (!plant || farmStage(plant, now) !== 2) return null;
  const plots = [...farm.plots];
  plots[index] = null;
  return { ...farm, plots, coins: farm.coins + FARM_CROPS[plant.kind].value };
}

export function accelerateFarmPlot(farm: FarmState, index: number, now: number): FarmState | null {
  const plant = farm.plots[index];
  if (!plant || farm.boosts < 1 || farmStage(plant, now) === 2) return null;
  const plots = [...farm.plots];
  plots[index] = { ...plant, plantedAt: Math.min(plant.plantedAt, now), readyAt: now };
  return { ...farm, plots, boosts: farm.boosts - 1 };
}

export function buyFarmPlot(farm: FarmState, index: number): FarmState | null {
  const price = FARM_PLOT_PRICES[index];
  if (price === undefined || farm.unlocked !== index || farm.coins < price) return null;
  return { ...farm, coins: farm.coins - price, unlocked: index + 1 };
}

export function buyFarmLuck(farm: FarmState): FarmState | null {
  const price = FARM_LUCK_PRICES[farm.luck];
  if (price === undefined || farm.coins < price) return null;
  return { ...farm, coins: farm.coins - price, luck: farm.luck + 1 };
}

interface FarmOffer { id: (typeof MARKET_SLOT_IDS)[number]; name: string; price: number; kind?: FarmCropId }
const starter = ["strawberry", "starfruit"] as const;
const choice = ["sunflower", "frost", "lantern", "sunflower", "lantern", "sunflower", "lantern"] as const;

const civilDayIndex = (now: number) => Math.floor(Date.parse(farmDay(now) + "T00:00:00Z") / 86_400_000);
export function farmMarket(now: number): FarmOffer[] {
  const day = civilDayIndex(now);
  const first = starter[((day % starter.length) + starter.length) % starter.length];
  const second = choice[((day % choice.length) + choice.length) % choice.length];
  return [
    { id: "starter", name: `Семя · ${FARM_CROPS[first].name}`, price: Math.ceil(FARM_CROPS[first].value * .6), kind: first },
    { id: "choice", name: `Семя · ${FARM_CROPS[second].name}`, price: Math.ceil(FARM_CROPS[second].value * .55), kind: second },
    { id: "boost", name: "Ускоритель роста", price: 11 + (day % 5 + 5) % 5 },
  ];
}

/** The original assortment stays in the first three positions. Shuffle the
 * remaining non-mythic crops by civil day without duplicating one offer. */
export function farmMarketSlots(now: number): FarmOffer[] {
  const daily = farmMarket(now);
  const remaining = FARM_CROP_IDS.filter(kind => kind !== "orbit" && !daily.some(offer => offer.kind === kind));
  const offset = (civilDayIndex(now) % remaining.length + remaining.length) % remaining.length;
  return [...daily, ...remaining.map((_, i) => {
    const kind = remaining[(offset+i) % remaining.length];
    return {
      id: MARKET_SLOT_IDS[FREE_MARKET_SLOTS+i], name: "Семя · " + FARM_CROPS[kind].name,
      price: Math.ceil(FARM_CROPS[kind].value * .65), kind,
    };
  })];
}

export function buyFarmMarketSlot(farm: FarmState, slot: number): FarmState | null {
  const price = FARM_MARKET_SLOT_PRICES[slot];
  if (slot < FREE_MARKET_SLOTS || slot !== farm.marketSlots || price === undefined || farm.coins < price) return null;
  return { ...farm, marketSlots: slot + 1, coins: farm.coins - price };
}

export function buyFarmOffer(farm: FarmState, id: string, now: number, expectedDay = farmDay(now)): FarmState | null {
  const day = farmDay(now);
  if (expectedDay !== day) return null;
  const offer = farmMarketSlots(now).slice(0,farm.marketSlots).find(entry => entry.id === id);
  const ids = farm.purchased.day === day ? farm.purchased.ids : [];
  if (!offer || farm.coins < offer.price || ids.includes(id)) return null;
  const { kind } = offer;
  return {
    ...(kind ? grantFarmSeed(farm,kind) : farm),
    coins: farm.coins - offer.price, purchased: { day, ids: [...ids, id] },
    boosts: farm.boosts + (kind ? 0 : 1),
  };
}
