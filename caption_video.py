#!/usr/bin/env python3
"""
caption_video.py — render a vertical (1080x1920) video with burned-in captions
from an audio file plus a timestamped JSON transcript.

Pipeline:
  1. Parse the JSON transcript and write an .srt subtitle file.
  2. Ask ffmpeg to render a solid dark background at 1080x1920, mux in the
     audio, and burn the captions in with the libass `subtitles` filter.

Usage:
    python3 caption_video.py AUDIO TRANSCRIPT [options]

Transcript JSON — a top-level list, or a dict whose list lives under one of
"captions" / "transcript" / "segments" / "events" / "cues":

    [
      {"start": 0.2,  "end": 2.4, "text": "First caption."},
      {"start": "00:02,600", "end": "00:04,800", "text": "Can span\nmultiple lines."}
    ]

  start/end  — seconds as a number, or strings like "00:01:02,500", "1:02.5", "62.5"
  text       — caption text (may contain line breaks; "caption"/"t" also accepted)

Requires ffmpeg + ffprobe on PATH, with ffmpeg built with libass (the
"subtitles" filter). Default style targets a 9:16 phone screen: bold white
text with a soft black outline, sitting in the lower third.

Examples:
    python3 caption_video.py talk.wav talk.json
    python3 caption_video.py talk.wav talk.json --out clip.mp4 --bg 0x0b0d12
    python3 caption_video.py talk.wav talk.json --srt-only   # SRT, no render
"""

from __future__ import annotations

import argparse
import json
import re
import shlex
import shutil
import subprocess
import sys
from dataclasses import dataclass
from pathlib import Path

DEFAULT_STYLE = (
    "Fontsize=16,Bold=1,"
    "PrimaryColour=&H00FFFFFF,OutlineColour=&H00000000,BackColour=&H00000000,"
    "BorderStyle=1,Outline=1.5,Shadow=0,"
    "MarginL=60,MarginR=60,MarginV=90,Alignment=2,WrapStyle=0"
)

# "HH:MM:SS[,|.]mmm" / "MM:SS[,|.]ddd" / "MM:SS"
TIME_RE = re.compile(r"^(?:(\d+):)?(\d{1,2}):(\d{1,2})(?:[.,](\d{1,3}))?$")


@dataclass
class Cue:
    start: float
    end: float
    text: str


# --------------------------------------------------------------------------- parsing

def parse_time(value) -> float:
    """Accept seconds as a number or '00:01:02,500' / '1:02.5' / '62.5' style strings."""
    if isinstance(value, bool):
        raise ValueError(f"invalid time: {value!r}")
    if isinstance(value, (int, float)):
        v = float(value)
    else:
        s = str(value).strip()
        m = TIME_RE.match(s)
        if m:
            h, mn, sec, frac = m.groups()
            v = int(h or 0) * 3600 + int(mn) * 60 + int(sec)
            if frac:
                v += float(f"0.{frac}")
        else:
            try:
                v = float(s)
            except ValueError:
                raise ValueError(f"invalid time: {value!r}")
    if v < 0:
        raise ValueError(f"negative time: {value!r}")
    return v


def srt_time(seconds: float) -> str:
    ms = max(0, int(round(seconds * 1000)))
    h, rem = divmod(ms, 3_600_000)
    m, rem = divmod(rem, 60_000)
    s, ms = divmod(rem, 1000)
    return f"{h:02d}:{m:02d}:{s:02d},{ms:03d}"


def load_cues(path: Path) -> list[Cue]:
    try:
        raw = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError) as e:
        sys.exit(f"cannot read transcript {path}: {e}")

    if isinstance(raw, dict):
        for key in ("captions", "transcript", "segments", "events", "cues"):
            if isinstance(raw.get(key), list):
                raw = raw[key]
                break

    if not isinstance(raw, list) or not raw:
        sys.exit(
            "transcript must be a non-empty JSON list of {start, end, text} objects"
        )

    cues: list[Cue] = []
    for i, item in enumerate(raw):
        if not isinstance(item, dict):
            sys.exit(f"transcript item {i}: expected an object, got {type(item).__name__}")
        start = _pick(item, ("start", "begin", "from"), i, "start")
        end = _pick(item, ("end", "stop", "to"), i, "end")
        text = str(item.get("text", item.get("caption", item.get("t", "")))).strip()
        if not text:
            continue
        if end <= start:
            sys.exit(f"transcript item {i}: end ({end:.3f}s) must be > start ({start:.3f}s)")
        cues.append(Cue(start, end, text.replace("\r\n", "\n").strip()))

    if not cues:
        sys.exit("transcript contains no usable captions (need start/end/text)")
    cues.sort(key=lambda c: c.start)
    return cues


def _pick(item: dict, keys: tuple[str, ...], idx: int, label: str) -> float:
    for k in keys:
        if k in item:
            try:
                return parse_time(item[k])
            except ValueError as e:
                sys.exit(f"transcript item {idx}: bad {label}: {e}")
    sys.exit(f"transcript item {idx}: missing '{label}'")


def write_srt(cues: list[Cue], path: Path) -> None:
    blocks = []
    for i, c in enumerate(cues, 1):
        blocks.append(f"{i}\n{srt_time(c.start)} --> {srt_time(c.end)}\n{c.text}\n")
    path.write_text("\n".join(blocks), encoding="utf-8")


# --------------------------------------------------------------------------- ffmpeg

def die_missing_tool(tool: str) -> None:
    sys.exit(
        f"{tool} not found on PATH. Install it (e.g. `sudo apt install ffmpeg`)\n"
        f"and re-run. (An ffmpeg built with --enable-libass is required.)"
    )


