<a name="page-top"></a>

[![World Model Grid](../../images/fold/masthead.svg)](../../../README.md)

<p align="center">
  <a href="../../../README.md">README</a>&ensp;
  <a href="../../../README.md#experiment-logs">Experiment logs</a>&ensp;
  <a href="https://github.com/Tunnlee/world-model-grid/blob/main/docs/experiments/model_v%20v2/README.md">Tiếng Việt</a>&nbsp;/&nbsp;<strong>English</strong>
</p>

# Model V v2 — The first three training runs

<p align="center">
  <a href="../../archive/model_v%20v1/obstacle-class-weight-runs-03-06.md">Model V v1</a>&ensp;
  <strong>Model V v2</strong>&ensp;
  <a href="../model_m/README.md">Model M</a>&ensp;
  <a href="../controller/README.md">Controller</a>
</p>

<details>
<summary><strong>Contents</strong></summary>

- **[Setup](#setup)**
- **[Results at the last logged epoch](#results-at-the-last-logged-epoch)**
- **[What I wanted to try next](#what-i-wanted-to-try-next)**
- **[Obstacle class weight raised to the power of ¾](#obstacle-class-weight-raised-to-the-power-of-)**
  - [Results at the last logged epoch](#results-at-the-last-logged-epoch-1)
  - [How early did the difference show up?](#how-early-did-the-difference-show-up)
  - [W&B plots](#wb-plots)
  - [Trying a few other seeds](#trying-a-few-other-seeds)
  - [Moving on to Model M](#moving-on-to-model-m)

</details>

When I looked at the metrics on W&B, I had a feeling that I was stopping the training a bit too early. Some of the curves still looked like they had room to improve. So I tried training the same version of Model V for different lengths of time.

## <img src="../../images/fold/icon-install.svg" width="31" alt="">Setup

I used a batch size of `1024` and an initial learning rate of `0.002` for all three runs.

| Run on W&B | When I stopped training |
| --- | --- |
| `test-run-01` | After 80 epochs |
| `test-run-02` | After 100 epochs |
| `long-run-01` | Early stopping with `patience=15` and a hard limit of 1,000 epochs |

## <img src="../../images/fold/icon-results.svg" width="31" alt="">Results at the last logged epoch

| Metric | `test-run-01` | `test-run-02` | `long-run-01` |
| --- | ---: | ---: | ---: |
| Epochs completed | 80 | 100 | 331 |
| Average loss ↓ | 0.0754 | 0.0625 | 0.0576 |
| Exact-map accuracy ↑ | 9.00% | 14.13% | 17.69% |
| Obstacle precision ↑ | 68.32% | 73.00% | 75.38% |
| Obstacle recall ↑ | 97.33% | 98.24% | 98.52% |
| Obstacle F1 ↑ | 80.29% | 83.76% | 85.41% |
| Agent accuracy ↑ | 99.40% | 99.97% | 99.97% |
| Training time | 29.6 min | 33.8 min | 107.5 min |

> The two metrics that improved the most were exact-map accuracy and obstacle precision. From the first run to the last, exact-map accuracy went up by **8.69 percentage points** and obstacle precision by **7.06 percentage points**. Obstacle recall also went up from **97.33% to 98.52%**.

![W&B metrics for the first three Model V v2 runs](Images/1796379202522_62997682325115431_7800274134629818808_49a9fcbfc039b5ff9a3a363c75022d7e.jpg)

## <img src="../../images/fold/icon-future.svg" width="31" alt="">What I wanted to try next

I wanted to see if I could improve **obstacle recall** by changing just the obstacle class weight to `obstacle_weight ** 0.75`. I would keep the weights of the other two classes and the training configuration unchanged.

I had already tried taking the square root of the obstacle class weight in [Runs 3–6 of Model V v1](../../archive/model_v%20v1/obstacle-class-weight-runs-03-06.md). Precision went up, but recall went down. With an exponent of ¾ on v2, I wanted to check all three things together. Did the model pick up more of the actual obstacles? Did it add more obstacles in empty cells? And how often did it get the entire map right?

## <img src="../../images/fold/icon-vision.svg" width="31" alt="">Obstacle class weight raised to the power of ¾

I compared `new-obstacle-class-weight(^0.75)` with `long-run-01`.

### Results at the last logged epoch

| Metric | `long-run-01` | Exponent 0.75 | Change |
| --- | ---: | ---: | ---: |
| Exact-map accuracy ↑ | 17.69% | **26.95%** | **+9.25 pp** |
| Obstacle F1 ↑ | 85.41% | **88.24%** | **+2.82 pp** |
| Obstacle precision ↑ | 75.38% | **80.31%** | **+4.93 pp** |
| Obstacle recall ↑ | **98.52%** | 97.89% | −0.63 pp |
| Agent accuracy ↑ | 99.970% | **99.978%** | Almost unchanged |
| Average loss ↓ | 0.05759 | **0.05038** | 12.5% lower |
| Epochs logged | 331 | **231** | 100 fewer epochs |
| Training time | 1 h 47 min | **1 h 13 min** | About 32% shorter |

> I kept the changes from the original summary. Here, pp stands for percentage points. Subtracting the rounded percentages in the table can give a difference of 0.01 percentage points.

### How early did the difference show up?

- **At epoch 100**, the run with an exponent of ¾ was already ahead. Exact-map accuracy was **16.59% vs. 13.63%** and obstacle F1 was **85.11% vs. 83.21%**.
- **Averaged over the last 20 epochs**, exact-map accuracy was **26.40% vs. 17.80%** and obstacle F1 was **88.11% vs. 85.44%**.
- **At the last epoch**, exact-map accuracy reached **26.95%**. The highest value I saw at any point in `long-run-01` was **18.12%**.

### W&B plots

![W&B comparison of the run with an exponent of ¾ and long-run-01](Images/1796404525972_62997682325115431_7800274134629818808_73e0ddee6e3adfdb561605ac7f0236cb.jpg)

The brown line is the run with an exponent of ¾. The green line is `long-run-01`. After the first part of training, the two curves start to separate quite clearly on the Exact Map and precision plots. F1 also stays higher toward the end despite a few short drops. The recall curves stay close to each other, with `long-run-01` slightly ahead at the last logged epoch.

> The funny thing is that the one metric I originally wanted to improve, **obstacle recall**, actually went down a little. The model missed a few more of the real obstacles, while precision, F1, and exact-map accuracy all improved. This run also finished 100 epochs earlier and took about 34 minutes less.

### Trying a few other seeds

After the 231-epoch run, I tried running the same experiment again with a few different seeds. All of them performed considerably worse than the first run.

Looking at `learning_rate` on W&B, I noticed that the learning rate started dropping earlier in the later runs. I still do not know why the results differed so much. The learning rate plot alone cannot tell me that. So far, I have been unable to reproduce the first result across seeds.

### Moving on to Model M

I plan to use the best checkpoint from the 231-epoch run with an exponent of ¾. The checkpoint I used for validation was saved at epoch 216. I will freeze Model V at that point and use the same encoder for both the training and validation datasets. I can then use the two encoded datasets for single-step training of Model M before moving on to rollouts.

[Back to the README](../../../README.md#model-v-v2)

---

<p align="center">
  <a href="../../archive/model_v%20v1/obstacle-class-weight-runs-03-06.md">← Model V v1</a>&ensp;
  <a href="#page-top">↑ Back to top</a>&ensp;
  <a href="../model_m/README.md">Model M →</a>
</p>
