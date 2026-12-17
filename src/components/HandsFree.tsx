"use client";
import { createContext, useCallback, useContext, useEffect, useRef, useState, type MouseEvent } from "react";
import { createPortal } from "react-dom";
import { usePathname } from "next/navigation";
import { CameraOff, Hand, MousePointer2, Pointer, HandGrab, ArrowLeft } from "lucide-react";
import { useCamera } from "@/hooks/useCamera";
import { usePoseDetection, type PoseFrame, type PoseStatus } from "@/hooks/usePoseDetection";
import { useGestureInput } from "@/hooks/useGestureInput";
import type { GestureMode } from "@/lib/gestures";
import type { Landmark } from "@/services/movementAnalyzer";
import { HandCursor } from "./HandCursor";
import gardenDialog from "./GardenDialog.module.css";

export interface HandsControl { cursor: boolean; screen: string; mirror: boolean }
type Mode = GestureMode | "dwell";
interface Ctx {
  mountCursorHost: (host: HTMLElement) => () => void;
  cam: ReturnType<typeof useCamera>;
  poseStatus: PoseStatus;
  detectionError?: string;
  retry: () => void;
  listen: (fn: (f: PoseFrame) => void) => () => void;
  setControl: (c: HandsControl | null) => void;
  release: () => void;
  turnOff: () => void;
  settings: (event?: MouseEvent<HTMLButtonElement>) => void;
  mode: Mode | null;
  hint: string;
}
const HandsFreeContext = createContext<Ctx | null>(null);
const options = [
  {id:"pinch", label:"Щипок", icon:Pointer, text:"Соедините большой и указательный пальцы, затем разведите."},
  {id:"palm", label:"Ладонь", icon:HandGrab, text:"Мягко согните пальцы к ладони и раскройте её. Сила сжатия не важна."},
  {id:"dwell", label:"Курсор", icon:MousePointer2, text:"Опустите руки. Поднимите одну и наведите кружок на кнопку на 1,6 секунды. Чтобы нажать снова, опустите руку."},
] as const;
export const privacy = "Видео остаётся на устройстве и не записывается. MediaPipe может отправлять Google технические метрики.";

// Top-layer dialogs stay accessible while their visible layer follows the garden frame.
export function pinDialogToGarden(dialog: HTMLDialogElement) {
  const frame = dialog.closest("[data-garden-frame]") ?? document.querySelector("[data-garden-frame]");
  if (!frame) return () => {};
  const sync = () => {
    const rect = frame.getBoundingClientRect();
    const root = document.documentElement;
    const left = Math.max(0, rect.left);
    const top = Math.max(0, rect.top);
    dialog.style.setProperty("--garden-dialog-left", left + "px");
    dialog.style.setProperty("--garden-dialog-top", top + "px");
    dialog.style.setProperty("--garden-dialog-width", Math.max(0, Math.min(root.clientWidth, rect.right) - left) + "px");
    dialog.style.setProperty("--garden-dialog-height", Math.max(0, Math.min(root.clientHeight, rect.bottom) - top) + "px");
  };
  sync();
  dialog.setAttribute("data-garden-dialog", "");
  const observer = new ResizeObserver(sync);
  observer.observe(frame);
  window.addEventListener("resize", sync);
  window.addEventListener("scroll", sync, { capture: true, passive: true });
  return () => {
    observer.disconnect();
    window.removeEventListener("resize", sync);
    window.removeEventListener("scroll", sync, true);
    dialog.removeAttribute("data-garden-dialog");
  };
}

