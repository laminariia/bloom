"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { Camera, Check, Pause, Play, X, ShieldCheck, SkipForward, Volume2 } from "lucide-react";
import type { ActionId, Arm, Calibration as Cal, MovementId } from "@/types";
import {
  EXERCISES, SCENARIOS, actionById, exerciseById, scenarioSteps, taskRule, type ScenarioConfig,
} from "@/config/exercises";
import { useGarden } from "@/hooks/useGarden";
import type { PoseFrame, Register } from "@/hooks/usePoseDetection";
import { useExercise } from "@/hooks/useExercise";
import { useExerciseVoice } from "@/hooks/useExerciseVoice";
import { measure, syntheticPose, testCalibration, type Frame, type Landmark, type Quality } from "@/services/movementAnalyzer";
import { completeScenario, completeTask, type RewardEvent } from "@/services/rewardService";
import { setState } from "@/services/storage";
import { armName, qualityHint, spokenInstruction } from "@/lib/hints";
import { APPLE, BELT, CAN, LEAF, cupPattern } from "@/lib/patterns";
import type { Overlay } from "@/lib/arOverlay";
import { CameraView } from "@/components/CameraView";
import { ExerciseDemo } from "@/components/ExerciseDemo";
import { Stitches } from "@/components/Stitches";
import { RewardModal } from "@/components/RewardModal";
import { SafetyButton } from "@/components/SafetyButton";
import { PositionCheck } from "@/components/PositionCheck";
import { Calibration } from "@/components/Calibration";
import { ArmMeter, RepChecks } from "@/components/RepProgress";
import { useHandsControl, useHandsFree } from "@/components/HandsFree";

/** Камера — первой: дальше всё можно делать поднятой рукой, не подходя к экрану. */
type Step = "camera" | "arm" | "position" | "choose" | "calibrate" | "play";

const TITLES: Record<Step, string> = {
  arm: "Подготовка",
  camera: "Камера",
  position: "Положение",
  choose: "Выберите разминку",
  calibrate: "Настройка",
  play: "",
};

/** Передышка между шагами разминки; потом следующий шаг начинается сам. */
const REST_MS = 10000;

const SCENES = SCENARIOS.filter((s) => scenarioSteps(s).length > 0);
const APPROVED = EXERCISES.filter((e) => e.enabled).every((e) => e.approvedBySpecialist);

