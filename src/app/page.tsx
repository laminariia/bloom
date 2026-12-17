"use client";
import { Suspense, useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { CalendarDays, Coins, Droplet, Flower2, LockKeyhole, Play, Shovel, Sparkles, Store, Timer } from "lucide-react";
import { Navigation } from "@/components/Navigation";
import { FarmScene, PlantPreview } from "@/components/FarmScene";
import { SeedReveal } from "@/components/SeedReveal";
import { useGarden, useHydrated } from "@/hooks/useGarden";
import {
  FARM_CROPS, FARM_CROP_IDS, FARM_LUCK_PRICES, FARM_PACK_COST, FARM_PLOT_PRICES, accelerateFarmPlot,
  buyFarmLuck, buyFarmOffer, buyFarmPlot, coins, createFarm, farmChances, farmDay, farmMarket, farmStage,
  harvestFarmPlot, plantFarmSeed, rollFarmSeed, type FarmCropId, type FarmState,
} from "@/services/farm";
import { getState, setState } from "@/services/storage";
import styles from "./farm.module.css";

type Change = (farm: FarmState) => FarmState | null;
type Tab = "seeds" | "market" | "luck";
const numbers = new Intl.NumberFormat("ru-RU");
const actions = "btn btn-quiet";

function duration(ms: number) {
  const seconds = Math.max(1, Math.ceil(ms / 1000));
  const minutes = Math.ceil(seconds / 60);
  const remainder = minutes % 60;
  if (minutes >= 60) return Math.floor(minutes / 60) + " ч" + (remainder ? " " + remainder + " мин" : "");
  return seconds >= 60 ? minutes + " мин" : seconds + " с";
}

function Panel({ title, children }: { title: string; children: ReactNode }) {
  return <section className={styles.panel}><h2>{title}</h2>{children}</section>;
}

function PlotActions({ farm, now, selected, apply, demo }: {
  farm: FarmState;
  now: number;
  selected: number | null;
  apply: (change: Change, message?: string) => void;
  demo: boolean;
}) {
  if (selected === null) return null;
  const plant = farm.plots[selected];
  if (selected >= farm.unlocked) {
    const price = FARM_PLOT_PRICES[selected];
    return <Panel title={"Грядка " + (selected + 1)}>
      <p>Доступно {farm.unlocked} из {FARM_PLOT_PRICES.length} грядок.</p>
      <button className={actions} disabled={selected !== farm.unlocked || farm.coins < price}
        onClick={() => apply(f => buyFarmPlot(f, selected), "Новая грядка открыта.")}>
        <LockKeyhole size={19} aria-hidden /> Открыть за {price} монет
      </button>
      {selected !== farm.unlocked && <p>Грядки открываются по очереди.</p>}
    </Panel>;
  }

  if (plant) {
    const crop = FARM_CROPS[plant.kind];
    const stage = farmStage(plant, now);
    const progress = Math.min(100, Math.max(0, 100 * (now - plant.plantedAt) / Math.max(1, plant.readyAt - plant.plantedAt)));
    return <Panel title={"Грядка " + (selected + 1) + " · " + crop.name}>
      <div className={styles.inspection}>
      <div className={styles.closeup}><PlantPreview kind={plant.kind} stage={stage} /></div>
      <div>
      <p>{crop.rarity} семя · рост {duration(crop.growMs)}</p>
      {stage === 2 ? (
        <button className={actions} onClick={() => apply(f => harvestFarmPlot(f, selected, now), "Урожай продан. Грядка свободна.")}>
          <Coins size={19} aria-hidden /> Собрать и продать за {coins(crop.value)}
        </button>
      ) : (
        <>
          <p>{stage === 0 ? "Росток" : "Молодое растение"} · до урожая {duration(plant.readyAt - now)}</p>
          <progress className={styles.progress} aria-label="Рост растения" value={progress} max={100} />
          <button className={actions} disabled={!farm.boosts}
            onClick={() => apply(f => accelerateFarmPlot(f, selected, now), "Ускоритель применён.")}>
            <Timer size={19} aria-hidden /> Применить ускоритель ({farm.boosts})
          </button>
          {demo && stage === 0 && <button className={actions} onClick={() => apply(f => ({
            ...f, plots: f.plots.map((p,i) => i === selected && p ? {
              ...p, plantedAt: now - crop.growMs/2, readyAt: now + crop.growMs/2,
            } : p),
          }), "Половина времени роста прошла.")}>Показать середину роста</button>}
          {demo && (
            <button className={actions} onClick={() => apply(f => ({
              ...f, plots: f.plots.map((p, i) => i === selected && p ? { ...p, readyAt: now } : p),
            }), "Рост завершён.")}>
              Пропустить рост
            </button>
          )}
        </>
      )}
      </div>
      </div>
    </Panel>;
  }

  const available = FARM_CROP_IDS.filter(id => farm.seeds[id] > 0);
  return <Panel title={"Грядка " + (selected + 1)}>
    {available.length === 0 ? <p>Семян нет. Откройте пакет или загляните на рынок.</p> :
      <div className={styles.options}>
        {available.map(id => <button key={id} className={actions}
          onClick={() => apply(f => plantFarmSeed(f, selected, id, now), "Семя на грядке.")}>
          <Shovel size={18} aria-hidden /> <span>Посадить · {FARM_CROPS[id].name} ({farm.seeds[id]})</span>
        </button>)}
      </div>}
  </Panel>;
}

function FarmPage({ demo }: { demo: boolean }) {
  const garden = useGarden();
  const hydrated = useHydrated();
  const [clock, setClock] = useState(() => Date.now());
  const [offset, setOffset] = useState(0);
  const [sandbox, setSandbox] = useState(() => createFarm(Date.now(), true));
  const [selected, setSelected] = useState<number | null>(null);
  const [tab, setTab] = useState<Tab>("seeds");
  const [showOdds, setShowOdds] = useState(false);
  const [message, setMessage] = useState("");
  const [revealed, setRevealed] = useState<FarmCropId | null>(null);
  const [sound, setSound] = useState(false);
  const [demoSeed, setDemoSeed] = useState<FarmCropId>("orbit");
  const plotActions = useRef<HTMLDivElement>(null);
  const farm = demo ? sandbox : garden.farm;
  const now = clock + offset;

  useEffect(() => {
    const timer = window.setInterval(() => setClock(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    const panel = plotActions.current;
    if (selected === null || !panel) return;
    if (panel.getBoundingClientRect().bottom > window.innerHeight - 24) {
      panel.scrollIntoView({ block: "nearest" });
    }
  }, [selected]);

  function apply(change: Change, message?: string) {
    const current = demo ? sandbox : getState().farm;
    const next = change(current);
    if (!next) {
      setMessage("Действие недоступно. Проверьте баланс или состояние грядки.");
      return;
    }
    if (demo) setSandbox(next);
    else setState(state => ({ ...state, farm: next }));
    setMessage(message ?? "");
  }

  function openSeed() {
    const result = rollFarmSeed(demo ? sandbox : getState().farm);
    if (!result) return;
    apply(() => result.farm);
    setRevealed(result.kind);
  }

  function nextDay() {
    const tomorrow = new Date(now);
    tomorrow.setHours(24, 0, 0, 0);
    setOffset(tomorrow.getTime() - clock);
    setMessage("На рынке начался новый день.");
  }

  const day = farmDay(now);
  const luckPrice = FARM_LUCK_PRICES[farm.luck];
  const chances = farmChances(farm.luck);
  const available = FARM_CROP_IDS.filter(id => farm.seeds[id] > 0);

  return (
    <>
      <Navigation hideSummary />
      <main className={styles.main}>
        {demo && <div className={styles.demoBanner}>
          <div><strong>Демонстрация</strong><p>Изменения останутся только в демо.</p></div>
          <a href="#demo-tools" className={styles.demoLink}>Панель защиты ↓</a>
          <Link className={actions} href="/">Выйти из демо</Link>
        </div>}
        <div className={styles.heading}>
          <div>
            <h1>Мой сад</h1>
            <p>{demo ? "Выберите грядку, чтобы посмотреть растение." : farm.reward.day === day
              ? "Награда за сегодня получена. Завтра можно получить ещё 10 капель."
              : "За первое выполненное задание дня вы получите 10 капель на пакет семян."}</p>
          </div>
          {!demo && <Link data-first="" href="/session" className="btn btn-primary">
            <Play size={22} fill="currentColor" aria-hidden /> Начать занятие
          </Link>}
        </div>
        {hydrated ? (
          <>
            <div className={styles.figures} aria-label="Баланс сада">
              <span><Droplet className={styles.drop} size={21} aria-hidden /> <strong>{numbers.format(farm.drops)}</strong> капель</span>
              <span><Coins className={styles.coin} size={21} aria-hidden /> <strong>{coins(farm.coins)}</strong></span>
              <span><Shovel size={20} aria-hidden /> <strong>{farm.unlocked}/{FARM_PLOT_PRICES.length}</strong> грядок</span>
            </div>
            <FarmScene farm={farm} now={now} selected={selected}
              onSelect={id => { setSelected(id); setMessage(""); }} />
            <p className={styles.notice} role="status">{message}</p>
            <div className={styles.controls}>
              <div className={styles.switches} aria-label="Действия в саду">
                <button className={actions} aria-controls="farm-tools" aria-pressed={tab === "seeds"} onClick={() => setTab("seeds")}>
                  <Flower2 size={21} aria-hidden /> Семена
                </button>
                <button className={actions} aria-controls="farm-tools" aria-pressed={tab === "market"} onClick={() => setTab("market")}>
                  <Store size={21} aria-hidden /> Рынок
                </button>
                <button className={actions} aria-controls="farm-tools" aria-pressed={tab === "luck"} onClick={() => setTab("luck")}>
                  <Sparkles size={21} aria-hidden /> Удача
                </button>
              </div>
              {selected !== null && <div ref={plotActions} className={styles.plotActions}>
                <PlotActions farm={farm} now={now} selected={selected} apply={apply} demo={demo} />
              </div>}
              <div id="farm-tools">
                {tab === "seeds" && <Panel title="Семена">
                  <div className={styles.group}>
                    <button className="btn btn-primary" disabled={farm.drops < FARM_PACK_COST} onClick={openSeed}>
                      Открыть пакет · {FARM_PACK_COST} капель
                    </button>
                    <button className={actions} aria-expanded={showOdds} aria-controls="seed-odds"
                      onClick={() => setShowOdds(value => !value)}>{showOdds ? "Скрыть шансы" : "Посмотреть шансы"}</button>
                  </div>
                  {farm.drops < FARM_PACK_COST && <p>Капли можно получить за занятие.</p>}
                  <h3 className={styles.stockHeading}>Семена в запасе</h3>
                  {available.length ? <ul className={styles.stock}>
                    {available.map(id => <li key={id}><span className={styles.item}><PlantPreview kind={id} icon /></span>{FARM_CROPS[id].name} <strong>×{farm.seeds[id]}</strong></li>)}
                  </ul> : <p>Запас пока пуст.</p>}
                  <ul className={styles.odds} id="seed-odds" hidden={!showOdds}>
                    {FARM_CROP_IDS.map(id => <li key={id}><span>{FARM_CROPS[id].name}</span><strong>{numbers.format(chances[id])}%</strong></li>)}
                  </ul>
                </Panel>}
                {tab === "market" && <Panel title="Рынок">
                  <p><CalendarDays size={18} aria-hidden /> Обновляется каждый день</p>
                  <ul className={styles.market}>
                    {farmMarket(now).map(offer => {
                      const sold = farm.purchased.day === day && farm.purchased.ids.includes(offer.id);
                      return <li key={offer.id}>
                        <span className={styles.product}><PlantPreview kind={offer.kind ?? "boost"} icon /></span>
                        <strong>{offer.name}</strong>
                        {offer.kind ? <span>{duration(FARM_CROPS[offer.kind].growMs)} · урожай за {coins(FARM_CROPS[offer.kind].value)}</span> :
                          <span>Мгновенный рост на одной грядке</span>}
                        <button className={actions} disabled={sold || farm.coins < offer.price}
                          aria-label={sold ? offer.name + (offer.kind ? " куплено" : " куплен") : "Купить " + offer.name + " за " + coins(offer.price)}
                          onClick={() => apply(f => buyFarmOffer(f, offer.id, now), "Покупка добавлена в сад.")}>
                          {sold ? "Куплено" : <><Coins size={18} aria-hidden /> {coins(offer.price)}</>}
                        </button>
                      </li>;
                    })}
                  </ul>
                </Panel>}
                {tab === "luck" && <Panel title={"Удача · уровень " + farm.luck}>
                  <p>Повышает шанс получить редкие семена в пакете.</p>
                  {luckPrice === undefined ? <p>Максимальный уровень.</p> :
                    <button className={actions} disabled={farm.coins < luckPrice}
                      onClick={() => apply(buyFarmLuck, "Удача улучшена.")}>
                      <Sparkles size={20} aria-hidden /> Улучшить за {luckPrice} монет
                    </button>}
                </Panel>}
              </div>
            </div>
            {demo && <div id="demo-tools" className={styles.demoTools}><Panel title="Панель защиты">
              <div className={styles.group}>
                <button className={actions} onClick={() => apply(f => ({ ...f, coins: f.coins + 1000 }))}>+1 000 монет</button>
                <button className={actions} onClick={() => apply(f => ({ ...f, drops: f.drops + 30 }))}>+30 капель</button>
                <button className={actions} disabled={farm.luck === 0}
                  onClick={() => apply(f => ({ ...f, luck: f.luck - 1 }))}>Удача −1</button>
                <button className={actions} disabled={luckPrice === undefined}
                  onClick={() => apply(f => ({ ...f, luck: f.luck + 1 }))}>Удача +1</button>
                <button className={actions} onClick={nextDay}>Следующий день</button>
                <button className={actions} onClick={() => {
                  setOffset(0); setSandbox(createFarm(Date.now(), true)); setSelected(null); setMessage("Демонстрация начата заново.");
                }}>Начать заново</button>
              </div>
              <div className={styles.group}>
                <label htmlFor="demo-seed">Семя для показа</label>
                <select id="demo-seed" value={demoSeed} onChange={e => setDemoSeed(e.currentTarget.value as FarmCropId)}>
                  {FARM_CROP_IDS.map(id => <option key={id} value={id}>{FARM_CROPS[id].name}</option>)}
                </select>
                <button className={actions} onClick={() => {
                  apply(f => ({ ...f, seeds: { ...f.seeds, [demoSeed]: f.seeds[demoSeed] + 1 } }));
                  setRevealed(demoSeed);
                }}>Показать выпадение</button>
                <button className={actions} aria-pressed={sound} onClick={() => setSound(!sound)}>
                  {sound ? "Выключить звук" : "Включить звук"}
                </button>
              </div>
            </Panel></div>}
            {revealed && <SeedReveal kind={revealed} chance={chances[revealed]} sound={sound} setSound={setSound} onClose={() => setRevealed(null)} />}
          </>
        ) : <div className={styles.loading} aria-label="Загрузка сада" />}
        {!demo && <Link className={styles.demoLink} href="/?demo=1">Режим защиты</Link>}
      </main>
    </>
  );
}

function GardenRoute() {
  const demo = useSearchParams().get("demo") === "1";
  return <FarmPage key={demo ? "demo" : "garden"} demo={demo} />;
}

export default function GardenPage() {
  return <Suspense fallback={<Navigation hideSummary />}><GardenRoute /></Suspense>;
}
