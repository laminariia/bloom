"use client";

import { useCallback, useEffect, useRef, useState } from "react";

export function useExerciseVoice(cue: string, exerciseKey: string | null, canSpeak: boolean) {
  const [automatic, setAutomatic] = useState(false);
  const [error, setError] = useState("");
  const current = useRef<SpeechSynthesisUtterance | null>(null);
  const lastAutomatic = useRef<string | null>(null);

  const stop = useCallback(() => {
    if (!current.current) return;
    current.current = null;
    window.speechSynthesis.cancel();
  }, []);

  const speak = useCallback(() => {
    if (!canSpeak || document.hidden) return;
    stop();
    const engine = window.speechSynthesis;
    if (!engine || typeof window.SpeechSynthesisUtterance !== "function") {
      setError("Этот браузер не поддерживает озвучку.");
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
    line.rate = 0.9;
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
  }, [canSpeak, cue, stop]);

  const toggle = useCallback(() => {
    setError("");
    if (automatic) stop();
    setAutomatic(!automatic);
  }, [automatic, stop]);

  useEffect(() => {
    if (!exerciseKey) lastAutomatic.current = null;
    if (!canSpeak) {
      stop();
      return;
    }
    if (automatic && exerciseKey && lastAutomatic.current !== exerciseKey) {
      lastAutomatic.current = exerciseKey;
      // Wait for the new exercise to render; do not announce on every camera frame.
      const timer = window.setTimeout(speak, 0);
      return () => {
        window.clearTimeout(timer);
        stop();
      };
    }
  }, [automatic, canSpeak, exerciseKey, speak, stop]);

  useEffect(() => {
    // Prime the browser's voice list on entry.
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
