<a name="page-top"></a>

[![World Model Grid](docs/images/fold/masthead.svg)](README.md)

<p align="center">
  <a href="README.md">README</a>&ensp;
  <a href="README.md#reality--dream">Reality &amp; Dream</a>&ensp;
  <a href="https://github.com/Tunnlee/world-model-grid/blob/main/CHECKPOINT.md">Tiếng Việt</a>&nbsp;/&nbsp;<strong>English</strong>
</p>

# Picking up where I left off · Reality & Dream

<details>
<summary><strong>Contents</strong></summary>

- **[Running the current version](#running-the-current-version)**
- **[Previous handoff on `graphic-demo`](#previous-handoff-on-graphic-demo)**
  - [Did performance actually regress?](#did-performance-actually-regress)
  - [What I kept](#what-i-kept)
  - [Notes for repeating the comparison](#notes-for-repeating-the-comparison)
- **[Acceptance results · 23cb816](#acceptance-results--23cb816)**
  - [What happened during intervals longer than 25 ms?](#what-happened-during-intervals-longer-than-25-ms)
- **[Earlier checkpoint · d7397b6](#earlier-checkpoint--d7397b6)**
- **[Web Worker and OffscreenCanvas experiment](#web-worker-and-offscreencanvas-experiment)**
- **[Reproducing the earlier run](#reproducing-the-earlier-run)**

</details>

## <img src="docs/images/fold/icon-install.svg" width="31" alt="">Running the current version

Keep the three trained checkpoints in `weights/` and run `uv run graphic.py`. See the [demo guide](docs/graphic-demo.md) for the checkpoint versions and server options.

> The demo now opens the operating system's default browser. On Windows it passes the HTTP link to `os.startfile`. Closing the tab leaves the server running. Press Ctrl+C in the terminal to stop it. Use `--serve` to print the URL and start the server without opening a browser. Chrome App Mode and pywebview are available through `--desktop`.

**Checks at the time of the launcher change** — 46 Python tests and 9 JavaScript tests passed. The checks covered the URL with a dynamically selected port, both simulation modes in Chromium on Linux, the server after closing the tab, and shutdown with Ctrl+C. The Windows tests simulated the operating system call. Windows FPS was still unmeasured. The launcher change left the interface, simulation, and assets intact. The Linux benchmarks below are from the earlier handoff.

## <img src="docs/images/fold/icon-files.svg" width="31" alt="">Previous handoff on `graphic-demo`

[23cb816](https://github.com/Tunnlee/world-model-grid/commit/23cb8168306d92abe75b9e46afe7826f31afbb3d) added a tool for checking the benchmark data. The runtime, assets, resolution, effects, simulation logic, and measurement method stayed the same as in `d7397b6`. At the time, `main` was at `721b2e7`.

**Checks** — 33/33 Python tests and 9/9 JavaScript tests passed. Chromium checks covered Independent and Synchronized, reset, Dream ending at steps 11 and 12 with initialized weights, switching projections, the discrepancy overlay, Research View, reduced motion, and reloading the page. The step 25 UI scenario used separate test data. Both benchmark suites finished. The demo still fell short of a steady 60 FPS across all phases.

### Did performance actually regress?

I compared `00981da` (A) and `d7397b6` (B) at 60 Hz.

- **Synchronized** ran in the order A B B A. Across the four non-overlapping measurement windows, A averaged 59.405 FPS with 36 of 5,472 intervals over 25 ms. B averaged 59.438 FPS with 27 of 5,475 intervals over 25 ms.
- **Independent at 1×** ran in the order B A A B A B B A. A averaged 58.286 FPS and B averaged 57.828 FPS.

Which version came out ahead changed between runs. I could not confirm a regression. Even a blank page measuring only `requestAnimationFrame` (rAF) had a 116.6 ms interval when the observer process was interrupted for 112 ms. The traces show a combination of processing time, time waiting for the CPU, and interruptions in the virtual environment.

### What I kept

- Cache the gradient for the Dream ending at its original resolution, keep all 28 stars, and reuse the paper birds' `Path2D` objects and the fixed offsets along the river.
- Reuse the HTTP/1.1 connection across rollout steps. With the same seed, all 101 responses matched. The number of connections fell from 101 to 1 and the median local request time fell from 1.444 to 0.849 ms.

At this checkpoint, 27 Python tests, 9 JavaScript tests, and the browser checks passed. Across 24 states of the Dream ending layer, the maximum difference after alpha premultiplication was 2/255. All 39 images of the river matched the earlier version pixel for pixel. The panorama, layout, model logic, and benchmark script stayed the same.

I left out the worker, the changes to canvas submission, and the changes to the lamp clipping region. The final lamp experiment matched 32/32 images after alpha premultiplication, but I could not separate its performance benefit from changes in machine load.

### Notes for repeating the comparison

- Start Xorg and Chromium in the same IPC namespace so that Chromium can use MIT-SHM. On this cloud machine, start both in the same shell command as shown in the [virtual Xorg instructions](docs/graphic-demo.md#using-a-virtual-xorg-display). Use a separate Xorg display for the demo and leave the user's desktop alone. The check found two 6,804,000-byte segments with `nattch=2`. Starting Xorg in a separate command previously forced Chromium to copy frames over the socket. Keep the same 1364×1024 virtual display, viewport, and FPS calculation.
- During development, benchmark only the affected phases. Start with 60 Hz. Use 120 Hz for diagnosis and run both full suites at final acceptance. Keep every interval, including long pauses.
- For the original demo handoff, the workflow was to commit each milestone, check it, and push `graphic-demo` first. The merge needed to retain the history of both branches.

## <img src="docs/images/fold/icon-results.svg" width="31" alt="">Acceptance results · 23cb816

> **At 60 Hz, 1/12 phases averaged at least 60 FPS.** Of 5,367 rAF intervals, 3,231 exceeded 16.67 ms and 62 exceeded 25 ms.
>
> **At 120 Hz, 12/12 phases averaged at least 60 FPS.** Of 10,613 intervals, 201 exceeded 16.67 ms and 23 exceeded 25 ms. I evaluate the 60 Hz target using the 60 Hz run alone.

The 4× sample already contains both ending phases, so I counted those intervals only once in the totals. All samples were retained, including interruptions during the handoff.

Chromium 156 ran on virtual Xorg at a viewport of 1260×844, DPR 1, with a shared CPU and no GPU. Both runs used the initialized weights described below. A separate process sampled `schedstat` roughly every 2 ms. P95, P99, and Max are rAF intervals in milliseconds. At a steady 60 Hz the timer can still alternate between 16.6 and 16.7 ms. Both counts use a strict greater-than comparison.

| Hz | Mode | Phase | FPS | P95 | P99 | Max | >16.67 | >25 |
|---|---|---|---:|---:|---:|---:|---:|---:|
| 60 | synchronized | idle | 59.015 | 16.8 | 33.4 | 50.1 | 351 | 8 |
| 60 | synchronized | 1x | 57.599 | 16.8 | 33.4 | 133.4 | 414 | 11 |
| 60 | synchronized | 4x | 55.634 | 16.8 | 66.7 | 233.3 | 680 | 27 |
| 60 | synchronized | dream_end | 39.597 | 33.4 | 233.3 | 233.3 | 43 | 8 |
| 60 | synchronized | reality_end | 60.011 | 16.7 | 16.8 | 16.8 | 108 | 0 |
| 60 | synchronized | collision | 58.768 | 16.8 | 16.8 | 83.3 | 143 | 2 |
| 60 | independent | idle | 59.913 | 16.7 | 16.8 | 33.3 | 357 | 1 |
| 60 | independent | 1x | 59.847 | 16.7 | 16.8 | 33.4 | 433 | 2 |
| 60 | independent | 4x | 59.463 | 16.7 | 16.8 | 116.7 | 718 | 5 |
| 60 | independent | dream_end | 58.776 | 16.8 | 49.9 | 49.9 | 56 | 1 |
| 60 | independent | reality_end | 58.022 | 16.7 | 16.8 | 116.7 | 107 | 1 |
| 60 | independent | collision | 55.033 | 16.8 | 83.2 | 100 | 135 | 6 |
| 120 | synchronized | idle | 113.61 | 8.4 | 16.7 | 133.3 | 23 | 5 |
| 120 | synchronized | 1x | 116.174 | 8.4 | 16.7 | 33.4 | 24 | 3 |
| 120 | synchronized | 4x | 115.106 | 8.4 | 16.7 | 66.7 | 54 | 3 |
| 120 | synchronized | dream_end | 115.657 | 8.4 | 16.7 | 25 | 4 | 0 |
| 120 | synchronized | reality_end | 115.351 | 8.4 | 16.7 | 25.1 | 9 | 1 |
| 120 | synchronized | collision | 116.012 | 8.4 | 16.7 | 41.6 | 7 | 1 |
| 120 | independent | idle | 116.507 | 8.4 | 16.7 | 58.3 | 16 | 1 |
| 120 | independent | 1x | 118.506 | 8.4 | 16.6 | 33.3 | 10 | 1 |
| 120 | independent | 4x | 116.206 | 8.4 | 16.7 | 125 | 32 | 4 |
| 120 | independent | dream_end | 119.375 | 8.4 | 8.4 | 16.7 | 1 | 0 |
| 120 | independent | reality_end | 116.012 | 8.4 | 16.7 | 49.9 | 5 | 1 |
| 120 | independent | collision | 99.338 | 16.7 | 33.3 | 125 | 35 | 5 |

### What happened during intervals longer than 25 ms?

I grouped the intervals by the first matching signal in the order below.

| Signal | 60 Hz | 120 Hz |
| --- | ---: | ---: |
| CPU quota throttling | 9 | 5 |
| Observer interrupted for more than 16.67 ms | 21 | 5 |
| Thread waiting for the CPU for more than 8 ms | 9 | 6 |
| Thread using more than 16.67 ms of CPU time within the window | 18 | 7 |
| Unexplained | 4 | 0 |
| Start of sample missing | 1 | 0 |

These signals coincided with the long intervals. Several frames can be in flight at once, so the timing alone cannot establish the cause of each delay.

**Separate Synchronized 1× traces** — `DrawAndSwap` averaged 3.39 ms elapsed and 2.94 ms of CPU time, with peaks of 24.63 and 24.33 ms respectively. In a detailed trace, another call took 24.31 ms of elapsed time but used only 4.85 ms of CPU time while the cgroup was throttled. Canvas `FinalizeFrame` totaled 7.71 ms per frame in the detailed trace.

In a lighter trace, the median time from animation start to presentation feedback was 16.49 ms and P95 was 30.01 ms. This was Chromium's feedback on virtual Xorg. Tracing adds overhead, so I excluded these traces from the acceptance FPS results.

## <img src="docs/images/fold/icon-data.svg" width="31" alt="">Earlier checkpoint · d7397b6

> **At 60 Hz, 5/12 phases averaged at least 60 FPS.** Of 5,484 intervals, 21 exceeded 25 ms. The longest lasted 99.9 ms. At 120 Hz, 12/12 phases averaged at least 60 FPS, with 33 of 10,671 intervals over 25 ms. I counted long intervals across four separate windows per mode to avoid counting the two ending phases twice.

[00981da](https://github.com/Tunnlee/world-model-grid/commit/00981da) had previously reached 8/12 at 60 Hz, with 13 of 5,500 intervals over 25 ms. Both datasets were retained. At 60 Hz, system-wide CPU steal time rose from 4.71% to 7.18% in Synchronized and from 3.62% to 5.19% in Independent. This time, the temporary Chromium profile was in RAM via `TMPDIR=/dev/shm`. From these two runs alone, I could not tell how much of the difference came from the load on the machine and how much came from the code.

| Hz | Mode | Idle | 1× | 4× | Dream ends | Reality ends | Collision |
|---|---|---:|---:|---:|---:|---:|---:|
| 60 | Synchronized | 59.114 | 58.848 | 59.814 | 60.014 | 60.013 | 58.768 |
| 60 | Independent | 60.013 | 59.930 | 59.463 | 60.014 | 59.682 | 60.014 |
| 120 | Synchronized | 117.807 | 115.091 | 118.855 | 118.750 | 115.684 | 118.255 |
| 120 | Independent | 119.105 | 107.847 | 117.105 | 117.523 | 116.016 | 106.781 |

Chromium 156, Xorg 1364×1024, viewport 1260×844, DPR 1, 3 vCPUs with a quota of 2 CPUs, no GPU. The table shows average FPS from rAF intervals. Both endings are excerpts from 4×. The calculation in `tests/measure_graphic.py` stayed the same. The cloud run used Playwright's default sandbox setting because the environment did not support the original script's SUID configuration.

> **Test workload** — The demo ran Model V, Model M, the Controller, and `GridEnv8x8`. Trained checkpoints were unavailable for this benchmark. To reproduce the initialized weights on CPU with PyTorch 2.16, call `torch.manual_seed(3316)`, then construct `ModelV()`, `ModelM()`, and `Controller()` in that order. With environment seed 42, Reality reached 100 steps. Dream ended at step 12 in Synchronized and step 11 in Independent. Seed 0 produced a collision at step 2. These results tell us about the workload only. They cannot tell us how well the trained models perform.

## <img src="docs/images/fold/icon-memory.svg" width="31" alt="">Web Worker and OffscreenCanvas experiment

I tried this on a separate copy. Both worlds and the river used the same rAF timestamp. The animated canvas was transferred once, and the clock face was sent on resize. Each frame carried a sequence number, timestamp, reduced-motion flag, intensity, pulse timestamp, and send time.

I measured Synchronized at 1× and 60 Hz in the order A B B A. Each sample lasted 12 seconds with seed 42. A was `d7397b6`. B moved the animated layer of the river to a worker.

| Measurement per frame | A | B |
|---|---:|---:|
| Renderer main thread CPU time (ms) | 6.929 | 6.569 |
| Time spent in Fold.draw (ms) | 0.307 | 0.068 |
| Chromium TaskDuration (ms) | 1.892 | 2.060 |
| Worker CPU time (ms) | — | 1.961 |
| Overall FPS | 59.680 | 59.056 |
| Intervals over 25 ms | 2/1,434 | 15/1,419 |

**Performance** — Linux `schedstat` showed a reduction of 0.36 ms per frame (5.2%) on the renderer main thread. Both B runs saw higher CPU steal time. I did not have enough evidence to keep the worker.

**Synchronization** — All 1,419 messages arrived in order with matching timestamps, intensities, and pulses. The checks covered the step on each grid, the mismatch count, and the smoothing formula. When Dream ended at step 12 and Reality continued, the pulses stopped and the intensity returned to 0. Independent kept its own ambient effect.

**Communication cost** — From sending a message to the worker starting, the median was 0.10 ms and P95 was 1.90 ms. From sending to finishing the drawing commands, the median was 0.50 ms, P95 was 2.70 ms, P99 was 4.60 ms, and the maximum was 30.10 ms. One frame exceeded 16.67 ms. I saw no queue buildup. The time the pixels actually appeared on the display was not measured.

**Image checks** — A separate comparison showed a difference around the edge of the clock. The revised experiment clipped the image on an HTML canvas and copied it on resize. Intensity matched in 48/48 comparisons across two sizes and both modes. After the fix, 9/10 Chromium screenshots matched. The first narrow-screen image differed by at most 3/255 across 76 pixels. The B performance numbers above were measured before the fix. The archived `worker/` directory contains both experiments and their logs.

## <img src="docs/images/fold/icon-install.svg" width="31" alt="">Reproducing the earlier run

The original workspace kept the data in `/workspace/delivery/graphic-demo-d7397b6/`. If you have the archive of the same name, extract it first. It contains the original JSON in `acceptance/`, initialized test weights in `untrained/`, reproduction scripts, and comparison images. Keep these files separate from `weights/`. For trained checkpoints, follow the [demo guide](docs/graphic-demo.md).

```bash
cd /workspace/world-model-grid
D=/workspace/delivery/graphic-demo-d7397b6
export PYTHONPATH="$PWD/src:$PWD/tests"
/workspace/scratch/test/bin/python graphic.py --serve --port 8948 --device cpu \
  --model-v "$D/untrained/v.pth" --model-m "$D/untrained/m.pth" --controller "$D/untrained/c.pth"
```

On another machine, replace the virtual environment's Python path with `uv run python` and adjust the paths to the repository and archive. To isolate the 1× phase, use `reset(page, url, 42, "synchronized")` followed by `summarize(page.evaluate(SAMPLE, [12000, True]))` from `tests/measure_graphic.py`. The original workspace also had `/workspace/scratch/target1.py` for this phase. Rerun it when a change affects this phase.

---

<p align="center">
  <a href="docs/graphic-demo.md">← The Midnight Fold</a>&ensp;
  <a href="#page-top">↑ Back to top</a>&ensp;
  <a href="README.md">README →</a>
</p>
