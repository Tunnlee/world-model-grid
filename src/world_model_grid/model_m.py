"""Latent dynamics model and training utilities for Model M.

Notes
-----
Single-step batches use the sample axis first. Rollout batches add the step axis right after the sample axis.
"""

import numpy as np
import sys

import torch
import torch.nn as nn
import torch.nn.functional as F
import torch.optim as optim

from torch.utils.data import DataLoader, Dataset

from collections import defaultdict

if __package__:
    from . import config
else:
    import config

import wandb


class ModelM(nn.Module):
    """Latent dynamics model predicting next latent state, reward, and termination.

    Attributes
    ----------
    backbone : torch.nn.Sequential
        Shared layers processing latent and action.
    delta_z : torch.nn.Linear
        Head for the latent delta.
    reward, term : torch.nn.Linear
        Scalar heads for reward and termination logit.
    """

    def __init__(
        self,
        hidden_dim=config.M_HIDDEN_DIM,
        end_dim=config.M_END_DIM,
        latent_dim=config.LATENT_DIM,
        num_action=config.NUM_ACTION,
    ):
        """Initialize ModelM.

        Parameters
        ----------
        hidden_dim : int, optional
            Outer hidden layer width.
        end_dim : int, optional
            Middle hidden layer width.
        latent_dim : int, optional
            Latent dimension.
        num_action : int, optional
            Number of elements in one-hot action.
        """
        super().__init__()
        self.backbone = nn.Sequential(
            nn.Linear(latent_dim + num_action, hidden_dim),
            nn.LayerNorm(hidden_dim),
            nn.SiLU(),
            nn.Linear(hidden_dim, end_dim),
            nn.LayerNorm(end_dim),
            nn.SiLU(),
            nn.Linear(end_dim, hidden_dim),
            nn.LayerNorm(hidden_dim),
            nn.SiLU(),
        )
        self.delta_z = nn.Linear(hidden_dim, latent_dim)
        self.reward = nn.Linear(hidden_dim, 1)
        self.term = nn.Linear(hidden_dim, 1)

    def forward(
        self,
        state: torch.Tensor,
        action: torch.Tensor,
    ):
        """Predict next latent state, reward, and termination logit.

        Parameters
        ----------
        state : torch.Tensor
            Current latent, shape ``(..., latent_dim)``.
        action : torch.Tensor
            One-hot action, shape ``(..., num_action)``.

        Returns
        -------
        next_state : torch.Tensor
            Next latent, same shape as state.
        reward : torch.Tensor
            Reward with final dimension 1.
        term : torch.Tensor
            Termination logit with final dimension 1.
        """
        hidden = self.backbone(torch.cat([state, action], dim=-1))
        delta_z = self.delta_z(hidden)
        reward = self.reward(hidden)
        term = self.term(hidden)
        return state + delta_z, reward, term


class BaseDataset(Dataset):
    """Latent dynamics dataset.

    Attributes
    ----------
    states, next_states : torch.Tensor
        Current and next latent states.
    actions : torch.Tensor
        One-hot actions.
    rewards, terminations : torch.Tensor
        Rewards and binary labels with final dimension 1.
    """

    def __init__(
        self,
        data: dict,
        device: torch.device | None,
        horizon: int | None = None,
    ):
        """Process transitions or rollout prefixes and load onto preferred device.

        Parameters
        ----------
        data : dict[str, numpy.ndarray]
            Fields states, actions, next_states, rewards, and terminations grouped by episode.
        device : torch.device or None
            Preferred device on which Dataset is loaded. None uses CPU.
        horizon : int or None, optional
            Prefix length of episodes having more than horizon steps. None flattens transitions.
        """
        self.horizon = horizon

        if horizon is None:
            processed = {
                name: np.concatenate(arrays, axis=0) for name, arrays in data.items()
            }
        else:
            processed = {
                name: np.array(
                    [
                        array[:horizon, :]
                        for array in arrays
                        if array.shape[0] > horizon
                    ],
                    dtype=np.float32,
                )
                for name, arrays in data.items()
            }

        target = torch.device("cpu")
        if device is not None and device.type == "cuda":
            total_bytes = sum(array.nbytes for array in processed.values())
            free_bytes, _ = torch.cuda.mem_get_info(device)
            if total_bytes < free_bytes * 0.5:
                target = device

        self.device_target = target
        for name, array in processed.items():
            setattr(self, name, torch.from_numpy(array).to(target))

    def target_device(self):
        """Return target device of the dataset.

        Returns
        -------
        torch.device
            Real device that dataset is loaded to.
        """
        return self.device_target

    def compute_pos_weight(self):
        """Compute positive class weight for BCE.

        Returns
        -------
        torch.Tensor
            Scalar safe_count / term_count, or 1 if one class is missing.
        """
        termination_counts = (self.terminations == 1).sum()
        safe_counts = (self.terminations == 0).sum()

        if termination_counts == 0 or safe_counts == 0:
            return self.terminations.new_tensor(1.0)
        return safe_counts / (termination_counts + 1e-8)

    def __len__(self):
        """Return dataset length.

        Returns
        -------
        int
            Number of transitions in single-step mode or prefixes in rollout mode.
        """
        return self.rewards.shape[0]

    def __getitem__(self, idx: int):
        """Index items from dataset.

        Parameters
        ----------
        idx : int
            Sample index in dataset.

        Returns
        -------
        inputs : dict[str, torch.Tensor]
            State or initial_state and actions of the sample.
        targets : dict[str, torch.Tensor]
            Corresponding next_states, rewards, and terminations.
        """
        if self.horizon is None:
            inputs = {
                "states": self.states[idx],
                "actions": self.actions[idx],
            }
        else:
            inputs = {
                "initial_state": self.states[idx][0],
                "actions": self.actions[idx],
            }

        targets = {
            "next_states": self.next_states[idx],
            "rewards": self.rewards[idx],
            "terminations": self.terminations[idx],
        }
        return inputs, targets


