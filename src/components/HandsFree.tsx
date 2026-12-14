"use client";
import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { CameraOff, Hand } from "lucide-react";
import { useCamera, type CameraStatus } from "@/hooks/useCamera";
import { usePoseDetection, type PoseFrame, type PoseStatus } from "@/hooks/usePoseDetection";
import { isDemoSession } from "@/lib/demoSession";
import type { Landmark } from "@/services/movementAnalyzer";
import { CameraView } from "./CameraView";
import { HandCursor } from "./HandCursor";

/** Что разрешает экран. Без настройки (сад, прогресс) кружок и зеркало включены. */
export interface HandsControl {
  cursor: boolean;
  /** Смена экрана: руки надо опустить, прежде чем нажимать снова. */
  screen: string;
  /** Маленькое зеркало не нужно, когда на экране большое окно камеры. */
  mirror: boolean;
}

interface Ctx {
  cam: ReturnType<typeof useCamera>;
  poseStatus: PoseStatus;
  retryPose: () => void;
  /** Кадры позы для страницы (получатель один). Возвращает отписку. */
  listen: (fn: (f: PoseFrame) => void) => () => void;
  setControl: (c: HandsControl | null) => void;
  /** Конец занятия: камера остаётся для управления рукой, если оно нужно. */
  release: () => void;
}

const HandsFreeContext = createContext<Ctx | null>(null);

/** "off" — человек сам выключил управление рукой. */
const OFF_KEY = "bloom.handsFree";

/** Управление рукой в меню — на ноутбуке и планшете; телефон и так в руке. */
function wanted() {
  try {
    return matchMedia("(min-width: 640px)").matches && localStorage.getItem(OFF_KEY) !== "off";
  } catch {
    return false;
  }
}

const cameraAllowed = () => !isDemoSession();

/**
 * Камера, поза и кружок управления — одни на всё приложение: в саду, в прогрессе и в занятии.
 * Камера не гаснет при переходе между экранами, поэтому от меню до конца занятия можно ни разу
 * не подойти к ноутбуку. Пока она включена, в углу всегда видно маленькое зеркало.
 */
export function HandsFreeProvider({ children }: { children: React.ReactNode }) {
  const cam = useCamera(cameraAllowed);
  const path = usePathname();
  const landmarksRef = useRef<Landmark[] | null>(null);
  const aspectRef = useRef(4 / 3);
  const page = useRef<((f: PoseFrame) => void) | null>(null);
  const onFrame = useCallback((f: PoseFrame) => {
    landmarksRef.current = f.landmarks;
    aspectRef.current = f.aspect;
    page.current?.(f);
  }, []);
  const { status: poseStatus, retry: retryPose } = usePoseDetection(cam.video, cam.status === "active", onFrame);
  const [control, setControl] = useState<HandsControl | null>(null);

  // Камера уже разрешена и управление не выключали — включаем сами, подходить не нужно.
  const { start, stop } = cam;
  useEffect(() => {
    if (!cameraAllowed() || !wanted()) return;
    let current = true;
    navigator.permissions
      ?.query({ name: "camera" as PermissionName })
      .then((p) => { if (current && p.state === "granted") start(); })
      .catch(() => {});
    return () => { current = false; };
  }, [start]);

  const listen = useCallback((fn: (f: PoseFrame) => void) => {
    page.current = fn;
    return () => { if (page.current === fn) page.current = null; };
  }, []);
  const release = useCallback(() => { if (!wanted()) stop(); }, [stop]);

  const turnOn = () => {
    try { localStorage.removeItem(OFF_KEY); } catch {}
    start();
  };
  const turnOff = () => {
    try { localStorage.setItem(OFF_KEY, "off"); } catch {}
    stop();
  };

  const active = cam.status === "active";
  return (
    <HandsFreeContext.Provider value={{ cam, poseStatus, retryPose, listen, setControl, release }}>
      {children}
      {active && (control?.mirror ?? true) && (
        <div className="fixed z-40 flex flex-col items-center gap-2 max-sm:left-1/2 max-sm:top-2 max-sm:-translate-x-1/2 sm:bottom-5 sm:left-5">
          <CameraView
            setVideo={cam.setVideo}
            landmarksRef={landmarksRef}
            arm="left"
            tracking="ok"
            plain
            className="size-14 rounded-full! border-4 border-leaf sm:size-28"
          />
          {!control && (
            <button className="btn btn-quiet min-h-12 gap-2 px-4 text-base max-sm:hidden" onClick={turnOff}>
              <CameraOff className="size-5" aria-hidden /> Выключить
            </button>
          )}
        </div>
      )}
      {!active && !control && (
        <button
          className="btn btn-quiet fixed bottom-5 left-5 z-40 min-h-14 px-5 text-lg max-sm:hidden"
          disabled={cam.status === "requesting"}
          onClick={turnOn}
        >
          <Hand className="size-6" aria-hidden /> {TURN_ON[cam.status]}
        </button>
      )}
      <HandCursor
        enabled={active && poseStatus === "ready" && (control?.cursor ?? true)}
        screen={control?.screen ?? path}
        quiet={!control}
        landmarksRef={landmarksRef}
        aspectRef={aspectRef}
      />
    </HandsFreeContext.Provider>
  );
}

const TURN_ON: Record<CameraStatus, string> = {
  idle: "Управлять рукой",
  requesting: "Разрешите камеру…",
  active: "",
  denied: "Камера запрещена в браузере",
  unavailable: "Камера не найдена",
  error: "Камера занята, ещё раз",
};

export function useHandsFree() {
  const ctx = useContext(HandsFreeContext);
  if (!ctx) throw new Error("useHandsFree вне HandsFreeProvider");
  return ctx;
}

/** Экран сам решает, когда можно управлять рукой (во время движения — нельзя). */
export function useHandsControl({ cursor, screen, mirror }: HandsControl) {
  const { setControl } = useHandsFree();
  useEffect(() => { setControl({ cursor, screen, mirror }); }, [setControl, cursor, screen, mirror]);
  useEffect(() => () => setControl(null), [setControl]);
}
