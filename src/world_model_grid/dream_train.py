import torch
import torch.nn as nn

if __package__:
    from .model_m import ModelM
    from .model_m import DataManager
    from . import config

else:
    import config
    from model_m import ModelM
    from model_m import DataManager


class Controller(nn.Module):
    def __init__(self, z_dim=config.LATENT_DIM, a_dim=config.NUM_ACTION):
        super().__init__()
        self.backbone = nn.Linear(z_dim, a_dim)

    def forward(self, x):
        return self.backbone(x).argmax(dim=-1)


class DreamTrainer:
    def __init__(
        self,
        controller: Controller,
        model: ModelM,
        device: torch.device = torch.device("cpu"),
    ):
    
        self.controller = controller
        self.model = model
        self.device = device

        self.reset()

    def reset(self, **kwargs):
        for key, value in kwargs.items():
            if key in vars(self).keys():
                setattr(self, key, value)

        self.mean = torch.zeros((config.NUM_PARAMS,), dtype=torch.float32, device=self.device)
        self.std = torch.ones((config.NUM_PARAMS,), dtype=torch.float32, device=self.device)

    def sampler(self, pop_size: int):
        dist = torch.distributions.Normal(self.mean, self.std)
        return dist.sample((pop_size,))

    def param_slice(self, param):
        weights = param[:, :64].reshape(-1, config.NUM_ACTION, config.LATENT_DIM)
        bias = param[:, 64:].reshape(-1, config.NUM_ACTION)
        return weights, bias

    def get_act()

    def rollout(self):
        pass

    def CEM(self):
        pass

    def gen_fit(
        self,
        initial_states,
        n_gen: int = config.N_GENERATIONS,
        pop_size: int = config.POPULATION,
    ):

        sample = self.sampler(pop_size)
        weights, bias = self.param_slice(sample)



def dream_pipeline(controller, model, device):
    manager = DataManager()
    manager.reset(mode="train", rollout=False)
    initial_states = manager.dataset.states[
        (manager.dataset.terminations == 0).flatten()
    ]

    with uv.init(
        project="World-model-grid-controller",
        name="test-run-01",
        config={
            "Generation number": config.N_GENERATIONS,
            "Population size": config.POPULATION,
        },
    ) as run:
        trainer = DreamTrainer(controller, model, device=device)
        trainer.gen_fit(initial_states)


def main():
    device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
    controller = Controller().to(device)
    dynamic_model = ModelM().to(device).eval()

    dream_pipeline(controller, dynamic_model, device)
