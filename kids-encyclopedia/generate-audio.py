#!/usr/bin/env python3
"""Generate local MP3 narration clips for kids-encyclopedia using edge-tts.

Usage:
  uv run --with edge-tts python3 kids-encyclopedia/generate-audio.py
  uv run --with edge-tts python3 kids-encyclopedia/generate-audio.py --ids panda,blue-whale --force
  uv run --with edge-tts python3 kids-encyclopedia/generate-audio.py --voice zh-CN-XiaoyiNeural --force
"""

from __future__ import annotations

import argparse
import asyncio
import json
import re
import sys
from pathlib import Path

import edge_tts

HERE = Path(__file__).resolve().parent
INDEX_HTML = HERE / "index.html"
AUDIO_DIR = HERE / "audio"

DEFAULT_VOICE = "zh-CN-XiaoxiaoNeural"
DEFAULT_RATE = "-5%"
DEFAULT_CONCURRENCY = 6
MAX_RETRIES = 4


def load_entries() -> list[dict]:
    html = INDEX_HTML.read_text(encoding="utf-8")
    match = re.search(r"var\s+ENTRIES\s*=\s*(\[.*?\]);", html, re.S)
    if not match:
        raise RuntimeError(f"Could not find ENTRIES JSON in {INDEX_HTML}")
    return json.loads(match.group(1))


def normalize_for_tts(text: str) -> str:
    text = text.replace("**", "")
    text = text.replace("×", "乘")
    text = text.replace("℃", "摄氏度")
    text = text.replace("～", "到")
    text = text.replace("𩽾𩾌", "安康")
    text = text.replace("N-S", "N S")
    text = re.sub(r"\s+", " ", text).strip()
    return text


def build_text(entry: dict, side: str) -> str:
    if side == "front":
        raw = f"{entry['title']}。{entry['tagline']}"
    else:
        raw = f"{entry['summary']} 你知道吗？{entry['funFact']}"
    return normalize_for_tts(raw)


def is_valid_mp3(path: Path) -> bool:
    if not path.exists() or path.stat().st_size < 1024:
        return False
    head = path.read_bytes()[:3]
    return head[:3] == b"ID3" or (head[0] == 0xFF and (head[1] & 0xE0) == 0xE0)


async def generate_one(
    sem: asyncio.Semaphore,
    entry_id: str,
    side: str,
    text: str,
    voice: str,
    rate: str,
    force: bool,
) -> tuple[str, str]:
    out_path = AUDIO_DIR / f"{entry_id}-{side}.mp3"
    if not force and is_valid_mp3(out_path):
        return f"{entry_id}-{side}", "skipped"

    tmp_path = out_path.with_suffix(".mp3.tmp")
    last_err: Exception | None = None
    async with sem:
        for attempt in range(1, MAX_RETRIES + 1):
            try:
                communicate = edge_tts.Communicate(text=text, voice=voice, rate=rate)
                await communicate.save(str(tmp_path))
                if not is_valid_mp3(tmp_path):
                    raise RuntimeError("Generated file is empty or invalid MP3")
                tmp_path.replace(out_path)
                return f"{entry_id}-{side}", "ok"
            except Exception as exc:  # noqa: BLE001
                last_err = exc
                if tmp_path.exists():
                    tmp_path.unlink(missing_ok=True)
                if attempt < MAX_RETRIES:
                    await asyncio.sleep(1.2 * (2 ** (attempt - 1)))
    raise RuntimeError(f"Failed {entry_id}-{side} after {MAX_RETRIES} attempts: {last_err}")


async def main() -> int:
    parser = argparse.ArgumentParser(description="Generate local MP3 narration for kids-encyclopedia.")
    parser.add_argument("--voice", default=DEFAULT_VOICE, help=f"edge-tts voice (default: {DEFAULT_VOICE})")
    parser.add_argument("--rate", default=DEFAULT_RATE, help=f"speech rate (default: {DEFAULT_RATE})")
    parser.add_argument("--concurrency", type=int, default=DEFAULT_CONCURRENCY)
    parser.add_argument("--ids", default="", help="Comma-separated entry IDs to generate")
    parser.add_argument("--side", choices=("both", "front", "back"), default="both")
    parser.add_argument("--force", action="store_true", help="Overwrite existing valid MP3 files")
    args = parser.parse_args()

    AUDIO_DIR.mkdir(parents=True, exist_ok=True)
    entries = load_entries()
    if args.ids:
        wanted = {x.strip() for x in args.ids.split(",") if x.strip()}
        entries = [e for e in entries if e["id"] in wanted]
        if not entries:
            print(f"No matching entry IDs found for: {args.ids}", file=sys.stderr)
            return 1

    sides = ("front", "back") if args.side == "both" else (args.side,)
    jobs: list[tuple[str, str, str]] = []
    for entry in entries:
        for side in sides:
            jobs.append((entry["id"], side, build_text(entry, side)))

    sem = asyncio.Semaphore(max(1, args.concurrency))
    tasks = [
        asyncio.create_task(generate_one(sem, eid, side, text, args.voice, args.rate, args.force))
        for eid, side, text in jobs
    ]

    ok = 0
    skipped = 0
    failed: list[str] = []
    total = len(tasks)
    for idx, fut in enumerate(asyncio.as_completed(tasks), 1):
        try:
            key, status = await fut
            if status == "ok":
                ok += 1
            else:
                skipped += 1
        except Exception as exc:  # noqa: BLE001
            failed.append(str(exc))
            print(f"[ERR] {exc}", file=sys.stderr, flush=True)
        if idx % 25 == 0 or idx == total:
            print(f"[{idx}/{total}] generated={ok} skipped={skipped} failed={len(failed)}", flush=True)

    if failed:
        print(f"Done with {len(failed)} failure(s).", file=sys.stderr)
        return 2
    print(f"Done! total={total} generated={ok} skipped={skipped}")
    return 0


if __name__ == "__main__":
    raise SystemExit(asyncio.run(main()))
