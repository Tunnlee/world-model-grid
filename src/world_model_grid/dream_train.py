import torch
import torch.nn as nn
import torch.nn.functional as F


class Controller(nn.Module):
    def __init__(self, z_dim=config.LATENT_DIM, a_dim=config.NUM_ACTION):
        super().__init__()
        self.backbone = nn.Linear(z_dim, a_dim)

    def forward(self, x):
        return self.backbone(x).argmax(dim=-1)


class DreamTrainer:
    def __init__(self, controller: Controller, device: torch.device = torch.device("cpu")):
        self.controller = controller
        self.device = device
        self.reset()
    
    def reset(self):
        self.mean = torch.zeros((68,), dtype=torch.float32, device = self.device)
        self.std = torch.ones((68,), dtype=torch.float32, device = self.device)

    def sampler(self, population: int = config.POPULATION):
        dist = torch.distributions.Normal(self.mean, self.std)
        population = dist.sample((population,))
        self.population = population
    


def dream_pipeline(controller, device):
    pass

    

def main():
    device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
    controller = Controller().to(device)
    
    dream_pipeline(controller, device)


        
         