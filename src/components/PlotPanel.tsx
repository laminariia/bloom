"use client";
import { AnimatePresence, motion } from "framer-motion";
import { Lock, Droplets, Sprout } from "lucide-react";
import type { GardenState, PlantKind } from "@/types";
import type { Selection } from "./GardenScene";
import { COST, KINDS, WATER_PER_STAGE, buyKind, buyPlant, buyPlot, buyWater, kindName } from "@/services/rewardService";
import { setState } from "@/services/storage";
import { Stitches } from "./Stitches";
import { plantPattern } from "@/lib/patterns";

const STAGE = ["Семечко", "Росток", "Цветёт"];

function Price({ n }: { n: number }) {
  return (
    <span className="tabular rounded-full bg-water-soft px-2.5 py-0.5 text-base font-semibold text-water">
      {n} кап.
    </span>
  );
}

/** Действия с выбранной грядкой за капли. Без модальных окон: панель под садом. */
export function PlotPanel({ garden, selected }: { garden: GardenState; selected: Selection }) {
  const apply = (fn: (s: GardenState) => GardenState | null) => setState((s) => fn(s) ?? s);
  const plot = typeof selected === "number" ? garden.plots.find((p) => p.id === selected) : null;
  const short = (cost: number) => (garden.drops < cost ? `Нужно ещё ${cost - garden.drops} кап.` : null);

  let body: React.ReactNode;
  if (selected === null) {
    body = <p className="text-ink-soft">Нажмите на грядку или яблоню, чтобы посмотреть, что с ней можно сделать.</p>;
  } else if (selected === "tree") {
    body = (
      <>
        <h2 className="text-2xl font-bold">Яблоня</h2>
        <p className="mt-1 text-ink-soft">
          Собрано яблок: <b className="tabular text-ink">{garden.fruitsHarvested}</b>. Яблоки собирают в задании
          «Сорвите яблоки», на ветках всегда завязываются новые.
        </p>
      </>
    );
  } else if (plot && !plot.unlocked) {
    const lack = short(COST.plot);
    body = (
      <>
        <h2 className="flex items-center gap-2 text-2xl font-bold"><Lock className="size-6" aria-hidden /> Закрытая грядка</h2>
        <p className="mt-1 text-ink-soft">Откройте её, чтобы сажать больше цветов.</p>
        <button className="btn btn-primary mt-4 w-full sm:w-auto" disabled={!!lack} onClick={() => apply((s) => buyPlot(s, plot.id))}>
          Открыть грядку <Price n={COST.plot} />
        </button>
        {lack && <p className="mt-2 text-base text-ink-soft">{lack} Капли дают за задания.</p>}
      </>
    );
  } else if (plot && !plot.plant) {
    const lack = short(COST.plant);
    body = (
      <>
        <h2 className="flex items-center gap-2 text-2xl font-bold"><Sprout className="size-6" aria-hidden /> Свободная грядка</h2>
        <p className="mt-1 text-ink-soft">Выберите, что посадить. Семечко стоит {COST.plant} капли.</p>
        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {KINDS.map(({ kind, name, cost }) => {
            const open = garden.unlockedKinds.includes(kind);
            return (
              <KindButton
                key={kind}
                kind={kind}
                name={name}
                note={open ? null : `Открыть за ${cost} кап.`}
                disabled={open ? !!lack : garden.drops < cost}
                onClick={() => apply((s) => (open ? buyPlant(s, plot.id, kind) : buyKind(s, kind)))}
              />
            );
          })}
        </div>
        {lack && <p className="mt-2 text-base text-ink-soft">{lack} Капли дают за задания.</p>}
      </>
    );
  } else if (plot?.plant) {
    const { kind, stage, water } = plot.plant;
    const lack = short(COST.water);
    body = (
      <>
        <h2 className="text-2xl font-bold">{kindName(kind)}</h2>
        <p className="mt-1 text-ink-soft">
          {STAGE[stage]}
          {stage < 2 && (
            <>
              {" · "}до следующей стадии полить ещё{" "}
              <b className="tabular text-ink">{WATER_PER_STAGE - water}</b> раз
            </>
          )}
        </p>
        {stage < 2 ? (
          <>
            <button className="btn btn-primary mt-4 w-full sm:w-auto" disabled={!!lack} onClick={() => apply((s) => buyWater(s, plot.id))}>
              <Droplets className="size-6" aria-hidden /> Полить <Price n={COST.water} />
            </button>
            {lack && <p className="mt-2 text-base text-ink-soft">{lack} Или полейте его в задании «Полейте грядку».</p>}
          </>
        ) : (
          <p className="mt-3 text-ink">Этот цветок уже распустился и будет цвести всегда.</p>
        )}
      </>
    );
  }

  return (
    // На телефоне подсказка без выбора живёт над кнопкой «Начать занятие»; регион остаётся для озвучки.
    <div className={`linen p-6 sm:p-7 ${selected === null ? "max-sm:sr-only" : ""}`} aria-live="polite">
      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={String(selected)}
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -4 }}
          transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
        >
          {body}
        </motion.div>
      </AnimatePresence>
    </div>
  );
}

function KindButton(p: { kind: PlantKind; name: string; note: string | null; disabled: boolean; onClick: () => void }) {
  return (
    <button
      onClick={p.onClick}
      disabled={p.disabled}
      className="flex min-h-16 flex-col items-center gap-1 rounded-2xl bg-aida p-3 font-semibold transition hover:bg-white disabled:cursor-not-allowed disabled:opacity-45"
    >
      <svg viewBox="0 0 110 80" className="h-12 w-auto" aria-hidden>
        <Stitches pattern={plantPattern(p.kind, 2).slice(0, 8)} />
      </svg>
      {p.name}
      {p.note && <span className="text-sm font-medium text-ink-soft">{p.note}</span>}
    </button>
  );
}
