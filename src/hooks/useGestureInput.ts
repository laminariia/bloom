"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { gestureCommand, gestureScope, clearHighlight, controls, highlight } from "@/lib/focus";
import { handSignal, SqueezeSeries, type GestureMode } from "@/lib/gestures";
import type { PoseFrame } from "./usePoseDetection";

function drawHand(canvas: HTMLCanvasElement, {landmarks, aspect}: PoseFrame) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const w = canvas.width, h = canvas.height;
  ctx.clearRect(0,0,w,h);
  if (landmarks?.length !== 21) return;
  const scale = Math.min(w / aspect, h);
  const points = landmarks.map(p => ({
    x: w/2 + (p.x-.5)*scale*aspect, y: h/2 + (p.y-.5)*scale,
  }));
  ctx.beginPath();
  for (const finger of [[0,1,2,3,4], [0,5,6,7,8], [5,9,10,11,12], [9,13,14,15,16], [13,17,18,19,20], [17,0]]) {
    finger.forEach((index,i) => {
      const {x,y} = points[index];
      if (i) ctx.lineTo(x,y);
      else ctx.moveTo(x,y);
    });
  }
  ctx.lineJoin = ctx.lineCap = "round";
  ctx.strokeStyle = "#143c2e";
  ctx.lineWidth = 8;
  ctx.stroke();
  ctx.strokeStyle = "#ccffac";
  ctx.lineWidth = 4;
  ctx.stroke();
  points.forEach(({x,y}, i) => {
    ctx.beginPath();
    ctx.arc(x,y, i===4 || i===8 ? 8 : 5,0,2*Math.PI);
    ctx.fillStyle = i===4 || i===8 ? "#ffd45d" : "#ffffff";
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = "#143c2e";
    ctx.stroke();
  });
}

export function useGestureInput(mode: GestureMode | null, screen: string, training: boolean) {
  const preview = useRef<HTMLCanvasElement>(null);
  const [hint, setHint] = useState("");
  const series = useRef(new SqueezeSeries());
  const origin = useRef<{focus: Element | null; scope: ParentNode} | null>(null);
  const wrist = useRef<{x:number; y:number} | null>(null);
  const [trial, setTrial] = useState("");
  useEffect(() => {
    if (!mode) return;
    const reset = () => {
      series.current.reset();
      origin.current = null;
      wrist.current = null;
      clearHighlight();
    };
    const prepare = () => {
      if (training) return;
      const items = controls();
      const active = document.activeElement;
      if (items.length && !series.current.engaged && (!active || !items.some(el => el === active))) highlight(items[0]);
    };
    // После перехода ждём монтирования нового экрана, без клика.
    const timer = requestAnimationFrame(prepare);
    const interrupt = () => { cancelAnimationFrame(timer); reset(); };
    document.addEventListener("visibilitychange", interrupt);
    document.addEventListener("keydown", interrupt, true);
    document.addEventListener("pointerdown", interrupt, true);
    return () => {
      cancelAnimationFrame(timer);
      document.removeEventListener("visibilitychange", interrupt);
      document.removeEventListener("keydown", interrupt, true);
      document.removeEventListener("pointerdown", interrupt, true);
      reset();
      setTrial("");
      setHint("");
    };
  }, [mode, screen, training]);

  const read = useCallback(({landmarks, aspect, t}: PoseFrame) => {
    if (!mode) return;
    if (preview.current) drawHand(preview.current, {landmarks, aspect, t});
    const seq = series.current;
    const prev = wrist.current;
    const p = landmarks?.[0];
    const jump = prev && p && Math.hypot((prev.x-p.x)*aspect,prev.y-p.y) > .22;
    const signal = jump ? "lost" : handSignal(landmarks ?? undefined, aspect, mode);
    wrist.current = signal === "lost" ? null : p ?? null;
    const scope = gestureScope(), focus = document.activeElement;
    if (seq.engaged && origin.current && (scope !== origin.current.scope || focus !== origin.current.focus)) {
      seq.reset();
      origin.current = null;
    }
    if (!seq.engaged) origin.current = {focus, scope};
    const result = seq.update(signal, t);
    setHint(signal === "lost" ? "Покажите одну кисть целиком" :
      seq.closed ? "Разожмите пальцы" :
      seq.pending ? "Сжатий: " + seq.pending + " · ждём" :
      signal === "between" ? "Раскройте ладонь" :
      training ? "Кисть видна. Попробуйте жест" : "1 — дальше · 2 — нажать");
    if (!result) return;
    if (result === "cancel") { setHint("Серия отменена"); return; }
    if (training) {
      setTrial(result === "next" ? "Одно сжатие · переход" : "Два сжатия · нажатие");
      return;
    }
    if (origin.current?.scope === gestureScope()) gestureCommand(result, origin.current.focus);
  }, [mode, training]);
  return { hint, trial, read, preview };
}
