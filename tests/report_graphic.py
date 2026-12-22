"""Summarize saved measure_graphic runs without launching or timing Chromium."""

import argparse
import csv
import json
import math
import sys
from pathlib import Path


def windows(folder):
    """Yield the four recordings and the two subwindows used by measure_graphic."""
    for name in ("idle", "1x", "4x", "collision"):
        frames = json.loads((folder / f"{name}.json").read_text())
        yield name, frames
        if name == "4x":
            for label, column, duration in (("dream_end", 3, 1600), ("reality_end", 2, 3000)):
                start = next(r[0] for r in frames if r[column] == frames[-1][column])
                yield label, [r for r in frames if start <= r[0] < start + duration]


def intervals(frames):
    values = sorted(r[1] for r in frames)
    n = len(values)
    if not n or not all(math.isfinite(v) and v > 0 for v in values):
        raise ValueError("Missing or invalid rAF interval")
    fps = 1000 * n / math.fsum(values)
    return {
        "frames": n,
        "fps": round(fps, 3),
        "at_least_60": fps >= 60,
        "p95_ms": round(values[math.ceil(n * 0.95) - 1], 2),
        "p99_ms": round(values[math.ceil(n * 0.99) - 1], 2),
        "max_ms": round(values[-1], 2),
        "over_16_67_ms": sum(v > 16.67 for v in values),
        "over_25_ms": sum(v > 25 for v in values),
    }


def rows(folder):
    report = json.loads((folder / "report.json").read_text())
    for name, frames in windows(folder):
        stats = intervals(frames)
        for key in ("frames", "fps", "p95_ms", "p99_ms", "max_ms", "over_25_ms"):
            if stats[key] != report[name][key]:
                raise ValueError(f"{folder}/{name} disagrees with report.json on {key}")
        yield {"run": str(folder), "mode": report["mode"], "phase": name, **stats}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("runs", nargs="+", type=Path)
    runs = parser.parse_args().runs
    data = [row for folder in runs for row in rows(folder)]
    writer = csv.DictWriter(sys.stdout, fieldnames=list(data[0]))
    writer.writeheader()
    writer.writerows(data)


if __name__ == "__main__":
    main()