export function HandsFreeProvider({ children }: { children: React.ReactNode }) {
  const cam = useCamera();
  const {stop, setVideo} = cam;
  const path = usePathname().replace(/\/$/, "") || "/";
  const [control, setControl] = useState<HandsControl | null>(null);
  const [mode, setMode] = useState<Mode | null>(null);
  const [choice, setChoice] = useState<Mode>("pinch");
  const [open, setOpen] = useState(false);
  const [cursorHosts, setCursorHosts] = useState<{ node: HTMLElement }[]>([]);
  const cursorHost = cursorHosts.at(-1)?.node;
  const mountCursorHost = useCallback((node: HTMLElement) => {
    const entry = { node };
    setCursorHosts(hosts => [...hosts, entry]);
    return () => setCursorHosts(hosts => hosts.filter(host => host !== entry));
  }, []);
  const dialog = useRef<HTMLDialogElement>(null);
  const settingsOpener = useRef<{ button: HTMLButtonElement; scope: Element | null } | null>(null);
  const active = cam.status === "active";
  const menu = open || !control || control.cursor;
  const screen = open ? "settings" : control?.screen ?? path;
  const gesture = active && menu && mode !== "dwell" ? mode : null;
  const {read, hint, trial, preview} = useGestureInput(gesture, screen, open);
  const landmarksRef = useRef<Landmark[] | null>(null);
  const aspectRef = useRef(4 / 3);
  const page = useRef<((f: PoseFrame) => void) | null>(null);
  const onFrame = useCallback((f: PoseFrame) => {
    landmarksRef.current = f.landmarks;
    aspectRef.current = f.aspect;
    page.current?.(f);
  }, []);
  const {status: poseStatus, error: detectionError, retry} = usePoseDetection(cam.video, !active ? "off" : gesture ? "hand" : "pose", gesture ? read : onFrame);
  const listen = useCallback((fn: (f: PoseFrame) => void) => {
    page.current = fn;
    return () => { if (page.current === fn) page.current = null; };
  }, []);
  const turnOff = useCallback(() => {
    setMode(null);
    stop();
  }, [stop]);
  const release = useCallback(() => {
    if (!mode || !active) turnOff();
  }, [mode, active, turnOff]);
  // Возврат браузером, включая уход во время запроса камеры.
  useEffect(() => {
    if (path !== "/session" && !mode && (active || cam.status === "requesting")) stop();
    if (!["/", "/session", "/progress"].includes(path)) stop();
  }, [path, active, mode, cam.status, stop]);
  useEffect(() => {
    const element = dialog.current;
    if (!open || !element) return;
    const unpin = pinDialogToGarden(element);
    element.showModal();
    return () => {
      element.close();
      unpin();
    };
  }, [open]);
  const settings = (event?: MouseEvent<HTMLButtonElement>) => {
    const button = event?.currentTarget ?? document.activeElement;
    settingsOpener.current = button instanceof HTMLButtonElement
      ? { button, scope: button.closest("[data-garden-frame], header, main") }
      : null;
    if (mode) setChoice(mode);
    setOpen(true);
  };
  const closeSettings = () => {
    dialog.current?.close();
    setOpen(false);
    const opener = settingsOpener.current;
    // Changing camera status can replace the button that opened native settings.
    requestAnimationFrame(() => {
      if (document.activeElement !== document.body || dialog.current?.open || !opener) return;
      const target = opener.button.isConnected ? opener.button :
        opener.scope?.querySelector<HTMLButtonElement>("[data-camera-settings]");
      target?.focus({ preventScroll: true });
    });
  };
  const cancel = () => { turnOff(); closeSettings(); };
  const status = detectionError ?? (
    poseStatus === "loading" ? "Загружаем распознавание…" :
    cam.status === "denied" ? "Браузер запретил доступ. Разрешите камеру в настройках сайта или используйте кнопки." :
    cam.status === "unavailable" || cam.status === "error" ? "Камера недоступна. Проверьте подключение или используйте кнопки." :
    cam.status === "requesting" ? "Ждём разрешения камеры…" : "");
  const cursor = <HandCursor enabled={active && poseStatus === "ready" && menu && mode === "dwell"}
    screen={screen} quiet={!control} landmarksRef={landmarksRef} aspectRef={aspectRef}/>;
  return (
    <HandsFreeContext.Provider value={{cam,poseStatus,detectionError,retry,listen,setControl,release,turnOff,settings,mode,mountCursorHost,hint: status || (gesture ? hint : "")}}>
      {children}
      <dialog ref={dialog} aria-modal={open || undefined} aria-labelledby="hands-title" onCancel={e => {e.preventDefault(); cancel();}}
        className={gardenDialog.frame + " " + gardenDialog.settings + " linen m-auto max-h-[92dvh] w-[min(94vw,40rem)] overflow-y-auto text-ink backdrop:bg-ink/50"}>
        {open && <div className={gardenDialog.settingsPanel + " p-5 sm:p-8"}>
          <div className={gardenDialog.settingsHeader + " sticky top-0 z-10 flex items-center bg-linen justify-between gap-2"}>
            <h2 id="hands-title" className="text-2xl font-bold sm:text-3xl">Управление рукой</h2>
            <button className="grid size-14 shrink-0 place-items-center rounded-2xl bg-aida" aria-label="Закрыть и выключить камеру" onClick={cancel}><ArrowLeft aria-hidden/></button>
          </div>
          <p className="mt-2">Можно любой рукой. Во время упражнения жесты отключены.</p>
          <div className="my-4 flex flex-wrap gap-2 max-sm:[&_.btn]:min-w-22 max-sm:[&_.btn]:flex-col max-sm:[&_.btn]:gap-1 max-sm:[&_.btn]:px-1 max-sm:[&_.btn]:py-3">
            {options.map(({id,label,icon:Icon}) => (
              <button key={id} aria-pressed={choice === id}
                className={`btn min-h-14 flex-1 gap-2 px-3 text-lg ${choice === id ? "btn-primary" : "bg-aida"}`}
                onClick={() => {setChoice(id); if (active && mode) setMode(id);}}>
                <Icon aria-hidden className="size-6"/>{label}
              </button>
            ))}
          </div>
          <p className="text-xl font-semibold">{options.find(o=>o.id===choice)?.text}</p>
          {choice !== "dwell" && <p className="mt-2">Один раз — дальше, два — нажать. Для возврата выберите «Назад». Неудобно? Смените жест.</p>}
          {active && mode ? <>
            <div className="my-4 flex flex-wrap items-center gap-4 rounded-2xl bg-aida p-3">
              <div className="relative mx-auto aspect-[4/3] w-full max-w-64 overflow-hidden rounded-xl bg-ink -scale-x-100">
                <video ref={setVideo} autoPlay muted playsInline className="size-full object-contain" />
                {choice !== "dwell" && <canvas ref={preview} width={512} height={384} className="absolute inset-0 size-full" aria-hidden />}
              </div>
              <div className="min-w-40 flex-1">
                <p className="font-bold">Камера включена</p>
                <p>{status || (choice === "dwell" ? "Наведите на «Готово»" : hint || "Раскройте ладонь")}</p>
                {choice !== "dwell" && <p role="status" className="font-semibold text-leaf-deep">{trial || "Проба без нажатий"}</p>}
              </div>
            </div>
            {detectionError
              ? <button className="btn btn-primary w-full" onClick={retry}>Повторить распознавание</button>
              : <button className="btn btn-primary w-full" disabled={poseStatus!=="ready"} onClick={closeSettings}>Готово</button>}
          </> : <>
            <p className="mt-3 text-ink-soft">Камера останется включённой в саду. {privacy}</p>
            {status && <p role="status" className="mt-3 rounded-2xl bg-sun-soft p-3">{status}</p>}
            <button className="btn btn-primary mt-4 w-full" disabled={cam.status==="requesting"}
              onClick={() => { setMode(choice); void cam.start(); }}>Включить и попробовать</button>
          </>}
          <p className="mt-3 text-ink-soft">Кнопки, касания и клавиатура доступны всегда.</p>
          <button className="btn mt-2 w-full bg-aida px-3" onClick={cancel}><ArrowLeft aria-hidden/>Назад без камеры</button>
        </div>}
        {open && cursor}
      </dialog>
      {!open && (cursorHost ? createPortal(cursor,cursorHost) : cursor)}
    </HandsFreeContext.Provider>
  );
}

