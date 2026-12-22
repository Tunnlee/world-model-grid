<a name="page-top"></a>

[![World Model Grid](../../images/fold/masthead.svg)](../../../README.md)

<p align="center">
  <a href="../../../README.md">README</a>&ensp;
  <a href="../../../README.md#experiment-logs">Experiment logs</a>&ensp;
  <a href="https://github.com/Tunnlee/world-model-grid/blob/main/docs/archive/model_v%20v1/obstacle-class-weight-runs-03-06.md">Tiếng Việt</a>&nbsp;/&nbsp;<strong>English</strong>
</p>

# Model V v1 — Obstacle class weight in Runs 3–6

<p align="center">
  <strong>Model V v1</strong>&ensp;
  <a href="../../experiments/model_v%20v2/README.md">Model V v2</a>&ensp;
  <a href="../../experiments/model_m/README.md">Model M</a>&ensp;
  <a href="../../experiments/controller/README.md">Controller</a>
</p>

<details>
<summary><strong>Contents</strong></summary>

- **[Setup](#setup)**
- **[Summary](#summary)**
- **[W&B plots](#wb-plots)**
  - [Obstacle recall](#obstacle-recall)
  - [Obstacle precision](#obstacle-precision)
  - [Obstacle F1](#obstacle-f1)
  - [Exact-map accuracy](#exact-map-accuracy)
  - [Agent accuracy](#agent-accuracy)
  - [Validation loss](#validation-loss)
  - [Training loss](#training-loss)
- **[Reconstruction examples](#reconstruction-examples)**
  - [Run 6 — Square root of the obstacle class weight](#run-6--square-root-of-the-obstacle-class-weight)
  - [Run 4 — Original obstacle class weight](#run-4--original-obstacle-class-weight)
- **[Why I kept the original weight](#why-i-kept-the-original-weight)**
- **[Limitations](#limitations)**

</details>

When I looked at the reconstructed observations, I noticed that Model V kept putting obstacles in cells that were originally empty. Was I giving the obstacle class too much weight?

To check this, I tried reducing the weight and compared the metrics on W&B. I also went back to a few observations from the validation dataset to see which cells the model got wrong.

## <img src="../../images/fold/icon-install.svg" width="31" alt="">Setup

- In **Runs 3–4**, I kept the original obstacle class weight.
- In **Runs 5–6**, I took the square root of the obstacle class weight.

On the plots below, `run-03` is pink, `run-04` is orange, `run-05` is light blue, and `run-06` is turquoise.

## <img src="../../images/fold/icon-results.svg" width="31" alt="">Summary

| Runs | Obstacle class weight | Obstacle recall | Obstacle precision | Obstacle F1 | What I saw in the reconstructions |
| --- | --- | --- | --- | --- | --- |
| 3–4 | Original | Higher | Lower | Slightly lower | Run 4 picked up the actual obstacles but also added a few in empty cells. |
| 5–6 | Square root | Lower | Higher | Slightly higher | Run 6 missed some obstacles or put them in the wrong cells. |

## <img src="../../images/fold/icon-memory.svg" width="31" alt="">W&B plots

### Obstacle recall

![Obstacle recall over the training epochs of Runs 3–6](images/wandb-obstacle-recall.png)

Runs 3–4 maintained higher recall for most of the training process. After I reduced the weight, the model missed more of the actual obstacles.

### Obstacle precision

![Obstacle precision over the training epochs of Runs 3–6](images/wandb-obstacle-precision.png)

Runs 5–6 achieved higher precision. This was what I initially wanted to see. The model was predicting fewer obstacles in empty cells.

### Obstacle F1

![Obstacle F1 over the training epochs of Runs 3–6](images/wandb-obstacle-f1.png)

Runs 5–6 had a slight advantage, although Run 4 came quite close. The problem I have with deciding based on F1 alone is that the two types of errors can have very different consequences for the agent.

### Exact-map accuracy

![Exact-map accuracy over the training epochs of Runs 3–6](images/wandb-exact-map.png)

Runs 5–6 finished above Run 3, with Run 4 close to them. There was enough variation between runs that I would want to repeat the experiment before drawing a general conclusion.

### Agent accuracy

![Agent accuracy over the training epochs of Runs 3–6](images/wandb-agent-accuracy.png)

Agent accuracy stayed relatively high in all four runs. Run 4 dropped sharply a few times. I did not see a clear difference between the two ways of setting the weight here.

### Validation loss

![Validation loss over the training epochs of Runs 3–6](images/wandb-validation-loss.png)

Validation loss decreased in all four runs, with a few short spikes. Run 3 remained higher toward the end. Taking the square root did not consistently give me a lower validation loss.

### Training loss

![Training loss over the training epochs of Runs 3–6](images/wandb-train-loss.png)

Training loss dropped quickly in all four runs. Run 3 ended above the others. Even with a low training loss, I still needed to check whether the model could reconstruct all the obstacles.

## <img src="../../images/fold/icon-vision.svg" width="31" alt="">Reconstruction examples

### Run 6 — Square root of the obstacle class weight

![Ground truth and reconstructed observations from Run 6](images/reconstruction-run-06.png)

There are fewer extra obstacles in these examples. However, some of the actual obstacles have disappeared or moved to another cell.

### Run 4 — Original obstacle class weight

![Ground truth and reconstructed observations from Run 4](images/reconstruction-run-04.png)

In these examples, the model picked up the actual obstacles and added a few more in empty cells.

## <img src="../../images/fold/icon-controller.svg" width="31" alt="">Why I kept the original weight

The whole point of teaching the agent to avoid obstacles is to help it survive. So which of these two mistakes would I be more worried about?

- **A false positive.** The agent might avoid a cell it could have safely moved into and take a longer route.
- **A false negative.** The agent might move into a cell it thinks is empty and end the episode right there.

> At this point, I would prioritize obstacle recall over a slight improvement in precision or F1. I decided to **keep the original obstacle class weight** for Model V v1.

## <img src="../../images/fold/icon-future.svg" width="31" alt="">Limitations

> These plots and reconstructions cover the runs I had at the time. I still need to compare the two configurations across multiple seeds. Model V only reconstructs observations. To find out whether higher recall actually helps the agent survive longer, I need to evaluate the policy in the real environment.

[Back to the README](../../../README.md)

---

<p align="center">
  <a href="../../../README.md">← README</a>&ensp;
  <a href="#page-top">↑ Back to top</a>&ensp;
  <a href="../../experiments/model_v%20v2/README.md">Model V v2 →</a>
</p>