export default function SessionPage() {
  const router = useRouter();
  const garden = useGarden();
  const hands = useHandsFree();
  const cam = hands.cam;
  const [test, setTest] = useState(false);
  const [step, setStep] = useState<Step>("camera");
  const [armPick, setArmPick] = useState<Arm | null>(null);
  const arm: Arm = armPick ?? garden.arm ?? "left";
  const [scenario, setScenario] = useState<ScenarioConfig>(SCENES[0]);
  const steps = useMemo(() => scenarioSteps(scenario), [scenario]);
  const [idx, setIdx] = useState(0);
  const action = actionById(steps[idx] ?? steps[0]);
  const movement = action.movement;
  const exercise = exerciseById(movement);
  /** Калибровки, подтверждённые в этом занятии (заново или «оставить прошлую»). */
  const [cals, setCals] = useState<Partial<Record<MovementId, Cal>>>({});
  const cal = cals[movement] ?? null;
  const rule = useMemo(() => taskRule(exercise, action, cal), [exercise, action, cal]);
  const [reward, setReward] = useState<{ event: RewardEvent; last: boolean; done: ActionId[] } | null>(null);
  const [quality, setQuality] = useState<Quality | null>(null);
  const [testAmount, setTestAmount] = useState(0);
  const session = useRef({ startedAt: "", reps: 0, tasks: [] as ActionId[], movements: [] as MovementId[] });
  /** Шаги текущей разминки, сделанные до конца, и капли за неё. */
  const run = useRef({ done: [] as ActionId[], drops: 0 });
  useEffect(() => { session.current.startedAt = new Date().toISOString(); }, []);

  // Тестовый режим включается явно: /session?test=1 или ссылкой на шаге камеры.
  // Если камера уже разрешена, она включается сама — не нужно подходить и нажимать.
  const startCam = cam.start;
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("test") === "1") {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- чтение URL после гидратации
      setTest(true);
      setStep("arm");
      return;
    }
    navigator.permissions
      ?.query({ name: "camera" as PermissionName })
      .then((p) => { if (p.state === "granted") startCam(); })
      .catch(() => {});
  }, [startCam]);

  // Камера включилась — выбираем руку (уже можно рукой, без касаний).
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- реакция на внешнее событие камеры
    if (step === "camera" && cam.status === "active") setStep("arm");
  }, [step, cam.status]);

  /* Маршрутизация кадров: один поток позы, потребитель зависит от шага. */
  const landmarksRef = useRef<Landmark[] | null>(null);
  const consumer = useRef<((f: PoseFrame) => void) | null>(null);
  const register = useCallback<Register>((fn) => {
    consumer.current = fn;
    return () => { if (consumer.current === fn) consumer.current = null; };
  }, []);
  const ctx = useRef({ arm, movement, test: testAmount });
  useEffect(() => { ctx.current = { arm, movement, test: testAmount }; });
  const dispatch = useCallback((f: PoseFrame) => {
    landmarksRef.current = f.landmarks;
    const c = ctx.current;
    setQuality(measure(c.movement, f.landmarks, c.arm, f.aspect, exerciseById(c.movement).minVisibility).quality);
    consumer.current?.(f);
  }, []);
  const poseStatus = hands.poseStatus;
  const { listen, release } = hands;
  useEffect(() => { if (!test) return listen(dispatch); }, [test, listen, dispatch]);

  useEffect(() => {
    if (!test || step === "arm") return;
    const id = setInterval(() => {
      const c = ctx.current;
      dispatch({ landmarks: syntheticPose(c.movement, c.arm, c.test), t: performance.now(), aspect: 1 });
    }, 33);
    return () => clearInterval(id);
  }, [test, step, dispatch]);

  /* Шаг разминки */
  const idxRef = useRef(idx);
  const stepsRef = useRef(steps);
  const beginRef = useRef<(i: number) => void>(() => {});
  const finishStep = useCallback((a: ActionId, clean: boolean, completed: boolean) => {
    const r = run.current;
    let ev: RewardEvent | null = null;
    if (completed) {
      setState((s) => {
        const t = completeTask(s, a, clean);
        ev = t.event;
        return t.state;
      });
      r.done.push(a);
      r.drops += ev!.drops;
      session.current.tasks.push(a);
      const mv = actionById(a).movement;
      if (!session.current.movements.includes(mv)) session.current.movements.push(mv);
    }
    const last = idxRef.current >= stepsRef.current.length - 1;
    if (last && !r.done.length) return setStep("choose"); // всё пропущено — просто к выбору
    if (last) {
      setState((s) => {
        const t = completeScenario(s, r.drops);
        ev = t.event;
        return t.state;
      });
    }
    if (ev) setReward({ event: ev, last, done: [...r.done] });
    else beginRef.current(idxRef.current + 1); // пропущенный шаг без награды — сразу следующий
  }, []);

  const taskRef = useRef({ action: action.id, rule });
  useEffect(() => { taskRef.current = { action: action.id, rule }; });
  const ex = useExercise(exercise, rule, cal, (f: Frame, pause) => {
    session.current.reps++;
    const t = taskRef.current;
    if (f.reps >= t.rule.reps) {
      pause();
      setTimeout(() => finishStep(t.action, f.clean, true), 1000); // дать доиграть анимации
    }
  });

  useEffect(() => {
    if (step === "play" && !reward) return register(ex.handle);
  }, [step, reward, ex.handle, register]);

  /* Предмет в руке и цель поверх камеры. */
  const overlay = useRef<Overlay | null>(null);
  useEffect(() => {
    overlay.current = step === "play" && cal ? { action: action.id, kind: action.kind, arm, cal, rule, frame: ex.frame } : null;
  });

  const canSpeak = step === "play" && !reward && !ex.paused && (test || (cam.status === "active" && poseStatus !== "error"));
  const { automatic, error: voiceError, speak, stop: stopVoice, toggle: toggleVoice } = useExerciseVoice(
    spokenInstruction(action.id, arm),
    step === "play" && !reward ? `${scenario.id}:${idx}` : null,
    canSpeak,
  );

  const finish = useCallback(() => {
    stopVoice();
    release(); // на ноутбуке камера остаётся: в саду тоже можно управлять рукой
    const s = session.current;
    if (s.reps > 0 || s.tasks.length) {
      setState((g) => ({
        ...g,
        sessions: [
          ...g.sessions,
          {
            id: s.startedAt, startedAt: s.startedAt, endedAt: new Date().toISOString(), arm,
            reps: s.reps, tasks: s.tasks, movements: s.movements, scenario: scenario.id, test,
          },
        ].slice(-200),
      }));
    }
    router.push("/");
  }, [stopVoice, release, arm, test, router, scenario.id]);

  const play = () => {
    ex.resetReps();
    ex.resume();
    setTestAmount(0);
    setStep("play");
  };

  /** Начать шаг i: если движение ещё не настроено в этом занятии — сначала калибровка. */
  const begin = (i: number) => {
    const mv = actionById(stepsRef.current[i]).movement;
    setIdx(i);
    setTestAmount(0);
    if (cals[mv]) play();
    else if (test) {
      setCals((c) => ({ ...c, [mv]: testCalibration(mv, arm) }));
      play();
    } else setStep("calibrate");
  };
  useEffect(() => { idxRef.current = idx; stepsRef.current = steps; beginRef.current = begin; });

  const startScenario = (s: ScenarioConfig) => {
    setScenario(s);
    stepsRef.current = scenarioSteps(s);
    run.current = { done: [], drops: 0 };
    begin(0);
  };

  // После калибровки или смены шага анализатор пересоздаётся; сбрасываем его повторы.
  useEffect(() => {
    if (step === "play") ex.resetReps();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- только при смене калибровки или задания
  }, [cal, rule]);

  const chooseArm = (a: Arm) => {
    setArmPick(a);
    setCals({});
    setState((s) => ({ ...s, arm: a }));
    setStep(test ? "choose" : "position");
  };

  const onCalibrated = useCallback((c: Cal) => {
    setCals((all) => ({ ...all, [c.movement]: c }));
    setState((s) => ({ ...s, calibrations: { ...s.calibrations, [c.movement]: c } }));
    setStep("play");
  }, []);

  // В задании качество — от анализатора: он меряет от плеч в покое и не теряет руку, когда она закрыла плечо.
  const q = step === "play" && ex.frame && ex.frame.phase !== "paused" ? ex.frame.quality : quality;
  const tracking = test ? "ok" : cam.status !== "active" || poseStatus !== "ready" ? "idle" : q === "ok" ? "ok" : "lost";
  const showCamera = step === "position" || step === "calibrate" || step === "play";
  /** Управление поднятой рукой — на экранах выбора и в окнах между шагами, но не во время движения. */
  const handsFree =
    !test && cam.status === "active" && poseStatus === "ready" &&
    (step === "arm" || step === "choose" || (step === "play" && (!!reward || ex.paused)));
  useHandsControl({
    cursor: handsFree,
    screen: `${step}-${idx}-${reward ? "reward" : ""}-${ex.paused}`,
    mirror: !(showCamera && !test),
  });
  const reps = ex.frame?.reps ?? 0;

  const voiceToggle = (
    <button
      className={`btn min-h-14 px-4 max-sm:w-full ${automatic ? "btn-primary" : "btn-quiet"}`}
      type="button"
      aria-label="Автоозвучка упражнений"
      aria-pressed={automatic}
      onClick={toggleVoice}
    >
      <Volume2 className="size-6" aria-hidden /> Автоозвучка: {automatic ? "вкл." : "выкл."}
    </button>
  );
  const cameraBox = (
    <div className="grid gap-3">
      <CameraView
        setVideo={test ? undefined : cam.setVideo}
        synthetic={test}
        landmarksRef={landmarksRef}
        arm={arm}
        tracking={tracking}
        overlay={overlay}
        hint={test ? null : poseStatus === "loading" ? "Загружаем распознавание…" : poseStatus === "error" ? "Не удалось загрузить распознавание. Проверьте интернет." : qualityHint(q ?? undefined, arm)}
        className="aspect-[4/3] w-full"
      />
      {test && <TestControls amount={testAmount} onChange={setTestAmount} />}
    </div>
  );

  return (
    <div className="min-h-dvh">
      {test && (
        <p className="bg-rose px-4 py-2 text-center text-base font-semibold text-white">
          Тестовый режим: камера выключена, движение задаётся ползунком и не распознаётся
        </p>
      )}
      <header className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-4 sm:flex-nowrap sm:px-6">
        <button className="btn btn-quiet min-h-14 px-4 text-lg" onClick={finish} aria-label="Завершить занятие">
          <X className="size-6" aria-hidden /> <span className="sm:hidden">Выйти</span><span className="hidden sm:inline">Завершить</span>
        </button>
        <h1 className={`order-last basis-full text-xl font-bold sm:order-none sm:basis-auto ${step === "play" ? "" : "max-sm:sr-only"}`}>
          {step === "play" || step === "calibrate" ? scenario.title : TITLES[step]}
        </h1>
        <SafetyButton onOpen={() => { stopVoice(); ex.pause(); }} onStop={finish} />
      </header>

      <main className="mx-auto max-w-6xl px-4 pb-10 sm:px-6">
        <AnimatePresence
          mode="wait"
          onExitComplete={() => {
            // После прокрутки к карточке или кнопке пропуска покажем управление озвучкой.
            if (step === "choose" || step === "play") window.scrollTo(0, 0);
          }}
        >
          <motion.div
            key={step === "play" ? `play-${idx}` : step}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
          >
            {step === "arm" && (
              <section className="mx-auto grid min-h-[calc(100dvh-9rem)] max-w-3xl content-center pb-10">
                <h2 className="text-3xl font-bold sm:text-4xl">Какой рукой будем заниматься?</h2>
                <p className="mt-2 text-xl text-ink-soft">Выберите руку, которую тренируете.</p>
                <div className="mt-6 grid gap-4 sm:grid-cols-2">
                  {(["left", "right"] as Arm[]).map((a) => (
                    <button
                      key={a}
                      onClick={() => chooseArm(a)}
                      aria-pressed={arm === a && (armPick !== null || garden.arm !== null)}
                      className={`linen flex flex-col items-center gap-3 p-6 text-2xl font-bold transition-transform active:scale-[0.98] ${garden.arm === a ? "bg-leaf-soft" : ""}`}
                    >
                      <ArmFigure arm={a} />
                      {a === "left" ? "Левая рука" : "Правая рука"}
                    </button>
                  ))}
                </div>
                <p className="mt-6 flex items-start gap-3 text-lg text-ink-soft">
                  <ShieldCheck className="mt-0.5 size-6 shrink-0 text-leaf" aria-hidden />
                  Двигайтесь медленно и только без боли. Остановиться можно в любой момент.
                </p>
              </section>
            )}

            {step === "camera" && (
              <section className="linen mx-auto max-w-2xl p-7 sm:p-10">
                <Camera className="size-12 text-leaf" aria-hidden />
                <h2 className="mt-4 text-3xl font-bold">Нужна камера</h2>
                <p className="mt-3 text-xl leading-relaxed">
                  По камере приложение видит, как вы двигаетесь. Видео обрабатывается только на этом
                  устройстве, никуда не отправляется и не сохраняется.
                </p>
                <p className="mt-3 text-xl leading-relaxed">
                  Включите камеру здесь, а дальше можно не подходить к экрану: кнопки нажимаются поднятой рукой.
                </p>
                <CameraStatusText status={cam.status} />
                <button
                  className="btn btn-primary mt-7 w-full"
                  disabled={cam.status === "requesting"}
                  onClick={async () => {
                    await cam.start();
                  }}
                >
                  {cam.status === "denied" || cam.status === "error" ? "Попробовать снова" : "Включить камеру"}
                </button>
                <button className="mt-5 text-base font-semibold text-ink-soft underline underline-offset-4" onClick={() => { setTest(true); setStep("arm"); }}>
                  Нет камеры? Тестовый режим без распознавания
                </button>
              </section>
            )}

            {step === "play" && !reward && (
              <div className="mb-4 flex flex-wrap items-center gap-2">
                <button className="btn btn-quiet min-h-14 px-4 max-sm:w-full" type="button" onClick={speak} disabled={!canSpeak}>
                  <Volume2 className="size-6" aria-hidden /> Прослушать упражнение
                </button>
                {voiceToggle}
                {voiceError && <p role="status" className="basis-full text-ink-soft">{voiceError}</p>}
              </div>
            )}

            {showCamera && (
              <div className={`grid gap-5 ${step === "play" ? "md:grid-cols-[1.3fr_1fr]" : "md:grid-cols-[1.2fr_1fr]"}`}>
                {step === "play" ? (
                  <section className="linen order-2 p-5 sm:p-7">
                    <StepTrail steps={steps} idx={idx} />
                    <div className="mt-5 flex items-center gap-4">
                      <ExerciseDemo movement={movement} arm={arm} className="h-28 w-auto shrink-0" />
                      <div>
                        <h2 className="text-3xl font-bold">{action.title}</h2>
                        <p className="mt-1 text-xl leading-snug">{action.story}</p>
                      </div>
                    </div>
                    <div className="mt-5">
                      <RepChecks reps={reps} total={rule.reps} streak={ex.frame?.streak ?? 0} />
                    </div>
                    <div className="mt-5">
                      <ArmMeter
                        rule={rule}
                        kind={action.kind}
                        cue={action.holdCue}
                        frame={ex.paused && reps < rule.reps ? { ...(ex.frame ?? emptyFrame), phase: "paused" } : ex.frame}
                      />
                    </div>
                    {ex.frame?.otherArmActive && (
                      <p className="mt-4 rounded-2xl bg-sun-soft px-4 py-3 text-lg font-semibold">
                        Сейчас считается только {armName(arm)} рука
                      </p>
                    )}
                    <div className="mt-6 grid grid-cols-2 gap-3">
                      <button className="btn btn-quiet" onClick={ex.paused ? ex.resume : ex.pause}>
                        {ex.paused ? <Play className="size-6" aria-hidden /> : <Pause className="size-6" aria-hidden />}
                        {ex.paused ? "Продолжить" : "Пауза"}
                      </button>
                      <button className="btn btn-quiet" onClick={() => { ex.pause(); finishStep(action.id, false, false); }}>
                        <SkipForward className="size-6" aria-hidden />
                        Пропустить
                      </button>
                    </div>
                  </section>
                ) : (
                  <section className="linen order-2 p-6 sm:p-8 md:order-1">
                    {step === "position" ? (
                      <>
                        <h2 className="text-3xl font-bold">Проверим положение</h2>
                        <p className="mb-5 mt-3 text-xl leading-relaxed">
                          Сядьте прямо лицом к камере, примерно в метре от неё. В кадре должны быть лицо, плечи и {armName(arm)} рука целиком.
                        </p>
                        <PositionCheck arm={arm} register={register} onReady={() => setStep("choose")} />
                      </>
                    ) : (
                      <Calibration
                        key={movement}
                        arm={arm}
                        exercise={exercise}
                        previous={garden.calibrations[movement]}
                        register={register}
                        onDone={onCalibrated}
                      />
                    )}
                  </section>
                )}
                <div className={`grid content-start gap-4 ${step === "play" ? "order-1" : "order-1 md:order-2"}`}>
                  <div className="relative">
                    {cameraBox}
                    {step === "play" && ex.paused && !reward && reps < rule.reps && (
                      <div className="absolute inset-x-0 top-0 grid aspect-[4/3] place-items-center rounded-[1.25rem] bg-linen/80 text-3xl font-bold">Пауза</div>
                    )}
                  </div>
                </div>
              </div>
            )}

            {step === "choose" && (
              <section>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h2 className="text-3xl font-bold sm:text-4xl">Какую разминку сделаем?</h2>
                  {voiceToggle}
                </div>
                <p className="mt-2 text-xl text-ink-soft">
                  Каждая разминка — несколько разных движений подряд, как обычные дела. Предметы воображаемые, держите руку пустой.
                </p>
                <div className="mt-6 grid gap-4 lg:grid-cols-3">
                  {SCENES.map((s) => (
                    <button
                      key={s.id}
                      onClick={() => startScenario(s)}
                      className="linen flex flex-col gap-4 p-6 text-left transition-transform active:scale-[0.98]"
                    >
                      <span>
                        <span className="block text-2xl font-bold">{s.title}</span>
                        <span className="mt-1 block text-lg leading-snug text-ink-soft">{s.story}</span>
                      </span>
                      <ol className="grid gap-2">
                        {scenarioSteps(s).map((a, i) => (
                          <li key={a} className="flex items-center gap-3 rounded-xl bg-aida px-3 py-2">
                            <ActionIcon action={a} className="h-9 w-12 shrink-0" />
                            <span className="text-lg font-semibold">
                              <span className="tabular text-ink-soft">{i + 1}.</span> {actionById(a).title}
                            </span>
                          </li>
                        ))}
                      </ol>
                      <span className="btn btn-primary mt-auto w-full">Начать</span>
                    </button>
                  ))}
                </div>
                {!APPROVED && (
                  <p className="mt-6 text-base text-ink-soft">
                    Параметры стандартные. Какие движения делать, сколько повторов и как долго держать, должен подобрать ваш реабилитолог.
                  </p>
                )}
              </section>
            )}
          </motion.div>
        </AnimatePresence>
      </main>

      {reward && (
        <RewardModal
          event={reward.event}
          garden={garden}
          title={reward.last ? "Разминка пройдена" : `Готово: ${action.title.toLowerCase()}`}
          done={reward.last ? reward.done.map((a) => actionById(a).title) : undefined}
          more={reward.last ? "Ещё разминка" : `Дальше: ${actionById(steps[idx + 1]).title.toLowerCase()}`}
          autoMs={reward.last ? undefined : REST_MS}
          onMore={() => {
            setReward(null);
            if (reward.last) setStep("choose");
            else begin(idx + 1);
          }}
          onFinish={finish}
        />
      )}
    </div>
  );
}

