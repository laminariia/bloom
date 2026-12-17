"use client";
import { useEffect, useRef } from "react";
import { Coins, LockKeyhole, Plus, Clock3, Check } from "lucide-react";
import { drawPlant, landscape } from "@/lib/farm-art";
import { gravity } from "@/lib/gravity";
import { FARM_CROPS, FARM_PLOT_PRICES, farmStage, type FarmState, type FarmCropId } from "@/services/farm";
import { useMedia } from "@/hooks/useMedia";
import styles from "./FarmScene.module.css";

export function PlantPreview({kind, stage = 2, plot, icon = false}: {kind: FarmCropId | "packet" | "boost"; stage?: number; plot?: number; icon?: boolean}) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current!;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const preview = plot === undefined;
    const motion = matchMedia("(prefers-reduced-motion: reduce)");
    let frame = 0, last = -100;
    const draw = (now: number) => {
      if (now - last > 40 || motion.matches) {
        last = now;
        const t = (motion.matches ? 0 : now / 1000) + (plot ?? 0)*1.7;
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.save();
        ctx.translate(canvas.width / 2, canvas.height * .88);
        ctx.scale(canvas.height/32, canvas.height/32);
        ctx.fillStyle = preview ? "rgba(32,49,56,.14)" : "rgba(55,22,21,.38)";
        ctx.beginPath(); ctx.ellipse(0,0,stage === 0 ? 3 : 6.5,1.4,0,0,Math.PI*2); ctx.fill();
        drawPlant(ctx, kind, stage, t, preview);
        ctx.restore();
      }
      if (!motion.matches && !icon) frame = requestAnimationFrame(draw);
    };
    let visible = true;
    const restart = () => {
      cancelAnimationFrame(frame);
      if (visible) { last = -100; draw(performance.now()); }
    };
    const observer = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; restart(); });
    observer.observe(canvas);
    motion.addEventListener("change", restart);
    restart();
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      motion.removeEventListener("change", restart);
    };
  }, [kind, stage, plot, icon]);
  const size = icon ? 150 : plot === undefined ? 600 : 360;
  return <canvas key={stage} ref={ref} width={size} height={size}
    className={plot === undefined ? styles.preview : styles.model} aria-hidden="true"/>;
}

function clock(ms: number) {
  const seconds = Math.ceil(ms/1000);
  if (seconds > 3599) return Math.floor(seconds/3600) + " ч " + (Math.floor(seconds/60)%60) + " мин";
  return Math.floor(seconds/60) + ":" + String(seconds%60).padStart(2,"0");
}

export function FarmScene({farm, now, selected, onSelect}: {
  farm: FarmState; now: number; selected: number | null; onSelect: (id: number) => void;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const cols = useMedia("(min-width: 640px)") ? 4 : 2;
  const width = cols*80+20, height = 68*(8/cols)+42;
  const ice = farm.plots.map(p => p?.kind === "frost" ? farmStage(p,now) : "-").join("");
  const wells = farm.plots.map(p => p?.kind === "orbit" ? farmStage(p,now) : "-").join("");
  useEffect(() => {
    const ctx = ref.current?.getContext("2d");
    if (!ctx) return;
    const source = landscape(ctx, cols, farm.unlocked, ice, wells);
    return gravity(ctx,source,cols,wells);
  }, [cols,farm.unlocked,ice,wells]);
  return <section className={styles.scene} aria-label="Грядки" style={{aspectRatio: width + "/" + height}}>
    <canvas ref={ref} className={styles.meadow} width={width*3} height={height*3} aria-hidden="true" />
    <div className={styles.plots} style={{inset: `${32/height*100}% ${10/width*100}% ${10/height*100}%`,gridTemplateColumns:"repeat("+cols+",1fr)"}}>
      {farm.plots.map((plant, id) => {
        const locked = id >= farm.unlocked;
        const stage = plant && farmStage(plant,now);
        const ready = stage === 2;
        const price = FARM_PLOT_PRICES[id];
        const name = plant ? FARM_CROPS[plant.kind].name : "";
        const label = locked ? "Закрыта, " + price + " монет" : plant
          ? name + (ready ? ", можно собрать" : ", до сбора " + clock(plant.readyAt-now)) : "Посадить";
        return <button key={id} className={styles.plot} data-gesture="" aria-pressed={id === selected}
          aria-label={`Грядка ${id+1}. ${label}`} onClick={() => onSelect(id)}>
          {plant && stage !== null ? <PlantPreview kind={plant.kind} stage={stage} plot={id} /> :
            <span className={locked ? styles.lock : styles.add}>
              {locked ? <LockKeyhole aria-hidden strokeWidth={2.6} /> : <Plus aria-hidden strokeWidth={3} />}
            </span>}
          <span className={locked ? styles.cost : styles.caption}>
            {locked ? <><Coins aria-hidden />{price}</> : ready ? <><Check aria-hidden strokeWidth={3}/>{plant?.kind === "orbit" ? "Туманность" : name}</>
              : plant ? <><Clock3 aria-hidden />{clock(plant.readyAt-now)}</> : "Посадить"}
          </span>
        </button>;
      })}
    </div>
  </section>;
}
