"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { Check, Pause, Play, X, ShieldCheck, SkipForward } from "lucide-react";
import type { ActionId, Arm, Calibration as Cal, MovementId } from "@/types";
import {
  EXERCISES, SCENARIOS, actionById, exerciseById, scenarioSteps, taskRule, type ScenarioConfig,
} from "@/config/exercises";
import { useGarden } from "@/hooks/useGarden";
import type { PoseFrame, Register } from "@/hooks/usePoseDetection";
import { useExercise } from "@/hooks/useExercise";
import { measure, syntheticPose, testCalibration, type Frame, type Landmark, type Quality } from "@/services/movementAnalyzer";
import { completeScenario, completeTask, type RewardEvent } from "@/services/rewardService";
import { setState } from "@/services/storage";
import { armName, qualityHint } from "@/lib/hints";
import { APPLE, BELT, CAN, LEAF, cupPattern } from "@/lib/patterns";
import type { Overlay } from "@/lib/arOverlay";
import { GardenGlyph } from "@/components/GardenGlyph";
import { CameraView } from "@/components/CameraView";
import { ExerciseDemo } from "@/components/ExerciseDemo";
import { Stitches } from "@/components/Stitches";
import { RewardModal } from "@/components/RewardModal";
import { SafetyButton } from "@/components/SafetyButton";
import { PositionCheck } from "@/components/PositionCheck";
import { Calibration } from "@/components/Calibration";
import { ArmMeter, RepChecks } from "@/components/RepProgress";
import { CameraTools, privacy, useHandsControl, useHandsFree } from "@/components/HandsFree";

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

const SCENES = SCENARIOS.filter((s) => scenarioSteps(s).length > 0).sort((a,b) => a.steps.length - b.steps.length);
const APPROVED = EXERCISES.filter((e) => e.enabled).every((e) => e.approvedBySpecialist);