class DataManager:
    """Manage data, dataset, dataloader, positive weights, and device.

    Attributes
    ----------
    device : torch.device
        Preferred device on which Dataset is loaded.
    dataset : BaseDataset
        Dataset object returned after calling reset.
    """

    def __init__(
        self,
        device: torch.device = torch.device("cpu"),
    ):
        """Initialize DataManager with preferred device.

        Parameters
        ----------
        device : torch.device
            Device used for tensors and computation.
        """
        self.device = device

    def reset(
        self, mode: str, rollout: bool = False, horizon: int = config.M_ROLLOUT_LENGTH
    ):
        """Reload latent dataset for the given split and mode.

        Parameters
        ----------
        mode : {"train", "val"}
            Latent data split to load.
        rollout : bool, optional
            Enable episode prefix slicing mode.
        horizon : int, optional
            Prefix length when rollout is enabled.

        Raises
        ------
        ValueError
            If mode is not "train" or "val".
        """
        self.rollout = rollout
        if rollout:
            self.horizon = horizon
        else:
            self.horizon = None

        if mode == "train":
            dataset_path = config.ENCODED_TRAIN_DATASET_PATH
            self.allow_shuffle = True
        elif mode == "val":
            dataset_path = config.ENCODED_VAL_DATASET_PATH
            self.allow_shuffle = False
        else:
            raise ValueError

        with np.load(dataset_path, allow_pickle=True) as dataset:
            states = dataset["states"]  # (B,16)
            actions = np.array(
                [config.ACTION_LOOKUP[action] for action in dataset["actions"]],
                dtype=object,
            )  # (B,4)
            next_states = dataset["next_states"]  # (B,16)
            rewards = np.array(
                [reward.reshape(-1, 1) for reward in dataset["rewards"]],
                dtype=object,
            )  # (B,1)
            terminations = np.array(
                [
                    termination.astype(np.float32, copy=False).reshape(-1, 1)
                    for termination in dataset["terminated"]
                ],
                dtype=object,
            )  # (B,1)

        processed_data = {
            "states": states,
            "actions": actions,
            "next_states": next_states,
            "rewards": rewards,
            "terminations": terminations,
        }

        self.dataset = BaseDataset(
            processed_data,
            device=self.device,
            horizon=self.horizon,
        )

    def get_pos_weight(self):
        """Get positive class weight from dataset to compute BCE.

        Returns
        -------
        torch.Tensor
            Positive weight computed from loaded dataset.
        """
        return self.dataset.compute_pos_weight()

    def get_dataloader(self, batch_size: int = config.M_BATCH_SIZE):
        """Build DataLoader from the current dataset split.

        Parameters
        ----------
        batch_size : int, optional
            Samples per batch.

        Returns
        -------
        torch.utils.data.DataLoader
            DataLoader object obtained from the current split. Train split is shuffled.
        """
        pin_memory = (
            self.device.type == "cuda" and self.dataset.target_device().type == "cpu"
        )

        return DataLoader(
            self.dataset,
            batch_size=batch_size,
            shuffle=self.allow_shuffle,
            pin_memory=pin_memory,
        )


