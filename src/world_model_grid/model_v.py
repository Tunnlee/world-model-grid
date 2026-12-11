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
    """

    Attributes
    ----------
    encoder : torch.nn.Sequential
        Các lớp ánh xạ observation phẳng sang latent.
    decoder : torch.nn.Sequential
        Các lớp ánh xạ latent sang logits reconstruction.
    """
    def __init__(
        self,
        flatten=config.FLATTEN_DIM,
        hidden=config.V_HIDDEN_DIM,
        latent=config.LATENT_DIM,
    ):
        """

        Parameters
        ----------
        flatten : int, optional
            Số phần tử trong một observation đã trải phẳng.
        hidden : int, optional
            Chiều rộng lớp ẩn.
        latent : int, optional
            Số chiều latent.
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
        """

        Parameters
        ----------
        x : torch.Tensor
            Observation đã trải phẳng theo chiều cuối.

        Returns
        -------
        torch.Tensor
            Logits reconstruction đã trải phẳng, cùng shape với x.
        """
        latent = self.encoder(x)
        recon = self.decoder(latent)
        return recon


class BaseDataset(Dataset):
    """

    Attributes
    ----------
    inputs : torch.Tensor
        Observation float32 có shape (n_samples, flatten_dim).
    targets : torch.Tensor
        Chỉ số lớp của từng ô, shape (n_samples, height, width).
    """
    def __init__(self, data: np.ndarray, device: torch.device):
        """

        Parameters
        ----------
        data : numpy.ndarray
            Các episode observation có shape (steps, channels, height, width).
        device : torch.device
            Thiết bị ưu tiên lưu dataset.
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
        """

        Returns
        -------
        torch.Tensor
            Trọng số theo lớp. Trọng số obstacle được nâng lũy thừa 0.75.
        """
        counts = torch.bincount(self.targets.flatten(), minlength=config.NUM_CHANNELS)
        class_weight = counts.sum() / (config.NUM_CHANNELS * counts)
        class_weight[1] = class_weight[1] ** 0.75
        return class_weight

    def target_device(self):
        """

        Returns
        -------
        torch.device
            Thiết bị hiện lưu dataset.
        """
        return self.device_target

    def __len__(self):
        """

        Returns
        -------
        int
            Số observation qua các episode.
        """
        return self.inputs.shape[0]

    def __getitem__(self, idx):
        """

        Parameters
        ----------
        idx : int
            Chỉ số mẫu trong dataset.

        Returns
        -------
        inputs : torch.Tensor
            Observation đã trải phẳng.
        targets : torch.Tensor
            Lưới chỉ số lớp của observation.
        """
        return self.inputs[idx], self.targets[idx]


