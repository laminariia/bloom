import assert from "node:assert/strict";
import {
  accelerateFarmPlot, buyFarmLuck, buyFarmOffer, buyFarmPlot, coins, createFarm, earnFarmDrops, farmChances,
  farmDay, farmMarket, farmStage, FARM_CROPS, FARM_PACK_COST, harvestFarmPlot, plantFarmSeed,
  restoreFarm, rollFarmSeed,
} from "../src/services/farm.ts";

const now = new Date(2026, 11, 16, 23, 59).valueOf();
const tomorrow = new Date(2026, 11, 17, 0, 1).valueOf();
const start = createFarm(now);
assert.deepEqual([1, 12, 43, 110].map(coins), ["1 монета", "12 монет", "43 монеты", "110 монет"]);
assert.equal(start.unlocked, 3);
assert.equal(farmStage(start.plots[0]!, now), 2);
assert.equal(start.plots[2], null);
const demo = createFarm(now, true);
assert.equal(demo.plots[2]!.kind, "orbit");
assert.equal(demo.plots[3]!.kind, "frost");
assert.equal(farmStage(demo.plots[1]!, now), 2);
assert.equal(farmStage(demo.plots[3]!, now), 2);
assert.equal(farmStage(demo.plots[4]!, now), 1);
assert.equal(demo.plots[5], null);
assert.equal(FARM_CROPS.frost.growMs, 7_200_000);
assert.equal(FARM_CROPS.frost.value, 110);

const planted = plantFarmSeed(start, 2, "strawberry", now)!;
assert.equal(planted.seeds.strawberry, 0);
assert.equal(farmStage(planted.plots[2]!, now), 0);
assert.equal(farmStage(planted.plots[2]!, now + 10_000), 1);
assert.equal(harvestFarmPlot(planted, 2, now), null);
assert.equal(plantFarmSeed(start, 3, "strawberry", now), null);
const harvested = harvestFarmPlot(planted, 2, now + FARM_CROPS.strawberry.growMs)!;
assert.equal(harvested.coins, start.coins + FARM_CROPS.strawberry.value);
assert.equal(harvested.plots[2], null);
assert.equal(harvestFarmPlot(harvested, 2, tomorrow), null);

for (let level = 0; level < 4; level++) {
  const chances = farmChances(level);
  assert.ok(Math.abs(Object.values(chances).reduce((sum, p) => sum + p, 0) - 100) < 1e-8);
  assert.equal(chances.orbit, [0.5, 0.75, 1, 1.5][level]);
  assert.equal(chances.frost, [4, 6, 8, 12][level]);
  assert.equal(chances.strawberry, [40, 35, 30, 20][level]);
  assert.equal(chances.starfruit, chances.strawberry);
}
assert.equal(rollFarmSeed(start, () => 0)!.kind, "strawberry");
const rare = rollFarmSeed(start, () => 0.9999)!;
assert.equal(rare.kind, "orbit");
assert.equal(rare.farm.seeds.orbit, 1);
assert.equal(rollFarmSeed(rare.farm), null);

const paid = earnFarmDrops(start, now);
assert.equal(paid.drops, start.drops + FARM_PACK_COST);
assert.equal(earnFarmDrops(paid, now), paid);
assert.equal(earnFarmDrops(paid, tomorrow).drops, paid.drops + FARM_PACK_COST);
assert.equal(earnFarmDrops(earnFarmDrops(paid, tomorrow), now).reward.day, farmDay(tomorrow));
assert.deepEqual(farmMarket(now), farmMarket(now - 60_000));
assert.notDeepEqual(farmMarket(now), farmMarket(tomorrow));
let roseDays = 0;
for (let day = 1; day <= 21; day++) {
  const offers = farmMarket(new Date(2026, 11, day, 12).valueOf());
  assert.equal(new Set(offers.flatMap((offer) => offer.kind ?? [])).size, 2);
  if (offers.some((offer) => offer.kind === "frost")) roseDays++;
}
assert.equal(roseDays, 3);
const wallet = { ...planted, coins: 150 };
const bought = buyFarmOffer(wallet, "boost", now)!;
assert.equal(bought.boosts, 1);
assert.equal(buyFarmOffer(bought, "boost", now), null);
assert.ok(buyFarmOffer(bought, "boost", tomorrow));
assert.equal(farmStage(accelerateFarmPlot(bought, 2, now)!.plots[2]!, now), 2);
assert.equal(accelerateFarmPlot(planted, 2, now), null);
assert.equal(buyFarmPlot(wallet, 4), null);
assert.equal(buyFarmPlot(wallet, 3)!.unlocked, 4);
assert.equal(buyFarmLuck(wallet)!.luck, 1);
assert.equal(buyFarmLuck(start), null);

const old = Array.from({ length: 8 }, (_, i) => ({
  unlocked: i < 3 || i === 7,
  plant: i < 2 ? { kind: ["chamomile", "tulip"][i], stage: i + 1 }
    : i === 7 ? { kind: "sunflower", stage: 2 } : null,
}));
const migrated = restoreFarm(undefined, old, 37, now);
assert.equal(migrated.drops, 37);
assert.equal(migrated.unlocked, 4);
assert.equal(migrated.plots[3]!.kind, "sunflower");
assert.equal(migrated.plots[0]!.kind, "strawberry");
assert.equal(farmStage(migrated.plots[0]!, now), 1);
assert.equal(migrated.plots[1]!.kind, "frost");
assert.equal(farmStage(migrated.plots[1]!, now), 2);

const prior = restoreFarm({
  ...bought,
  seeds: { daisy: 0, tulip: 5, carrot: 4 },
  plots: [
    { kind: "daisy", plantedAt: now - 1000, readyAt: now + 19_000 },
    { kind: "tulip", plantedAt: now - 60_000, readyAt: now + 60_000 },
    { kind: "carrot", plantedAt: now - 14_000, readyAt: now + 31_000 },
  ],
}, null, null, now);
assert.equal(prior.seeds.strawberry, 0);
assert.equal(prior.seeds.starfruit, 4);
assert.equal(Object.hasOwn(prior.seeds, "carrot"), false);
assert.equal(prior.seeds.frost, 5);
assert.deepEqual(prior.plots[0], { kind: "strawberry", plantedAt: now - 1000, readyAt: now + 19_000 });
assert.deepEqual(prior.plots[1], { kind: "frost", plantedAt: now - 60_000, readyAt: now + 60_000 });
assert.deepEqual(prior.plots[2], { kind: "starfruit", plantedAt: now - 14_000, readyAt: now + 31_000 });
assert.deepEqual(restoreFarm(prior, old, 0, tomorrow), prior);
assert.deepEqual(restoreFarm(JSON.parse(JSON.stringify(bought)), undefined, null, tomorrow), bought);
const corrupt = restoreFarm({ coins: -1, luck: 99, plots: [{ kind: "__proto__" }], unlocked: 77 }, null, null, now);
assert.equal(corrupt.coins, start.coins);
assert.equal(corrupt.luck, 3);
assert.equal(corrupt.unlocked, 8);
assert.ok(corrupt.plots.every((p) => p === null));
console.log("farm: growth, reward cap, random seed, buying, save restoration");
