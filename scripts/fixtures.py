"""Pinned public TensorFlow.js test clips and HaGRID examples, outside public/ and out/."""
from hashlib import sha256
from pathlib import Path
from urllib.request import urlopen

ROOT = Path(".bloom-cache/fixtures")
REV = "c731b9ebbd6f4c9e8bf99b0df76bbdbf9c25b07f"
FILES = {
    "gestures.png": "df9b8d15e352127f780f0e9f1de7a0f951c2a72192c14411a35603353dd2fed3",
    "asl_hand.25fps.mp4": "57c10fb1eb76639edf43e9675213dcc495c51851e32a3592cacaa9437be4f37e",
    "asl_hand.full.json": "34f5abb7ff4d35e2ab631760d10d9c12f982596d0a24961445dc020de69d46b4",
    "hands.jpg": "240c082e80128ff1ca8a83ce645e2ba4d8bc30f0967b7991cf5fa375bab489e1",
    "pose_1.mp4": "a581dd3c6495c4257a8f7756c6c59b445e8949eec0bc2637ba5283bfa7d71930",
    "pose_squats.full.json": "d951f67aa0bcc69cec683161ed407238a9fc5837d6d7d037a1d4f762a05a39b2",
    "pose_squats.mp4": "ea9151e447b301985d5d65666551ef863b369a2e0f3a71ddd58abef2e722f96a",
}

def prepare():
    ROOT.mkdir(exist_ok=True, parents=True)
    for name, digest in FILES.items():
        path = ROOT / name
        if path.exists() and sha256(path.read_bytes()).hexdigest() == digest:
            continue
        folder = "pose-detection" if name.startswith("pose") else "hand-pose-detection"
        url = f"https://raw.githubusercontent.com/tensorflow/tfjs-models/{REV}/{folder}/test_data/{name}"
        if name == "gestures.png":
            url = "https://raw.githubusercontent.com/hukenovs/hagrid/1f2ff7b2a6e648ad50328e565428bb1130cced01/images/gestures.png"
        with urlopen(url, timeout=45) as response:
            data = response.read()
        if sha256(data).hexdigest() != digest:
            raise ValueError("Unexpected hash: " + name)
        path.write_bytes(data)

if __name__ == "__main__":
    prepare()
