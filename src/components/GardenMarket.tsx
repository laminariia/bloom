"use client";
import { Check, Clock3, LockKeyhole } from "lucide-react";
import { PlantPreview } from "./FarmScene";
import { GardenGlyph } from "./GardenGlyph";
import { buyFarmMarketSlot, buyFarmOffer, coins, FARM_CROPS, FARM_MARKET_SLOT_PRICES, farmDay, farmMarketSlots, type FarmState } from "@/services/farm";
import styles from "./GardenMarket.module.css";

type Change = (farm: FarmState) => FarmState | null;

export function GardenMarket({ farm, now, readTime, apply }: {
  farm: FarmState;
  now: number;
  readTime: () => number;
  apply: (change: Change, message?: string, failure?: string) => void;
}) {
  const day=farmDay(now);
  const offers=farmMarketSlots(now);
  return <section className={styles.market}>
    <header className={styles.lettering}>
      <div><h2 id="farm-panel-title">Рынок</h2>
        <p><Clock3 size={15} aria-hidden/>В полночь новый ассортимент</p>
      </div>
      <span className={styles.wallet} aria-label={"Баланс: "+coins(farm.coins)}>
        <GardenGlyph name="coins"/>{coins(farm.coins)}
      </span>
    </header>
    <div className={styles.awning} aria-hidden="true"/>
    <ol className={styles.crates} aria-label="Товарные ящики">
      {offers.map((item, slot) => {
        const locked=slot>=farm.marketSlots;
        const sold=farm.purchased.day===day && farm.purchased.ids.includes(item.id);
        const unlockPrice=FARM_MARKET_SLOT_PRICES[slot];
        const title=locked ? "Ящик "+(slot+1) : item.kind ? FARM_CROPS[item.kind].name : item.name;
        return <li className={styles.crate} data-market-slot={slot+1} data-state={locked?"locked":sold?"sold":"open"} key={item.id}>
          <div className={styles.top}><span>{String(slot+1).padStart(2,"0")}</span><span>{locked ? "Закрыт" : item.kind ? "Семя ×1" : "×1"}</span></div>
          <div className={styles.display}>
            {locked ? <span className={styles.padlock}><LockKeyhole aria-hidden/></span> : <PlantPreview kind={item.kind ?? "boost"} icon />}
            {sold && <span className={styles.soldStamp} aria-hidden="true"><Check size={15}/>Продано</span>}
          </div>
          <h3>{title}</h3>
          {locked ? <>
            <p>{slot===farm.marketSlots ? "Открывается навсегда" : "Открывайте по порядку"}</p>
            <button key="unlock" type="button" className={styles.tag} disabled={slot!==farm.marketSlots || farm.coins<unlockPrice}
              aria-label={"Открыть ящик "+(slot+1)+" за "+coins(unlockPrice)}
              onClick={()=>apply(f=>buyFarmMarketSlot(f,slot),"Ящик "+(slot+1)+" открыт.","Этот ящик пока нельзя открыть.")}>
              <GardenGlyph name="coins"/><span>Открыть за {coins(unlockPrice)}</span>
            </button>
          </> : <>
            <p>{item.kind ? "Урожай за "+coins(FARM_CROPS[item.kind].value) : "Мгновенный рост на грядке"}</p>
            <button key="buy" type="button" className={styles.tag} disabled={sold || farm.coins<item.price}
              aria-label={sold ? item.name+(item.kind ? " куплено" : " куплен") : "Купить "+item.name+" за "+coins(item.price)}
              onClick={()=>apply(f=>buyFarmOffer(f,item.id,readTime(),day),"Покупка добавлена в сад.","Цена или наличие изменились. Проверьте прилавок.")}>
              {sold ? <><Check size={16} aria-hidden/> Продано</> : <><GardenGlyph name="coins"/><span>{coins(item.price)}</span></>}
            </button>
          </>}
        </li>;
      })}
    </ol>
    <p className={styles.hint}>Ящики открываются за игровые монеты. Открытие ящика не покупает товар.</p>
  </section>;
}
