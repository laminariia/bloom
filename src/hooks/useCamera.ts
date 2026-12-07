"use client";
import { useCallback, useEffect, useRef, useState } from "react";

export type CameraStatus = "idle" | "requesting" | "active" | "denied" | "unavailable" | "error";

/**
 * Камера включается только по явному вызову start() и гасится по stop().
 * Один поток можно показывать в нескольких окнах сразу: маленькое зеркало и большое окно занятия.
 */
export function useCamera() {
  const videos = useRef(new Set<HTMLVideoElement>());
  const streamRef = useRef<MediaStream | null>(null);
  const [status, setStatus] = useState<CameraStatus>("idle");

  const attach = useCallback((v: HTMLVideoElement) => {
    if (streamRef.current && v.srcObject !== streamRef.current) {
      v.srcObject = streamRef.current;
      v.play().catch(() => {});
    }
  }, []);

  const stop = useCallback(() => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    videos.current.forEach((v) => (v.srcObject = null));
    setStatus("idle");
  }, []);

  const start = useCallback(async () => {
    if (streamRef.current) return; // уже включена — второй поток не нужен
    if (!navigator.mediaDevices?.getUserMedia) {
      setStatus("unavailable");
      return;
    }
    setStatus("requesting");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "user", width: { ideal: 640 }, height: { ideal: 480 } },
        audio: false,
      });
      streamRef.current = stream;
      videos.current.forEach(attach);
      setStatus("active");
    } catch (e) {
      const name = (e as DOMException)?.name;
      setStatus(name === "NotAllowedError" || name === "SecurityError" ? "denied" : name === "NotFoundError" ? "unavailable" : "error");
    }
  }, [attach]);

  /** Ref-колбэк для <video>: окно может появиться позже потока (смена экрана). */
  const setVideo = useCallback(
    (el: HTMLVideoElement | null) => {
      if (!el) return;
      videos.current.add(el);
      attach(el);
      return () => { videos.current.delete(el); };
    },
    [attach],
  );

  /** Любое окно, где уже идёт картинка, — с него распознаётся поза. */
  const video = useCallback(() => {
    for (const v of videos.current) if (v.readyState >= 2 && v.videoWidth > 0) return v;
    return null;
  }, []);

  useEffect(() => () => streamRef.current?.getTracks().forEach((t) => t.stop()), []);

  return { setVideo, video, status, start, stop };
}