export function useHandsFree() {
  const ctx = useContext(HandsFreeContext);
  if (!ctx) throw new Error("useHandsFree вне HandsFreeProvider");
  return ctx;
}

export function useHandsControl({ cursor, screen, mirror }: HandsControl) {
  const { setControl } = useHandsFree();
  useEffect(() => { setControl({ cursor, screen, mirror }); }, [setControl, cursor, screen, mirror]);
  useEffect(() => () => setControl(null), [setControl]);
}

export function CameraTools({session = false, mirror = true}: {session?:boolean; mirror?:boolean}) {
  const {cam,mode,turnOff,settings,hint} = useHandsFree();
  const {setVideo} = cam;
  const active = cam.status === "active";
  if (!active && cam.status !== "requesting") return session ? null :
    <button className="btn btn-quiet min-h-14 gap-2 px-3 text-lg" data-camera-settings="" onClick={settings}>
      <Hand aria-hidden className="size-6 max-[410px]:hidden"/>Жесты
    </button>;
  return <div className="flex flex-wrap items-center justify-center gap-2 max-sm:mx-auto max-sm:gap-1">
    {active && mirror && <video ref={setVideo} autoPlay playsInline muted className="size-14 -scale-x-100 rounded-full bg-ink object-cover"/>}
    {(!session || mirror) && <button className="btn btn-quiet min-h-14 px-3 text-lg" data-camera-settings="" onClick={settings}>{mode ? "Жесты" : "Настроить жесты"}</button>}
    {mode && (mode !== "dwell" || hint) && mirror && <span className="order-last w-full text-center text-base font-semibold sm:w-64 sm:text-left">{hint || "1 — дальше · 2 — нажать"}</span>}
    <button className="btn btn-stop min-h-14 gap-2 px-3 text-lg" aria-label={active ? "Выключить камеру" : "Отменить запрос"} onClick={turnOff}>
      <CameraOff aria-hidden className="size-5"/>{active ? <><span className="sm:hidden">Выключить</span><span className="max-sm:hidden">Выключить камеру</span></> : "Отменить запрос"}
    </button>
  </div>;
}