class DataManager:
    """

    Attributes
    ----------
    device : torch.device
        Thiết bị ưu tiên lưu dữ liệu.
    dataset : BaseDataset
        Dataset sau khi nạp split bằng reset.
    """
    def __init__(self, device: torch.device = torch.device("cpu")):
        """

        Parameters
        ----------
        device : torch.device
            Thiết bị dùng cho tensor và phép tính.
        """
        self.device = device

    def reset(self, mode):
        """

        Parameters
        ----------
        mode : {"train", "val"}
            Split dữ liệu thô cần nạp.

        Raises
        ------
        ValueError
            Mode nằm ngoài train và val.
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
        """

        Returns
        -------
        torch.Tensor
            Trọng số lớp tính từ split đang nạp.
        """
        return self.dataset.compute_weight_distribution()

    def get_dataloader(self, batch_size: int = config.V_BATCH_SIZE):
        """

        Parameters
        ----------
        batch_size : int, optional
            Số observation mỗi batch.

        Returns
        -------
        torch.utils.data.DataLoader
            Loader của split hiện tại. Split train được xáo trộn.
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
    """

    Attributes
    ----------
    device : torch.device
        Thiết bị của các bộ đếm.
    prefix : str
        Prefix metric được vòng train hoặc validation gán.
    """
    def __init__(self, device: torch.device = torch.device("cpu")):
        """

        Parameters
        ----------
        device : torch.device
            Thiết bị dùng cho tensor và phép tính.
        """
        self.device = device
        self.reset()

    def reset(self):
        """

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
        """

        Parameters
        ----------
        key : str
            Tên metric.
        batch_mean : torch.Tensor
            Giá trị trung bình của batch.
        counts : torch.Tensor
            Số mẫu làm trọng số.
        """
        self._weighted_keys.add(key)
        self._sums[key] += batch_mean.detach() * counts
        self._counts[key] += counts

    def add_raw(
        self, key: str, batch_sum: torch.Tensor, counts: torch.Tensor | None = None
    ):
        """

        Parameters
        ----------
        key : str
            Tên metric.
        batch_sum : torch.Tensor
            Tổng giá trị của batch.
        counts : torch.Tensor or None, optional
            Số mẫu cần cộng dồn, nếu có.
        """
        self._sums[key] += batch_sum.detach()
        if counts is not None:
            self._counts[key] += counts

    def metric_key(self, name: str):
        """

        Parameters
        ----------
        name : str
            Tên metric trước khi gắn prefix.

        Returns
        -------
        str
            Tên metric dùng để log.
        """
        if not self.prefix:
            return name
        return f"{self.prefix}/{name}"

    def update(self, logits, targs):
        """

        Parameters
        ----------
        logits : torch.Tensor
            Logits reconstruction, shape (batch, channels, height, width).
        targs : torch.Tensor
            Chỉ số lớp thật, shape (batch, height, width).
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
        """

        Returns
        -------
        dict[str, float]
            Các metric đã tổng hợp theo khóa có prefix của giai đoạn.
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
    """

    Attributes
    ----------
    model : ModelV
        Autoencoder đang được huấn luyện.
    class_weight : torch.Tensor
        Trọng số lớp lấy từ split train.
    """
    def __init__(self, model, optimizer, scheduler, run, class_weight, device):
        """

        Parameters
        ----------
        model : ModelV
            Autoencoder.
        optimizer : torch.optim.Optimizer
            Optimizer gắn với tham số của model.
        scheduler : torch.optim.lr_scheduler.ReduceLROnPlateau
            Scheduler nhận validation loss.
        run : wandb.Run
            Lượt chạy W&B dùng để log metric.
        class_weight : torch.Tensor
            Trọng số cross-entropy theo lớp.
        device : torch.device
            Thiết bị dùng cho tensor và phép tính.
        """
        self.model = model.to(device)
        self.optimizer = optimizer
        self.scheduler = scheduler
        self.run = run
        self.class_weight = class_weight.to(device)
        self.device = device

    def train_epoch(self, train_loader):
        """

        Parameters
        ----------
        train_loader : torch.utils.data.DataLoader
            Batch observation và nhãn lớp của tập train.

        Returns
        -------
        dict[str, float]
            Các metric đã tổng hợp theo khóa có prefix của giai đoạn.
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
        """

        Parameters
        ----------
        val_loader : torch.utils.data.DataLoader
            Batch observation và nhãn lớp của validation.

        Returns
        -------
        dict[str, float]
            Các metric đã tổng hợp theo khóa có prefix của giai đoạn.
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
        """

        Parameters
        ----------
        train_loader : torch.utils.data.DataLoader
            Loader train.
        val_loader : torch.utils.data.DataLoader
            Loader validation.
        epochs : int or None
            Giới hạn epoch. None lấy giá trị từ config.
        patience : int or None, optional
            Số epoch liên tiếp không cải thiện trước khi dừng. None tắt early stopping.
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
    """

    Parameters
    ----------
    model : ModelV
        Autoencoder.
    optimizer : torch.optim.Optimizer
        Optimizer gắn với tham số của model.
    scheduler : torch.optim.lr_scheduler.ReduceLROnPlateau
        Scheduler nhận validation loss.
    device : torch.device
        Thiết bị dùng cho tensor và phép tính.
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
    """

    Parameters
    ----------
    num_samples : int, optional
        Số observation đầu tiên cần vẽ từ batch validation.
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
    """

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