class MetricTracker:
    """Track and compute accumulated metrics.

    Attributes
    ----------
    device : torch.device
        Device on which counters are loaded to.
    prefix : str
        Prefix metric for W&B logging.
    """

    def __init__(self, device: torch.device = torch.device("cpu")):
        """Set target device for metric compute graphs.

        Parameters
        ----------
        device : torch.device
            Device used for tensors and computation.
        """
        self.device = device
        self.reset()

    def reset(self):
        """Initialize counters and flag.

        Returns
        -------
        None
        """
        self._has_updated = False
        self._include_term = True

        self.prefix = str()

        self._weighted_keys = set()
        self._sums = defaultdict(
            lambda: torch.zeros((), device=self.device, dtype=torch.float64)
        )
        self._counts = defaultdict(
            lambda: torch.zeros((), device=self.device, dtype=torch.int64)
        )

    def add_weighted(self, key: str, batch_mean: torch.Tensor, count: torch.Tensor):
        """Add values and weight counts to two separate dictionaries.

        Parameters
        ----------
        key : str
            Metric name.
        batch_mean : torch.Tensor
            Mean value per batch count.
        count : torch.Tensor
            Weights of the mean values.
        """
        self._weighted_keys.add(key)
        self._sums[key] += batch_mean.detach() * count
        self._counts[key] += count.detach()

    def add_raw(
        self, key: str, batch_sum: torch.Tensor, count: torch.Tensor | None = None
    ):
        """Add raw sum values and optional counts to two separate dictionaries.

        Parameters
        ----------
        key : str
            Metric name.
        batch_sum : torch.Tensor
            Sum value per batch count.
        count : torch.Tensor or None, optional
            Weights of the values (if any).
        """
        self._sums[key] += batch_sum.detach()
        if count is not None:
            self._counts[key] += count.detach()

    def metric_key(self, name: str):
        """Return metric key for W&B logging.

        Parameters
        ----------
        name : str
            Metric name without prefixes.

        Returns
        -------
        str
            Final key used to log.
        """
        if not self.prefix:
            return name
        return f"{self.prefix}/{name}"

    @torch.no_grad()
    def update(
        self,
        current_z: torch.Tensor,
        preds: tuple[torch.Tensor, torch.Tensor, torch.Tensor],
        targs: dict[str, torch.Tensor],
        include_term: bool = True,
    ):
        """Update metrics from batch inputs, predictions, and ground truth targets.

        Parameters
        ----------
        current_z : torch.Tensor
            Input latent at this step, shape ``(batch, latent_dim)``.
        preds : tuple of torch.Tensor
            Tuple containing next latent, reward, and termination logit.
        targs : dict[str, torch.Tensor]
            Ground truth next_states, rewards, and terminations of the same batch.
        include_term : bool, optional
            Enable reward MAE on termination and termination classification counters.
        """
        self._include_term = include_term
        self._has_updated = True

        pred_next_z, pred_reward, pred_term = preds
        targ_next_z = targs["next_states"]
        targ_reward = targs["rewards"]
        targ_term = targs["terminations"]

        safe_mask = (targ_term == 0).squeeze(-1)
        term_mask = (targ_term == 1).squeeze(-1)
        safe_count = safe_mask.sum()
        term_count = term_mask.sum()

        state_mse = F.mse_loss(pred_next_z, targ_next_z, reduction="sum")
        copy_mse = F.mse_loss(current_z, targ_next_z, reduction="sum")
        self.add_raw("state/copy_mse", copy_mse)
        self.add_raw("state/pred_mse", state_mse)

        if safe_mask.any():
            state_cos_sim = F.cosine_similarity(
                pred_next_z[safe_mask] - current_z[safe_mask],
                targ_next_z[safe_mask] - current_z[safe_mask],
                dim=-1,
            ).sum()
            safe_step_mae = torch.abs(
                pred_reward[safe_mask] - targ_reward[safe_mask]
            ).sum()
            self.add_raw("state/cos_sim", state_cos_sim, safe_count)
            self.add_raw("reward/safe_mae", safe_step_mae, safe_count)

        if self._include_term:
            if term_mask.any():
                term_mae = torch.abs(
                    pred_reward[term_mask] - targ_reward[term_mask]
                ).sum()
                self.add_raw("reward/term_mae", term_mae, term_count)

            pred_term_mask = (pred_term >= 0.0).squeeze(-1)

            pred_term_count = pred_term_mask.sum()
            correct_pred_count = (term_mask & pred_term_mask).sum()

            self.add_raw("termination/true_term_count", term_count)
            self.add_raw("termination/pred_term_count", pred_term_count)
            self.add_raw("termination/correct_pred_count", correct_pred_count)

    def compute(self):
        """Compute logged metrics and return a dictionary.

        Returns
        -------
        dict[str, float]
            Final metrics with stage prefix keys.
        """
        metrics = {
            self.metric_key(key): (self._sums[key] / (self._counts[key] + 1e-8)).item()
            for key in self._weighted_keys
        }

        if not self._has_updated:
            return metrics

        safe_count = self._counts["reward/safe_mae"]

        step_copy_ratio = self._sums["state/pred_mse"] / (
            self._sums["state/copy_mse"] + 1e-8
        )
        avg_cos_sim = self._sums["state/cos_sim"] / (
            self._counts["state/cos_sim"] + 1e-8
        )
        avg_safe_mae = self._sums["reward/safe_mae"] / (
            self._counts["reward/safe_mae"] + 1e-8
        )

        metrics.update(
            {
                self.metric_key("count/safe"): safe_count.item(),
                self.metric_key("state/step_copy_ratio"): step_copy_ratio.item(),
                self.metric_key("state/avg_cos_sim"): avg_cos_sim.item(),
                self.metric_key("reward/avg_safe_mae"): avg_safe_mae.item(),
            }
        )

        if self._include_term:
            term_count = self._counts["reward/term_mae"]
            avg_term_mae = self._sums["reward/term_mae"] / (
                self._counts["reward/term_mae"] + 1e-8
            )
            term_precision = self._sums["termination/correct_pred_count"] / (
                self._sums["termination/pred_term_count"] + 1e-8
            )
            term_recall = self._sums["termination/correct_pred_count"] / (
                self._sums["termination/true_term_count"] + 1e-8
            )
            term_f1 = (
                2
                * (term_precision * term_recall)
                / (term_precision + term_recall + 1e-8)
            )

            metrics.update(
                {
                    self.metric_key("count/term"): term_count.item(),
                    self.metric_key("reward/avg_term_mae"): avg_term_mae.item(),
                    self.metric_key("termination/precision"): term_precision.item(),
                    self.metric_key("termination/recall"): term_recall.item(),
                    self.metric_key("termination/f1"): term_f1.item(),
                }
            )

        return metrics


