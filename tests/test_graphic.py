import json
import sys
from threading import enumerate as enumerate_threads
from types import SimpleNamespace
from urllib.request import urlopen

import numpy as np
import torch

from world_model_grid import config
from world_model_grid.graphic import Simulation, run_desktop, server_for


class ScriptedModels:
    def __init__(self, dream_grid, stop_at=None):
        self.grid = dream_grid
        self.stop_at = stop_at
        self.calls = []

    def encode(self, state):
        return torch.tensor(0)

    def decode(self, latent):
        return self.grid

    def action(self, latent):
        step = latent.item()
        if step == 0:
            return self.reality_action
        return config.ACTION_RIGHT if step % 2 == 0 else config.ACTION_LEFT

    def predict(self, latent, action):
        step = latent.item()
        self.calls.append((step, action))
        return torch.tensor(step + 1), 2.5, step + 1 == self.stop_at


def make_sim(mode="independent", stop_at=None):
    grid = [[0] * 8 for _ in range(8)]
    grid[0][0] = grid[0][1] = 2
    models = ScriptedModels(grid, stop_at)
    models.reality_action = config.ACTION_UP
    sim = Simulation(models, 42, mode)
    return sim, models


def point_reality_at(sim, models, pos, action, obstacles=()):
    sim.env.agent_position = pos
    sim.env.obstacles = set(obstacles)
    sim.reality_state = sim.env.get_state()
    models.reality_action = action
    sim.plan()


def test_reset_preserves_same_seed_and_decoded_anomalies():
    sim, _ = make_sim()
    original = sim.snapshot()
    assert original["reality"]["grid"] != original["dream"]["grid"]
    assert sum(row.count(2) for row in original["dream"]["grid"]) == 2
    sim.step()
    assert sim.reset(42, "independent") == original
    assert (
        sim.reset(43, "independent")["reality"]["grid"] != original["reality"]["grid"]
    )


def test_dream_stops_after_termination_while_reality_keeps_going():
    sim, models = make_sim(stop_at=1)
    point_reality_at(sim, models, (4, 4), config.ACTION_UP)
    state = sim.step()
    assert state["dream"]["status"] == "terminated"
    assert state["dream"]["total"] == 2.5
    assert state["dream"]["action"] == state["reality"]["action"] == config.ACTION_UP
    point_reality_at(sim, models, (3, 4), config.ACTION_DOWN)
    count = len(models.calls)
    state = sim.step()
    assert state["reality"]["step"] == 2
    assert state["dream"]["step"] == 1
    assert state["dream"]["total"] == 2.5
    assert all(step == 0 for step, _ in models.calls[count:])


def test_reality_collision_stops_only_reality_in_independent_mode():
    sim, models = make_sim(stop_at=3)
    position = (np.int64(4), np.int64(4))
    point_reality_at(sim, models, position, config.ACTION_UP, [(3, 4)])
    first = sim.step()
    assert json.loads(json.dumps(first)) == first
    assert first["reality"]["status"] == "terminated"
    assert first["reality"]["pig_hit"]
    assert first["reality"]["impact"] == [3, 4]
    assert first["dream"]["status"] == "running"
    sim.step()
    final = sim.step()
    assert final["reality"] == first["reality"]
    assert final["dream"]["step"] == 3
    assert final["dream"]["total"] == 7.5
    assert sim.step() == final


def test_synchronized_stops_when_reality_runs_out_of_actions():
    sim, models = make_sim(mode="synchronized")
    point_reality_at(sim, models, (0, 4), config.ACTION_UP)
    final = sim.step()
    assert final["dream"]["action"] == final["reality"]["action"] == config.ACTION_UP
    assert final["dream"]["status"] == "cutoff"
    assert final["reality"]["status"] == "terminated"
    assert not final["reality"]["pig_hit"]
    assert sim.step() == final


def test_synchronized_reality_keeps_going_after_dream_ends():
    sim, models = make_sim(mode="synchronized", stop_at=1)
    point_reality_at(sim, models, (4, 4), config.ACTION_UP)
    assert sim.step()["dream"]["status"] == "terminated"
    point_reality_at(sim, models, (3, 4), config.ACTION_DOWN)
    assert sim.step()["reality"]["step"] == 2
    assert sim.dream.step == 1


def test_dream_survives_100_after_reality_ends():
    sim, models = make_sim()
    point_reality_at(sim, models, (0, 4), config.ACTION_UP)
    for _ in range(100):
        final = sim.step()
    assert final["reality"]["step"] == 1
    assert final["dream"]["step"] == 100
    assert final["dream"]["status"] == "survived"
    assert final["dream"]["total"] == 250
    assert sim.step() == final


def test_termination_takes_priority_on_step_100():
    sim, models = make_sim(stop_at=100)
    point_reality_at(sim, models, (0, 4), config.ACTION_UP)
    sim.env.current_step = sim.reality.step = 99
    sim.dream.step = 99
    sim.dream_latent = torch.tensor(99)
    sim.plan()
    state = sim.step()
    assert state["reality"]["step"] == state["dream"]["step"] == 100
    assert state["reality"]["status"] == state["dream"]["status"] == "terminated"


def test_independent_actions_diverge_after_shared_start():
    sim, models = make_sim()
    point_reality_at(sim, models, (4, 4), config.ACTION_UP)
    first = sim.step()
    assert first["reality"]["action"] == first["dream"]["action"] == config.ACTION_UP
    assert models.calls[-1] == (1, config.ACTION_LEFT)
    second = sim.step()
    assert second["reality"]["action"] == config.ACTION_UP
    assert second["dream"]["action"] == config.ACTION_LEFT


def test_desktop_loop_owns_backend_lifetime(monkeypatch):
    sim, _ = make_sim()
    visited = []

    def create_window(title, url, **kwargs):
        visited.append(url)

    def start(**kwargs):
        with urlopen(visited[0] + "/api/state", timeout=2) as response:
            assert response.status == 200

    monkeypatch.setattr("world_model_grid.graphic.shutil.which", lambda _: None)
    monkeypatch.setitem(
        sys.modules,
        "webview",
        SimpleNamespace(create_window=create_window, start=start),
    )
    with server_for(sim, "127.0.0.1", 0) as server:
        run_desktop(server, f"http://127.0.0.1:{server.server_port}")
        assert len(visited) == 1
        # A stopped serving loop accepts no new request while the caller closes its socket.
        assert not any(
            thread.name == "world-model-grid-http" for thread in enumerate_threads()
        )
