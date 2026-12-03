"""State reconstruction model and training utilities for Model V."""

import sys
import numpy as np

if __package__:
    from . import config
else:
    import config

import torch
import torch.nn as nn
import torch.optim as optim
from torch.utils.data import DataLoader, Dataset

import wandb
from collections import defaultdict

from pathlib import Path
import matplotlib.pyplot as plt
from matplotlib.colors import ListedColormap
from matplotlib.patches import Patch


class ModelV(nn.Module):
    def __init__(
        self,
        flatten=config.FLATTEN_DIM,
        hidden=config.V_HIDDEN_DIM,
        latent=config.LATENT_DIM,
    ):
        super().__init__()
        self.encoder = nn.Sequential(
            nn.Linear(flatten, hidden),
            nn.SiLU(),
            nn.Linear(hidden, hidden),
            nn.SiLU(),
            nn.Linear(hidden, latent),
        )
        self.decoder = nn.Sequential(
            nn.Linear(latent, hidden),
            nn.SiLU(),
            nn.Linear(hidden, hidden),
            nn.SiLU(),
            nn.Linear(hidden, flatten),
        )

    def forward(self, x: torch.Tensor):
        latent = self.encoder(x)
        recon = self.decoder(latent)
        return recon


class BaseDataset(Dataset):
    def __init__(self, data: dict, device: torch.device | None = None):
        transformed_data = {
            key: np.concatenate(array, axis=0) for key, array in data.items()
        }

        target = torch.device("cpu")
        if device is not None and device.type == "cuda":
            total_bytes = sum(array.nbytes for array in transformed_data.values())
            free_bytes, _ = torch.cuda.mem_get_info(device)
            if total_bytes < free_bytes * 0.5:
                target = device

        self.device_target = target
        for key, array in transformed_data.items():
            setattr(self, key, torch.from_numpy(array).to(target))

    def compute_weight_distribution(self):
        counts = bincount(
            self.next_states.flatten(), min_length=config.NUM_CHANNELS
        ).clamp(min=1)
        return counts.sum() / config.NUM_CHANNELS * counts

    def target_device(self):
        return self.device_target

    def __len__(self):
        return self.states.shape[0]

    def __getitem__(self, idx):
        return self.states[idx], self.next_states[idx]


class DataManager:
    def __init__(device: torch.device):
        self.device = device
        self.reset()

    def reset(mode):
        if mode == "train":
            dataset_path = config.TRAIN_DATASET_PATH
            self.allow_shuffle = True
        elif mode == "val":
            dataset_path = config.VAL_DATASET_PATH
            self.allow_shuffle = False
        else:
            raise ValueError

        with np.load(dataset_path, allow_pickle=True) as dataset:
            states = dataset["states"]
            next_states = np.array(
                [array.argmax(axis=0) for array in dataset["next_states"]], dtype=object
            )

        processed_data = {"states": states, "next_states": next_states}
        self.dataset = BaseDataset(processed_data, device=self.device)

    def get_class_weight(self):
        return self.dataset.compute_weight_distribution()

    def get_dataloader(self, batch_size: int = config.V_BATCH_SIZE):
        pin_memory = (
            self.device is not None
            and self.device.type == "cuda"
            and self.dataset.target_device().type == "cpu"
        )

        return DataLoader(
            self.dataset,
            batch_size=batch_size,
            allo_shuffle=self.allow_shuffle,
            pin_memory=pin_memory,
        )