class Trainer:
    """Manage ModelM training, validation, scheduling, and checkpointing.

    Attributes
    ----------
    model : ModelM
        Dynamics model being trained.
    pos_weight : torch.Tensor
        Positive termination sample weight in BCE.
    run : wandb.Run or None
        Active W&B run, optional when only calling validation.
    """

    def __init__(
        self,
        model: ModelM,
        optimizer: optim.Optimizer,
        scheduler: optim.lr_scheduler,
        device: torch.device,
        pos_weight: torch.Tensor,
        run: wandb.run | None = None,
    ):
        """Initialize global attributes to be used across methods.

        Parameters
        ----------
        model : ModelM
            Dynamics model.
        optimizer : torch.optim.Optimizer
            Optimizer attached to model parameters.
        scheduler : torch.optim.lr_scheduler.ReduceLROnPlateau
            Scheduler receiving validation loss.
        device : torch.device
            Device used for tensors and computation.
        pos_weight : torch.Tensor
            Weight of positive termination class.
        run : wandb.Run or None, optional
            W&B run used during fit loops.
        """
        self.model = model.to(device)
        self.optimizer = optimizer
        self.scheduler = scheduler
        self.run = run
        self.device = device
        self.pos_weight = pos_weight.to(device)

    def reset(self, **kwargs):
        """Update existing Trainer attributes by name.

        Parameters
        ----------
        **kwargs : object
            Replacement values matching existing attribute names.
        """
        for key, value in kwargs.items():
            if key in vars(self).keys():
                setattr(self, key, value)

    def compute_loss(self, preds, targs):
        """Compute total loss and three component losses.

        Parameters
        ----------
        preds : tuple of torch.Tensor
            Tuple containing next latent, reward, and termination logit.
        targs : dict[str, torch.Tensor]
            Ground truth next_states, rewards, and terminations of the same batch.

        Returns
        -------
        total_loss : torch.Tensor
            Sum of the three component losses.
        state_loss : torch.Tensor
            MSE of next latent.
        reward_loss : torch.Tensor
            MSE of reward.
        term_loss : torch.Tensor
            Positive-weighted BCE of termination logit.
        """
        pred_next_z, pred_reward, pred_term = preds
        targ_next_z = targs["next_states"]
        targ_reward = targs["rewards"]
        targ_term = targs["terminations"]

        state_loss = F.mse_loss(pred_next_z, targ_next_z)
        reward_loss = F.mse_loss(pred_reward, targ_reward)
        term_loss = F.binary_cross_entropy_with_logits(
            pred_term, targ_term, pos_weight=self.pos_weight
        )

        total_loss = state_loss + reward_loss + term_loss
        return total_loss, state_loss, reward_loss, term_loss

    def single_train_epoch(self, loader):
        """Compute loss, log metrics, and train for one single-step epoch.

        Parameters
        ----------
        loader : torch.utils.data.DataLoader
            DataLoader of the corresponding split.

        Returns
        -------
        dict[str, float]
            Metrics with stage prefix keys.
        """
        self.model.train()
        tracker = MetricTracker(device=self.device)
        tracker.prefix = "single/train"

        for inputs, targets in loader:
            inputs, targets = (
                {k: v.to(self.device) for k, v in inputs.items()},
                {k: v.to(self.device) for k, v in targets.items()},
            )
            batch_size = torch.tensor(
                inputs["states"].shape[0], dtype=torch.int64, device=self.device
            )
            preds = self.model(inputs["states"], inputs["actions"])

            total_loss, state_loss, reward_loss, term_loss = self.compute_loss(
                preds, targets
            )

            tracker.add_weighted("avg_loss", total_loss, batch_size)
            tracker.add_weighted("state_loss", state_loss, batch_size)
            tracker.add_weighted("reward_loss", reward_loss, batch_size)
            tracker.add_weighted("term_loss", term_loss, batch_size)

            self.optimizer.zero_grad()
            total_loss.backward()
            self.optimizer.step()

        return tracker.compute()

    def single_val_epoch(self, loader):
        """Compute loss and log metrics for one single-step validation epoch.

        Parameters
        ----------
        loader : torch.utils.data.DataLoader
            DataLoader of the corresponding split.

        Returns
        -------
        dict[str, float]
            Metrics with stage prefix keys.
        """
        self.model.eval()
        tracker = MetricTracker(device=self.device)
        tracker.prefix = "single/val"

        with torch.no_grad():
            for inputs, targets in loader:
                inputs, targets = (
                    {k: v.to(self.device) for k, v in inputs.items()},
                    {k: v.to(self.device) for k, v in targets.items()},
                )
                batch_size = torch.tensor(
                    inputs["states"].shape[0], dtype=torch.int64, device=self.device
                )
                preds = self.model(inputs["states"], inputs["actions"])

                tracker.update(inputs["states"], preds, targets)
                total_loss, state_loss, reward_loss, term_loss = self.compute_loss(
                    preds, targets
                )

                tracker.add_weighted("avg_loss", total_loss, batch_size)
                tracker.add_weighted("state_loss", state_loss, batch_size)
                tracker.add_weighted("reward_loss", reward_loss, batch_size)
                tracker.add_weighted("term_loss", term_loss, batch_size)

        return tracker.compute()

    def rollout_train_epoch(self, loader: DataLoader, horizon: int):
        """Compute loss, log metrics, and train for one rollout epoch.

        Parameters
        ----------
        loader : torch.utils.data.DataLoader
            DataLoader of the corresponding split.
        horizon : int
            Number of consecutive transitions in each rollout.

        Returns
        -------
        dict[str, float]
            Metrics with stage prefix keys.
        """
        self.model.train()
        tracker = MetricTracker(device=self.device)
        tracker.prefix = "rollout/train"

        for inputs, targets in loader:
            inputs, targets = (
                {k: v.to(self.device) for k, v in inputs.items()},
                {k: v.to(self.device) for k, v in targets.items()},
            )

            batch_size = torch.tensor(
                inputs["initial_state"].shape[0], dtype=torch.int64, device=self.device
            )
            total_loss = torch.zeros((), dtype=torch.float32, device=self.device)

            current_z = inputs["initial_state"]
            for h in range(horizon):
                action = inputs["actions"][:, h, :]
                horizon_target = {
                    "next_states": targets["next_states"][:, h, :],
                    "rewards": targets["rewards"][:, h, :],
                    "terminations": targets["terminations"][:, h, :],
                }

                preds = self.model(current_z, action)
                loss, state_loss, reward_loss, term_loss = self.compute_loss(
                    preds, horizon_target
                )

                tracker.add_weighted(f"avg_loss", loss, batch_size)
                tracker.add_weighted(f"state_loss", state_loss, batch_size)
                tracker.add_weighted(f"reward_loss", reward_loss, batch_size)
                tracker.add_weighted(f"term_loss", term_loss, batch_size)

                total_loss += loss
                current_z = preds[0]

            self.optimizer.zero_grad()
            total_loss.backward()
            torch.nn.utils.clip_grad_norm_(self.model.parameters(), max_norm=1.0)
            self.optimizer.step()

        return tracker.compute()

    def rollout_val_epoch(self, loader: DataLoader, horizon: int):
        """Compute loss and log metrics for one rollout validation epoch.

        Parameters
        ----------
        loader : torch.utils.data.DataLoader
            DataLoader of the corresponding split.
        horizon : int
            Number of consecutive transitions in each rollout.

        Returns
        -------
        dict[str, float]
            Metrics with stage prefix keys.
        """
        self.model.eval()
        tracker = MetricTracker(device=self.device)
        tracker.prefix = "rollout/val"

        with torch.no_grad():
            for inputs, targets in loader:
                inputs, targets = (
                    {k: v.to(self.device) for k, v in inputs.items()},
                    {k: v.to(self.device) for k, v in targets.items()},
                )

                batch_size = torch.tensor(
                    inputs["initial_state"].shape[0],
                    device=self.device,
                    dtype=torch.int64,
                )
                current_z = inputs["initial_state"]
                for h in range(horizon):
                    action = inputs["actions"][:, h, :]
                    horizon_target = {
                        "next_states": targets["next_states"][:, h, :],
                        "rewards": targets["rewards"][:, h, :],
                        "terminations": targets["terminations"][:, h, :],
                    }

                    preds = self.model(current_z, action)
                    loss, state_loss, reward_loss, term_loss = self.compute_loss(
                        preds, horizon_target
                    )
                    tracker.update(current_z, preds, horizon_target, include_term=False)

                    tracker.add_weighted(f"avg_loss", loss, batch_size)
                    tracker.add_weighted(f"state_loss", state_loss, batch_size)
                    tracker.add_weighted(f"reward_loss", reward_loss, batch_size)
                    tracker.add_weighted(f"term_loss", term_loss, batch_size)

                    current_z = preds[0]

            return tracker.compute()

    def single_fit(self, train_loader, val_loader, epochs, patience: int | None = None):
        """Manage single-step training loops, logs, and checkpoints.

        Parameters
        ----------
        train_loader : torch.utils.data.DataLoader
            Train loader.
        val_loader : torch.utils.data.DataLoader
            Validation loader.
        epochs : int or None
            Epoch limit. None uses config value.
        patience : int or None, optional
            Number of continuous non-improving epochs before stopping. None disables early stopping.
        """
        if patience is None:
            max_epochs = epochs if epochs is not None else config.M_TOTAL_EPOCHS
        else:
            max_epochs = epochs if epochs is not None else config.MAX_EPOCHS

        best_val_loss = float("inf")
        counter = 0
        for epoch in range(max_epochs):
            train_metrics = self.single_train_epoch(train_loader)
            val_metrics = self.single_val_epoch(val_loader)
            train_loss = next(
                value
                for key, value in train_metrics.items()
                if key.endswith(("avg_loss"))
            )
            val_loss = next(
                value for key, value in val_metrics.items() if key.endswith("avg_loss")
            )
            self.scheduler.step(val_loss)

            self.run.log(
                {
                    **train_metrics,
                    **val_metrics,
                    "epoch": epoch + 1,
                    "learning_rate": self.optimizer.param_groups[0]["lr"],
                }
            )

            if patience is None:
                if val_loss < best_val_loss:
                    best_val_loss = val_loss
                    torch.save(
                        {
                            "model": self.model.state_dict(),
                            "optimizer": self.optimizer.state_dict(),
                            "epoch": epoch + 1,
                        },
                        config.MODEL_M_SINGLE_PARAMETERS_PATH,
                    )

            else:
                if val_loss < best_val_loss:
                    best_val_loss = val_loss
                    torch.save(
                        {
                            "model": self.model.state_dict(),
                            "optimizer": self.optimizer.state_dict(),
                            "epoch": epoch + 1,
                        },
                        config.MODEL_M_SINGLE_PARAMETERS_PATH,
                    )
                    counter = 0

                else:
                    counter += 1

                if counter == patience:
                    break

            print(
                f"Epoch: {epoch + 1} | Train Loss: {train_loss:.9f} | Val Loss: {val_loss:.9f} | Best Val Loss: {best_val_loss:.9f}"
            )

    def rollout_fit(
        self, train_loader, val_loader, epochs, horizon, patience: int | None = None
    ):
        """Manage rollout training loops, logs, and checkpoints.

        Parameters
        ----------
        train_loader : torch.utils.data.DataLoader
            Train loader.
        val_loader : torch.utils.data.DataLoader
            Validation loader.
        epochs : int or None
            Epoch limit. None uses config value.
        horizon : int
            Number of consecutive transitions in each rollout.
        patience : int or None, optional
            Number of continuous non-improving epochs before stopping. None disables early stopping.
        """
        if patience is None:
            max_epochs = epochs if epochs is not None else config.M_TOTAL_EPOCHS
        else:
            max_epochs = epochs if epochs is not None else config.MAX_EPOCHS

        best_val_loss = float("inf")
        counter = 0
        for epoch in range(max_epochs):
            train_metrics = self.rollout_train_epoch(train_loader, horizon)
            val_metrics = self.rollout_val_epoch(val_loader, horizon)
            train_loss = next(
                value
                for key, value in train_metrics.items()
                if key.endswith(("avg_loss"))
            )
            val_loss = next(
                value for key, value in val_metrics.items() if key.endswith("avg_loss")
            )
            self.scheduler.step(val_loss)

            self.run.log(
                {
                    **train_metrics,
                    **val_metrics,
                    "epoch": epoch + 1,
                    "learning_rate": self.optimizer.param_groups[0]["lr"],
                }
            )

            if patience is None:
                if val_loss < best_val_loss:
                    best_val_loss = val_loss
                    torch.save(
                        {
                            "model": self.model.state_dict(),
                            "optimizer": self.optimizer.state_dict(),
                            "epoch": epoch + 1,
                        },
                        config.MODEL_M_ROLLOUT_PARAMETERS_PATH,
                    )

            else:
                if val_loss < best_val_loss:
                    best_val_loss = val_loss
                    torch.save(
                        {
                            "model": self.model.state_dict(),
                            "optimizer": self.optimizer.state_dict(),
                            "epoch": epoch + 1,
                        },
                        config.MODEL_M_ROLLOUT_PARAMETERS_PATH,
                    )
                    counter = 0

                else:
                    counter += 1

                if counter == patience:
                    break

            print(
                f"Epoch: {epoch + 1} | Train Loss: {train_loss:.9f} | Val Loss: {val_loss:.9f} | Best Val Loss: {best_val_loss:.9f}"
            )


