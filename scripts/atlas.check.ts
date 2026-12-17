import assert from "node:assert/strict";
import {
  FARM_CROPS, buyFarmOffer, createFarm, farmMarketSlots, farmRarityGroups, grantFarmSeed, harvestFarmPlot, plantFarmSeed, restoreFarm, rollFarmSeed,
} from "../src/services/farm.ts";

const now = new Date(2026, 11, 17, 12).valueOf();
const initial = createFarm(now);
assert.deepEqual(initial.discovered, ["strawberry", "starfruit"]);

const roll = rollFarmSeed(initial, () => 0.9999)!;
assert.equal(roll.kind, "orbit");
assert.equal(initial.discovered.includes("orbit"), false);
assert.equal(roll.farm.discovered.includes("orbit"), true);
const planted = plantFarmSeed(roll.farm, 2, "orbit", now)!;
assert.equal(planted.seeds.orbit, 0);
const harvested = harvestFarmPlot(planted, 2, now + FARM_CROPS.orbit.growMs)!;
assert.equal(harvested.plots[2], null);
assert.equal(restoreFarm(JSON.parse(JSON.stringify(harvested)), null, null, now).discovered.includes("orbit"), true);
assert.deepEqual(grantFarmSeed(roll.farm, "orbit").discovered, roll.farm.discovered);

const restored = restoreFarm({
  ...initial, discovered: undefined, unlocked: 3,
  seeds: { strawberry: 0, frost: 2 },
  plots: [{ kind: "lantern", plantedAt: now, readyAt: now + 60_000 }],
}, undefined, null, now);
assert.deepEqual(restored.discovered, ["lantern", "frost"]);
const corrupted = restoreFarm({ ...restored, discovered: ["orbit", "orbit", "bad-id", null] }, null, null, now);
assert.deepEqual(corrupted.discovered, ["lantern", "frost", "orbit"]);
assert.deepEqual(farmRarityGroups(0).map(group => group.chance), [80, 12, 7.5, 0.5]);
assert.deepEqual(farmRarityGroups(3).map(group => group.chance), [40, 36, 22.5, 1.5]);
for (let level = 0; level <= 3; level++) {
  assert.equal(farmRarityGroups(level).reduce((sum, group) => sum + group.chance, 0), 100);
}
const offer = farmMarketSlots(now).slice(0, initial.marketSlots).find((item) => item.kind && !initial.discovered.includes(item.kind))!;
assert.ok(offer?.kind);
assert.equal(initial.discovered.includes(offer.kind), false);
const bought = buyFarmOffer({ ...initial, coins: 1_000 }, offer.id, now)!;
assert.equal(bought.discovered.includes(offer.kind), true);
assert.equal(bought.seeds[offer.kind], 1);

const demo = createFarm(now, true);
assert.equal(demo.discovered.length, 6);
assert.deepEqual(createFarm(now).discovered, ["strawberry", "starfruit"]);
console.log("atlas: rarity chances, purchase, no guessed discoveries, harvest and reload");
