"""

Notes
-----
Tensor rollout dùng thứ tự ứng viên, state khởi đầu, chiều latent.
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
    """

    Attributes
    ----------
    backbone : torch.nn.Linear
        Ma trận và bias ánh xạ từ latent sang action logits.
    """
    def __init__(self, z_dim=config.LATENT_DIM, a_dim=config.NUM_ACTION):
        """

        Parameters
        ----------
        z_dim : int, optional
            Số chiều latent.
        a_dim : int, optional
            Số action.
        """
        super().__init__()
        self.backbone = nn.Linear(z_dim, a_dim)

    def forward(self, x):
        """

        Parameters
        ----------
        x : torch.Tensor
            Latent với chiều cuối bằng z_dim.

        Returns
        -------
        torch.Tensor
            Logit action với chiều cuối bằng a_dim.
        """
        return self.backbone(x)


class DreamTrainer:
    """

    Attributes
    ----------
    mean, std : torch.Tensor
        Trung bình và độ lệch chuẩn của phân phối tham số CEM.
    model : ModelM
        Dynamics model chấm các rollout tưởng tượng.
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

        """

        Parameters
        ----------
        model : ModelM
            Dynamics model đã được nạp weights.
        run : wandb.Run
            Lượt chạy W&B dùng để log metric.
        n_state : int, optional
            Số latent khởi đầu lấy mẫu mỗi thế hệ.
        pop_size : int, optional
            Số bộ tham số Controller mỗi thế hệ.
        elite_size : int, optional
            Số ứng viên được giữ để cập nhật phân phối.
        device : torch.device
            Thiết bị dùng cho tensor và phép tính.
        """
        self.model = model
        self.run = run
        self.device = device

        self.n_state = n_state
        self.pop_size = pop_size
        self.elite_size = elite_size

        self.reset()

    def reset(self, **kwargs):
        """

        Parameters
        ----------
        **kwargs : object
            Giá trị thay thế theo tên thuộc tính hiện có.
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
        """

        Parameters
        ----------
        pop_size : int
            Số bộ tham số lấy mẫu.

        Returns
        -------
        torch.Tensor
            Tham số ứng viên, shape (pop_size, NUM_PARAMS).
        """
        dist = torch.distributions.Normal(self.mean, self.std)
        return dist.sample((pop_size,))

    def param_slice(self, param):
        """

        Parameters
        ----------
        param : torch.Tensor
            Tham số ứng viên, mỗi hàng chứa 64 weights rồi đến bias.

        Returns
        -------
        weights : torch.Tensor
            Shape (pop_size, num_action, latent_dim).
        bias : torch.Tensor
            Shape (pop_size, num_action).
        """
        weights = param[:, :64].reshape(
            -1, config.NUM_ACTION, config.LATENT_DIM
        )  # (1000,4,16)
        bias = param[:, 64:].reshape(-1, config.NUM_ACTION)  # (1000,4)
        return weights, bias

    def get_action(self, x, weight, bias):
        # x: (1000, 64, 16), w: (10000, 4, 16), b: (1000,4)
        # target: (1000,64,4)
        """

        Parameters
        ----------
        x : torch.Tensor
            Latent theo từng ứng viên, shape (pop_size, n_state, latent_dim).
        weight : torch.Tensor
            Weights theo ứng viên, shape (pop_size, num_action, latent_dim).
        bias : torch.Tensor
            Bias theo ứng viên, shape (pop_size, num_action).

        Returns
        -------
        torch.Tensor
            Action one-hot float32, shape (pop_size, n_state, num_action).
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
        """

        Parameters
        ----------
        initial_state : torch.Tensor
            Tập latent khởi đầu, shape (n_states, latent_dim).
        weight : torch.Tensor
            Weights theo ứng viên, shape (pop_size, num_action, latent_dim).
        bias : torch.Tensor
            Bias theo ứng viên, shape (pop_size, num_action).
        horizon : int
            Số transition liên tiếp trong mỗi rollout.

        Returns
        -------
        torch.Tensor
            Tổng reward trung bình qua các state của mỗi ứng viên, shape (pop_size,).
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

            done = pred_t.flatten() > 0.0
            alive_mask = torch.where(done, 0.0, alive_mask)

        return total_reward.reshape(self.pop_size, self.n_state).mean(
            dim=-1
        )  # (1000,64)

    def gen_step(self, initial_state: torch.Tensor):
        """

        Parameters
        ----------
        initial_state : torch.Tensor
            Tập latent khởi đầu, shape (n_states, latent_dim).

        Returns
        -------
        best_score : float
            Điểm cao nhất trong thế hệ.
        mean_score : float
            Điểm trung bình của thế hệ.
        best_w : torch.Tensor
            Weights của ứng viên có điểm cao nhất.
        best_b : torch.Tensor
            Bias của ứng viên có điểm cao nhất.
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
        """

        Parameters
        ----------
        initial_state : torch.Tensor
            Tập latent khởi đầu, shape (n_states, latent_dim).
        n_gen : int, optional
            Số thế hệ tối ưu CEM.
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
    """

    Parameters
    ----------
    model : ModelM
        Dynamics model tương thích với checkpoint single-step.
    device : torch.device
        Thiết bị dùng cho tensor và phép tính.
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
    """

    Returns
    -------
    None
    """
    device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
    dynamic_model = ModelM().to(device).eval()

    dream_pipeline(dynamic_model, device)


if __name__ == "__main__":
    main()