def single_step_pipeline(model, optimizer, scheduler, device):
    """Load datasets, get weights, start W&B, and run single-step training.

    Parameters
    ----------
    model : ModelM
        Dynamics model compatible with checkpoint.
    optimizer : torch.optim.Optimizer
        Optimizer attached to model parameters.
    scheduler : torch.optim.lr_scheduler.ReduceLROnPlateau
        Scheduler receiving validation loss.
    device : torch.device
        Device used for tensors and computation.
    """
    manager = DataManager(device)
    manager.reset(mode="train", rollout=False)
    train_loader = manager.get_dataloader()
    pos_weight = manager.get_pos_weight()
    manager.reset(mode="val", rollout=False)
    val_loader = manager.get_dataloader()

    with wandb.init(
        project="World-model-grid-model-m",
        name="single-new-architect-01",
        config={
            "initial_learning_rate": config.M_LEARNING_RATE,
            "batch_size": config.M_BATCH_SIZE,
            "epoch_run": config.M_TOTAL_EPOCHS,
            "epoch_cap": config.MAX_EPOCHS,
        },
    ) as run:
        trainer = Trainer(model, optimizer, scheduler, device, pos_weight, run)
        trainer.single_fit(train_loader, val_loader, epochs=config.M_TOTAL_EPOCHS)

        artifact = wandb.Artifact("model-m-single", type="model")
        artifact.add_file(
            config.MODEL_M_SINGLE_PARAMETERS_PATH,
            name="model_m_single_parameters.pth",
        )
        run.log_artifact(artifact, aliases=["latest", "best"])