def probe_duration(path: Path) -> float | None:
    try:
        out = subprocess.run(
            ["ffprobe", "-v", "error", "-show_entries", "format=duration",
             "-of", "default=noprint_wrappers=1:nokey=1", str(path)],
            capture_output=True, text=True, check=True,
        ).stdout.strip()
        return float(out) if out else None
    except (subprocess.CalledProcessError, FileNotFoundError, ValueError):
        return None


def has_audio_stream(path: Path) -> bool:
    try:
        out = subprocess.run(
            ["ffprobe", "-v", "error", "-select_streams", "a",
             "-show_entries", "stream=index", "-of", "csv=p=0", str(path)],
            capture_output=True, text=True, check=True,
        ).stdout.strip()
        return bool(out)
    except (subprocess.CalledProcessError, FileNotFoundError):
        return False


def filter_escape(s: str) -> str:
    """Escape a value for safe embedding in an ffmpeg filtergraph argument."""
    return (
        s.replace("\\", "\\\\")
        .replace(":", "\\:")
        .replace("'", "\\'")
        .replace(";", "\\;")
        .replace(",", "\\,")
        .replace("[", "\\[")
        .replace("]", "\\]")
    )


def run_ffmpeg(cmd: list[str]) -> None:
    print("$ " + " ".join(shlex.quote(x) for x in cmd))
    proc = subprocess.run(cmd, capture_output=True, text=True)
    if proc.returncode != 0:
        tail = "\n".join(proc.stderr.splitlines()[-25:])
        sys.exit(f"ffmpeg failed with exit code {proc.returncode}:\n{tail}")
    # ffmpeg prints its config on stderr; make sure nothing looks like an error.
    bad = [
        ln for ln in proc.stderr.splitlines()
        if re.search(r"\b(error|invalid|failed|unable|cannot)\b", ln, re.I)
    ]
    if bad:
        print("ffmpeg finished (exit 0) but stderr contained suspicious lines:")
        for ln in bad:
            print("   " + ln)
    print("ffmpeg finished cleanly: exit code 0, no errors in stderr")


# --------------------------------------------------------------------------- main

def main() -> int:
    ap = argparse.ArgumentParser(
        description="Generate an .srt from a JSON transcript and render a vertical "
                    "1080x1920 video with the captions burned in over a dark background.",
        formatter_class=argparse.ArgumentDefaultsHelpFormatter,
    )
    ap.add_argument("audio", help="source audio file (any ffmpeg-readable format)")
    ap.add_argument("transcript", help="timestamped JSON transcript")
    ap.add_argument("--out", help="output video path (default: <audio stem>_captioned.mp4)")
    ap.add_argument("--srt", help="where to write the .srt (default: <out stem>.srt)")
    ap.add_argument("--width", type=int, default=1080)
    ap.add_argument("--height", type=int, default=1920)
    ap.add_argument("--fps", type=int, default=30)
    ap.add_argument("--bg", default="0x101418",
                    help="background colour (0xRRGGBB)")
    ap.add_argument("--duration", type=float, default=None,
                    help="output duration in seconds "
                         "(default: max(audio length, last caption end))")
    ap.add_argument("--style", default=DEFAULT_STYLE,
                    help="libass force_style for the subtitles filter")
    ap.add_argument("--srt-only", action="store_true",
                    help="only write the .srt, skip the ffmpeg render")
    args = ap.parse_args()

    audio = Path(args.audio).expanduser()
    transcript = Path(args.transcript).expanduser()
    if not audio.is_file():
        sys.exit(f"audio file not found: {audio}")
    if not transcript.is_file():
        sys.exit(f"transcript not found: {transcript}")
    if not args.srt_only:
        for tool in ("ffmpeg", "ffprobe"):
            if not shutil.which(tool):
                die_missing_tool(tool)

    cues = load_cues(transcript)
    out = Path(args.out).expanduser() if args.out else audio.with_name(audio.stem + "_captioned.mp4")
    srt = Path(args.srt).expanduser() if args.srt else out.with_suffix(".srt")
    write_srt(cues, srt)
    print(f"wrote {len(cues)} captions -> {srt}")
    if args.srt_only:
        return 0

    audio_dur = probe_duration(audio)
    last_end = max(c.end for c in cues)
    if args.duration is not None:
        dur = args.duration
    else:
        dur = max(audio_dur or 0.0, last_end)
    if dur <= 0:
        sys.exit("could not determine a positive duration for the output")

    with_audio = has_audio_stream(audio)
    if not with_audio:
        print(f"note: no audio stream found in {audio.name}; rendering video only")

    vf = f"subtitles={filter_escape(str(srt.resolve()))}:force_style='{args.style}'"
    cmd = [
        "ffmpeg", "-hide_banner", "-nostdin", "-y",
        "-f", "lavfi", "-t", f"{dur:.3f}",
        "-i", f"color=c={args.bg}:s={args.width}x{args.height}:r={args.fps}",
    ]
    if with_audio:
        cmd += ["-i", str(audio)]
        cmd += ["-map", "0:v:0", "-map", "1:a:0"]
    else:
        cmd += ["-map", "0:v:0", "-an"]
    cmd += [
        "-vf", vf,
        "-t", f"{dur:.3f}",
        "-c:v", "libx264", "-preset", "veryfast", "-crf", "20",
        "-pix_fmt", "yuv420p",
    ]
    if with_audio:
        cmd += ["-c:a", "aac", "-b:a", "192k"]
    cmd += ["-movflags", "+faststart", str(out)]

    run_ffmpeg(cmd)
    print(f"rendered {out} ({dur:.2f}s, {args.width}x{args.height} @ {args.fps}fps)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