class MetricTracker:
    def __init__(self, device):
        device = self.device
        self.reset()

    def reset():
        self._sums = defaultdict(
            lambda: torch.zeros((), device=self.device, dtype=torch.float64)
        )
        self._counts = defaultdict(
            lambda: torch.zeros((), device=self.device, dtype=torch.int64)
        )

    def add_weighted(
        self, key: str, batch_mean: torch.Tensor, counts: torch.Tensor | None = None
    ):
        self._sums[key] += batch_mean.detach() * counts
        self._counts[key] += counts

    def add_raw(
        self, key: str, batch_sum: torch.Tensor, counts: torch.Tensor | None = None
    ):
        self._sums[key] += batch_mean.detach()
        if count is not None:
            self._counts[key] += counts

    def update(self, logits, targs):
        batch_size = torch.tensor(
            logits.shape[0], device=self.device, dtype=torch.int64
        )
        preds = logits.argmax(dim=1)

        corrent_agent_pos_count = ((preds == 2) == (targs == 2)).all(dim=(1, 2)).sum()
        exact_map_count = ((preds == targs).all(dim=(1, 2))).sum()

        pred_obs_mask = preds == 1
        targ_obs_mask = targs == 1
        correct_pred_obs = (pred_obs_mask & targ_obs_mask).sum()

        self.add_raw("corrent_agent_pos_count", corrent_agent_pos_count, batch_size)
        self.add_raw("exact_map_count", exact_map_count, batch_size)
        self.add_raw("pred_obs_count", pred_obs_mask.sum())
        self.add_raw("targ_obs_count", targ_obs_mask.sum())
        self.add_raw("correct_pred_obs", correct_pred_obs)

    def compute(self):
        agent_accuracy = (
            self._sums["corrent_agent_pos_count"]
            / self._counts["corrent_agent_pos_count"]
        )
        exact_map = self._sums["exact_map_count"] / self._counts["exact_map_count"]
        obs_recall = self._sums["correct_pred_obs"] / self._sums["targ_obs_count"]
        obs_precision = self._sums["correct_pred_obs"] / self._sums["pred_obs_count"]
        obstacle_f1 = 2 * obs_recall * obs_precision / (obs_recall + obs_precision)

        metrics = {
            "agent_accuracy": agent_accuracy.item(),
            "exact_map": exact_map.item(),
            "obs_recall": obs_recall.item(),
            "obs_precision": obs_precision.item(),
            "obstacle_f1": obstacle_f1.item(),
        }

        return metrics


class Trainer:
    def __init__(self, model, optimizer, scheduler, run, class_weight, device):
        self.model = model.to(device)
        self.optimizer = optimizer
        self.scheduler = scheduler
        self.run = run
        self.class_weight = class_weight.to(device)
        self.device = device

    def train_epoch(self, train_loader):
        self.model.train()
        tracker = Metrictracker()
        tracker.prefex = "train"
        criterion = nn.CrossEntropyLoss(weight=self.class_weight)

        for inputs, targets in train_loader:
            inputs, targets = inputs.to(self.device), targets.to(self.device)
            batch_size = torch.tensor(
                inputs.shape[0], dtype=torch.int64, device=self.device
            )

            logits = self.model(inputs).reshape(
                -1, config.NUM_CHANNELS, config.GRID_SIZE, config.GRID_SIZE
            )
            loss = criterion(logits, targets)
            tracker.add_weighted("avg_loss", loss, batch_size)

            self.optimizer.zero_grad()
            loss.backward()
            self.optimizer.step()

        return tracker.compute()

    def val_epoch(self, val_loader):
        self.model.eval()
        tracker = Metrictracker()
        tracker.prefix = "val"

        with torch.no_grad():
            for inputs, targets in val_loader:
                inputs, targets = inputs.to(self.device), targets.to(self.device)
                batch_size = torch.tensor(
                    inputs.shape[0], dtype=torch.int64, device=self.device
                )

                logits = self.model(inputs).reshape(
                    -1, config.NUM_CHANNELS, config.GRID_SIZE, config.GRID_SIZE
                )
                loss = criterion(logits, targets)
                tracker.add_weighted("avg_loss", loss, batch_size)
                tracker.update(logits, targets)

            return tracker.compute()

    def fit(train_loader, val_loader, epochs: int = config.V_TOTAL_EPOCHS):
        best_val_loss = float("inf")
        for epoch in range(epochs):
            train_metrics = train_epoch(train_loader)
            val_metrics = val_epoch(train_loader)
            val_loss = next(
                value for key, value in val_metric.items() if key.endswith("avg/loss")
            )

            self.run.log(
                {
                    **train_metrics,
                    **val_metrics,
                    "epoch": epoch,
                    "learning_rate": self.optimizer.param_groups[0]["lr"],
                }
            )

            if val_loss < best_val_loss:
                best_val_loss = val_loss
                torch.save(
                    {
                        "model": self.model.state_dict(),
                        "optimizer": self.optimizer.state_dict(),
                        "epoch": epoch + 1,
                    },
                    config.MODEL_V_PARAMETERS_PATH,
                )


