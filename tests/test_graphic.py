import json
import sys
from threading import enumerate as enumerate_threads
from types import SimpleNamespace
from urllib.request import urlopen

import pytest
import numpy as np
import torch

from world_model_grid import config
from world_model_grid.graphic import (
    Models, Prediction, Simulation, compare_grids, run_desktop, server_for,
)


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
        stop = step + 1 == self.stop_at
        return Prediction(torch.tensor(step + 1), 2.5, stop, 0.8 if stop else 0.2)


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


def test_windows_uses_http_association(monkeypatch):
    from world_model_grid import graphic

    opened = []
    monkeypatch.setattr(graphic.sys, "platform", "win32")
    monkeypatch.setattr(graphic.os, "startfile", opened.append, raising=False)
    monkeypatch.setattr(graphic.webbrowser, "open_new_tab", lambda url: pytest.fail(url))
    url = "http://127.0.0.1:52012"
    graphic.open_default_browser(url)
    assert opened == [url]


@pytest.mark.parametrize("blocked", [False, True])
def test_failed_browser_launch_prints_manual_url(monkeypatch, capsys, blocked):
    from world_model_grid import graphic

    def launch(url):
        if blocked:
            raise OSError("blocked")
        return False

    monkeypatch.setattr(graphic.sys, "platform", "linux")
    monkeypatch.setattr(graphic.webbrowser, "open_new_tab", launch)
    graphic.open_default_browser("http://127.0.0.1:8765")
    assert "http://127.0.0.1:8765" in capsys.readouterr().err


@pytest.mark.parametrize("option", ["", "--serve", "--desktop"])
def test_main_launch_modes_use_bound_port(monkeypatch, option):
    from threading import Event

    from world_model_grid import graphic

    sim, models = make_sim()
    calls = []
    opened = Event()

    def open_tab(url):
        calls.append(("browser", url))
        opened.set()

    def serve():
        if not option:
            assert opened.wait(2)
        calls.append(("serve", None))

    with server_for(sim, "127.0.0.1", 0) as server:
        url = f"http://127.0.0.1:{server.server_port}"
        argv = ["graphic.py", "--port", "0"]
        if option:
            argv.append(option)
        monkeypatch.setattr(sys, "argv", argv)
        monkeypatch.setattr(graphic, "load_models", lambda args: models)
        monkeypatch.setattr(graphic, "server_for", lambda *args: server)
        monkeypatch.setattr(server, "serve_forever", serve)
        monkeypatch.setattr(graphic, "open_default_browser", open_tab)
        monkeypatch.setattr(graphic, "run_desktop", lambda srv, u: calls.append(("desktop", u)))
        graphic.main()
        assert calls == {
            "": [("browser", url), ("serve", None)],
            "--serve": [("serve", None)],
            "--desktop": [("desktop", url)],
        }[option]


def test_desktop_loop_owns_backend_lifetime(monkeypatch):
    sim, _ = make_sim()
    visited = []

    def create_window(title, url, **kwargs):
        visited.append(url)

    def start(**kwargs):
        with urlopen(visited[0] + "/api/state", timeout=2) as response:
            assert response.status == 200

    monkeypatch.setattr("world_model_grid.graphic.app_browser", lambda: None)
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


def test_chromium_desktop_uses_disposable_app_profile(monkeypatch):
    from pathlib import Path

    from world_model_grid import graphic

    profiles = []
    url = "http://127.0.0.1:8765"

    def launch(command, check):
        assert f"--app={url}" in command
        profile = next(
            arg.partition("=")[2]
            for arg in command
            if arg.startswith("--user-data-dir=")
        )
        assert Path(profile).is_dir()
        profiles.append(Path(profile))
        return SimpleNamespace(returncode=0)

    monkeypatch.setattr(graphic.sys, "platform", "linux")
    monkeypatch.setattr(graphic.shutil, "which", lambda name: "/bin/chromium")
    monkeypatch.setattr(graphic.subprocess, "run", launch)
    graphic.open_window(url)
    assert len(profiles) == 1
    assert not profiles[0].exists()


