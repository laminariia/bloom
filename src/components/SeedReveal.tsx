"use client";
import { useEffect, useRef, useState } from "react";
import { RotateCcw, Volume2, VolumeX } from "lucide-react";
import { useHandsFree } from "@/components/HandsFree";
import { FARM_CROPS, coins, type FarmCropId } from "@/services/farm";
import { drawSeedScene, scenes } from "@/lib/seed-scene";
import { playSeedAudio } from "@/lib/seed-audio";
import { useMedia } from "@/hooks/useMedia";
import styles from "./SeedReveal.module.css";

interface Props {
  kind: FarmCropId;
  chance: number;
  sound: boolean;
  setSound: (enabled: boolean) => void;
  onClose: () => void;
}

export function SeedReveal({kind, chance, sound, setSound, onClose}: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const { setCursorHost } = useHandsFree();
  const crop = FARM_CROPS[kind];
  const title = scenes[kind][2];
  const reduced = useMedia("(prefers-reduced-motion: reduce)", false);
  const [done, setDone] = useState(reduced);
  const [run, setRun] = useState(0);
  const start = useRef(0);
  const stopAudio = useRef<(() => void) | undefined>(undefined);

  useEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    setCursorHost(dialog);
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
      setCursorHost(null);
      dialog.close();
    };
  }, [setCursorHost]);

  useEffect(() => {
    const surface = canvas.current!;
    const ctx = surface.getContext("2d");
    if (!ctx) { requestAnimationFrame(()=>setDone(true)); return; }
    start.current = performance.now();
    let frame = 0, last = -100, announced = false;
    let x = 0, y = 0, scale = 1;
    const draw = (now:number) => {
      const elapsed = reduced ? title+1 : (now-start.current)/1000;
      if (now-last>=30 || reduced) {
        last=now;
        drawSeedScene(ctx,kind,elapsed,x,y,scale);
        if (elapsed>=title && !announced) { announced=true; setDone(true); }
      }
      if (!reduced) frame=requestAnimationFrame(draw);
    };
    const resize = () => {
      const ratio=Math.min(1.5,window.devicePixelRatio);
      const box=stage.current!;
      surface.width=Math.round(surface.clientWidth*ratio);
      surface.height=Math.round(surface.clientHeight*ratio);
      scale=Math.min(surface.width/530,box.clientHeight*ratio/490);
      x=surface.width/2;
      y=(box.offsetTop+box.clientHeight/2)*ratio;
      cancelAnimationFrame(frame);
      last=-100;
      draw(performance.now());
    };
    const observer = new ResizeObserver(resize);
    observer.observe(stage.current!);
    resize();
    return () => { cancelAnimationFrame(frame); observer.disconnect(); };
  }, [kind, title, run, reduced]);

  useEffect(() => {
    if (!sound || reduced) return;
    stopAudio.current = playSeedAudio(kind, Math.max(0,(performance.now()-start.current)/1000));
    const silence = () => stopAudio.current?.();
    const pause = () => { if(document.hidden) silence(); };
    document.addEventListener("visibilitychange",pause);
    return () => { silence(); document.removeEventListener("visibilitychange",pause); };
  }, [sound, kind, run, reduced]);

  function skip() {
    stopAudio.current?.();
    start.current=performance.now()-(title+.5)*1000;
    setDone(true);
  }

  const shown=done || reduced;
  const wide=crop.rarity==="Мифическое" || crop.rarity==="Редкое";
  return <dialog ref={ref} aria-modal="true" aria-label={shown ? crop.name : "Открытие пакета"}
    className={styles.scene} data-wide={wide} data-kind={kind}
    onCancel={event => { event.preventDefault(); if(shown) onClose(); else skip(); }}>
    <div className={styles.layout}>
      <canvas ref={canvas} aria-hidden="true" />
      <div className={styles.stage} ref={stage} />
      <div className={styles.result} aria-live="polite" aria-atomic="true">
        {shown && <div className={styles.title}>
          <p className={styles.rarity}>{crop.rarity} семя</p>
          <h2>{crop.name}</h2>
          <p className={styles.price}>Шанс в пакете {chance.toLocaleString("ru-RU")}% · Урожай за {coins(crop.value)}</p>
        </div>}
      </div>
      <div className={styles.controls}>
        <button type="button" data-first="" className={styles.primary} onClick={shown ? onClose : skip}>
          {shown ? "К саду" : "Пропустить"}
        </button>
        {shown && !reduced && <button type="button" className={styles.again}
          onClick={() => { setDone(false); setRun(i=>i+1); ref.current?.querySelector("button")?.focus(); }}>
          <RotateCcw size={20} aria-hidden />Повторить
        </button>}
      </div>
      {!reduced && <button type="button" className={styles.sound} aria-label="Звук анимации"
        aria-pressed={sound} onClick={() => setSound(!sound)}>
        {sound ? <Volume2 aria-hidden/> : <VolumeX aria-hidden/>}
      </button>}
    </div>
  </dialog>;
}