def rollout_pipeline(model, optimizer, scheduler, device):
    """Load single-step checkpoint, run rollout training, and log artifact.

    Parameters
    ----------
    model : ModelM
        Dynamics model compatible with checkpoint.
    optimizer : torch.optim.Optimizer
        Optimizer attached to model parameters.
    scheduler : torch.optim.lr_scheduler.ReduceLROnPlateau
        Scheduler receiving validation loss.
    device : torch.device
        Device used for tensors and computation.
    """
    manager = DataManager(device)
    manager.reset(mode="train", rollout=True)
    train_loader = manager.get_dataloader()
    pos_weight = manager.get_pos_weight()
    manager.reset(mode="val", rollout=True)
    val_loader = manager.get_dataloader()

    with wandb.init(
        project="World-model-grid-model-m",
        name="rollout-run-01",
        config={
            "batch_size": config.M_BATCH_SIZE,
            "epoch_run": config.M_TOTAL_EPOCHS,
            "epoch_cap": config.MAX_EPOCHS,
        },
    ) as run:
        artifact = run.use_artifact("model-m-single:v3", type="model")
        path = artifact.file(root=config.WANDB_WEIGHTS_DIR)
        checkpoint = torch.load(path, map_location=device, weights_only=True)

        model.load_state_dict(checkpoint["model"])
        optimizer.load_state_dict(checkpoint["optimizer"])

        run.config["initial_learning_rate"] = optimizer.param_groups[0]["lr"]

        trainer = Trainer(model, optimizer, scheduler, device, pos_weight, run)
        trainer.rollout_fit(
            train_loader,
            val_loader,
            epochs=config.M_TOTAL_EPOCHS,
            horizon=config.M_ROLLOUT_LENGTH,
        )

        artifact = wandb.Artifact("model-m-rollout", type="model")
        artifact.add_file(
            config.MODEL_M_ROLLOUT_PARAMETERS_PATH,
            name="model_m_rollout_parameters.pth",
        )
        run.log_artifact(artifact, aliases=["latest", "best"])


