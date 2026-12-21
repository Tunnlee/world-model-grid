"""Linear controller and Cross-Entropy Method training utilities.

Notes
-----
Rollout tensors use the order candidate, initial state, latent dimension.
"""

import torch
import torch.nn as nn
import torch.nn.functional as F

import wandb

if __package__:
    from .model_m import ModelM
    from .model_m import DataManager
    from . import config

else:
    import config
    from model_m import ModelM
    from model_m import DataManager


class Controller(nn.Module):
    """Linear policy mapping latent states to action logits.

    Attributes
    ----------
    backbone : torch.nn.Linear
        Matrix and bias mapping latent state to action logits.
    """

    def __init__(self, z_dim=config.LATENT_DIM, a_dim=config.NUM_ACTION):
        """Initialize Controller.

        Parameters
        ----------
        z_dim : int, optional
            Latent dimension.
        a_dim : int, optional
            Number of actions.
        """
        super().__init__()
        self.backbone = nn.Linear(z_dim, a_dim)

    def forward(self, x):
        """Compute action logits from latent state.

        Parameters
        ----------
        x : torch.Tensor
            Latent tensor with final dimension z_dim.

        Returns
        -------
        torch.Tensor
            Action logits with final dimension a_dim.
        """
        return self.backbone(x)


class DreamTrainer:
    """Manage CEM parameter optimization in latent dream rollouts.

    Attributes
    ----------
    mean, std : torch.Tensor
        Mean and standard deviation of the CEM parameter distribution.
    model : ModelM
        Dynamics model scoring imagined rollouts.
    """

    def __init__(
        self,
        model: ModelM,
        run,
        n_state=config.N_STATE,
        pop_size: int = config.POPULATION,
        elite_size: int = config.ELITE_SIZE,
        device: torch.device = torch.device("cpu"),
    ):
        """Initialize global attributes to be used across methods.

        Parameters
        ----------
        model : ModelM
            Dynamics model loaded with weights.
        run : wandb.Run
            Active W&B run used for metric logging.
        n_state : int, optional
            Number of initial latent states sampled per generation.
        pop_size : int, optional
            Number of Controller parameter sets per generation.
        elite_size : int, optional
            Number of top candidates kept to update distribution.
        device : torch.device
            Device used for tensors and computation.
        """
        self.model = model
        self.run = run
        self.device = device

        self.n_state = n_state
        self.pop_size = pop_size
        self.elite_size = elite_size

        self.reset()

    def reset(self, **kwargs):
        """Update existing attributes and reset CEM distribution parameters.

        Parameters
        ----------
        **kwargs : object
            Replacement values matching existing attribute names.
        """
        for key, value in kwargs.items():
            if key in vars(self).keys():
                setattr(self, key, value)

        self.mean = torch.zeros(
            (config.NUM_PARAMS,), dtype=torch.float32, device=self.device
        )
        self.std = torch.ones(
            (config.NUM_PARAMS,), dtype=torch.float32, device=self.device
        )

    def sampler(self, pop_size: int):
        """Sample candidate parameter vectors from normal distribution.

        Parameters
        ----------
        pop_size : int
            Number of parameter sets to sample.

        Returns
        -------
        torch.Tensor
            Candidate parameters, shape ``(pop_size, NUM_PARAMS)``.
        """
        dist = torch.distributions.Normal(self.mean, self.std)
        return dist.sample((pop_size,))

    def param_slice(self, param):
        """Slice flat candidate parameters into controller weights and bias.

        Parameters
        ----------
        param : torch.Tensor
            Candidate parameters, each row containing 64 weights followed by bias.

        Returns
        -------
        weights : torch.Tensor
            Shape ``(pop_size, num_action, latent_dim)``.
        bias : torch.Tensor
            Shape ``(pop_size, num_action)``.
        """
        weights = param[:, :64].reshape(
            -1, config.NUM_ACTION, config.LATENT_DIM
        )  # (1000,4,16)
        bias = param[:, 64:].reshape(-1, config.NUM_ACTION)  # (1000,4)
        return weights, bias

    def get_action(self, x, weight, bias):
        # x: (1000, 64, 16), w: (10000, 4, 16), b: (1000,4)
        # target: (1000,64,4)
        """Select greedy one-hot actions for candidate controllers.

        Parameters
        ----------
        x : torch.Tensor
            Latent states per candidate, shape ``(pop_size, n_state, latent_dim)``.
        weight : torch.Tensor
            Weights per candidate, shape ``(pop_size, num_action, latent_dim)``.
        bias : torch.Tensor
            Bias per candidate, shape ``(pop_size, num_action)``.

        Returns
        -------
        torch.Tensor
            One-hot float32 actions, shape ``(pop_size, n_state, num_action)``.
        """
        logits = torch.bmm(x, weight.transpose(1, 2)) + bias.unsqueeze(1)
        return F.one_hot(logits.argmax(dim=-1), num_classes=config.NUM_ACTION).to(
            torch.float32
        )

    @torch.no_grad()
    def dream_rollout(
        self,
        initial_state: torch.Tensor,
        weight: torch.Tensor,
        bias: torch.Tensor,
        horizon: int = config.C_ROLLOUT_LENGTH,
    ):
        """Evaluate candidate parameters over batched latent rollouts.

        Parameters
        ----------
        initial_state : torch.Tensor
            Initial latent states, shape ``(n_states, latent_dim)``.
        weight : torch.Tensor
            Weights per candidate, shape ``(pop_size, num_action, latent_dim)``.
        bias : torch.Tensor
            Bias per candidate, shape ``(pop_size, num_action)``.
        horizon : int
            Number of consecutive transitions in each rollout.

        Returns
        -------
        torch.Tensor
            Mean cumulative reward across states for each candidate, shape ``(pop_size,)``.
        """
        states = (
            initial_state.unsqueeze(0).expand(self.pop_size, self.n_state, -1).clone()
        )  # (1000,64,16)
        total_reward = torch.zeros(
            self.pop_size * self.n_state, device=self.device
        )  # (64000,)
        alive_mask = torch.ones(self.pop_size * self.n_state, device=self.device)

        for _ in range(horizon):
            actions = self.get_action(states, weight, bias)  # (1000,64,4)
            pred_z, pred_r, pred_t = self.model(
                states.reshape(-1, config.LATENT_DIM),
                actions.reshape(-1, config.NUM_ACTION),
            )

            total_reward += pred_r.flatten() * alive_mask
            states = pred_z.reshape(
                self.pop_size, self.n_state, config.LATENT_DIM
            )  # (1000,64,16)

            done = pred_t.flatten() >= 0.0
            alive_mask = torch.where(done, 0.0, alive_mask)

        return total_reward.reshape(self.pop_size, self.n_state).mean(
            dim=-1
        )  # (1000,64)

    def gen_step(self, initial_state: torch.Tensor):
        """Run one CEM generation step and update distribution parameters.

        Parameters
        ----------
        initial_state : torch.Tensor
            Initial latent states, shape ``(n_states, latent_dim)``.

        Returns
        -------
        best_score : float
            Highest score in the generation.
        mean_score : float
            Mean score of the generation.
        best_w : torch.Tensor
            Weights of the highest-scoring candidate.
        best_b : torch.Tensor
            Bias of the highest-scoring candidate.
        """
        param = self.sampler(self.pop_size)
        weight, bias = self.param_slice(param)

        state_idx = torch.randint(
            0, len(initial_state), (self.n_state,), device=self.device
        )
        scores = self.dream_rollout(initial_state[state_idx], weight, bias)

        elite_idx = torch.topk(scores, k=self.elite_size).indices
        elites = param[elite_idx]
        self.mean = elites.mean(dim=0)
        self.std = elites.std(dim=0).clamp(min=1e-4)

        best_score, best_idx = scores.max(dim=0)
        best_w, best_b = weight[best_idx], bias[best_idx]

        return best_score.item(), scores.mean().item(), best_w, best_b

    def cross_entropy_method(
        self, initial_state: torch.Tensor, n_gen: int = config.N_GENERATIONS
    ):
        """Run Cross-Entropy Method optimization loop, log metrics, and save checkpoints.

        Parameters
        ----------
        initial_state : torch.Tensor
            Initial latent states, shape ``(n_states, latent_dim)``.
        n_gen : int, optional
            Number of CEM optimization generations.
        """
        best = float("-inf")
        for gen in range(n_gen):
            best_score, mean_score, best_w, best_b = self.gen_step(initial_state)

            if best_score > best:
                best = best_score
                torch.save(
                    {
                        "best_w": best_w,
                        "best_b": best_b,
                        "mean": self.mean,
                        "std": self.std,
                    },
                    config.CONTROLLER_PARAMETERS_PATH,
                )

            self.run.log(
                {
                    "Best score": best_score,
                    "Mean score": mean_score,
                    "Mean": self.mean.mean().item(),
                    "Standard deviation": self.std.mean().item(),
                    "Generation": gen + 1,
                }
            )

            print(
                f"Generation: {gen + 1} | Best score: {best_score} | Mean score: {mean_score}"
            )