@pytest.mark.parametrize("location", ["ProgramFiles", "ProgramFiles(x86)", "LOCALAPPDATA"])
def test_windows_opens_chrome_with_private_app_profile(monkeypatch, tmp_path, location):
    from pathlib import Path

    from world_model_grid import graphic

    root = tmp_path / "Chrome location"
    browser = root / "Google/Chrome/Application/chrome.exe"
    browser.parent.mkdir(parents=True)
    browser.touch()
    for key in ("ProgramFiles", "ProgramFiles(x86)", "LOCALAPPDATA"):
        monkeypatch.delenv(key, raising=False)
    monkeypatch.setenv(location, str(root))
    monkeypatch.setattr(graphic.sys, "platform", "win32")
    url = "http://127.0.0.1:49231"
    profiles = []

    def launch(command, check):
        assert command[:2] == [str(browser), f"--app={url}"]
        assert "--disable-background-mode" in command
        path = Path(next(arg.split("=", 1)[1] for arg in command if arg.startswith("--user-data-dir=")))
        assert path.is_dir()
        profiles.append(path)
        return SimpleNamespace(returncode=0)

    monkeypatch.setattr(graphic.subprocess, "run", launch)
    graphic.open_window(url)
    assert len(profiles) == 1 and not profiles[0].exists()


def test_windows_finds_registered_chrome(monkeypatch, tmp_path):
    from contextlib import nullcontext

    from world_model_grid import graphic

    exe = tmp_path / "chrome.exe"
    exe.touch()
    for key in ("ProgramFiles", "ProgramFiles(x86)", "LOCALAPPDATA"):
        monkeypatch.delenv(key, raising=False)
    monkeypatch.setattr(graphic.sys, "platform", "win32")

    def open_key(hive, path):
        assert path.endswith(r"App Paths\chrome.exe")
        if hive == 1:
            raise FileNotFoundError
        return nullcontext(hive)

    registry = SimpleNamespace(
        HKEY_CURRENT_USER=1, HKEY_LOCAL_MACHINE=2, OpenKey=open_key,
        QueryValueEx=lambda entry, key: (f'"{exe}"', 1),
    )
    monkeypatch.setitem(sys.modules, "winreg", registry)
    assert graphic.app_browser() == str(exe)


@pytest.mark.parametrize("failure", ["missing", "blocked", "nonzero"])
def test_windows_falls_back_to_webview2(monkeypatch, failure):
    from world_model_grid import graphic

    url = "http://127.0.0.1:49152"
    calls = []

    def launch(command, check):
        assert failure != "missing"
        if failure == "blocked":
            raise PermissionError
        return SimpleNamespace(returncode=1)

    monkeypatch.setattr(graphic.sys, "platform", "win32")
    monkeypatch.setattr(graphic, "app_browser", lambda: None if failure == "missing" else "chrome.exe")
    monkeypatch.setattr(graphic.subprocess, "run", launch)
    monkeypatch.setitem(sys.modules, "webview", SimpleNamespace(
        create_window=lambda title, addr, **kw: calls.append(addr),
        start=lambda **kw: calls.append(kw),
    ))
    graphic.open_window(url)
    assert calls == [url, {"gui": "edgechromium", "private_mode": True}]


def test_local_assets_are_served_without_exposing_other_files():
    from threading import Thread
    from urllib.error import HTTPError

    import pytest

    from world_model_grid.graphic import UI

    sim, _ = make_sim()
    with server_for(sim, "127.0.0.1", 0) as server:
        origin = f"http://127.0.0.1:{server.server_port}"
        thread = Thread(target=server.serve_forever)
        thread.start()
        try:
            for file in UI.iterdir():
                if file.suffix in {".js", ".woff", ".css", ".svg", ".webp", ".html"}:
                    route = "/" if file.name == "index.html" else "/" + file.name
                    with urlopen(origin + route, timeout=2) as response:
                        assert response.read() == file.read_bytes()
                        assert (
                            "default-src 'self'"
                            in response.headers["Content-Security-Policy"]
                        )
            with urlopen(origin + "/fold", timeout=2) as response:
                assert response.read() == (UI / "index.html").read_bytes()
            with pytest.raises(HTTPError) as error:
                urlopen(origin + "/../graphic.py", timeout=2)
            assert error.value.code == 404
        finally:
            server.shutdown()
            thread.join()


