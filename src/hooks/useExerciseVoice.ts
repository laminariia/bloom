"use client";

import type { ActionId, Arm, MovementId } from "@/types";
import { useCallback, useEffect, useRef, useState } from "react";

export type VoiceClip = `${ActionId}-${Arm}` | "rest" | `range-${MovementId}`;

type VoicePack = { version: 1; tracks: Partial<Record<VoiceClip, string>> };
let voicePack: Promise<VoicePack> | undefined;

function loadVoicePack() {
  voicePack ??= fetch(`${process.env.NEXT_PUBLIC_BASE_PATH ?? ""}/voice/ru.json`).then(async (response) => {
    if (!response.ok) throw new Error("Voice pack unavailable");
    const pack = await response.json() as VoicePack;
    if (pack.version !== 1 || !pack.tracks || typeof pack.tracks !== "object") throw new Error("Invalid voice pack");
    return pack;
  }).catch((err: unknown) => { voicePack = undefined; throw err; });
  return voicePack;
}

export function useExerciseVoice(cue: string, clip: VoiceClip, exerciseKey: string | null, canSpeak: boolean) {
  const [automatic, setAutomatic] = useState(false);
  const [error, setError] = useState("");
  const request = useRef(0);
  const audio = useRef<HTMLAudioElement | null>(null);
  const current = useRef<SpeechSynthesisUtterance | null>(null);
  const pending = useRef<number | null>(null);
  const lastAutomatic = useRef<string | null>(null);

  const stop = useCallback(() => {
    request.current++;
    if (pending.current !== null) {
      window.clearTimeout(pending.current);
      pending.current = null;
    }
    const player = audio.current;
    if (player) {
      audio.current = null;
      player.onerror = player.onended = null;
      player.pause();
      player.removeAttribute("src");
      player.load();
    }
    if (!current.current) return;
    current.current = null;
    window.speechSynthesis.cancel();
  }, []);

  const speakOffline = useCallback(() => {
    if (document.hidden) return;
    const engine = window.speechSynthesis;
    if (!engine || typeof window.SpeechSynthesisUtterance !== "function") {
      setError("Запись недоступна. Упражнение описано на экране.");
      return;
    }
    // Use only an installed Russian voice; do not send instructions to a network voice.
    const voice = engine.getVoices().find((v) => v.localService && /^ru(?:[-_]|$)/i.test(v.lang));
    if (!voice) {
      setError("Не найден русский голос на устройстве. Добавьте его в настройках системы и попробуйте снова.");
      return;
    }
    setError("");
    const line = new window.SpeechSynthesisUtterance(cue);
    line.voice = voice;
    line.lang = "ru-RU";
    line.rate = 1;
    const done = () => {
      if (current.current === line) current.current = null;
    };
    line.onend = done;
    const failed = () => {
      if (current.current !== line) return;
      done();
      setError("Не удалось воспроизвести подсказку. Попробуйте нажать «Прослушать» ещё раз.");
    };
    line.onerror = failed;
    current.current = line;
    try {
      engine.speak(line);
    } catch {
      failed();
    }
  }, [cue]);

  const speak = useCallback(() => {
    if (!canSpeak || document.hidden) return;
    stop();
    setError("");
    // Файл содержит только стандартную подсказку. Параметры занятия в URL не попадают.
    const id = request.current;
    void loadVoicePack().then((pack) => {
      if (id !== request.current || document.hidden) return;
      const track = pack.tracks[clip];
      if (!track) { speakOffline(); return; }
      const player = new Audio();
      audio.current = player;
      player.dataset.bloomClip = clip;
      const fallback = () => {
        if (audio.current !== player) return;
        stop();
        speakOffline();
      };
      player.onended = () => {
        if (audio.current === player) audio.current = null;
      };
      player.onerror = fallback;
      player.src = `data:audio/mpeg;base64,${track}`;
      void player.play().catch(fallback);
    }).catch(() => {
      if (id === request.current) speakOffline();
    });
  }, [canSpeak, clip, speakOffline, stop]);

  const toggle = useCallback(() => {
    setError("");
    if (automatic) stop();
    if (!automatic) void loadVoicePack().catch(() => {});
    setAutomatic(!automatic);
  }, [automatic, stop]);

  useEffect(() => {
    if (!automatic || !exerciseKey) lastAutomatic.current = null;
    if (!canSpeak) return;
    if (automatic && exerciseKey && lastAutomatic.current !== exerciseKey) {
      // Wait for the new exercise to render; do not announce on every camera frame.
      pending.current = window.setTimeout(() => {
        pending.current = null;
        lastAutomatic.current = exerciseKey;
        speak();
      }, 0);
    }
    // A manual replay also belongs to this step, including when auto-play is off.
    return stop;
  }, [automatic, canSpeak, exerciseKey, speak, stop]);

  useEffect(() => {
    // Браузер может вернуть список системных голосов с задержкой.
    window.speechSynthesis?.getVoices();
    const hide = () => { if (document.hidden) stop(); };
    document.addEventListener("visibilitychange", hide);
    window.addEventListener("pagehide", stop);
    return () => {
      document.removeEventListener("visibilitychange", hide);
      window.removeEventListener("pagehide", stop);
      stop();
    };
  }, [stop]);

  return { automatic, error, speak, stop, toggle };
}
