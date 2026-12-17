"use client";
import { Suspense, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ArrowLeft, CalendarDays, ChartColumn, Coins, FlaskConical, LockKeyhole, Menu, Play, Shovel, Sparkles, Timer, X } from "lucide-react";
import { CameraTools, useHandsFree } from "@/components/HandsFree";
import { GardenGlyph } from "@/components/GardenGlyph";
import { FarmScene, PlantPreview } from "@/components/FarmScene";
import { SeedReveal } from "@/components/SeedReveal";
import { useGarden, useHydrated, useStorageError } from "@/hooks/useGarden";
import {
  FARM_CROPS, FARM_CROP_IDS, FARM_LUCK_PRICES, FARM_PACK_COST, FARM_PLOT_PRICES, accelerateFarmPlot,
  buyFarmLuck, buyFarmOffer, buyFarmPlot, coins, createFarm, farmChances, farmDay, farmMarket, farmStage,
  harvestFarmPlot, plantFarmSeed, rollFarmSeed, type FarmCropId, type FarmState,
} from "@/services/farm";
import { getState, setState } from "@/services/storage";
import styles from "./farm.module.css";

type Change = (farm: FarmState) => FarmState | null;
type Tool = "seeds" | "market" | "luck";
type Window = Tool | "plot" | "menu" | "demo";
const tools: {key:Tool; label:string}[] = [{key:"seeds",label:"Семена"},{key:"market",label:"Рынок"},{key:"luck",label:"Удача"}];
const numbers = new Intl.NumberFormat("ru-RU");
const actions = styles.action;

function duration(ms: number) {
  const seconds = Math.max(1, Math.ceil(ms / 1000));
  const minutes = Math.ceil(seconds / 60);
  const remainder = minutes % 60;
  if (minutes >= 60) return Math.floor(minutes / 60) + " ч" + (remainder ? " " + remainder + " мин" : "");
  return seconds >= 60 ? minutes + " мин" : seconds + " с";
}

function Panel({ title, children }: { title: string; children: ReactNode }) {
  return <section className={styles.panel}><h2 id="farm-panel-title">{title}</h2>{children}</section>;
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

/* Native top layer prevents mouse, keyboard and assistive input reaching the field. */
function GardenWindow({ name, children, message, close }: {
  name: Window; children: ReactNode; message: string; close: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const { mountCursorHost } = useHandsFree();
  useLayoutEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    dialog.querySelector<HTMLButtonElement>("[data-dialog-close]")?.focus({preventScroll:true});
    const release = mountCursorHost(dialog);
    return () => { release(); dialog.close(); };
  }, [mountCursorHost]);
  const kind = tools.some(t => t.key===name) ? name as Tool : "sprout";
  return <dialog ref={ref} id="garden-window" aria-modal="true" aria-labelledby="farm-panel-title"
    className={styles.window} onCancel={e => { e.preventDefault(); close(); }}>
    <div className={styles.windowCap}><span><GardenGlyph name={kind}/> {name==="plot" ? "Осмотр грядки" : name==="demo" ? "Демонстрация" : name==="menu" ? "Навигация" : "Садовый ящик"}</span>
      <button type="button" data-dialog-close="" className={styles.close} onClick={close} aria-label="Закрыть"><X aria-hidden size={22}/></button>
    </div>
    <div className={styles.windowBody}>{children}</div>
    <p className={styles.feedback} role="status">{message}</p>
  </dialog>;
}

