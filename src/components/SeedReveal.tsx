"use client";
import { useEffect, useId, useRef, useState, type MouseEvent } from "react";
import { Sprout, Volume2, VolumeX } from "lucide-react";
import { pinDialogToGarden, useHandsFree } from "@/components/HandsFree";
import { FARM_CROPS, FARM_PACK_COST, type FarmCropId } from "@/services/farm";
import { drawSeedIdle, drawSeedScene, makeSeedIdlePlate, revealSettleSeconds, scenes, seedIdlePeriod } from "@/lib/seed-scene";
import { makeTheatre, theatres } from "@/lib/seed-theatres";
import { playSeedAudio } from "@/lib/seed-audio";
import { useMedia } from "@/hooks/useMedia";
import styles from "./SeedReveal.module.css";
import gardenDialog from "./GardenDialog.module.css";

interface Props {
  kind: FarmCropId;
  chance: number;
  drawId: number;
  canOpenNext: boolean;
  onOpenNext: () => boolean;
  sound: boolean;
  setSound: (enabled: boolean) => void;
  onClose: () => void;
}

const reducedQuery = "(prefers-reduced-motion: reduce)";

export function SeedReveal({kind, chance, drawId, canOpenNext, onOpenNext, sound, setSound, onClose}: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const primary = useRef<HTMLButtonElement>(null);
  const { mountCursorHost } = useHandsFree();
  const opener = useRef<HTMLElement | null>(null);
  const crop = FARM_CROPS[kind];
  const title = scenes[kind][2];
  const reduced = useMedia(reducedQuery);
  const nextInfo = useId();
  const [visual, setVisual] = useState({id:drawId, phase:0});
  const elapsedRef = useRef(0);
  const renderNow = useRef<(() => void) | undefined>(undefined);
  const stopAudio = useRef<(() => void) | undefined>(undefined);
  const purchaseLock = useRef<{id:number; at:number} | null>(null);

  useEffect(() => {
    const dialog = ref.current!;
    const previousFocus = document.activeElement;
    opener.current = previousFocus instanceof HTMLElement && previousFocus !== document.body
      ? previousFocus
      : document.querySelector<HTMLElement>("dialog[open] [data-dialog-close]");
    const unpin = pinDialogToGarden(dialog);
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    dialog.showModal();
    const releaseCursor = mountCursorHost(dialog);
    return () => {
      dialog.close();
      releaseCursor();
      unpin();
      document.body.style.overflow = previous;
    };
  }, [mountCursorHost]);

  useEffect(() => {
    const surface = canvas.current!;
    const box = stage.current!;
    const ctx = surface.getContext("2d");
    const motion = window.matchMedia(reducedQuery);
    const settled = title+revealSettleSeconds;
    elapsedRef.current = motion.matches ? settled : 0;
    let frame = 0, x = 0, y = 0, scale = 1, lastPhase = -1;
    let time: number | null = null, drawn = -Infinity;
    let idle = 0;
    let idlePlate: HTMLCanvasElement | undefined;
    const theatre = ctx ? makeTheatre(kind) : null;
    // A purchase does not remount the dialog. Focus remains inside it.
    if(purchaseLock.current !== null && purchaseLock.current.id !== drawId) primary.current?.focus({preventScroll:true});

    function draw(now:number) {
      if (document.hidden) return;
      const delta = time === null ? 0 : Math.max(0,now-time)/1000;
      time=now;
      if(motion.matches || !ctx) elapsedRef.current=settled;
      else if(elapsedRef.current<settled) elapsedRef.current=Math.min(settled,elapsedRef.current+delta);
      else idle=(idle+delta)%seedIdlePeriod;

      const elapsed=elapsedRef.current;
      const phase=elapsed>=title ? 3 : elapsed<scenes[kind][0] ? 0 : elapsed<scenes[kind][1] ? 1 : 2;
      if(phase!==lastPhase){lastPhase=phase;setVisual({id:drawId,phase});}
      const isIdle=elapsed>=settled;
      const budget=1000/(isIdle?24:32);
      if(ctx && theatre && scale>0 && (motion.matches || now-drawn>=budget)) {
        drawn=Number.isFinite(drawn) ? now-(now-drawn)%budget : now;
        if (isIdle) {
          idlePlate ??= makeSeedIdlePlate(ctx,kind,x,y,scale,theatre);
          drawSeedIdle(ctx,kind,motion.matches?0:idle,x,y,scale,idlePlate);
        } else {
          drawSeedScene(ctx,kind,elapsed,x,y,scale,theatre);
        }
      }
      if(ctx && !motion.matches) frame=requestAnimationFrame(draw);
    }
    const resume=()=>{
      cancelAnimationFrame(frame);
      time=null; drawn=-Infinity;
      if(!document.hidden) draw(performance.now());
    };
    const resize=()=>{
      const w=surface.clientWidth, h=surface.clientHeight;
      if(!w || !h) return;
      const ratio=Math.min(1.4,window.devicePixelRatio,Math.sqrt(1550000/(w*h)));
      // ResizeObserver can notify for font layout even when backbuffer size stays the same.
      const width=Math.max(1,Math.round(w*ratio)), height=Math.max(1,Math.round(h*ratio));
      if(surface.width!==width || surface.height!==height){surface.width=width;surface.height=height;}
      scale=Math.min(surface.width/530,box.clientHeight*ratio/490);
      x=surface.width/2; y=(box.offsetTop+box.clientHeight/2)*ratio;
      idlePlate=undefined; resume();
    };
    const observer=new ResizeObserver(resize);
    observer.observe(box);
    renderNow.current=resume;
    resize();
    motion.addEventListener("change",resume);
    document.addEventListener("visibilitychange",resume);
    return ()=>{
      cancelAnimationFrame(frame);
      renderNow.current=undefined;
      observer.disconnect();
      motion.removeEventListener("change",resume);
      document.removeEventListener("visibilitychange",resume);
    };
  },[drawId,kind,title]);

  useEffect(() => {
    if (!sound || reduced || document.hidden) return;
    const stop=playSeedAudio(kind,elapsedRef.current);
    stopAudio.current=stop;
    const pause=()=>{if(document.hidden) stop();};
    document.addEventListener("visibilitychange",pause);
    return ()=>{
      stop();
      stopAudio.current=undefined;
      document.removeEventListener("visibilitychange",pause);
    };
  },[sound,kind,drawId,reduced]);

  function skip() {
    stopAudio.current?.();
    elapsedRef.current=title+revealSettleSeconds;
    setVisual({id:drawId,phase:3});
    renderNow.current?.();
  }

  function closeReveal() {
    ref.current?.close();
    const previous = opener.current;
    if (previous?.isConnected) {
      const target = previous.matches(":disabled")
        ? previous.closest("dialog")?.querySelector<HTMLElement>("[data-dialog-close]")
        : previous;
      target?.focus({ preventScroll: true });
    }
    onClose();
  }

  const phase=visual.id===drawId ? visual.phase : 0;
  const shown=phase===3 || reduced;
  function buyNext(event:MouseEvent<HTMLButtonElement>) {
    const prev=purchaseLock.current, now=performance.now();
    if(!shown || !canOpenNext || event.detail>1 || prev?.id===drawId || (prev && now-prev.at<240)) return;
    // Only a newly purchased result can advance this token, even if its seed
    // is the same cultivar. A repeated DOM or gesture event is not a purchase.
    purchaseLock.current={id:drawId,at:now};
    if(!onOpenNext()) purchaseLock.current=prev;
  }
  const wide=crop.rarity==="Мифическое" || crop.rarity==="Редкое";
  return <dialog ref={ref} aria-modal="true" aria-label={shown ? crop.name : "Открытие пакета"}
    className={styles.scene + " " + gardenDialog.frame} data-wide={wide} data-kind={kind}
    onKeyDown={event => {
      if(event.key!=="Escape") return;
      // Chromium may close every native dialog in a CloseWatcher group on a
      // single Escape. Handle keyboard cancel in the top dialog only.
      event.preventDefault();
      event.stopPropagation();
      if(!event.repeat) { if(shown) closeReveal(); else skip(); }
    }}
    onCancel={event => { event.preventDefault(); if(shown) closeReveal(); else skip(); }}>
    <div className={styles.layout}>
      <canvas ref={canvas} aria-hidden="true" />
      <div data-cinematic-chapter="" className={styles.chapter} aria-hidden="true">
        <span>{theatres[kind][0]}</span>
        <small>{shown ? "Гербарий Bloom" : ["Запечатанное семя","Пробуждение","Цветение"][phase]}</small>
      </div>
      <div className={styles.stage} ref={stage} />
      <div className={styles.result} aria-live="polite" aria-atomic="true">
        {shown && <div key={drawId} className={styles.title}>
          <p className={styles.rarity}>{crop.rarity} семя</p>
          <h2>{crop.name}</h2>
          <p className={styles.price}>Шанс этого семени в пакете: {chance.toLocaleString("ru-RU")}%</p>
          <p id={nextInfo} className={styles.nextInfo}>{canOpenNext
            ? `Следующий пакет: ${FARM_PACK_COST} капель.`
            : `Не хватает капель на следующий пакет. Нужно ${FARM_PACK_COST}.`}</p>
        </div>}
      </div>
      <div className={styles.controls}>
        <button ref={primary} type="button" data-first="" className={styles.primary} onClick={shown ? closeReveal : skip}>
          {shown ? "К саду" : "Пропустить"}
        </button>
        {shown && <button type="button" className={styles.again} aria-describedby={nextInfo} disabled={!canOpenNext}
          onKeyDown={event=>{if(event.repeat && (event.key==="Enter" || event.key===" ")) event.preventDefault();}}
          onClick={buyNext}><Sprout size={20} aria-hidden />Открыть ещё</button>}
      </div>
      {!reduced && <button type="button" className={styles.sound} aria-label="Звук анимации"
        aria-pressed={sound} onClick={() => setSound(!sound)}>
        {sound ? <Volume2 aria-hidden/> : <VolumeX aria-hidden/>}
      </button>}
    </div>
  </dialog>;
}