def test_rollout_reuses_one_connection_and_closes_on_rejected_input():
    from http.client import HTTPConnection
    from threading import Thread

    sim, _ = make_sim()
    with server_for(sim, "127.0.0.1", 0) as server:
        thread = Thread(target=server.serve_forever)
        thread.start()
        client = HTTPConnection("127.0.0.1", server.server_port, timeout=2)
        try:
            client.connect()
            connection = client.sock
            for step in (1, 2):
                client.request("POST", "/api/step", "{}", {"Content-Type": "application/json"})
                response = client.getresponse()
                assert response.status == 200
                assert json.loads(response.read())["reality"]["step"] == step
                assert client.sock is connection
            client.request("POST", "/api/step", "{}", {"Content-Type": "text/plain"})
            rejected = client.getresponse()
            assert rejected.status == 400
            assert rejected.will_close
            rejected.read()
            assert client.sock is None
            client.request("GET", "/api/state")
            assert json.loads(client.getresponse().read())["reality"]["step"] == 2
        finally:
            client.close()
            server.shutdown()
            thread.join()


def test_discrepancy_partitions_cells_without_double_counting_swaps():
    assert compare_grids([[1, 2, 0], [0, 1, 0]], [[2, 1, 2], [1, 1, 0]]) == {
        "cells": 6,
        "different": 4,
        "extra": [[0, 1], [1, 0]],
        "missing": [[0, 0]],
        "agent_only": [[0, 2]],
    }


def test_no_comparison_for_independent_actions():
    sim, _ = make_sim()
    for state in (sim.snapshot(), sim.step(), sim.step()):
        assert state["discrepancy"] is None
        assert state["discrepancy_history"] == []


def test_comparison_tracks_aligned_states_only():
    sim, models = make_sim("synchronized", stop_at=1)
    initial = sim.snapshot()
    point_reality_at(sim, models, (4, 4), config.ACTION_UP, [(0, 0)])
    first = sim.step()
    assert first["discrepancy"]["different"] == 3
    assert first["discrepancy_history"] == [initial["discrepancy"]["different"], 3]
    assert len(initial["discrepancy_history"]) == 1
    second = sim.step()
    assert second["discrepancy"] is None
    assert second["discrepancy_history"] == first["discrepancy_history"]
    assert sim.reset(42, "synchronized") == initial


def test_probability_belongs_to_executed_action_including_final_step():
    sim, models = make_sim("synchronized", stop_at=2)
    point_reality_at(sim, models, (4, 4), config.ACTION_UP, [(0, 0)])
    assert sim.snapshot()["dream"]["termination_probability"] is None
    first = sim.step()
    assert first["dream"]["risk"]
    assert first["dream"]["termination_probability"] == 0.2
    second = sim.step()
    assert second["dream"]["termination_probability"] == 0.8
    assert second["reality"]["termination_probability"] == 0.2
    assert sim.step()["dream"] == second["dream"]


@pytest.mark.parametrize("logit", [-2.0, 0.0, 1e-10, 2.0])
def test_probability_from_logit_preserves_strict_stop_threshold(logit):
    def dynamics(latent, action):
        return latent, torch.tensor(0.0), torch.tensor(logit)

    prediction = Models(None, dynamics, None, "cpu").predict(torch.tensor(0), 0)
    assert prediction.probability == pytest.approx(1 / (1 + np.exp(-logit)))
    assert prediction.terminated is (logit > 0)


def test_only_synchronized_reset_reuses_the_initial_prediction():
    sim, models = make_sim(mode="synchronized")
    assert len(models.calls) == 1
    assert sim.dream_prediction is sim.reality_prediction
    sim.step()
    assert len(models.calls) == 3
    assert sim.dream_prediction is not sim.reality_prediction
    sim.reset(42, "independent")
    assert len(models.calls) == 5
    assert sim.dream_prediction is not sim.reality_prediction
