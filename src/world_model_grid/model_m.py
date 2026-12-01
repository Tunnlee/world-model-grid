import numpy as np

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
    def __init__(
        self,
        hidden_dim=config.M_HIDDEN_DIM,
        latent_dim=config.LATENT_DIM,
        num_action=config.NUM_ACTION,
    ):
        super().__init__()
        self.backbone = nn.Sequential(
            nn.Linear(latent_dim + num_action, hidden_dim),
            nn.LayerNorm(hidden_dim),
            nn.SiLU(),
            nn.Linear(hidden_dim, hidden_dim),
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
        hidden = self.backbone(torch.cat([state, action], dim=-1))
        delta_z = self.delta_z(hidden)
        reward = self.reward(hidden)
        term = self.term(hidden)
        return state + delta_z, reward, term


class BaseDataset(Dataset):
    def __init__(
        self,
        data: dict,
        device: torch.device | None,
        horizon: int | None = None,
    ):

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

        self.target = target
        for name, array in processed.items():
            setattr(self, name, torch.from_numpy(array).to(target))

    def target_device(self):
        return self.target

    def __len__(self):
        return self.rewards.shape[0]

    def __getitem__(self, idx: int):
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
    def __init__(
        self,
        mode: str,
        device: torch.device | None = None,
        rollout: bool = False,
        horizon: int = config.M_ROLLOUT_LENGTH,
    ):
        self.device = device
        self.rollout = rollout
        self.horizon = horizon

        self.reset(mode)

    def reset(self, mode: str):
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
                [termination.reshape(-1, 1) for termination in dataset["terminated"]],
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
            horizon=self.horizon if self.rollout else None,
        )

    def get_dataloader(self, batch_size: int = config.M_BATCH_SIZE):
        pin_memory = (
            self.device is not None
            and self.device.type == "cuda"
            and self.dataset.target_device().type == "cpu"
        )

        return DataLoader(
            self.dataset,
            batch_size=batch_size,
            shuffle=self.allow_shuffle,
            pin_memory=pin_memory,
        )


class MetricTracker:
    def __init__(self, device: torch.device | None = None):
        self.device = device
        self.reset()

    def reset(self):
        self._has_updated = False
        self._weighted_keys = set()
        self._sums = defaultdict(
            lambda: torch.zeros(1, device=self.device, dtype=torch.float32)
        )
        self._counts = defaultdict(
            lambda: torch.zeros(1, device=self.device, dtype=torch.float32)
        )

    def add_weighted(self, key: str, batch_mean: torch.Tensor, count: torch.Tensor):
        self._weighted_keys.add(key)
        self._sums[key] += batch_mean.detach() * count
        self._counts[key] += count.detach()

    def add_raw(
        self, key: str, batch_sum: torch.Tensor, count: torch.Tensor | None = None
    ):
        self._sums[key] += batch_sum.detach()
        if count is not None:
            self._counts[key] += count.detach()

    @torch.no_grad()
    def update(
        self,
        current_z: torch.Tensor,
        preds: tuple[torch.Tensor, torch.Tensor, torch.Tensor],
        targs: dict[str, torch.Tensor],
    ):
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

        if term_mask.any():
            term_mae = torch.abs(pred_reward[term_mask] - targ_reward[term_mask]).sum()
            self.add_raw("reward/term_mae", term_mae, term_count)

        pred_term_mask = (pred_term >= 0.0).squeeze(-1)

        pred_term_count = pred_term_mask.sum()
        correct_pred_count = (term_mask & pred_term_mask).sum()

        self.add_raw("termination/true_term_count", term_count)
        self.add_raw("termination/pred_term_count", pred_term_count)
        self.add_raw("termination/correct_pred_count", correct_pred_count)

    def compute(self):
        metrics = {
            key: (self._sums[key] / (self._counts[key] + 1e-8)).item()
            for key in self._weighted_keys
        }

        if not self._has_updated:
            return metrics

        safe_count = self._counts["reward/safe_mae"]
        term_count = self._counts["reward/term_mae"]
        step_copy_ratio = self._sums["state/copy_mse"] / (
            self._sums["state/pred_mse"] + 1e-8
        )
        avg_cos_sim = self._sums["state/cos_sim"] / (
            self._counts["state/cos_sim"] + 1e-8
        )
        avg_safe_mae = self._sums["reward/safe_mae"] / (
            self._counts["reward/safe_mae"] + 1e-8
        )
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
            2 * (term_precision * term_recall) / (term_precision + term_recall + 1e-8)
        )

        metrics.update(
            {
                "count/safe": safe_count.item(),
                "count/term": term_count.item(),
                "state/step_copy_ratio": step_copy_ratio.item(),
                "state/avg_cos_sim": avg_cos_sim.item(),
                "reward/avg_safe_mae": avg_safe_mae.item(),
                "reward/avg_term_mae": avg_term_mae.item(),
                "termination/precision": term_precision.item(),
                "termination/recall": term_recall.item(),
                "termination/f1": term_f1.item(),
            }
        )

        return metrics


class Trainer:
    def __init__(self, model, optimizer, device, pos_weight):
        self.model = model.to(device)
        self.optimizer = optimizer
        self.device = device
        self.pos_weight = pos_weight.to(device)
        ...

    def compute_loss(self, preds, targs):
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

    def linear_train_epoch(self, loader):
        self.model.train()
        tracker = MetricTracker(device=self.device)
        for inputs, targets in loader:
            inputs, targets = (
                {k: v.to(self.device) for k, v in inputs.items()},
                {k: v.to(self.device) for k, v in targets.items()},
            )
            batch_size = torch.tensor(
                [inputs["states"].shape[0]], dtype=torch.float32, device=self.device
            )
            preds = self.model(inputs["states"], inputs["actions"])

            total_loss, state_loss, reward_loss, term_loss = self.compute_loss(
                preds, targets
            )

            tracker.add_weighted("train/total_loss", total_loss, batch_size)
            tracker.add_weighted("train/state_loss", state_loss, batch_size)
            tracker.add_weighted("train/reward_loss", reward_loss, batch_size)
            tracker.add_weighted("train/term_loss", term_loss, batch_size)

            self.optimizer.zero_grad()
            total_loss.backward()
            self.optimizer.step()

        return tracker.compute()

    def linear_val_epoch(self, loader):
        self.model.eval()
        tracker = MetricTracker(device=self.device)
        with torch.no_grad():
            for inputs, targets in loader:
                inputs, targets = (
                    {k: v.to(self.device) for k, v in inputs.items()},
                    {k: v.to(self.device) for k, v in targets.items()},
                )
                batch_size = torch.tensor(
                    [inputs["states"].shape[0]], dtype=torch.float32, device=self.device
                )
                preds = self.model(inputs["states"], inputs["actions"])

                tracker.update(inputs["states"], preds, targets)
                total_loss, state_loss, reward_loss, term_loss = self.compute_loss(
                    preds, targets
                )

                tracker.add_weighted("val/total_loss", total_loss, batch_size)
                tracker.add_weighted("val/state_loss", state_loss, batch_size)
                tracker.add_weighted("val/reward_loss", reward_loss, batch_size)
                tracker.add_weighted("val/term_loss", term_loss, batch_size)
        return tracker.compute()

    def fit(self, train_loader, val_loader, epochs):
        for epoch in range(epochs):
            train_metrics = self.linear_train_step(train_loader)
            val_metrics = self.linear_eval_step(val_loader)
