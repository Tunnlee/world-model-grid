"""Measure a visible Linux Chromium app window against a dedicated --serve instance."""

import argparse
import json
import math
import shutil
import tempfile
from pathlib import Path

from playwright.sync_api import sync_playwright

# Record browser callbacks, including any gaps during a state transition.
SAMPLE = """async ([duration,play]) => {
    const samples = [];
    const steps = Array.from(document.querySelectorAll("dd b"));
    const error = document.querySelector("#error");
    const start = await new Promise(requestAnimationFrame);
    let previous = start;
    if (play) document.querySelector("#play").click();
    return new Promise((resolve,reject) => {
        function frame(time) {
            if (!error.hidden || document.hidden) {
                reject(new Error(error.hidden ? "Window hidden" : error.innerText));
                return;
            }
            samples.push([time-start, time-previous, ...steps.map(el=>Number(el.textContent))]);
            previous = time;
            if (time-start < duration) requestAnimationFrame(frame);
            else resolve(samples);
        }
        requestAnimationFrame(frame);
    });
}"""


def summarize(samples):
    intervals = sorted(frame[1] for frame in samples)

    def percentile(q):
        return round(intervals[math.ceil(q * len(intervals)) - 1], 2)

    return {
        "duration_ms": round(sum(intervals), 2),
        "frames": len(samples),
        "fps": round(1000 * len(intervals) / sum(intervals), 3),
        "p95_ms": percentile(0.95),
        "p99_ms": percentile(0.99),
        "max_ms": round(intervals[-1], 2),
        "over_25_ms": sum(ms > 25 for ms in intervals),
        "over_50_ms": sum(ms > 50 for ms in intervals),
        "steps": [samples[0][2:], samples[-1][2:]],
    }


def reset(page, url, seed, mode):
    response = page.request.post(
        f"{url}/api/reset", data={"mode": mode, "seed": seed}
    )
    if not response.ok:
        raise RuntimeError(f"Reset failed with HTTP {response.status}")
    page.goto(url)
    page.wait_for_selector("#step:enabled")
    page.locator('#motion[aria-pressed="false"]').wait_for()
    page.locator("#audio").click()
    page.wait_for_timeout(1200)


def measure(page, url, out, mode):
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    reset(page, url, 42, mode)
    report = page.evaluate(
        "()=>({viewport:[innerWidth,innerHeight],dpr:devicePixelRatio,agent:navigator.userAgent})"
    )

    report["mode"] = mode

    def sample(name, duration, play=True):
        frames = page.evaluate(SAMPLE, [duration, play])
        if errors:
            raise RuntimeError(errors)
        report[name] = summarize(frames)
        (out / f"{name}.json").write_text(json.dumps(frames))
        print(name, report[name], flush=True)
        return frames

    sample("idle", 10000, False)
    sample("1x", 12000)
    page.locator("#replay").click()
    page.wait_for_selector("#step:enabled")
    page.locator('[data-speed="4"]').click()
    page.wait_for_timeout(700)
    frames = sample("4x", 20000)
    if not page.locator("#summary").is_visible():
        raise RuntimeError("Episode unfinished after the 4x sample")
    # Use the first observed final step, including the interval that delivered it.
    for name, column, window in (("dream_end", 3, 1600), ("reality_end", 2, 3000)):
        index = next(i for i, f in enumerate(frames) if f[column] == frames[-1][column])
        start = frames[index][0]
        report[name] = summarize([f for f in frames[index:] if f[0] < start + window])
    reset(page, url, 0, mode)
    sample("collision", 4000)
    if "Collision" not in page.locator("#reality .status").inner_text():
        raise RuntimeError(
            "Seed 0 did not reproduce a collision. Check your Controller."
        )
    (out / "report.json").write_text(json.dumps(report, indent=2))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--port", type=int, default=8765)
    parser.add_argument("--output", type=Path, required=True)
    parser.add_argument(
        "--mode", choices=("independent", "synchronized"), default="independent"
    )
    parser.add_argument(
        "--software", action="store_true", help="Pass --disable-gpu to Chromium."
    )
    args = parser.parse_args()
    browser = shutil.which("chromium") or shutil.which("google-chrome")
    if not browser:
        parser.error("Install Chromium or Google Chrome first.")
    args.output.mkdir(parents=True, exist_ok=False)
    url = f"http://127.0.0.1:{args.port}"
    with sync_playwright() as pw, tempfile.TemporaryDirectory() as profile:
        context = pw.chromium.launch_persistent_context(
            profile,
            executable_path=browser,
            headless=False,
            chromium_sandbox=True,
            no_viewport=True,
            reduced_motion="no-preference",
            args=[
                f"--app={url}",
                "--window-size=1260,900",
                "--disable-background-networking",
                "--disable-sync",
                "--disable-component-update",
                *(["--disable-gpu"] if args.software else []),
            ],
            ignore_default_args=["--enable-automation", "--mute-audio", "about:blank"],
        )
        try:
            page = context.pages[0]
            page.bring_to_front()
            page.wait_for_selector("#replay:enabled")
            measure(page, url, args.output, args.mode)
        finally:
            context.close()


if __name__ == "__main__":
    main()