def metrics(model, optimizer, scheduler, device):
    """Load rollout checkpoint from W&B and print validation metrics.

    Parameters
    ----------
    model : ModelM
        Dynamics model compatible with checkpoint.
    optimizer : torch.optim.Optimizer
        Optimizer attached to model parameters.
    scheduler : torch.optim.lr_scheduler.ReduceLROnPlateau
        Scheduler receiving validation loss.
    device : torch.device
        Device used for tensors and computation.
    """
    manager = DataManager(device)
    manager.reset(mode="train", rollout=False)
    pos_weight = manager.get_pos_weight()
    manager.reset(mode="val", rollout=False)
    val_loader = manager.get_dataloader()

    api = wandb.Api()
    artifact = api.artifact("World-model-grid-model-m/model-m-rollout:v3", type="model")
    path = artifact.file(root=config.WANDB_WEIGHTS_DIR)
    checkpoint = torch.load(path, map_location=device, weights_only=True)
    model.load_state_dict(checkpoint["model"])

    trainer = Trainer(
        model=model,
        optimizer=optimizer,
        scheduler=scheduler,
        pos_weight=pos_weight,
        device=device,
    )
    val_metrics = trainer.single_val_epoch(val_loader)
    for key, name in val_metrics.items():
        print(f"{key}: {name}")


def main():
    """Initialize global objects and run single, rollout, or metrics mode.

    Returns
    -------
    None
    """
    device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
    dynamic_model = ModelM().to(device)
    optimizer = optim.Adam(dynamic_model.parameters(), lr=config.M_LEARNING_RATE)
    scheduler = optim.lr_scheduler.ReduceLROnPlateau(
        optimizer, mode="min", factor=0.5, patience=5, min_lr=1e-6
    )

    if sys.argv[1] == "single":
        single_step_pipeline(dynamic_model, optimizer, scheduler, device)
    elif sys.argv[1] == "rollout":
        rollout_pipeline(dynamic_model, optimizer, scheduler, device)
    elif sys.argv[1] == "metrics":
        metrics(dynamic_model, optimizer, scheduler, device)


if __name__ == "__main__":
    main()
