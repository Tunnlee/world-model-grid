"""

Notes
-----
Các model trong test dùng lưới và thời điểm kết thúc được chỉ định trước.
"""

import sys
from threading import enumerate as enumerate_threads
from types import SimpleNamespace
from urllib.request import urlopen

import torch

from world_model_grid import config
from world_model_grid.graphic import Simulation, run_desktop, server_for


class ScriptedModels:
    """

    Attributes
    ----------
    calls : list of tuple
        Các cặp bước và action đã truyền vào predict.
    """
    def __init__(self, dream_grid, stop_at=None):
        """

        Parameters
        ----------
        dream_grid : list of list of int
            Lưới cố định trả về từ decode.
        stop_at : int or None, optional
            Bước Dream kết thúc, nếu có.
        """
        self.grid = dream_grid
        self.stop_at = stop_at
        self.calls = []

    def encode(self, state):
        """

        Parameters
        ----------
        state : numpy.ndarray
            Observation từ môi trường thật.

        Returns
        -------
        torch.Tensor
            Scalar giả lập bước 0.
        """
        return torch.tensor(0)

    def decode(self, latent):
        """

        Parameters
        ----------
        latent : torch.Tensor
            Latent giả lập.

        Returns
        -------
        list of list of int
            Lưới cố định được cấp lúc khởi tạo.
        """
        return self.grid

    def action(self, latent):
        """

        Parameters
        ----------
        latent : torch.Tensor
            Scalar biểu diễn bước hiện tại.

        Returns
        -------
        int
            Action theo bước và cấu hình của test.
        """
        step = latent.item()
        if step == 0:
            return self.reality_action
        return config.ACTION_RIGHT if step % 2 == 0 else config.ACTION_LEFT

    def predict(self, latent, action):
        """

        Parameters
        ----------
        latent : torch.Tensor
            Scalar bước hiện tại.
        action : int
            Action ghi lại để test.

        Returns
        -------
        next_latent : torch.Tensor
            Scalar bước kế tiếp.
        reward : float
            Reward cố định cho test.
        terminated : bool
            Cờ kết thúc tại stop_at.
        """
        step = latent.item()
        self.calls.append((step, action))
        return torch.tensor(step + 1), 2.5, step + 1 == self.stop_at


def make_sim(mode="independent", stop_at=None):
    """

    Parameters
    ----------
    mode : str, optional
        Chế độ so sánh.
    stop_at : int or None, optional
        Bước Dream kết thúc, nếu có.

    Returns
    -------
    sim : Simulation
        Simulation dùng dữ liệu mô phỏng.
    models : ScriptedModels
        Bộ dự đoán dùng trong test.
    """
    grid = [[0] * 8 for _ in range(8)]
    grid[0][0] = grid[0][1] = 2
    models = ScriptedModels(grid, stop_at)
    models.reality_action = config.ACTION_UP
    sim = Simulation(models, 42, mode)
    return sim, models


def point_reality_at(sim, models, pos, action, obstacles=()):
    """

    Parameters
    ----------
    sim : Simulation
        Lượt mô phỏng cần chuẩn bị.
    models : ScriptedModels
        Bộ model dùng trong lượt test.
    pos : tuple of int
        Hàng và cột của agent thật.
    action : int
        Action tiếp theo của Reality.
    obstacles : iterable of tuple of int, optional
        Các tọa độ vật cản cần đặt.
    """
    sim.env.agent_position = pos
    sim.env.obstacles = set(obstacles)
    sim.reality_state = sim.env.get_state()
    models.reality_action = action
    sim.plan()


def test_reset_preserves_same_seed_and_decoded_anomalies():
    """

    Returns
    -------
    None
    """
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
    """

    Returns
    -------
    None
    """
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
    """

    Returns
    -------
    None
    """
    sim, models = make_sim(stop_at=3)
    point_reality_at(sim, models, (4, 4), config.ACTION_UP, [(3, 4)])
    first = sim.step()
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
    """

    Returns
    -------
    None
    """
    sim, models = make_sim(mode="synchronized")
    point_reality_at(sim, models, (0, 4), config.ACTION_UP)
    final = sim.step()
    assert final["dream"]["action"] == final["reality"]["action"] == config.ACTION_UP
    assert final["dream"]["status"] == "cutoff"
    assert final["reality"]["status"] == "terminated"
    assert not final["reality"]["pig_hit"]
    assert sim.step() == final


def test_synchronized_reality_keeps_going_after_dream_ends():
    """

    Returns
    -------
    None
    """
    sim, models = make_sim(mode="synchronized", stop_at=1)
    point_reality_at(sim, models, (4, 4), config.ACTION_UP)
    assert sim.step()["dream"]["status"] == "terminated"
    point_reality_at(sim, models, (3, 4), config.ACTION_DOWN)
    assert sim.step()["reality"]["step"] == 2
    assert sim.dream.step == 1


def test_dream_survives_100_after_reality_ends():
    """

    Returns
    -------
    None
    """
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
    """

    Returns
    -------
    None
    """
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
    """

    Returns
    -------
    None
    """
    sim, models = make_sim()
    point_reality_at(sim, models, (4, 4), config.ACTION_UP)
    first = sim.step()
    assert first["reality"]["action"] == first["dream"]["action"] == config.ACTION_UP
    assert models.calls[-1] == (1, config.ACTION_LEFT)
    second = sim.step()
    assert second["reality"]["action"] == config.ACTION_UP
    assert second["dream"]["action"] == config.ACTION_LEFT


def test_desktop_loop_owns_backend_lifetime(monkeypatch):
    """

    Parameters
    ----------
    monkeypatch : pytest.MonkeyPatch
        Fixture thay vòng lặp WebView bằng hàm kiểm tra cổng local.
    """
    sim, _ = make_sim()
    visited = []

    def create_window(title, url, **kwargs):
        """

        Parameters
        ----------
        title : str
            Tiêu đề cửa sổ.
        url : str
            URL local nhận được từ launcher.
        **kwargs : object
            Tùy chọn của cửa sổ.
        """
        visited.append(url)

    def start(**kwargs):
        """

        Parameters
        ----------
        **kwargs : object
            Tùy chọn khởi chạy WebView.
        """
        with urlopen(visited[0] + "/api/state", timeout=2) as response:
            assert response.status == 200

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