const emptyFrame: Frame = {
  quality: "ok", phase: "rest", value: null, progress: 0, hold: 0, reps: 0, streak: 0, clean: true, counted: false, otherArmActive: false,
};

const ICON: Record<ActionId, string[]> = { drink: cupPattern(3, "b"), water: CAN, apple: APPLE, leaf: LEAF, belt: BELT };

function ActionIcon({ action, className = "" }: { action: ActionId; className?: string }) {
  const p = ICON[action];
  return (
    <svg viewBox={`-4 -4 ${p[0].length * 10 + 8} ${p.length * 10 + 8}`} className={className} aria-hidden>
      <Stitches pattern={p} />
    </svg>
  );
}

/** Шаги разминки: сделанные — с галочкой, текущий выделен. */
function StepTrail({ steps, idx }: { steps: ActionId[]; idx: number }) {
  return (
    <ol className="flex flex-wrap gap-2" aria-label={`Шаг ${idx + 1} из ${steps.length}`}>
      {steps.map((a, i) => (
        <li
          key={a}
          aria-current={i === idx ? "step" : undefined}
          className={`flex items-center gap-2 rounded-full px-3 py-1.5 text-base font-semibold ${
            i < idx ? "bg-leaf-soft text-leaf-deep" : i === idx ? "bg-ink text-white" : "bg-aida text-ink-soft"
          }`}
        >
          {i < idx ? <Check className="size-5" strokeWidth={3} aria-hidden /> : <span className="tabular">{i + 1}</span>}
          <span className={i === idx ? "" : "max-sm:sr-only"}>{actionById(a).title}</span>
        </li>
      ))}
    </ol>
  );
}

