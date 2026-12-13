import json
import os
import shutil
import subprocess
from pathlib import Path
from threading import Thread
from types import SimpleNamespace

import pytest

from world_model_grid.graphic import Simulation, load_models, server_for


@pytest.mark.skipif(
    not os.environ.get("TEST_NATIVE_GODOT"),
    reason="Opt-in renderer integration requires the Godot editor and the three trained checkpoints.",
)
def test_native_episodes_match_python():
    engine = (
        os.environ.get("GODOT_BIN") or shutil.which("godot") or shutil.which("godot4")
    )
    assert engine, "Set GODOT_BIN or install Godot 4.7."
    project = Path(__file__).resolve().parents[1] / "native"
    subprocess.run(
        [engine, "--headless", "--path", str(project), "--import"], check=True
    )
    models = load_models(
        SimpleNamespace(device="cpu", model_v=None, model_m=None, controller=None)
    )
    truth = Simulation(models, 0)
    with server_for(Simulation(models, 0), "127.0.0.1", 0) as server:
        worker = Thread(target=server.serve_forever)
        worker.start()
        try:
            trace = subprocess.run(
                [
                    engine,
                    "--headless",
                    "--path",
                    str(project),
                    "--script",
                    "res://checks/trace.gd",
                    "--",
                    f"--endpoint=http://127.0.0.1:{server.server_port}",
                ],
                capture_output=True,
                text=True,
                timeout=120,
                check=True,
            )
        finally:
            server.shutdown()
            worker.join()
    assert "SCRIPT ERROR" not in trace.stderr, trace.stderr
    states = iter(
        json.loads(line[6:])
        for line in trace.stdout.splitlines()
        if line.startswith("STATE ")
    )
    for seed in (0, 42):
        for mode in ("independent", "synchronized"):
            expected = truth.reset(seed, mode)
            while True:
                # Godot parses and prints doubles when serializing the viewed snapshot.
                actual = next(states)
                for side in ("dream", "reality"):
                    for key in ("reward", "total"):
                        assert actual[side][key] == pytest.approx(
                            expected[side][key], rel=0, abs=1e-12
                        )
                        actual[side][key] = expected[side][key]
                assert actual == expected
                if all(
                    expected[key]["status"] != "running" for key in ("reality", "dream")
                ):
                    break
                expected = truth.step()
    assert next(states, None) is None
