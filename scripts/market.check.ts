import assert from "node:assert/strict";
import {
  buyFarmMarketSlot, buyFarmOffer, createFarm, FARM_MARKET_SLOT_PRICES,
  farmDay, farmMarket, farmMarketSlots, restoreFarm,
} from "../src/services/farm.ts";

const day = new Date(2026, 11, 17, 12).valueOf();
const tomorrow = new Date(2026, 11, 18, 0, 1).valueOf();
const base = createFarm(day);
const wallet = { ...base, coins: 1000 };
const all = farmMarketSlots(day);
assert.equal(all.length, 6);
assert.deepEqual(all.slice(0, 3), farmMarket(day), "preserve all three original items");
assert.equal(new Set(all.map(o => o.id)).size, 6);
assert.equal(base.marketSlots, 3);
assert.equal(buyFarmOffer(wallet, all[3].id, day), null, "cannot buy from a closed slot");
assert.equal(buyFarmMarketSlot(wallet, 4), null, "unlock slots sequentially");
assert.equal(buyFarmMarketSlot(wallet, 2), null, "starter slots are free");
assert.equal(buyFarmMarketSlot(base, 3), null, "no coins means no expansion");
assert.equal(buyFarmMarketSlot(wallet, NaN), null);
assert.equal(buyFarmMarketSlot(wallet, Infinity), null);

let expanded = wallet;
for (let slot = 3; slot < 6; slot++) {
  const after = buyFarmMarketSlot(expanded, slot)!;
  assert.equal(after.marketSlots, slot + 1);
  assert.equal(after.coins, expanded.coins - FARM_MARKET_SLOT_PRICES[slot]);
  assert.deepEqual(after.seeds, expanded.seeds, "opening a box doesn't buy its contents");
  assert.equal(buyFarmMarketSlot(after, slot), null, "expansion cannot charge twice");
  expanded = after;
}
assert.equal(buyFarmMarketSlot(expanded, 6), null);
const rare = all[3];
const bought = buyFarmOffer(expanded, rare.id, day)!;
assert.equal(bought.coins, expanded.coins - rare.price);
assert.equal(bought.seeds[rare.kind!], expanded.seeds[rare.kind!] + 1);
assert.equal(buyFarmOffer(bought, rare.id, day), null, "sold item cannot be bought again");
assert.ok(buyFarmOffer(bought, rare.id, tomorrow), "next day refreshes sold items");
assert.equal(buyFarmOffer(bought, rare.id, tomorrow, farmDay(day)), null, "stale price is not charged");
assert.equal(buyFarmOffer(bought, rare.id, tomorrow, farmDay(tomorrow))?.marketSlots, 6);
assert.deepEqual(restoreFarm(JSON.parse(JSON.stringify(bought)), null, null, tomorrow), bought);
const prior = restoreFarm({ ...wallet, marketSlots: undefined, purchased: { day: farmDay(day), ids: ["boost","starter","bad","boost","extra1"] } }, null, null, day);
assert.equal(prior.marketSlots, 3);
assert.deepEqual(prior.purchased.ids, ["boost","starter"]);
assert.equal(buyFarmOffer(prior, "boost", day), null, "a legacy sold item stays sold");
assert.deepEqual(prior.plots, wallet.plots);
assert.deepEqual(prior.seeds, wallet.seeds);
assert.equal(prior.coins, wallet.coins);
assert.equal(restoreFarm({ ...wallet, marketSlots: 12 }, null, null, day).marketSlots, 6);

for (let i = 0; i < 84; i++) {
  const today = new Date(2026, 10, 1 + i, 12).valueOf();
  const offers = farmMarketSlots(today);
  const seeds = offers.flatMap(o => o.kind ? [o.kind] : []);
  assert.equal(seeds.length, 5, "five seeds plus one accelerator");
  assert.equal(new Set(seeds).size, seeds.length, "no duplicates in one market");
  assert.ok(!seeds.includes("orbit"), "mythic reward remains exclusive to packs");
  assert.deepEqual(offers, farmMarketSlots(today - 1000));
  assert.ok(offers.every(o => Number.isSafeInteger(o.price) && o.price > 0));
}
console.log("market: six slots, unlocks, deterministic unique offers, purchase caps, rollover, old saves");
