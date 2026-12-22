<a name="page-top"></a>

[![World Model Grid](../../images/fold/masthead.svg)](../../../README.md)

<p align="center">
  <a href="../../../README.md">README</a>&ensp;
  <a href="../../../README.md#experiment-logs">Experiment logs</a>&ensp;
  <a href="https://github.com/Tunnlee/world-model-grid/blob/main/docs/experiments/model_m/README.md">Tiếng Việt</a>&nbsp;/&nbsp;<strong>English</strong>
</p>

# Model M — Single-step and rollout baselines

<p align="center">
  <a href="../../archive/model_v%20v1/obstacle-class-weight-runs-03-06.md">Model V v1</a>&ensp;
  <a href="../model_v%20v2/README.md">Model V v2</a>&ensp;
  <strong>Model M</strong>&ensp;
  <a href="../controller/README.md">Controller</a>
</p>

<details>
<summary><strong>Contents</strong></summary>

- **[Setup](#setup)**
- **[Results at the last logged epoch](#results-at-the-last-logged-epoch)**
- **[Which checkpoint does W&B call `best`?](#which-checkpoint-does-wb-call-best)**
- **[Rollout — `rollout-run-01`](#rollout--rollout-run-01)**

</details>

I used my first two single-step training runs as a baseline for the Model M experiments. I logged both runs in the `World-model-grid-model-m` project on W&B.

## <img src="../../images/fold/icon-install.svg" width="31" alt="">Setup

For both runs, I used a batch size of `1024`, an initial learning rate of `0.003`, and a maximum of 1,000 epochs.

| Parameter | `test-run-01` | `test-run-02` |
| --- | ---: | ---: |
| W&B run ID | `9es34icu` | `n1utt3vr` |
| Last epoch | 282 | 205 |
| Final learning rate | 0.000001 | 0.00000293 |
| Training time | 2 h 28 min 36 s | 4 h 8 min 54 s |

Both runs ended before reaching the limit. The logs I have do not tell me why they stopped, which seeds I used, or which version of the dataset and model configuration I used for each run.

## <img src="../../images/fold/icon-results.svg" width="31" alt="">Results at the last logged epoch

| Metric | `test-run-01` | `test-run-02` |
| --- | ---: | ---: |
| Train average loss ↓ | **1.69188** | 1.71553 |
| Validation average loss ↓ | **1.72330** | 1.76151 |
| Validation state loss ↓ | 0.04876 | **0.04681** |
| Validation reward loss ↓ | **1.08415** | 1.09781 |
| Validation termination loss ↓ | **0.59038** | 0.61689 |
| State cosine similarity ↑ | 0.99041 | **0.99105** |
| Reward MAE (safe) ↓ | **0.15799** | 0.15988 |
| Reward MAE (term) ↓ | **5.12304** | 5.16463 |
| Termination precision ↑ | **13.91%** | 13.62% |
| Termination recall ↑ | **79.63%** | 78.79% |
| Termination F1 ↑ | **23.69%** | 23.23% |
| State step-copy ratio ↓ | 1.72% | **1.65%** |

`test-run-01` ended with a **2.17%** lower validation loss. However, `test-run-02` had a **4.00%** lower state loss and a slightly higher cosine similarity.

To calculate `step_copy_ratio`, I divide the sum of squared prediction errors by the sum of squared errors I would get if I simply copied the current state as my prediction for the next step.

> What caught my attention was the difference between termination recall and precision. Both runs detected about **79–80%** of the actual terminal transitions, but only about **14%** of the transitions they predicted as terminal actually ended the episode.

The validation dataset contains 336,590 safe transitions and 7,006 terminal transitions, a ratio of roughly **48 to 1**. I keep this imbalance in mind when reading the results. With only two runs, I still cannot tell how much of the low precision it explains.

## <img src="../../images/fold/icon-files.svg" width="31" alt="">Which checkpoint does W&B call `best`?

When I went through the six artifact versions in the project, the `best` alias of `model-m-single` pointed to the checkpoint from `test-run-02`. Each run assigns that alias when it uploads its own best checkpoint.

The table above shows the last epoch of each run. To compare the two saved checkpoints, I would have to go back to the validation loss at the epoch when each one was saved.

## <img src="../../images/fold/icon-memory.svg" width="31" alt="">Rollout — `rollout-run-01`

Early in this run, state loss went up to almost 2.9. During that period, termination loss, reward loss, and safe reward MAE started coming down after an initial jump. Cosine similarity dropped as well, while the step-copy ratio went up to almost 1. As state loss gradually came down, termination loss and both reward metrics started going up again.

> What I found the strangest was that **all six validation curves flattened out around the same time**, somewhere between `Step` 25 and 40 on W&B.

Looking at those curves, I wonder whether the optimizer had reached a point where improving one of the three predictions meant making another one worse. I still do not know why they all flattened out together.

![W&B validation curves for rollout-run-01](<Screenshot 2026-12-12 120912.png>)

[Back to the README](../../../README.md#model-m)

---

<p align="center">
  <a href="../model_v%20v2/README.md">← Model V v2</a>&ensp;
  <a href="#page-top">↑ Back to top</a>&ensp;
  <a href="../controller/README.md">Controller →</a>
</p>
