# My notes

## Day 1

**What I learned**

- The basics of NumPy.
- How to write a simple hidden layer in a neural network.
- How to read the config and set up file paths.
- A bit more about fancy indexing.

**What I did**

- Set up the grid.
- Implemented `reset()` and `get_state()`.

**Questions**

- What actually is Reinforcement Learning? What conventions do people usually follow?
- What role does the state play in all of this?

## Day 2

**What I learned**

- Some conventions for using mypy.
- A little about Markov decision processes. The agent takes an action, the environment responds, and the agent gets a reward. I want to find a policy that maximizes cumulative reward. Given this state, which action should I take?
- A little about pointers and writing to files.

**What I did**

- Implemented `step(action)` and wrote `test_env`.
- Wrote `collect_data` and collected the data in `dataset.npz`.

## Day 3

Wrote the docstrings and the README.

## Day 4

Wrote an autoencoder from scratch to prepare myself for Model V.

Learned how a few PyTorch classes are structured and how autograd and the optimizer work.

## Day 5

Collected data for `model_v`. Learned a bit about subclassing `Dataset`, wrote my own dataset class, and set up the `DataLoader`.

## Day 6

**What I learned**

- One-hot encoding.
- How softmax and cross-entropy loss work.

**Questions**

- What role does a nonlinear activation function play? Is there an intuitive way to visualize what it does?
- How does the Adam optimizer work?

**What I did**

Wrote the `ModelV` class and tried training it.

## Day 7

Learned how to adjust the learning rate, keep track of the loss, and log the results to W&B.

Tried a few combinations of learning rates and batch sizes. Evaluated the results and logged the parameters to W&B.

## Day 8

Got the metrics for the trained model.

The model keeps predicting extra obstacles. Maybe I gave the obstacle class too much weight in `CrossEntropyLoss`. Or maybe 16 dimensions just aren't enough to encode all the information about the obstacles when both the number of obstacles and their positions vary from one map to another.

Agent accuracy is already good enough for me (0.9979).

Split up the different ways of running `model_v` and tried taking the square root of the obstacle class weight to see what would happen.

Learned how to use the `-m` flag and how it affects module imports in Python.

## Day 9

Passed `states` and `next_states` through the encoder of Model V. Each state now has a shape of `(16,)`.

**What I learned**

- How to organize the files and how devices work in PyTorch.
- BatchNorm and LayerNorm.
- How GELU and SiLU came about.

**Questions**

- How do I visualize what a neural network and its nonlinear activation functions do to the space the data lies in?
- How do I draw that? 🎅

## Day 10

Learned about affine transformations, nonlinearity in neural networks, spaces, and manifolds. I can finally picture how the space changes as the data passes through a neural network.

Wrote `PredDataset` and `ModelM`.

Next up, more fancy indexing.

## Day 11

**What I learned**

- How `BCEWithLogitsLoss` works.
- How to keep track of tensor dimensions.

**What I did**

Wrote the functions for training, validation, the main entry point, loss computation, and positive class weighting. Simplified the logic in a few of them.

**What I took away from today**

A neural network uses affine transformations and nonlinear activation functions to learn patterns in the data.

Next, I want to reduce training time and work on the indexing.

## Day 12

Learned how to use `defaultdict`, manage data inside a class, and use `detach()` to control what stays in the computation graph.

Wrote `MetricTracker`. Moved the data to the GPU and increased the batch size to speed up training.

Still need to finish `compute()` and rollout validation.

## Day 13

Refactored `MetricTracker` and reorganized the different parts of the class.

## Day 14

Wrote the rollout validation function, rewrote `RolloutDataset`, and fixed a few potential bugs along the way.

**HUGE BUG 😭😭 🥀**

**I'M REWRITING MODEL M NEXT WEEK.**

## Days 15, 16, and 17

Rewrote `model_v` and `model_m`. Both now follow the same structure.

```text
BaseDataset
DataManager
Model
MetricTracker
Trainer
main()
```

Next, fine-tune Model V again and train Model M.

My head hurts so much.

## Days 18 and 19

Fine-tuned Model V and ran ablation experiments. Trained Model M.

## Day 20

I still couldn't figure out why the metrics were so far from what I expected, so I changed the architecture of Model M.

## Day 21

Read about tree climbing, random search, and the continuous and categorical versions of CEM.

A note to myself on the two versions of CEM.

| CEM | What I sample | What I update |
| --- | --- | --- |
| Continuous | Weights and biases | Mean and standard deviation |
| Categorical | Actions | Probabilities `P` |

## Day 22

Learned a few more functions and methods for working with tensors. Figured out how to use the outermost dimension of a tensor to run computations in parallel.

Wrote `cem`, `dream_rollout`, and the helper functions.

**THE LAST PIECE IS IN PLACE.**

### MY CULTIVATION IS COMPLETE

> The divine eye opens and takes in all things.<br>
> A single thought unfolds a dream and glimpses fate.<br>
> With the inner art mastered, a path to life appears.<br>
> Ten thousand birds rise from the sea and pierce the clouds!

Until we meet again, fellow cultivators.

## Days 23 and 24

Worked on `graphic.py`, wrote the README, and finished the docstrings.
