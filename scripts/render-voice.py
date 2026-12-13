"""Offline build helper for Bloom's fixed prompts. See public/voice/NOTICE.md."""

import argparse
import base64
import hashlib
import json
from pathlib import Path
import subprocess

import numpy as np
import torch

# Model-specific alphabet and speaker from Silero's v5_cis_base_jit notebook.
DIGEST = "d7d361caf78b8480bcd65a0c367af665a2bf6f06c8507306e3781dc7c6ce781b"
SYMBOLS = "|||!'+,-.:;?hабвгдежзийклмнопрстуфхцчшщъыьэюяёєіїјўґғҕҗҙқҝҡңҥҫүұҳҷҹһӑӗәӝӟӣӥӧөӯӱӳӵӏ—… "
SPEAKER = 37  # ru_oksana
RATE = 48_000


# A plus marks the stressed vowel for this Russian model.
def lines():
    yield "rest", "Уд+обно опуст+ите р+уку. Рассл+абьте е+ё и поб+удьте в пок+ое."
    moves = {
        "abduction": "М+едленно отвед+ите р+уку в ст+орону.",
        "flexion": "М+едленно подним+ите р+уку п+еред соб+ой.",
        "handToMouth": "М+едленно поднес+ите к+исть ко рт+у.",
        "crossReach": "М+едленно провед+ите рук+ой ч+ерез гр+удь.",
    }
    for move, text in moves.items():
        yield f"range-{move}", text + " Т+олько наск+олько уд+обно и без б+оли. Ненад+олго задерж+ите р+уку."

    for side, arm, shoulder, hip in [
        ("left", "Л+евая", "пр+авом", "пр+авого"),
        ("right", "Пр+авая", "л+евом", "л+евого"),
    ]:
        actions = {
            "drink": "Предст+авьте стак+ан. П+ить не н+ужно. Согн+ите л+окоть и поднес+ите пуст+ую р+уку ко рт+у.",
            "water": "Предст+авьте л+ейку. Отвед+ите пуст+ую р+уку в ст+орону, б+удто полив+аете гр+ядку.",
            "apple": "Предст+авьте +яблоко п+еред соб+ой. Подним+ите прям+ую р+уку впер+ёд, наск+олько уд+обно.",
            "leaf": f"Предст+авьте лист+ок на {shoulder} плеч+е. Протян+ите р+уку ч+ерез гр+удь в ст+орону листк+а и опуст+ите е+ё.",
            "belt": f"Предст+авьте рем+ень безоп+асности. Провед+ите пуст+ой рук+ой ч+ерез гр+удь в ст+орону {hip} бедр+а.",
        }
        for action, text in actions.items():
            if action != "leaf":
                text += " Задерж+ите и опуст+ите р+уку."
            yield f"{action}-{side}", f"{arm} рук+а. {text} Дв+игайтесь т+олько без б+оли."


def shorten_pauses(samples):
    """Keep the natural pace of words, shortening only long gaps between phrases."""
    frame = RATE // 100  # 10 ms
    blocks = samples[:len(samples) // frame * frame].reshape(-1, frame)
    voiced = np.flatnonzero(np.max(np.abs(blocks), axis=1) > 0.005)
    if not len(voiced) or not np.isfinite(samples).all():
        raise ValueError("Empty or invalid synthesis")
    keep = np.ones(len(samples), dtype=bool)
    for i in np.flatnonzero(np.diff(voiced) > 70):
        # Retain 560 ms of quiet, preserving the beginning and end of each gap.
        keep[(voiced[i] + 29) * frame:(voiced[i + 1] - 28) * frame] = False
    return samples[keep]


@torch.inference_mode()
def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("model", type=Path, help="Official v5_cis_base_nostress.jit")
    parser.add_argument("output", type=Path, help="Directory for the 15 MP3 files")
    args = parser.parse_args()
    if hashlib.sha256(args.model.read_bytes()).hexdigest() != DIGEST:
        raise ValueError("Unexpected model hash. Check the pinned Silero version.")
    torch.set_num_threads(3)
    torch.manual_seed(1)
    model = torch.jit.load(str(args.model), map_location="cpu").eval()
    args.output.mkdir(parents=True, exist_ok=True)
    tracks = {}
    for name, prompt in lines():
        ids = [2, *(SYMBOLS.index(char) for char in prompt.lower()), 1]
        samples = model(torch.tensor([ids]), torch.tensor([SPEAKER])).flatten().numpy()
        samples = shorten_pauses(samples)
        track = args.output / f"{name}.mp3"
        subprocess.run([
            "ffmpeg", "-v", "error", "-f", "f32le", "-ar", str(RATE), "-ac", "1", "-i", "pipe:0",
            "-af", "highpass=f=55,loudnorm=I=-18:TP=-2:LRA=7", "-ar", "24000",
            "-c:a", "libmp3lame", "-b:a", "64k", "-map_metadata", "-1", "-y", str(track),
        ], check=True, input=samples.astype("<f4", copy=False).tobytes())
        tracks[name] = base64.b64encode(track.read_bytes()).decode("ascii")
        print(f"{name}: {len(samples) / RATE:.1f} s", flush=True)
    pack = json.dumps({"version": 1, "tracks": tracks}, separators=(",", ":"))
    (args.output / "ru.json").write_text(pack + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()