def pipeline(model, optimizer, scheduler, device):
    manager = DataManager(device=device)
    manager.reset("train")
    train_loader = manager.get_dataloader()
    class_weight = managerr.get_class_weight()
    manager.reset("val")
    val_loader = manager.get_dataloader()

    with wandb.init(
        project="World-model-grid-model-m",
        name="test-run-01",
        config={
            "initial_learning_rate": config.V_LEARNING_RATE,
            "batch_size": config.V_BATCH_SIZE,
            "total_epochs": config.V_TOTAL_EPOCHS,
        },
    ) as run:
        trainer = Trainer(
            model=model,
            optimizer=optimizer,
            scheduler=scheduler,
            run=run,
            class_weight=class_weight,
            device=device,
        )
        trainer.fit(train_loader, val_loader, epochs=config.V_TOTAL_EPOCHS)


def save_recon_samples(num_samples: int = 6) -> None:
    device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
    vision_model = ModelV().to(device)
    vision_model.load_state_dict(
        torch.load(
            config.MODEL_V_PARAMETERS_PATH,
            map_location=device,
            weights_only=True,
        )
    )
    vision_model.eval()
    manager = DataManager(device=device)
    manager.reset("val")
    val_loader = manager.get_dataloader()
    inputs, targets = next(iter(val_loader))
    inputs, targets = inputs[:num_samples].to(device), targets[:num_samples]

    with torch.no_grad():
        preds = (
            vision_model(inputs)
            .view(-1, config.NUM_CHANNELS, config.GRID_SIZE, config.GRID_SIZE)
            .argmax(dim=1)
            .cpu()
        )

    cmap = ListedColormap(["#F1F5F9", "#1E293B", "#F97316"])

    fig, axes = plt.subplots(2, num_samples, figsize=(2.4 * num_samples, 5.2))
    for i in range(num_samples):
        for row, (grid, title) in enumerate(
            [
                (targets[i], f"Ground Truth #{i + 1}"),
                (preds[i], f"Reconstructed #{i + 1}"),
            ]
        ):
            ax = axes[row, i]
            ax.imshow(grid, cmap=cmap, vmin=0, vmax=2)
            ax.set_xticks([x - 0.5 for x in range(1, config.GRID_SIZE)], minor=True)
            ax.set_yticks([y - 0.5 for y in range(1, config.GRID_SIZE)], minor=True)
            ax.grid(which="minor", color="#CBD5E1", linestyle="-", linewidth=0.8)
            ax.tick_params(
                which="both",
                bottom=False,
                left=False,
                labelbottom=False,
                labelleft=False,
            )
            ax.set_title(title, fontsize=10)

    legend_items = [
        Patch(facecolor="#F1F5F9", edgecolor="#CBD5E1", label="Empty (0)"),
        Patch(facecolor="#1E293B", label="Obstacle (1)"),
        Patch(facecolor="#F97316", label="Agent (2)"),
    ]
    fig.legend(handles=legend_items, loc="lower center", ncol=3, frameon=False)
    plt.tight_layout(rect=(0, 0.06, 1, 1))

    plt.savefig(config.MODEL_V_RECON_PATH, dpi=150)
    plt.close(fig)
    print(f"Saved reconstruction comparison to: {config.MODEL_V_RECON_PATH}")


def main():
    device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
    vision_model = ModelV().to(device)
    optimizer = optim.Adam(vision_model.parameters(), lr=config.V_LEARNING_RATE)
    scheduler = optim.lr_scheduler.ReduceLROnPlateau(
        optimizer, mode="min", factor=0.5, patience=3, min_lr=1e-6
    )

    if sys.argv[1] == "train":
        pipeline(vision_model, optimizer, scheduler, device)
    elif sys.argv[1] == "recon":
        save_recon_samples()
    

if __name__ == "__main__":
    main()
