"use client";
import { useEffect, useState } from "react";
import { createCamera, type CameraStatus } from "@/services/camera";

export type { CameraStatus } from "@/services/camera";

function requestCamera() {
  return navigator.mediaDevices?.getUserMedia?.({
    video: { facingMode: "user", width: { ideal: 640 }, height: { ideal: 480 } },
    audio: false,
  });
}

/** Камера запрашивается только при вызове start(), все окна пользуются одним потоком. */
export function useCamera() {
  const [status, setStatus] = useState<CameraStatus>("idle");
  const [camera] = useState(() => createCamera(requestCamera, setStatus));
  useEffect(() => camera.bind(window), [camera]);

  const { start, stop, video, setVideo } = camera;
  return { setVideo, video, status, start, stop };
}
