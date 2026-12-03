#!/usr/bin/env python3
"""
Record the Beginner's Guide narration as MP3 files with Kokoro, a free,
open-source (Apache-2.0) text-to-speech model that runs on your own machine.

The narration text lives in src/components/OnboardingGuideModal.tsx (each
slide's `narration` field). Re-run this after changing that text, then bump
GUIDE_AUDIO_VERSION in the same file so phones fetch the new audio.

One-time setup (about 350 MB of model files, kept out of git):
    python -m venv .kokoro
    .kokoro/bin/pip install kokoro-onnx soundfile        (Windows: .kokoro\\Scripts\\pip)
    Download into scripts/kokoro-models/:
      https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/kokoro-v1.0.onnx
      https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/voices-v1.0.bin
    ffmpeg must be on PATH (used to encode MP3).

Run:
    .kokoro/bin/python scripts/build-guide-audio.py [--voice af_heart] [--only welcome]
"""
import argparse
import json
import re
import subprocess
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
GUIDE = ROOT / "src/components/OnboardingGuideModal.tsx"
OUT = ROOT / "public/guide/audio"
MODELS = Path(__file__).resolve().parent / "kokoro-models"

# Kokoro reads some words better when spelled for the ear. Only applied to the
# audio; the on-screen text and the browser-voice fallback keep the original.
PRONUNCIATION = {
    "E S V": "E.S.V.",
    "N I V": "N.I.V.",
    "N L T": "N.L.T.",
    "G 3 0 5 6": "G three oh five six",
}


def read_slides():
    src = GUIDE.read_text(encoding="utf-8")
    pattern = re.compile(r'id: "([^"]+)",.*?narration:\s*("(?:[^"\\]|\\.)*")', re.S)
    slides = [(m.group(1), json.loads(m.group(2))) for m in pattern.finditer(src)]
    if len(slides) < 7:
        raise SystemExit(f"Expected 7 slides with narration, found {len(slides)}")
    return slides


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--voice", default="af_heart")
    ap.add_argument("--speed", type=float, default=0.95)
    ap.add_argument("--only", help="slide id to (re)record")
    args = ap.parse_args()

    import soundfile as sf
    from kokoro_onnx import Kokoro

    kokoro = Kokoro(str(MODELS / "kokoro-v1.0.onnx"), str(MODELS / "voices-v1.0.bin"))
    OUT.mkdir(parents=True, exist_ok=True)
    for slide_id, text in read_slides():
        if args.only and slide_id != args.only:
            continue
        for a, b in PRONUNCIATION.items():
            text = text.replace(a, b)
        samples, rate = kokoro.create(text, voice=args.voice, speed=args.speed, lang="en-us")
        with tempfile.TemporaryDirectory() as tmp:
            wav = Path(tmp) / "a.wav"
            sf.write(wav, samples, rate)
            mp3 = OUT / f"{slide_id}.mp3"
            subprocess.run(
                ["ffmpeg", "-loglevel", "error", "-y", "-i", str(wav),
                 "-ac", "1", "-codec:a", "libmp3lame", "-b:a", "64k", str(mp3)],
                check=True,
            )
        print(f"{slide_id}: {len(samples) / rate:.1f}s -> {mp3.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
