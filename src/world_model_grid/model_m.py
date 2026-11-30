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


class LinearDataset(Dataset):
    def __init__(self, data: dict, device: torch.device):
        linear_data = {
            name: np.concatenate(array, axis=0) for name, array in data.items()
        }

        target = torch.device("cpu")

        if device is not None and device.type == "cuda":
            total_bytes = sum(arr.nbytes for arr in linear_data.values())
            free_bytes, _ = torch.cuda.mem_get_info(device)
            if total_bytes < free_bytes * 0.5:
                target = device

        for name, array in linear_data.items():
            setattr(self, name, torch.from_numpy(array).to(target))

    def __len__(self):
        return self.rewards.shape[0]

    def __getitem__(self, idx):
        return {
            "states": self.states[idx],
            "actions": self.actions[idx],
        }, {
            "next_states": self.next_states[idx],
            "rewards": self.rewards[idx],
            "terminations": self.terminations[idx],
        }


class RolloutDataset:
    def __init__(self, data, horizon, device):
        rollout_data = {
            name: np.array(
                [array[:horizon, :] for array in arrays if array.shape[0] > horizon],
                dtype=np.float32,
            )
            for name, arrays in data.items()
        }

        target = torch.device("cpu")

        if device is not None and device.type == "cuda":
            total_bytes = sum(arr.nbytes for arr in rollout_data.values())
            free_bytes, _ = torch.cuda.mem_get_info(device)
            if total_bytes < free_bytes * 0.5:
                target = device

        for name, array in rollout_data.items():
            setattr(self, name, torch.from_numpy(array).to(target))

    def __len__(self):
        return self.rewards.shape[0]

    def __getitem__(self, idx):
        return {
            "initial_state": self.states[idx][0],
            "actions": self.actions[idx],
        }, {
            "next_states": self.next_states[idx],
            "rewards": self.rewards[idx],
            "terminations": self.terminations[idx],
        }


class DataManager:
    def __init__(
        self,
        mode: str,
        device: torch.device | None = None,
        rollout: bool = False,
        horizon: int = config.M_ROLLOUT_LENGTH,
    ):
        self.device = device
        self.reset(mode, rollout, horizon)

    def reset(self, mode, rollout, horizon):
        if mode == "train":
            dataset_path = config.ENCODED_TRAIN_DATASET_PATH
            allow_shuffle = True
        elif mode == "val":
            dataset_path = config.ENCODED_VAL_DATASET_PATH
            allow_shuffle = False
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
                [termination.reshape(-1, 1) for termination in dataset["terminations"]],
                dtype=object,
            )  # (B,1)

        transformed_data = {
            "states": states,
            "actions": actions,
            "next_states": next_states,
            "rewards": rewards,
            "terminations": terminations,
        }

        if rollout:
            self.dataset = RolloutDataset(
                transformed_data, horizon=horizon, device=self.device
            )
        else:
            self.dataset = LinearDataset(
                transformed_data,
                device=self.device,
            )