function FarmPage({ demo }: { demo: boolean }) {
  const garden = useGarden();
  const hydrated = useHydrated();
  const storageError = useStorageError();
  const [clock, setClock] = useState(() => Date.now());
  const [offset, setOffset] = useState(0);
  const [sandbox, setSandbox] = useState(() => createFarm(Date.now(), true));
  const [selected, setSelected] = useState<number | null>(null);
  const [tab, setTab] = useState<Window | null>(null);
  const [atlas,setAtlas] = useState(false);
  const [showOdds, setShowOdds] = useState(false);
  const [message, setMessage] = useState("");
  const [revealed, setRevealed] = useState<FarmCropId | null>(null);
  const [sound, setSound] = useState(false);
  const [demoSeed, setDemoSeed] = useState<FarmCropId>("orbit");
  const opener = useRef<HTMLElement | null>(null);
  const farm = demo ? sandbox : garden.farm;
  const now = clock + offset;

  useEffect(() => {
    const timer = window.setInterval(() => setClock(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  function open(name: Window, control?: HTMLElement) {
    opener.current = control ?? (document.activeElement instanceof HTMLElement ? document.activeElement : null);
    setTab(name);
    setMessage("");
    setAtlas(false);
    setShowOdds(false);
  }

  function close() {
    setTab(null);
    setSelected(null);
    setMessage("");
    requestAnimationFrame(() => opener.current?.focus({preventScroll:true}));
  }

  function apply(change: Change, message?: string) {
    const current = demo ? sandbox : getState().farm;
    const next = change(current);
    if (!next) {
      setMessage("Действие недоступно. Проверьте баланс или состояние грядки.");
      return;
    }
    const active=document.activeElement;
    const dialog=active instanceof HTMLElement ? active.closest<HTMLDialogElement>("#garden-window[open]") : null;
    if (demo) setSandbox(next);
    else setState(state => ({ ...state, farm: next }));
    setMessage(message ?? "");
    if (dialog && active instanceof HTMLElement) requestAnimationFrame(() => {
      // A sale, planting or purchase can remove/disable the pressed button.
      // Keep keyboard focus in the window; never steal it from a seed reveal.
      if (dialog.open && (!active.isConnected || active.matches(":disabled")) &&
          (document.activeElement===document.body || document.activeElement===active)) {
        dialog.querySelector<HTMLButtonElement>("[data-dialog-close]")?.focus({preventScroll:true});
      }
    });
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

  const ready = farm.plots.filter(p => p && farmStage(p,now)===2).length;
  return (
    <main className={styles.main}>
      <section data-garden-frame="" aria-label="Игровое окно сада" className={styles.frame}>
        <header className={styles.header}>
          <div className={styles.sign}>
            <span className={styles.crest}><GardenGlyph name="sprout"/></span>
            <div><span className={styles.brand}>BLOOM</span><h1>Мой сад</h1></div>
          </div>
          <div className={styles.ledger} aria-label="Баланс сада">
            <span title="Капли"><GardenGlyph name="drops"/><strong>{numbers.format(farm.drops)}</strong><span className={styles.unit}>капель</span></span>
            <span title="Монеты"><GardenGlyph name="coins"/><strong>{numbers.format(farm.coins)}</strong><span className={styles.unit}>монет</span></span>
            <span title="Открыто грядок"><Shovel size={19} aria-hidden/><strong>{farm.unlocked}/{FARM_PLOT_PRICES.length}</strong><span className={styles.unit}>грядок</span></span>
          </div>
          {demo && <span className={styles.demoTag}>Демо</span>}
          <div className={styles.system}><div className={styles.camera}><CameraTools /></div>
            <button className={styles.menuKey} aria-haspopup="dialog" onClick={e=>open("menu",e.currentTarget)} aria-label="Меню"><Menu aria-hidden/><span>Меню</span></button>
          </div>
        </header>
        <div className={styles.field}>
          {hydrated ? <FarmScene farm={farm} now={now} selected={selected} onSelect={(id,target) => {setSelected(id);open("plot",target);}}/> :
          <div className={styles.loading} role="status">Загружаем грядки…</div>}
        </div>
        <footer className={styles.deck}>
          <div className={styles.readout}><span className={styles.light} aria-hidden="true"/>
            {demo ? <><strong>Демо</strong><span>Изменения не сохраняются</span></> :
              <><strong>{ready ? "Пора собирать" : "Грядки"}</strong><span>{ready ? "Урожай готов: " + ready : "Выберите грядку для осмотра"}</span></>}
          </div>
          <nav className={styles.tools} aria-label="Действия в саду">
            {tools.map(tool=><button type="button" className={styles.hotkey} key={tool.key}
              aria-haspopup="dialog" onClick={e=>open(tool.key,e.currentTarget)}><GardenGlyph name={tool.key}/>{tool.label}</button>)}
          </nav>
          {demo ? <button className={styles.play} aria-haspopup="dialog" onClick={e=>open("demo",e.currentTarget)}><FlaskConical aria-hidden/>Панель защиты</button> :
            <Link data-first="" className={styles.play} href="/session"><Play size={21} fill="currentColor" aria-hidden/>Начать занятие</Link>}
        </footer>
        {storageError && <p className={styles.warning} role="status">{storageError}</p>}
        {tab && <GardenWindow key={tab} name={tab} close={close} message={message}>
          {tab==="menu" && <Panel title="Меню сада">
            <p>{demo ? "В демонстрации можно попробовать все инструменты. Настоящий сад не изменится." : farm.reward.day === day
              ? "Награда за сегодня получена. Завтра можно получить ещё 10 капель."
              : "Первое выполненное задание дня даёт 10 капель на пакет семян."}</p>
            <div className={styles.menuList}>
              <Link href="/progress" className={actions}><ChartColumn size={20} aria-hidden/>Прогресс</Link>
              <Link href={demo ? "/" : "/?demo=1"} className={actions}>{demo ? <ArrowLeft size={20} aria-hidden/> : <FlaskConical size={20} aria-hidden/>}{demo?"Выйти из демо":"Режим защиты"}</Link>
            </div>
          </Panel>}
          {tab==="plot" && <PlotActions farm={farm} now={now} selected={selected} apply={apply} demo={demo}/>}
                {tab === "seeds" && <Panel title="Семена">
                  <div className={styles.group}>
                    <button className={styles.primary} disabled={farm.drops < FARM_PACK_COST} onClick={openSeed}>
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
                  <button type="button" className={styles.atlasKey} aria-expanded={atlas} aria-controls="farm-atlas" onClick={()=>setAtlas(!atlas)}><GardenGlyph name="book"/>Атлас растений <span aria-hidden>{atlas?"−":"+"}</span></button>
                  {atlas && <ul id="farm-atlas" className={styles.atlas}>{FARM_CROP_IDS.map(id=>
                    <li key={id}><span className={styles.item}><PlantPreview kind={id} icon/></span><div><strong>{FARM_CROPS[id].name}</strong><small>{FARM_CROPS[id].rarity} · {duration(FARM_CROPS[id].growMs)} · {coins(FARM_CROPS[id].value)}</small></div></li>
                  )}</ul>}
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
          {tab==="demo" && demo && <Panel title="Панель защиты">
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
            </Panel>}
        </GardenWindow>}
        {revealed && <SeedReveal kind={revealed} chance={chances[revealed]} sound={sound} setSound={setSound} onClose={() => setRevealed(null)} />}
      </section>
    </main>
  );
}

function GardenRoute() {
  const demo = useSearchParams().get("demo") === "1";
  return <FarmPage key={demo ? "demo" : "garden"} demo={demo} />;
}

export default function GardenPage() {
  return <Suspense fallback={<main className={styles.main}><div className={styles.loading} role="status">Загружаем сад…</div></main>}><GardenRoute /></Suspense>;
}