def dream_pipeline(model, device):
    """Load initial states, load ModelM checkpoint, start W&B, and run CEM.

    Parameters
    ----------
    model : ModelM
        Dynamics model compatible with single-step checkpoint.
    device : torch.device
        Device used for tensors and computation.
    """
    manager = DataManager(device)
    manager.reset(mode="train", rollout=False)
    initial_states = manager.dataset.states[
        (manager.dataset.terminations == 0).flatten()
    ].to(device)

    with wandb.init(
        project="World-model-grid-controller",
        name="test-run-01",
        config={
            "Generation number": config.N_GENERATIONS,
            "Population size": config.POPULATION,
        },
    ) as run:
        artifact = run.use_artifact(
            f"{run.entity}/World-model-grid-model-m/model-m-single:v3", type="model"
        )
        path = artifact.file(root=config.WANDB_WEIGHTS_DIR)
        checkpoint = torch.load(path, map_location=device, weights_only=True)

        model.load_state_dict(checkpoint["model"])

        trainer = DreamTrainer(model, run, device=device)
        trainer.cross_entropy_method(initial_states)

        artifact = wandb.Artifact("controller", type="model")
        artifact.add_file(
            config.CONTROLLER_PARAMETERS_PATH,
            name="controller_parameters.pth",
        )
        run.log_artifact(artifact, aliases=["latest", "best"])


def main():
    """Initialize global objects and run CEM training pipeline.

    Returns
    -------
    None
    """
    device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
    dynamic_model = ModelM().to(device).eval()

    dream_pipeline(dynamic_model, device)


if __name__ == "__main__":
    main()
