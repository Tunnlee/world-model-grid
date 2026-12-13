import os
import shutil
import subprocess
from pathlib import Path
from threading import Thread


def run_native(server, url):
    engine = (
        os.environ.get("GODOT_BIN") or shutil.which("godot") or shutil.which("godot4")
    )
    if not engine:
        raise FileNotFoundError(
            "Install the Godot 4.7 desktop editor and put godot on PATH, "
            "or set GODOT_BIN to its executable. Use --legacy for the webview."
        )
    project = Path(__file__).resolve().parents[2] / "native"
    if not (project / "project.godot").is_file():
        raise FileNotFoundError(
            "Run graphic.py from a checkout containing the native/ project."
        )
    # A clean clone needs the Godot resource importer for the GLBs and audio.
    subprocess.run(
        [engine, "--headless", "--path", str(project), "--import"], check=True
    )
    worker = Thread(
        target=server.serve_forever, kwargs={"poll_interval": 0.1}, daemon=True
    )
    worker.start()
    try:
        subprocess.run(
            [engine, "--path", str(project), "--", f"--endpoint={url}"], check=True
        )
    finally:
        server.shutdown()
        worker.join()