export default function SessionPage() {
  const router = useRouter();
  const garden = useGarden();
  const hands = useHandsFree();
  const cam = hands.cam;
  const [test, setTest] = useState(false);
  const demoState = useRef(garden);
  const ended = useRef(false);
  const [doneSteps, setDoneSteps] = useState<ActionId[]>([]);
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
  const {turnOff} = hands;
  const enterTest = useCallback(() => {
    turnOff();
    setTest(true);
    setStep("arm");
  }, [turnOff]);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- тест задаётся в URL
    if (new URLSearchParams(window.location.search).get("test") === "1") enterTest();
  }, [enterTest]);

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
  const {poseStatus, detectionError, retry} = hands;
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
  const updateGarden = useCallback((change: (g: typeof garden) => typeof garden) => {
    if (!test) return setState(change);
    demoState.current = change(demoState.current);
  }, [test]);
  const finishStep = useCallback((a: ActionId, completed: boolean) => {
    const r = run.current;
    let ev: RewardEvent | null = null;
    if (completed) {
      updateGarden((s) => {
        const t = completeTask(s, a);
        ev = t.event;
        return t.state;
      });
      r.done.push(a);
      setDoneSteps([...r.done]);
      r.drops += ev!.drops;
      session.current.tasks.push(a);
      const mv = actionById(a).movement;
      if (!session.current.movements.includes(mv)) session.current.movements.push(mv);
    }
    const last = idxRef.current >= stepsRef.current.length - 1;
    if (last && !r.done.length) return setStep("choose"); // всё пропущено — просто к выбору
    if (last) ev = completeScenario(r.drops);
    if (ev) setReward({ event: ev, last, done: [...r.done] });
    else beginRef.current(idxRef.current + 1); // пропущенный шаг без награды — сразу следующий
  }, [updateGarden]);

  const taskRef = useRef({ action: action.id, rule });
  useEffect(() => { taskRef.current = { action: action.id, rule }; });
  const ex = useExercise(exercise, rule, cal, (f: Frame, pause) => {
    session.current.reps++;
    const t = taskRef.current;
    if (f.reps >= t.rule.reps) {
      pause();
      finishStep(t.action, true);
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

  const finish = useCallback(() => {
    if (ended.current) return;
    ended.current = true;
    release();
    const s = session.current;
    if (!test && (s.reps > 0 || s.tasks.length)) {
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
    router.replace("/");
  }, [release, arm, test, router, scenario.id]);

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
    setDoneSteps([]);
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
    if (!test) setState((s) => ({ ...s, arm: a }));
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
    !test && cam.status === "active" &&
    (step === "arm" || step === "choose" || (step === "play" && (!!reward || ex.paused)));
  useHandsControl({
    cursor: handsFree,
    screen: `${step}-${idx}-${reward ? "reward" : ""}-${ex.paused}`,
    mirror: !showCamera,
  });
  const reps = ex.frame?.reps ?? 0;
  useEffect(() => { window.scrollTo({top:0, behavior:"instant"}); }, [step, idx]);

  const disconnected = !test && step !== "camera" && cam.status !== "active";
  const {pause} = ex;
  useEffect(() => {
    if ((disconnected || detectionError) && step === "play" && !ex.paused) pause();
    const hide = () => { if (document.hidden && step === "play") pause(); };
    document.addEventListener("visibilitychange", hide);
    return () => document.removeEventListener("visibilitychange", hide);
  }, [disconnected, detectionError, step, pause, ex.paused]);
  const cameraBox = (
    <div className="grid gap-3">
      <CameraView
        setVideo={test ? undefined : cam.setVideo}
        synthetic={test}
        landmarksRef={landmarksRef}
        arm={arm}
        tracking={tracking}
        overlay={overlay}
        error={!!detectionError}
        hint={test || poseStatus !== "ready" ? null : qualityHint(q ?? undefined, arm)}
        className="aspect-[4/3] w-full"
      />
      {test && (
        <TestControls
          amount={testAmount}
          onChange={setTestAmount}
          phase={ex.paused ? "paused" : ex.frame?.phase ?? "rest"}
          reps={reps}
          total={rule.reps}
        />
      )}
    </div>
  );

  return (
    <div className="min-h-dvh">
      {test && (
        <p className="bg-rose px-4 py-2 text-center text-base font-semibold text-white">
          Тест · без камеры и записи прогресса
        </p>
      )}
      <header inert={!!reward} className="sticky top-0 z-30 mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2 bg-aida px-3 py-2 sm:px-6">
        <button className="btn btn-quiet min-h-14 px-4 max-sm:[&>svg]:hidden text-lg" onClick={finish} aria-label="Завершить занятие">
          <X className="size-6" aria-hidden /> <span className="sm:hidden">Выйти</span><span className="hidden sm:inline">Завершить</span>
        </button>
        <h1 className="text-xl font-bold max-sm:sr-only">
          {step === "play" || step === "calibrate" ? scenario.title : TITLES[step]}
        </h1>
        {step === "play" && !reward && !disconnected && <button data-first="" className="btn btn-primary min-h-14 px-2 text-lg md:hidden" onClick={ex.paused ? ex.resume : ex.pause}>
          {ex.paused ? "Продолжить" : "Пауза"}
        </button>}
        <SafetyButton onOpen={() => { ex.pause(); turnOff(); }} onStop={finish} />
        {!test && <CameraTools session mirror={!showCamera || !!reward || ex.paused}/>}
      </header>

      <main inert={!!reward} className="mx-auto max-w-6xl px-4 pb-10 sm:px-6">
        {detectionError && !disconnected && !test && (
          <section className="linen my-4 flex flex-wrap items-center gap-3 p-4">
            <p role="alert" className="min-w-[12rem] flex-1 text-lg font-semibold">{detectionError}</p>
            <button className="btn btn-primary min-h-14 px-4 text-lg" onClick={retry}>Повторить распознавание</button>
            {(step === "position" || step === "arm") &&
              <button className="btn btn-quiet min-h-14 px-4 text-lg" onClick={enterTest}>Попробовать без камеры</button>}
          </section>
        )}
        {disconnected ? (
          <section className="linen mx-auto mt-4 max-w-xl p-6">
            <h2 className="text-3xl font-bold">Камера выключена</h2>
            <p className="mt-3">Подсчёт остановлен. Можно вернуться на главную или снова включить камеру.</p>
            <CameraStatusText status={cam.status}/>
            <button className="btn btn-primary mt-5 w-full" disabled={cam.status==="requesting"} onClick={cam.start}>Включить камеру</button>
            <button className="btn btn-quiet mt-2 w-full" onClick={finish}>На главную</button>
          </section>
        ) : <AnimatePresence mode="wait">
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
                      data-first={a === "left" ? "" : undefined}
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
                <button className="mt-4 min-h-14 justify-self-start font-semibold text-leaf-deep underline" onClick={finish}>На главную</button>
                <p className="mt-3 flex items-start gap-3 text-lg text-ink-soft">
                  <ShieldCheck className="mt-0.5 size-6 shrink-0 text-leaf" aria-hidden />
                  Двигайтесь медленно и только без боли. Остановиться можно в любой момент.
                </p>
              </section>
            )}

            {step === "camera" && (
              <section className="linen mx-auto max-w-2xl p-7 sm:p-10">
                <div className="flex items-center gap-3 text-base font-semibold text-leaf-deep"><GardenGlyph name="sprout" />Bloom · Занятие</div>
                <h2 className="mt-4 text-3xl font-bold">Камера для занятия</h2>
                <p className="mt-3 text-xl">Камера помогает считать движения. Камера занятия выключится при выходе. Если включить жесты для сада, камера останется включённой до кнопки «Выключить камеру».</p>
                <p className="mt-3 text-ink-soft">{privacy}</p>
                <p className="mt-3 text-ink-soft">Чтобы сохранить выполненные повторы в истории, выйдите через «Завершить». Проба без камеры не меняет историю и сад.</p>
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
                <button className="btn mt-3 w-full bg-aida" disabled={cam.status === "requesting"} onClick={hands.settings}>
                  Настроить жесты и для сада
                </button>
                <button className="mt-4 min-h-14 text-lg font-semibold text-leaf-deep underline underline-offset-4" onClick={enterTest}>
                  Попробовать без камеры
                </button>
              </section>
            )}

            {showCamera && (
              <div className={`grid gap-5 ${step === "play" ? "md:grid-cols-[1.3fr_1fr]" : "md:grid-cols-[1.2fr_1fr]"}`}>
                {step === "play" ? (
                  <section className="linen order-2 p-5 sm:p-7 max-md:[&>div]:mt-3">
                    <StepTrail steps={steps} idx={idx} done={doneSteps} />
                    <div className="mt-5 flex items-center gap-4 max-md:gap-2">
                      <ExerciseDemo movement={movement} arm={arm} className="h-20 w-auto shrink-0 lg:h-28" />
                      <div>
                        <h2 className="text-2xl font-bold lg:text-3xl">{action.title}</h2>
                        <p className="mt-1 text-xl leading-snug">{test ? "В пробе двигайте ползунок. Повторять движение рукой не нужно." : action.story}</p>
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
                    <div className="mt-6 grid gap-3 [&_.btn]:px-2 max-md:rounded-2xl max-md:bg-linen max-md:py-1 md:grid-cols-2 max-md:[&_.btn]:text-lg max-lg:[&_.btn>svg]:hidden">
                      <button data-first="" className="btn btn-primary max-md:hidden" onClick={ex.paused ? ex.resume : ex.pause}>
                        {ex.paused ? <Play className="size-6" aria-hidden /> : <Pause className="size-6" aria-hidden />}
                        {ex.paused ? "Продолжить" : "Пауза"}
                      </button>
                      <button className="btn btn-quiet" onClick={() => { ex.pause(); finishStep(action.id, false); }}>
                        <SkipForward className="size-6" aria-hidden />
                        Пропустить
                      </button>
                    </div>
                    {ex.paused && !reward && <p role="status" className="mt-4">Отдыхайте сколько нужно. Сделанные повторы сохранятся.</p>}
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
                    {step === "calibrate" && <button className="btn btn-quiet mt-4 w-full" onClick={() => finishStep(action.id, false)}>Пропустить задание</button>}
                    {step === "position" && <button className="btn btn-quiet mt-4 w-full" onClick={() => setStep("arm")}>Назад к выбору руки</button>}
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
                {!doneSteps.length && <button className="min-h-14 font-semibold text-leaf-deep underline" onClick={() => setStep("arm")}>Назад к выбору руки</button>}
                <h2 className="text-3xl font-bold sm:text-4xl">Какую разминку сделаем?</h2>
                <p className="mt-2 text-xl text-ink-soft">
                  {test
                    ? "Без камеры вы управляете движением на экране с помощью ползунка."
                    : `Работает ${armName(arm)} рука. Представьте предметы, держите руку пустой. Любое задание можно пропустить.`}
                </p>
                {!APPROVED && <p className="mt-4 rounded-2xl bg-sun-soft px-5 py-3">Это прототип. Движения, повторы и время удержания нужно согласовать с вашим специалистом.</p>}
                <div className="mt-6 grid gap-4 lg:grid-cols-3">
                  {SCENES.map((s) => (
                    <button
                      data-first={s.id === "short" ? "" : undefined}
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

              </section>
            )}
          </motion.div>
        </AnimatePresence>}
      </main>

      {reward && (
        <RewardModal
          event={reward.event}
          title={reward.last ? "Итоги разминки" : "Задание выполнено"}
          done={reward.last ? reward.done.map((a) => actionById(a).title) : undefined}
          more={reward.last ? "Ещё разминка" : `Дальше: ${actionById(steps[idx + 1]).title.toLowerCase()}`}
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
function StepTrail({ steps, idx, done }: { steps: ActionId[]; idx: number; done: ActionId[] }) {
  return (
    <ol className="flex flex-wrap gap-2" aria-label={`Шаг ${idx + 1} из ${steps.length}`}>
      {steps.map((a, i) => (
        <li
          key={a}
          aria-current={i === idx ? "step" : undefined}
          className={`flex items-center gap-2 rounded-full px-3 py-1.5 text-base font-semibold ${
            done.includes(a) ? "bg-leaf-soft text-leaf-deep" : i === idx ? "bg-ink text-white" : "bg-aida text-ink-soft"
          }`}
        >
          {done.includes(a) ? <Check className="size-5" strokeWidth={3} aria-hidden /> : <span className="tabular">{i + 1}</span>}
          {i < idx && !done.includes(a) && <span className="sr-only">Пропущено</span>}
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

const trialHint: Record<Frame["phase"], string> = {
  rest: "Ведите ползунок вправо до цели.",
  raising: "Ведите ползунок вправо до цели.",
  holding: "Задержите ползунок на месте.",
  returning: "Верните ползунок влево, в начало.",
  over: "Сдвиньте ползунок чуть левее.",
  lost: "Верните ползунок в начало.",
  paused: "Чтобы продолжить, снимите паузу.",
};

function TestControls({ amount, onChange, phase, reps, total }: {
  amount: number;
  onChange: (n: number) => void;
  phase: Frame["phase"];
  reps: number;
  total: number;
}) {
  const pct = Math.round(amount * 100);
  return (
    <div className="linen p-5 max-sm:py-4">
      <div className="flex items-center justify-between gap-2 font-semibold tabular">
        <span aria-live="polite">Повторы {reps} из {total}</span>
        <span aria-hidden className="text-ink-soft">{pct}%</span>
      </div>
      <label htmlFor="test-amount" className="sr-only">Положение руки на экране</label>
      <input
        id="test-amount"
        type="range"
        aria-describedby="trial-hint"
        min={0}
        max={120}
        value={pct}
        disabled={phase === "paused"}
        onChange={(e) => onChange(Number(e.target.value) / 100)}
        className="block h-12 w-full accent-[var(--color-leaf)]"
      />
      <p id="trial-hint" role="status" className="text-lg font-semibold leading-snug text-leaf-deep">{trialHint[phase]}</p>
    </div>
  );
}
