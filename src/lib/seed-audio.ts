import type { FarmCropId } from "@/services/farm";

type Voice = [start: number, duration: number, frequency: number, level: number, tone?: "bell" | "air", endFrequency?: number];

const common: Voice[] = [
  [.43, .22, 540, .048, "air", 1350],
  [.62, .38, 493.88, .09, "bell"],
  [.84, .37, 739.99, .055, "bell"],
];

const cues: Record<FarmCropId, { title: number; score: Voice[] }> = {
  strawberry: { title: .95, score: common },
  starfruit: { title: .95, score: common },
  sunflower: {
    title: 1.65,
    score: [
      [.7, .32, 640, .06, "air", 1800],
      [.85, .43, 349.23, .075, "bell"],
      [.98, .43, 523.25, .064, "bell"],
      [1.12, .44, 698.46, .065, "bell"],
      [1.30, .56, 880, .074, "bell"],
      [1.53, .37, 1046.5, .05, "bell"],
    ],
  },
  frost: {
    title: 2.8,
    score: [
      [.78, .4, 800, .075, "air", 3100],
      [1.12, 1.5, 220, .047],
      [1.27, .51, 659.25, .076, "bell"],
      [1.59, .58, 987.77, .063, "bell"],
      [1.96, .63, 1318.51, .055, "bell"],
      [2.20, .9, 440, .087, "bell"],
      [2.48, .62, 783.99, .056, "bell"],
    ],
  },
  lantern: {
    title: 2.8,
    score: [
      [.76, .45, 350, .067, "air", 1100],
      [1.16, 1.8, 130.81, .057],
      [1.25, .53, 261.63, .083, "bell"],
      [1.54, .55, 311.13, .072, "bell"],
      [1.91, .53, 392, .08, "bell"],
      [2.20, 1.0, 523.25, .084, "bell"],
      [2.55, .58, 698.46, .056, "bell"],
    ],
  },
  orbit: {
    title: 5.1,
    score: [
      [.87, .39, 450, .066, "air", 900],
      [1.11, 1.44, 147, .085, undefined, 52],
      [1.14, 1.41, 780, .13, "air", 155],
      [1.39, .91, 329.63, .045, undefined, 110],
      [2.9, .7, 108, .14, undefined, 55],
      [2.9, .84, 320, .11, "air", 1100],
      [2.94, 2.36, 82.41, .105],
      [2.98, 2.31, 123.47, .084],
      [3.03, 2.29, 164.81, .09],
      [3.14, 2.23, 196, .073],
      [3.28, 2.14, 246.94, .062],
      [4.19, 1.25, 369.99, .066, "bell"],
      [4.52, .97, 493.88, .061, "bell"],
      [4.89, .68, 659.25, .048, "bell"],
    ],
  },
};

function synthesize(score: Voice[], elapsed: number, buffer: AudioBuffer) {
  const rate = buffer.sampleRate;
  const samples = buffer.getChannelData(0);
  let seed = 117;
  for (const [start, duration, hz, level, tone, endHz] of score) {
    const first = Math.max(0, Math.ceil((start - elapsed) * rate));
    const last = Math.min(samples.length, Math.ceil((start + duration - elapsed) * rate));
    let noise = 0;
    for (let i = first; i < last; ++i) {
      const t = i / rate + elapsed - start;
      const fraction = t / duration;
      const attack = Math.min(1, t / (tone === "bell" ? .028 : .12));
      const decay = (1 - fraction) ** (tone === "bell" ? 2.3 : 1.5);
      const phase = 2 * Math.PI * t * (hz + ((endHz ?? hz) - hz) * fraction / 2);
      let signal = Math.sin(phase);
      if (tone === "bell") {
        signal = .75 * signal + .19 * Math.sin(2.01 * phase) + .06 * Math.sin(3.03 * phase);
      } else if (tone === "air") {
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
        const cutoff = hz + ((endHz ?? hz) - hz) * fraction;
        const sample = seed / 2147483648 - 1;
        noise += Math.min(.9, 2 * Math.PI * cutoff / rate) * (sample - noise);
        signal = noise * 1.4;
      } else {
        signal = .9 * signal + .1 * Math.sin(2 * phase);
      }
      samples[i] += level * Math.max(0, attack) * decay * signal;
    }
  }
}

const noop = () => {};

export function playSeedAudio(kind: FarmCropId, elapsed = 0): () => void {
  const { score, title } = cues[kind];
  if (!Number.isFinite(elapsed) || elapsed >= title || typeof AudioContext === "undefined") return noop;
  elapsed = Math.max(0, elapsed);
  let context: AudioContext | undefined;
  try {
    context = new AudioContext();
    const audio = context;
    const duration = Math.max(...score.map(([start, length]) => start + length)) - elapsed;
    const rate = audio.sampleRate;
    const buffer = audio.createBuffer(1, Math.ceil(duration * rate), rate);
    synthesize(score, elapsed, buffer);
    const gain = audio.createGain();
    const source = audio.createBufferSource();
    source.buffer = buffer;
    source.connect(gain).connect(audio.destination);
    const start = audio.currentTime + .008;
    gain.gain.setValueAtTime(0, start);
    gain.gain.linearRampToValueAtTime(.68, start + .035);
    source.start(start);

    let timer: ReturnType<typeof setTimeout>;
    let closed = false;
    const close = () => {
      if (closed) return;
      closed = true;
      clearTimeout(timer);
      void audio.close().catch(noop);
    };
    source.onended = close;
    timer = setTimeout(close, (duration + .26) * 1000);
    void audio.resume().catch(close);

    return () => {
      if (closed) return;
      if (audio.state !== "running") { close(); return; }
      const now = audio.currentTime;
      gain.gain.cancelScheduledValues(now);
      gain.gain.setTargetAtTime(0, now, .012);
      clearTimeout(timer);
      timer = setTimeout(close, 65);
    };
  } catch {
    if (context) void context.close().catch(noop);
    return noop;
  }
}
