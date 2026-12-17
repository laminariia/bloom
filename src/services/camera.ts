export type CameraStatus = "idle" | "requesting" | "active" | "denied" | "unavailable" | "error";

function stopTracks(stream: MediaStream) {
  for (const track of stream.getTracks()) track.stop();
}

function failure(reason: unknown): CameraStatus {
  switch ((reason as DOMException)?.name) {
    case "SecurityError":
    case "NotAllowedError": return "denied";
    case "NotFoundError": return "unavailable";
    default: return "error";
  }
}

/** Один владелец потока на всё приложение. Смена окна видео сама по себе камеру не выключает. */
export function createCamera(
  request: () => Promise<MediaStream> | undefined,
  report: (status: CameraStatus) => void,
) {
  const videos = new Set<HTMLVideoElement>();
  let stream: MediaStream | null = null;
  let pending: Promise<void> | null = null;
  let generation = 0;
  let suspended = false;

  function finish(status: CameraStatus) {
    // У getUserMedia нет отмены диалога. Позднее разрешение даст поток уже прошлому запросу.
    generation++;
    pending = null;
    const previous = stream;
    stream = null;
    if (previous) {
      for (const track of previous.getTracks()) track.removeEventListener("ended", ended);
      stopTracks(previous);
      for (const v of videos) if (v.srcObject === previous) v.srcObject = null;
    }
    report(status);
  }

  function ended() {
    finish("unavailable");
  }

  function stop() {
    finish("idle");
  }

  function attach(v: HTMLVideoElement) {
    const source = stream;
    if (!source || v.srcObject === source) return;
    try {
      v.srcObject = source;
      v.play().catch(() => {
        // Смена экрана может прервать play() у уже снятого окна.
        if (stream === source && videos.has(v) && v.paused) finish("error");
      });
    } catch {
      finish("error");
    }
  }

  function setVideo(el: HTMLVideoElement | null) {
    if (!el) return;
    videos.add(el);
    attach(el);
    return () => {
      videos.delete(el);
      const previous = stream;
      // React может сразу вернуть тот же элемент с новым ref. Не перезапускаем видео на каждом рендере.
      queueMicrotask(() => {
        if (previous && !videos.has(el) && el.srcObject === previous) el.srcObject = null;
      });
    };
  }

  function video() {
    if (!stream) return null;
    for (const v of videos) {
      if (v.srcObject === stream && v.readyState >= 2 && v.videoWidth > 0) return v;
    }
    return null;
  }

  function start(): Promise<void> {
    if (suspended || stream) return Promise.resolve();
    if (pending) return pending;
    const id = ++generation;
    let result: Promise<MediaStream> | undefined;
    try {
      result = request();
    } catch (error) {
      finish(failure(error));
      return Promise.resolve();
    }
    if (!result) {
      finish("unavailable");
      return Promise.resolve();
    }
    report("requesting");
    pending = result.then((acquired) => {
      if (generation !== id) {
        stopTracks(acquired);
        return;
      }
      pending = null;
      stream = acquired;
      if (!acquired.getVideoTracks().some((track) => track.readyState === "live")) {
        finish("unavailable");
        return;
      }
      for (const track of acquired.getTracks()) track.addEventListener("ended", ended);
      for (const v of videos) attach(v);
      if (stream === acquired) report("active");
    }).catch((error) => {
      if (generation === id) finish(failure(error));
    });
    return pending;
  }

  function bind(page: EventTarget) {
    const hide = () => { suspended = true; stop(); };
    const show = () => { suspended = false; };
    show();
    page.addEventListener("pagehide", hide);
    page.addEventListener("pageshow", show);
    return () => {
      page.removeEventListener("pagehide", hide);
      page.removeEventListener("pageshow", show);
      hide();
    };
  }

  return { start, stop, video, setVideo, bind };
}