function CameraStatusText({ status }: { status: string }) {
  const map: Record<string, string> = {
    requesting: "Разрешите доступ к камере в окошке браузера.",
    denied: "Доступ к камере запрещён. Разрешите его в настройках браузера (значок слева от адреса) и попробуйте снова.",
    unavailable: "Камера не найдена. Подключите камеру или откройте Bloom на телефоне.",
    error: "Камера занята другой программой или не запустилась. Закройте видеозвонки и попробуйте снова.",
  };
  if (!map[status]) return null;
  return (
    <p role="status" className="mt-5 rounded-2xl bg-sun-soft p-4 text-lg">
      {map[status]}
    </p>
  );
}

function ArmFigure({ arm }: { arm: Arm }) {
  // Зеркально, как в камере: левая рука человека — слева на экране.
  const left = arm === "left";
  return (
    <svg viewBox="0 0 120 120" className="h-28 w-auto" aria-hidden>
      <g stroke="#8a9a8c" strokeWidth={8} strokeLinecap="round" fill="none">
        <circle cx={60} cy={26} r={14} strokeWidth={6} stroke="#1d3a2a" />
        <path d="M36 52 H84 M60 52 V104" stroke="#1d3a2a" />
        <path d={left ? "M84 52 V96" : "M36 52 V96"} />
      </g>
      <path d={left ? "M36 52 L14 86" : "M84 52 L106 86"} stroke="#2f6b34" strokeWidth={11} strokeLinecap="round" />
    </svg>
  );
}

function TestControls({ amount, onChange }: { amount: number; onChange: (n: number) => void }) {
  const pct = Math.round(amount * 100);
  return (
    <div className="linen p-5">
      <label htmlFor="test-amount" className="block text-lg font-semibold">
        Тест: положение руки <span className="tabular">{pct}%</span> диапазона
      </label>
      <input
        id="test-amount"
        type="range"
        min={0}
        max={120}
        value={pct}
        onChange={(e) => onChange(Number(e.target.value) / 100)}
        className="mt-3 h-10 w-full accent-[var(--color-leaf)]"
      />
      <p className="mt-1 text-base text-ink-soft">0% — рука в покое, 100% — личный максимум из калибровки.</p>
    </div>
  );
}
