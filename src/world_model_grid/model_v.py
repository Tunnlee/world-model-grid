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
    """Autoencoder for state encoding and reconstruction.

    Attributes
    ----------
    encoder : torch.nn.Sequential
        Encode flatten vector into latent vector.
    decoder : torch.nn.Sequential
        Reconstruct flatten vector from latent vector.
    """

    def __init__(
        self,
        flatten=config.FLATTEN_DIM,
        hidden=config.V_HIDDEN_DIM,
        latent=config.LATENT_DIM,
    ):
        """Initialize Autoencoder.

        Parameters
        ----------
        flatten : int, optional
            Flatten grid dimension.
        hidden : int, optional
            Hidden dimension.
        latent : int, optional
            Latent dimension.
        """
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
        """Encode and reconstruct inputs.

        Parameters
        ----------
        x : torch.Tensor
            Input state that has been flattened.

        Returns
        -------
        torch.Tensor
            Logits reconstruction with the same shape as x.
        """
        latent = self.encoder(x)
        recon = self.decoder(latent)
        return recon


class BaseDataset(Dataset):
    """Autoencoder dataset.

    Attributes
    ----------
    inputs : torch.Tensor
        Flatten state for ModelV input.
    targets : torch.Tensor
        Argmax state used as Cross Entropy target.
    """

    def __init__(self, data: np.ndarray, device: torch.device):
        """Split data into inputs and targets then load onto preferred device.

        Parameters
        ----------
        data : numpy.ndarray
            Arrays of object pointers.
        device : torch.device
            Preferred device on which Dataset is loaded.
        """
        concat = np.concatenate(data, axis=0)
        transformed_data = {
            "inputs": concat.reshape(-1, config.FLATTEN_DIM),
            "targets": concat.argmax(axis=1),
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
        """Compute weight distribution used to calculate Cross Entropy and optimize model.

        Returns
        -------
        torch.Tensor
            Computed class weights.
        """
        counts = torch.bincount(self.targets.flatten(), minlength=config.NUM_CHANNELS)
        class_weight = counts.sum() / (config.NUM_CHANNELS * counts)
        class_weight[1] = class_weight[1] ** 0.75
        return class_weight

    def target_device(self):
        """Return target device of the dataset.

        Returns
        -------
        torch.device
            Real device that dataset is loaded to.
        """
        return self.device_target

    def __len__(self):
        """Return dataset length.

        Returns
        -------
        int
            Total steps through all the episodes.
        """
        return self.inputs.shape[0]

    def __getitem__(self, idx):
        """Index items from dataset.

        Parameters
        ----------
        idx : int
            Sample index.

        Returns
        -------
        inputs : torch.Tensor
            Flatten state observation.
        targets : torch.Tensor
            Ground truth class grid.
        """
        return self.inputs[idx], self.targets[idx]


class DataManager:
    """Manage data, dataset, dataloader, global weights, and device.

    Attributes
    ----------
    device : torch.device
        Preferred device on which Dataset is loaded.
    dataset : BaseDataset
        Dataset object returned.
    """

    def __init__(self, device: torch.device = torch.device("cpu")):
        """Initialize DataManager with preferred device.

        Parameters
        ----------
        device : torch.device, optional
            Preferred device on which Dataset is loaded.
        """
        self.device = device

    def reset(self, mode):
        """Reload dataset for the given split mode.

        Parameters
        ----------
        mode : {"train", "val"}
            Change the directory from which data is loaded.

        Raises
        ------
        ValueError
            If mode is not "train" or "val".
        """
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

        self.dataset = BaseDataset(states, device=self.device)

    def get_class_weight(self):
        """Get global class weight from dataset to compute Cross Entropy.

        Returns
        -------
        torch.Tensor
            Class weight tensor.
        """
        return self.dataset.compute_weight_distribution()

    def get_dataloader(self, batch_size: int = config.V_BATCH_SIZE):
        """Build DataLoader from the current dataset split.

        Parameters
        ----------
        batch_size : int, optional
            Steps per batch, default 1024.

        Returns
        -------
        torch.utils.data.DataLoader
            DataLoader object obtained from the current train or val split.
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
        device : torch.device, optional
            Target device for metric tensors.
        """
        self.device = device
        self.reset()

    def reset(self):
        """Initialize counters and flag.

        Returns
        -------
        None
        """
        self._weighted_keys = set()
        self._has_updated = False

        self._sums = defaultdict(
            lambda: torch.zeros((), device=self.device, dtype=torch.float64)
        )
        self._counts = defaultdict(
            lambda: torch.zeros((), device=self.device, dtype=torch.int64)
        )

    def add_weighted(self, key: str, batch_mean: torch.Tensor, counts: torch.Tensor):
        """Add values and weight counts to two separate dictionaries.

        Parameters
        ----------
        key : str
            Metric name.
        batch_mean : torch.Tensor
            Mean value per batch count.
        counts : torch.Tensor
            Weights of the mean values.
        """
        self._weighted_keys.add(key)
        self._sums[key] += batch_mean.detach() * counts
        self._counts[key] += counts

    def add_raw(
        self, key: str, batch_sum: torch.Tensor, counts: torch.Tensor | None = None
    ):
        """Add raw sum values and optional counts to two separate dictionaries.

        Parameters
        ----------
        key : str
            Metric name.
        batch_sum : torch.Tensor
            Sum value per batch count.
        counts : torch.Tensor or None, optional
            Weights of the values (if any).
        """
        self._sums[key] += batch_sum.detach()
        if counts is not None:
            self._counts[key] += counts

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

    def update(self, logits, targs):
        """Update metrics from batch logits and ground truth targets.

        Parameters
        ----------
        logits : torch.Tensor
            Logits reconstruction, shape ``(batch, channels, height, width)``.
        targs : torch.Tensor
            Ground truth class indices, shape ``(batch, height, width)``.
        """
        self._has_updated = True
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
        """Compute logged metrics and return a dictionary.

        Returns
        -------
        dict[str, float]
            Final metrics.
        """
        metrics = {
            self.metric_key(key): (self._sums[key] / self._counts[key]).item()
            for key in self._weighted_keys
        }
        if not self._has_updated:
            return metrics

        agent_accuracy = (
            self._sums["corrent_agent_pos_count"]
            / self._counts["corrent_agent_pos_count"]
        )
        exact_map = self._sums["exact_map_count"] / self._counts["exact_map_count"]
        obs_recall = self._sums["correct_pred_obs"] / self._sums["targ_obs_count"]
        obs_precision = self._sums["correct_pred_obs"] / self._sums["pred_obs_count"]
        obstacle_f1 = 2 * obs_recall * obs_precision / (obs_recall + obs_precision)

        metrics.update(
            {
                self.metric_key("agent_accuracy"): agent_accuracy.item(),
                self.metric_key("exact_map"): exact_map.item(),
                self.metric_key("obs_recall"): obs_recall.item(),
                self.metric_key("obs_precision"): obs_precision.item(),
                self.metric_key("obstacle_f1"): obstacle_f1.item(),
            }
        )

        return metrics


class Trainer:
    """Manage ModelV training, validation, scheduling, and checkpointing.

    Attributes
    ----------
    model : ModelV
        Autoencoder being trained.
    class_weight : torch.Tensor
        Class weights computed from train split.
    """

    def __init__(self, model, optimizer, scheduler, run, class_weight, device):
        """Initialize global attributes to be used across methods.

        Parameters
        ----------
        model : ModelV
            Autoencoder.
        optimizer : torch.optim.Optimizer
            Optimizer for model parameters.
        scheduler : torch.optim.lr_scheduler.ReduceLROnPlateau
            Learning rate scheduler.
        run : wandb.Run
            Active W&B run for logging.
        class_weight : torch.Tensor
            Class weights for Cross Entropy loss.
        device : torch.device
            Preferred device on which model and tensors are loaded.
        """
        self.model = model.to(device)
        self.optimizer = optimizer
        self.scheduler = scheduler
        self.run = run
        self.class_weight = class_weight.to(device)
        self.device = device

    def train_epoch(self, train_loader):
        """Compute loss, log metrics, and train for one epoch.

        Parameters
        ----------
        train_loader : torch.utils.data.DataLoader
            Batch observations and train labels.

        Returns
        -------
        dict[str, float]
            Metrics with fixed keys.
        """
        self.model.train()
        tracker = MetricTracker(device=self.device)
        tracker.prefix = "train"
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
        """Compute loss and log metrics on validation split.

        Parameters
        ----------
        val_loader : torch.utils.data.DataLoader
            Batch observations and val labels.

        Returns
        -------
        dict[str, float]
            Metrics with fixed keys.
        """
        self.model.eval()
        tracker = MetricTracker(device=self.device)
        tracker.prefix = "val"
        criterion = nn.CrossEntropyLoss(weight=self.class_weight)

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

    def fit(
        self,
        train_loader,
        val_loader,
        epochs: int | None = None,
        patience: int | None = None,
    ):
        """Manage training loops, logs, and checkpoints.

        Parameters
        ----------
        train_loader : torch.utils.data.DataLoader
            Train loader.
        val_loader : torch.utils.data.DataLoader
            Validation loader.
        epochs : int or None, optional
            Epoch count, uses config value if None.
        patience : int or None, optional
            Number of continuous non-improving epochs before stopping. None disables early stop.
        """
        if patience is None:
            max_epochs = epochs if epochs is not None else config.V_TOTAL_EPOCHS
        else:
            max_epochs = epochs if epochs is not None else config.MAX_EPOCHS

        best_val_loss = float("inf")
        counter = 0
        for epoch in range(max_epochs):
            train_metrics = self.train_epoch(train_loader)
            val_metrics = self.val_epoch(val_loader)
            train_loss = next(
                value
                for key, value in train_metrics.items()
                if key.endswith("avg_loss")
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
                        config.MODEL_V_PARAMETERS_PATH,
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
                        config.MODEL_V_PARAMETERS_PATH,
                    )
                    counter = 0

                else:
                    counter += 1

                if counter == patience:
                    break

            print(
                f"Epoch: {epoch + 1} | Train Loss: {train_loss:.9f} | Val Loss: {val_loss:.9f} | Best Val Loss: {best_val_loss:.9f}"
            )


def pipeline(model, optimizer, scheduler, device):
    """Load datasets, get weights, start W&B, and call Trainer.

    Parameters
    ----------
    model : ModelV
        Autoencoder.
    optimizer : torch.optim.Optimizer
        Optimizer.
    scheduler : torch.optim.lr_scheduler.ReduceLROnPlateau
        Scheduler.
    device : torch.device
        Preferred device.
    """
    manager = DataManager(device=device)
    manager.reset("train")
    train_loader = manager.get_dataloader()
    class_weight = manager.get_class_weight()
    manager.reset("val")
    val_loader = manager.get_dataloader()

    with wandb.init(
        project="World-model-grid-model-v",
        name="new-obstacle-class-weight(^0.75)-03",
        config={
            "initial_learning_rate": config.V_LEARNING_RATE,
            "batch_size": config.V_BATCH_SIZE,
            "total_epochs": f"Hard cap: {config.MAX_EPOCHS}",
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
        trainer.fit(train_loader, val_loader, patience=config.PATIENCE)

        artifact = wandb.Artifact("model-v", type="model")
        artifact.add_file(
            config.MODEL_V_PARAMETERS_PATH,
            name="model_v_parameters.pth",
        )
        run.log_artifact(artifact, aliases=["latest", "best"])


def save_recon_samples(num_samples: int = 6) -> None:
    """Save side-by-side ground truth and reconstructed grid samples.

    Parameters
    ----------
    num_samples : int, optional
        Number of observations to visualize.

    Returns
    -------
    None
    """
    device = torch.device("cpu")
    vision_model = ModelV().to(device)
    vision_model.load_state_dict(
        torch.load(
            config.MODEL_V_PARAMETERS_PATH,
            map_location=device,
            weights_only=True,
        )["model"]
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
    """Initialize global objects and run train or recon mode.

    Returns
    -------
    None
    """
    device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
    vision_model = ModelV().to(device)
    optimizer = optim.Adam(vision_model.parameters(), lr=config.V_LEARNING_RATE)
    scheduler = optim.lr_scheduler.ReduceLROnPlateau(
        optimizer, mode="min", factor=0.5, patience=5, min_lr=1e-6
    )

    if sys.argv[1] == "train":
        pipeline(vision_model, optimizer, scheduler, device)
    elif sys.argv[1] == "recon":
        save_recon_samples()


if __name__ == "__main__":
    main()
