<a name="page-top"></a>

[![World Model Grid](images/fold/masthead.svg)](../README.md)

<p align="center">
  <a href="../README.md">README</a>&ensp;
  <a href="../README.md#reality--dream">Reality &amp; Dream</a>&ensp;
  <a href="https://github.com/Tunnlee/world-model-grid/blob/main/docs/graphic-demo.md">Tiếng Việt</a>&nbsp;/&nbsp;<strong>English</strong>
</p>

# The Midnight Fold

<details>
<summary><strong>Contents</strong></summary>

- **[Checkpoints](#checkpoints)**
- **[Running offline](#running-offline)**
- **[Watching the two episodes](#watching-the-two-episodes)**
  - [What happens at each step?](#what-happens-at-each-step)
  - [Inspecting the state through the API](#inspecting-the-state-through-the-api)
  - [Reading the discrepancy in Synchronized mode](#reading-the-discrepancy-in-synchronized-mode)
- **[Images and audio](#images-and-audio)**
- **[Testing the demo](#testing-the-demo)**
  - [Comparing the demo with the earlier 2D version](#comparing-the-demo-with-the-earlier-2d-version)
  - [Benchmarking in Chromium](#benchmarking-in-chromium)
  - [Using a virtual Xorg display](#using-a-virtual-xorg-display)
  - [Results on the Linux cloud machine](#results-on-the-linux-cloud-machine)

</details>

Run `uv run graphic.py` to watch the same Controller on two 8×8 grids in your default browser. On the stone board in The Reverie, Reality shows the observation from `GridEnv8x8`. Across the river of time, Golden Hour reflects what Model V decodes from Dream's latent state. You might notice a different number of birds or Piggies even at step 0.

## <img src="images/fold/icon-files.svg" width="31" alt="">Checkpoints

Install the dependencies once while you have an internet connection. The demo uses the default browser set in your operating system. On Windows, this is the app associated with HTTP links.

```bash
uv sync --locked
mkdir -p weights
```

Place these three files in `weights/`. They are stored separately from Git.

| File | Where it comes from |
| --- | --- |
| `model_v_parameters.pth` | Epoch 216 of the 231-epoch run with the obstacle class weight raised to 0.75. Use the same encoder I used to prepare the training data for Model M. |
| `model_m_single_parameters.pth` | `tunnlee-uit/World-model-grid-model-m/model-m-single:v3` |
| `controller_parameters.pth` | `tunnlee-uit/World-model-grid-controller/controller:v0` |

If you have read access to the two W&B artifacts, run `uv run wandb login` on the machine you will download them to. You need an internet connection for this step.

```bash
uv run wandb artifact get --root weights tunnlee-uit/World-model-grid-model-m/model-m-single:v3
uv run wandb artifact get --root weights tunnlee-uit/World-model-grid-controller/controller:v0
```

> Check the filenames after downloading. The commands above fetch Model M and the Controller. You still need to supply the matching Model V checkpoint. I described how I chose it in the [Model V v2 experiment log](experiments/model_v%20v2/README.md#moving-on-to-model-m).

## <img src="images/fold/icon-install.svg" width="31" alt="">Running offline

```bash
uv run graphic.py
```

The demo opens its URL automatically. If the browser does not appear, open the URL printed in the terminal. Keep the terminal open while using the demo. Closing the tab leaves the server running. Press Ctrl+C in the terminal to stop it.

- `uv run graphic.py --serve` starts the server and prints the URL so you can open it yourself.
- `uv run graphic.py --desktop` opens a separate window. Closing that window stops the server. This is the only mode that prefers Chrome on Windows or Chromium on Linux. It can fall back to pywebview, which uses WebView2 on Windows, Qt on Linux, and WKWebView on macOS.

By default, the demo uses seed 42 and the single-step version of Model M. To try the rollout version, point `--model-m` to its checkpoint.

```bash
uv run graphic.py --model-m weights/model_m_rollout_parameters.pth --seed 42 --device cpu
uv run graphic.py --serve --port 8765
```

You can change the three paths with `--model-v`, `--model-m`, and `--controller`. Both model checkpoints use the key `model`. The Controller uses `best_w` and `best_b`. You can run the demo without signing in to W&B. Keep the checkpoints out of Git.

The server listens on `127.0.0.1`. It tries port 8765 first and picks a free port if the default is busy.

## <img src="images/fold/icon-worlds.svg" width="31" alt="">Watching the two episodes

| Control | Shortcut | What it does |
| --- | --- | --- |
| **Play / Pause** | <kbd>Space</kbd> | Starts or pauses inference. The background keeps moving. |
| **Step** | <kbd>→</kbd> | Advances one step. |
| **Replay** | <kbd>R</kbd> | Restarts with the same seed. |
| **New Map** | <kbd>N</kbd> | Starts with a new seed. |
| **Audio** | <kbd>M</kbd> | Toggles sound. Audio is off by default. |

At 1×, the interval between steps is about 640 ms. Choose 0.5×, 1×, 2×, or 4× to change the pace. The wind icon reduces motion.

**Independent** lets the Controller choose an action from each world's own latent state. If one episode ends early, its final grid and metrics stay visible while the other one continues.

**Synchronized** applies the action chosen in Reality to both worlds. If Reality ends while Dream is still running, Dream receives the status `cutoff`. Switching modes restarts both episodes with the same seed.

**Perspective / Overhead** changes the projection without restarting the episodes. In Overhead, rows and columns are numbered from 0 to 7. On narrow screens, scroll down to see Dream. When both episodes end, the summary shows Dream minus Reality.

### What happens at each step?

In Reality, Model V encodes the observation, the Controller chooses an action, and the demo calls `env.step`. The risk indicator is a one-step prediction from Model M. Only the real environment can report an actual collision.

Dream starts from the encoding of the same observation. From then on, the next input to Model M is its own predicted latent state. The decoder is only used to display the grid. Dream terminates when `logit > 0`. At step 100, termination takes precedence over the step limit.

Immediate and cumulative rewards are rounded to two decimal places. Hover over either value to read the original number.

### Inspecting the state through the API

Each server keeps one pair of episodes.

| Request | JSON body | Result |
| --- | --- | --- |
| `GET /api/state` | — | The current snapshot |
| `POST /api/step` | `{}` | One step forward |
| `POST /api/reset` | `{"seed":42,"mode":"independent"}` | A fresh pair of episodes |

On each grid, 0 represents an empty cell, 1 a Piggy, and 2 Red.

### Reading the discrepancy in Synchronized mode

**Show Discrepancy** is on by default. A red outline with a plus sign marks an extra Piggy in Dream. A blue ghost with a dashed outline and a minus sign marks a missing Piggy. A yellow outline indicates a difference between Red and an empty cell. If Red takes the place of a Piggy or vice versa, that cell is counted only in the Piggy category. Turn the overlay off to see the original decoded grid. Independent mode has no discrepancy overlay or error measurement.

> **State discrepancy** is the number of cells with different labels divided by 64. At step 0, the difference comes from Model V reconstructing the initial observation. Later steps include both rollout and decoding errors.

The golden light flows steadily along the Reality side of the river. The branches on the Dream side spread out in proportion to the square root of the discrepancy, with smoothing between steps. In Independent mode, the river's motion is purely decorative. If Dream ends early and Reality moves on, the overlay disappears and the history stops at the last shared step.

**Research View** pauses playback. Hover, tap, or use the arrow keys on the chart to inspect the number and percentage of mismatched cells at each step. Press Esc to close it.

**P(terminate)** is the sigmoid of the logit Model M predicted for the action just taken. Reality uses the encoding of its observation before the action. Dream uses its rollout latent before the action. At step 0, neither side has taken an action yet. The warning above each board refers to the next action. The status label shows the outcome in the environment or the prediction in Dream.

One detail matters when comparing the [demo](../src/world_model_grid/graphic.py) with [Controller training](../src/world_model_grid/dream_train.py). Dream terminates when `logit > 0`. During CEM training, `logit >= 0` stops subsequent rewards from counting. The two rules differ only when the logit is exactly zero.

## <img src="images/fold/icon-grid.svg" width="31" alt="">Images and audio

`assets/sprites/` supports PNG, JPEG, and WebP. The demo looks for each pair of names in order, preferring `bird` over `red`, `pig` over `pig3`, `pig-crown` over `pig1`, and `pig-helmet` over `pig2`. You can also pass `--bird-image`, `--obstacle-image`, and `--cutout-sprites`.

Select **Sprites** to replace individual images in the current window. The images stay in the browser. If you have already removed the background, you can turn off the cutout option. With the same seed and cell, both worlds use the same Piggy variant.

The four existing local images belong to their respective owners. The repository has no record of permission to redistribute them. The demo uses their original paths. The background, `panorama.webp`, is an original illustration generated for this demo with OpenAI ImageGen. Canvas, CSS, and SVG draw the boards, animations, icons, and effects. Web Audio synthesizes the sound locally. See the [DejaVu font license](../src/world_model_grid/graphic_ui/FONT-LICENSE.txt).

I describe how I used AI to build the interface and illustrate the README in [AI Use](../README.md#ai-use).

## <img src="images/fold/icon-results.svg" width="31" alt="">Testing the demo

```bash
uv run pytest -q
node --test tests/graphic_ui.test.mjs
```

The Python tests cover boundary and Piggy collisions, termination at step 100, both simulation modes, early endings, and the server lifecycle. Scenarios using `ScriptedModels` run on test data. The Node.js tests cover sprite positions, dialogue pairing, Piggy variants, caching, disintegration effects, and the Dream ending.

### Comparing the demo with the earlier 2D version

The CPU regression check covered 4,478 snapshots from 52 episodes against `9eabe18`. Each combination of mode and Model M version used the same 13 seeds (0, 42, 1, 2, 3, 5, 9, 17, 41, 48, 68, 99, and 175), the same Model V checkpoint from epoch 216, and the same Controller.

The grids, actions, rewards, totals, step counts, statuses, risk estimates, collision data, and Dream latent states all matched after every step. The examples below are regression checks. They say very little about the Controller's overall survival rate.

| Model M | Seed | Mode | Reality | Dream |
| --- | ---: | --- | --- | --- |
| Single | 0 | Independent | Hit a Piggy at step 2 | Predicted termination at step 3 |
| Single | 0 | Synchronized | Hit a Piggy at step 2 | Cut off at step 2 |
| Single | 42 | Independent | Survived 100 steps | Predicted termination at step 21 |
| Single | 42 | Synchronized | Survived 100 steps | Predicted termination at step 15 |
| Rollout | 42 | Independent | Survived 100 steps | Predicted survival for 100 steps |
| Rollout | 42 | Synchronized | Survived 100 steps | Predicted termination at step 12 |

### Benchmarking in Chromium

On Linux, start the server with the single-step checkpoint, then run the benchmark in a second terminal. The benchmark needs Playwright for Python and Chromium or Chrome on your PATH. Setting up Playwright may require an internet connection the first time. The demo itself runs without Playwright.

```bash
uv run graphic.py --serve --port 8765

# In a second terminal
uv run --with playwright python tests/measure_graphic.py --port 8765 --output /tmp/grid-frames
```

Add `--mode synchronized` to measure with the discrepancy overlay on. Use a new output directory for each run. The script resets the server to seed 42, runs Independent mode by default with audio and motion on, then uses seed 0 to check a collision. Keep the window visible throughout the run. Pass `--software` to force CPU rendering for comparison.

`report.json` contains the summary. Each row in the other JSON arrays records the time since the start of the sample, the interval between callbacks in milliseconds, the Reality step, and the Dream step.

To compare saved runs, use `python tests/report_graphic.py /tmp/grid-frames` and append any other output directories. The script exports CSV, checks the results against `report.json`, and applies the 60 FPS threshold before rounding.

P95 and P99 measure intervals between `requestAnimationFrame` (rAF) callbacks. Clock resolution alone can make a steady 60 Hz cadence alternate between 16.6 and 16.7 ms. `over_16_67_ms` counts every interval above the raw threshold. `over_25_ms` counts intervals longer than 1.5 refresh cycles at 60 Hz. Measuring CPU time or frame presentation requires a separate trace. Both ending phases are excerpts from the 4× run, so count them only once when aggregating a run.

### Using a virtual Xorg display

When measuring on a physical display, keep the desktop session as it is. On a Linux CI machine with the Xorg `dummy` driver configured, start Xorg and Chromium in the same shell session and IPC namespace. This lets Chromium transfer frames through MIT-SHM. If the two processes share only the X11 socket, Chromium may have to copy the entire frame through it.

`xdpyinfo` only tells you whether the server supports MIT-SHM. To check actual use, run `ipcs -m` in the same session while Chromium is running. Look for segments that match the window size with `nattch` of at least 2.

This example assumes display `:89` is free and the demo server is already running on port 8765. Check the line marked `*` in `xrandr` for the active refresh rate. Use a new output directory for each run.

```bash
(
  set -eu
  umask 077
  tmp=$(mktemp -d)
  export DISPLAY=:89 XAUTHORITY="$tmp/auth"
  touch "$XAUTHORITY"
  xauth add "$DISPLAY" . "$(mcookie)"
  Xorg "$DISPLAY" -nolisten tcp -noreset -auth "$XAUTHORITY" >"$tmp/xorg.log" 2>&1 &
  server=$!
  trap 'kill "$server" 2>/dev/null || true' EXIT
  for i in {1..50}; do
    kill -0 "$server"
    if xrandr --current >"$tmp/modes" 2>/dev/null; then break; fi
    sleep .1
  done
  grep '[*]' "$tmp/modes"
  uv run --with playwright python tests/measure_graphic.py --port 8765 \
    --mode synchronized --output "$tmp/synchronized"
  echo "$tmp/synchronized"
)
```

If disk latency is high and `/dev/shm` has enough space, you can set `TMPDIR=/dev/shm` for the demo or benchmark process. Python can then create the temporary Chromium profile in RAM. Check `df -h /dev/shm` first, especially in containers with limited shared memory. The temporary profile is removed when the window closes. This setting is independent of MIT-SHM. Record the profile location and keep it the same across comparisons.

Record the refresh rate, viewport, DPR, rendering mode, and memory configuration for each run. FPS uses all the intervals between rAF callbacks. Check `max_ms` and `over_25_ms` as well. A high average FPS can still hide an occasional long pause.

### Results on the Linux cloud machine

These measurements are from `7a0b90a`. See [CHECKPOINT.md](../CHECKPOINT.md) for later runs.

- Debian 13, AMD EPYC 9V74 limited to 2 vCPUs, no hardware GPU.
- Chromium 156.0.8078.79 in app mode, 1364×1024 display at 60.01 Hz. Requested window size 1260×900, actual viewport 1180×812, DPR 1.
- Python 3.14, PyTorch 2.15.0 CPU, Model V epoch 216, single-step Model M epoch 98, and the trained Controller.
- Independent mode, Perspective view, all effects on. Screen recording and benchmarking ran separately.

> The table shows callback intervals with Chromium's default settings. Compositor presentation times were not measured. Both ending phases are excerpts from the 4× sample. The last two columns count intervals above each threshold.

| Phase | Seconds | Last step in Reality / Dream | FPS | p95 ms | p99 ms | >25 ms | >50 ms |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Idle | 10.01 | 0 / 0 | 57.82 | 16.8 | 49.9 | 10 | 2 |
| 1× | 12.01 | 19 / 19 | 57.02 | 16.8 | 33.4 | 16 | 5 |
| 4× | 20.01 | 100 / 21 | 56.82 | 16.8 | 50.0 | 32 | 9 |
| Dream ends | 1.70 | 30 / 21 | 58.25 | 16.8 | 49.9 | 2 | 0 |
| Reality reaches 100 | 3.10 | 100 / 21 | 58.72 | 16.8 | 50.0 | 2 | 0 |
| Collision, seed 0 | 4.02 | 2 / 3 | 57.77 | 16.8 | 33.3 | 8 | 0 |

In the first 15 seconds at 4×, Reality reached step 93 at 56.02 FPS. The results varied across runs. A run that queried WebGL and identified SwiftShader reached 56.42 / 51.36 / 53.72 FPS at idle / 1× / 4×. Forcing CPU rendering gave 55.42 / 56.85 / 58.41 FPS. These runs fell short of a steady 60 FPS. They did not cover an RTX 5080, Windows, or macOS.

The visual checks covered 844 renders across both projections, 108,032 cells, and 19,790 sprite positions. Reduced motion was enabled to read the sprite anchors. There were no JavaScript errors or requests outside localhost during this check. Other checks covered switching modes, changing maps repeatedly, Replay, replacing sprites, and layouts from 320 to 1920 px wide. With port 8765 already in use, closing the app window released the alternate port.

[Back to the README](../README.md#reality--dream)

---

<p align="center">
  <a href="experiments/controller/README.md">← Controller</a>&ensp;
  <a href="#page-top">↑ Back to top</a>&ensp;
  <a href="../CHECKPOINT.md">Benchmarks →</a>
</p>
