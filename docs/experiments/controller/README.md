<a name="page-top"></a>

[![World Model Grid](../../images/fold/masthead.svg)](../../../README.md)

<p align="center">
  <a href="../../../README.md">README</a>&ensp;
  <a href="../../../README.md#experiment-logs">Experiment logs</a>&ensp;
  <a href="https://github.com/Tunnlee/world-model-grid/blob/main/docs/experiments/controller/README.md">Tiếng Việt</a>&nbsp;/&nbsp;<strong>English</strong>
</p>

# Controller — CEM baseline with a 15-step rollout

<p align="center">
  <a href="../../archive/model_v%20v1/obstacle-class-weight-runs-03-06.md">Model V v1</a>&ensp;
  <a href="../model_v%20v2/README.md">Model V v2</a>&ensp;
  <a href="../model_m/README.md">Model M</a>&ensp;
  <strong>Controller</strong>
</p>

I used `test-run-01` on W&B as my first baseline for the Controller. In this run, I used the Cross-Entropy Method (CEM) to search for the parameters of a linear policy. Model M predicted what would happen each time the Controller selected an action in the imagined environment.

## <img src="../../images/fold/icon-install.svg" width="31" alt="">Setup

| Parameter | `test-run-01` |
| --- | ---: |
| Generations | 150 |
| Sets of parameters per generation | 1,000 |
| Initial states per generation | 64 |
| Rollout horizon | 15 steps |

In each generation, I evaluated all the candidates from the same 64 safe states sampled from the training dataset. I averaged each candidate's cumulative predicted reward across those 64 initial states. Once Model M predicted termination, subsequent steps no longer contributed to the score.

## <img src="../../images/fold/icon-results.svg" width="31" alt="">Results on W&B

![W&B training logs for the first Controller run](<Screenshot 2026-12-12 120746.png>)

> What I have here is a baseline for the **reward the Controller accumulated in the environment predicted by Model M**. How long will the same Controller survive when I put it in `GridEnv8x8`? I still need to evaluate that separately.

[Back to the README](../../../README.md#controller)

---

<p align="center">
  <a href="../model_m/README.md">← Model M</a>&ensp;
  <a href="#page-top">↑ Back to top</a>&ensp;
  <a href="../../graphic-demo.md">The Midnight Fold →</a>
</p>
