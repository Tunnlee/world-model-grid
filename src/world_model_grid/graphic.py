import argparse
import errno
import json
import mimetypes
import os
import shutil
import subprocess
import sys
import tempfile
import webbrowser
from dataclasses import dataclass
from http import HTTPStatus
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Lock, Thread
from urllib.parse import urlsplit

import torch

from . import config
from .dream_train import Controller
from .env import GridEnv8x8
from .model_m import ModelM
from .model_v import ModelV

UI = Path(__file__).with_name("graphic_ui")
MODES = ("independent", "synchronized")


@dataclass(frozen=True)
class Prediction:
    latent: torch.Tensor
    reward: float
    terminated: bool
    probability: float


class Models:
    def __init__(self, vision, dynamics, controller, device):
        self.vision = vision
        self.dynamics = dynamics
        self.controller = controller
        self.device = device
        self.actions = torch.tensor(config.ACTION_LOOKUP, device=device)

    def encode(self, state):
        return self.vision.encoder(torch.from_numpy(state).to(self.device).flatten())

    def decode(self, latent):
        return (
            self.vision.decoder(latent).reshape(config.STATE_SHAPE).argmax(0).tolist()
        )

    def action(self, latent):
        return int(self.controller(latent).argmax())

    def predict(self, latent, action):
        next_latent, reward, logit = self.dynamics(latent, self.actions[action])
        # Enqueue the probability before synchronizing with an accelerator.
        # Preserve the viewer’s strict threshold. Training uses >= 0.
        probability = logit.sigmoid()
        return Prediction(
            next_latent, float(reward.item()), logit.item() > 0,
            float(probability.item()),
        )


@dataclass
class World:
    grid: list[list[int]]
    step: int = 0
    reward: float = 0.0
    total: float = 0.0
    action: int | None = None
    status: str = "running"
    risk: bool = False
    termination_probability: float | None = None
    impact: list[int] | None = None
    pig_hit: bool = False

    def advance(self, grid, action, reward, terminated, truncated=False):
        self.grid = grid
        self.step += 1
        self.reward = reward
        self.total += reward
        self.action = action
        if terminated:
            self.status = "terminated"
        elif truncated or self.step == config.MAX_STEPS_PER_EPISODE:
            self.status = "survived"


def compare_grids(reality, dream):
    """Count each differing decoded cell once, including agent/pig swaps."""
    extra, missing, agent = [], [], []
    for r, (real_row, dream_row) in enumerate(zip(reality, dream, strict=True)):
        for c, (actual, decoded) in enumerate(zip(real_row, dream_row, strict=True)):
            if actual == decoded:
                continue
            if decoded == 1:
                extra.append([r, c])
            elif actual == 1:
                missing.append([r, c])
            else:
                agent.append([r, c])
    return {
        "cells": sum(map(len, reality)),
        "different": len(extra) + len(missing) + len(agent),
        "extra": extra,
        "missing": missing,
        "agent_only": agent,
    }


class Simulation:
    def __init__(self, models, seed, mode="independent"):
        self.models = models
        self.env = GridEnv8x8()
        self.reset(seed, mode)

    @torch.inference_mode()
    def reset(self, seed, mode):
        if mode not in MODES or type(seed) is not int or not 0 <= seed < 2**32:
            raise ValueError("Invalid mode or seed.")
        self.seed, self.mode = seed, mode
        self.reality_state, _ = self.env.reset(seed=seed)
        self.dream_latent = self.models.encode(self.reality_state)
        self.reality = World(self.reality_state.argmax(0).tolist())
        self.dream = World(self.models.decode(self.dream_latent))
        self.discrepancy_history = []
        self.record_discrepancy()
        self.plan(shared_start=True)
        return self.snapshot()

    def record_discrepancy(self):
        self.discrepancy = None
        if self.mode != "synchronized" or self.reality.step != self.dream.step:
            return
        self.discrepancy = compare_grids(self.reality.grid, self.dream.grid)
        self.discrepancy_history.append(self.discrepancy["different"])

    def plan(self, *, shared_start=False):
        self.reality_plan = None
        self.dream_plan = None
        if self.reality.status == "running":
            # On reset only, the initial observation has already been encoded.
            latent = self.dream_latent if shared_start else self.models.encode(self.reality_state)
            self.reality_plan = self.models.action(latent)
            self.reality_prediction = self.models.predict(latent, self.reality_plan)
            self.reality.risk = self.reality_prediction.terminated
        if self.dream.status == "running":
            action = (
                self.reality_plan
                if self.mode == "synchronized"
                else self.models.action(self.dream_latent)
            )
            self.dream_plan = action
            if shared_start and self.mode == "synchronized":
                self.dream_prediction = self.reality_prediction
            else:
                self.dream_prediction = self.models.predict(self.dream_latent, action)
            self.dream.risk = self.dream_prediction.terminated

    @torch.inference_mode()
    def step(self):
        if self.reality_plan is None and self.dream_plan is None:
            return self.snapshot()
        if self.reality_plan is not None:
            self.reality.termination_probability = self.reality_prediction.probability
            action = self.reality_plan
            row, col = self.env.agent_position
            dr, dc = config.ACTION_MAP[action]
            target = (row + dr, col + dc)
            state, reward, terminated, truncated, _ = self.env.step(action)
            self.reality_state = state
            self.reality.advance(
                state.argmax(0).tolist(), action, reward, terminated, truncated
            )
            if terminated:
                self.reality.impact = [int(coordinate) for coordinate in target]
                self.reality.pig_hit = self.env.is_collision(*target)
        if self.dream_plan is not None:
            prediction = self.dream_prediction
            self.dream_latent = prediction.latent
            self.dream.termination_probability = prediction.probability
            grid = self.models.decode(self.dream_latent)
            self.dream.advance(
                grid, self.dream_plan, prediction.reward, prediction.terminated
            )
        if (
            self.mode == "synchronized"
            and self.reality.status != "running"
            and self.dream.status == "running"
        ):
            self.dream.status = "cutoff"
        self.record_discrepancy()
        self.plan()
        return self.snapshot()

    def snapshot(self):
        return {
            "seed": self.seed,
            "mode": self.mode,
            "limit": config.MAX_STEPS_PER_EPISODE,
            "discrepancy": self.discrepancy,
            "discrepancy_history": self.discrepancy_history.copy(),
            "reality": vars(self.reality).copy(),
            "dream": vars(self.dream).copy(),
        }


def load_models(args):
    device = torch.device(args.device)

    def checkpoint(local, default):
        path = local or Path(default)
        if not path.is_file():
            raise FileNotFoundError(
                f"Checkpoint not found: {path}. Save the .pth file locally before launching."
            )
        return torch.load(path, map_location=device, weights_only=True)

    vision = ModelV().to(device)
    dynamics = ModelM().to(device)
    controller = Controller().to(device)
    vision.load_state_dict(
        checkpoint(args.model_v, config.MODEL_V_PARAMETERS_PATH)["model"]
    )
    dynamics.load_state_dict(
        checkpoint(args.model_m, config.MODEL_M_SINGLE_PARAMETERS_PATH)["model"]
    )
    params = checkpoint(args.controller, config.CONTROLLER_PARAMETERS_PATH)
    controller.load_state_dict(
        {"backbone.weight": params["best_w"], "backbone.bias": params["best_b"]}
    )
    return Models(vision.eval(), dynamics.eval(), controller.eval(), device)


def server_for(simulation, host, port, sprites=None, cutout_sprites=None):
    files = {
        "/": UI / "index.html",
        "/fold": UI / "index.html",
        **{
            f"/{path.name}": path
            for path in UI.iterdir()
            if path.is_file()
            and path.suffix in {".js", ".css", ".woff", ".webp", ".svg"}
        },
        **(sprites or {}),
    }
    lock = Lock()

    class Handler(BaseHTTPRequestHandler):
        # Reuse a socket and its handler thread across successive rollout
        # steps. Don't delay small JSON replies waiting for a TCP ACK.
        protocol_version = "HTTP/1.1"
        disable_nagle_algorithm = True
        timeout = 15

        def respond(self, body, content_type, status=HTTPStatus.OK):
            self.send_response(status)
            self.send_header("Content-Type", content_type)
            self.send_header("Content-Length", str(len(body)))
            if self.close_connection:
                self.send_header("Connection", "close")
            self.send_header("X-Content-Type-Options", "nosniff")
            self.send_header("Cache-Control", "no-store")
            self.send_header(
                "Content-Security-Policy",
                "default-src 'self'; style-src 'self' 'unsafe-inline'; "
                "img-src 'self' blob:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'",
            )
            self.end_headers()
            self.wfile.write(body)

        def send_json(self, data, status=HTTPStatus.OK):
            self.respond(
                json.dumps(data, allow_nan=False).encode(), "application/json", status
            )

        def do_GET(self):
            # GET has no body in this API. Never reuse a connection with
            # unread bytes as the next step could start on the wrong boundary.
            if "Transfer-Encoding" in self.headers or "Content-Length" in self.headers:
                self.close_connection = True
            path = urlsplit(self.path).path
            if path == "/api/state":
                with lock:
                    state = simulation.snapshot()
                self.send_json(
                    {
                        **state,
                        "sprites": list(sprites or {}),
                        "cutout_sprites": cutout_sprites or [],
                    }
                )
            elif path in files:
                file = files[path]
                self.respond(
                    file.read_bytes(), mimetypes.guess_type(file)[0] or "text/plain"
                )
            else:
                self.send_error(HTTPStatus.NOT_FOUND)

        def do_POST(self):
            path = urlsplit(self.path).path
            if path not in ("/api/step", "/api/reset"):
                self.send_error(HTTPStatus.NOT_FOUND)
                return
            try:
                lengths = self.headers.get_all("Content-Length", [])
                if (
                    self.headers.get_content_type() != "application/json"
                    or "Transfer-Encoding" in self.headers
                    or len(lengths) != 1
                    or not lengths[0].isdecimal()
                ):
                    raise ValueError("Invalid JSON request.")
                size = int(lengths[0])
                if not 0 < size <= 1024:
                    raise ValueError("Invalid JSON request.")
                body = self.rfile.read(size)
                if len(body) != size:
                    raise ValueError("Incomplete JSON request.")
                payload = json.loads(body)
                with lock:
                    if path == "/api/reset":
                        state = simulation.reset(payload["seed"], payload["mode"])
                    else:
                        state = simulation.step()
                self.send_json(state)
            except (KeyError, TypeError, ValueError) as exc:
                self.close_connection = True
                self.send_json({"error": str(exc)}, HTTPStatus.BAD_REQUEST)

        def log_message(self, format, *args):
            # Closing an idle keep-alive socket is normal during a pause.
            if args and isinstance(args[0], TimeoutError) and self.close_connection is False:
                return
            if args and str(args[0]).startswith(("GET /api/", "POST /api/")):
                return
            super().log_message(format, *args)

    return ThreadingHTTPServer((host, port), Handler)


def app_browser():
    if sys.platform == "win32":
        # Chrome is usually absent from PATH. Check both per-machine and
        # per-user installations without launching a shell or a file association.
        for key in ("ProgramFiles", "ProgramFiles(x86)", "LOCALAPPDATA"):
            root = os.environ.get(key)
            if root:
                chrome = Path(root) / "Google/Chrome/Application/chrome.exe"
                if chrome.is_absolute() and chrome.is_file():
                    return str(chrome)
        # A custom installation may only be registered in App Paths.
        import winreg

        key = r"SOFTWARE\Microsoft\Windows\CurrentVersion\App Paths\chrome.exe"
        for hive in (winreg.HKEY_CURRENT_USER, winreg.HKEY_LOCAL_MACHINE):
            try:
                with winreg.OpenKey(hive, key) as entry:
                    value, _ = winreg.QueryValueEx(entry, "")
            except OSError:
                continue
            if isinstance(value, str):
                chrome = Path(os.path.expandvars(value.strip('"')))
                if chrome.is_absolute() and chrome.is_file():
                    return str(chrome)
    elif sys.platform == "linux":
        for name in ("chromium", "google-chrome", "chromium-browser"):
            browser = shutil.which(name)
            if browser:
                return browser
    return None


def open_window(url):
    browser = app_browser()
    if browser:
        # A unique profile prevents handoff to an existing browser process.
        # Wait for this app window so run_desktop keeps the local server alive.
        with tempfile.TemporaryDirectory(
            prefix="midnight-fold-", ignore_cleanup_errors=sys.platform == "win32"
        ) as profile:
            if sys.platform == "win32":
                print("The Midnight Fold · Chrome App Mode", flush=True)
            try:
                result = subprocess.run(
                    [
                        browser,
                        f"--app={url}",
                        f"--user-data-dir={profile}",
                        "--window-size=1260,900",
                        "--disable-background-networking",
                        "--disable-component-update",
                        "--disable-sync",
                        *(["--disable-background-mode"] if sys.platform == "win32" else []),
                        "--no-first-run",
                        "--no-default-browser-check",
                    ],
                    check=False,
                )
            except OSError as exc:
                print(f"Could not start {browser}: {exc}", file=sys.stderr)
            else:
                if result.returncode == 0:
                    return

    if sys.platform == "win32":
        print("The Midnight Fold · WebView2", flush=True)
    import webview

    gui = {"linux": "qt", "win32": "edgechromium"}.get(sys.platform)
    webview.create_window(
        "The Midnight Fold · World Model Grid",
        url,
        width=1260,
        height=900,
        min_size=(360, 540),
        background_color="#0b101b",
        text_select=True,
    )
    webview.start(gui=gui, private_mode=True)


def open_default_browser(url):
    try:
        if sys.platform == "win32":
            # Let Windows resolve the user's HTTP association, including an
            # existing browser session. Never fall through to an embedded view.
            os.startfile(url)
            return
        if webbrowser.open_new_tab(url):
            return
    except (OSError, webbrowser.Error) as exc:
        print(f"Could not open the default browser: {exc}", file=sys.stderr)
    print(f"Open this URL in your browser: {url}", file=sys.stderr, flush=True)


def run_desktop(server, url):
    worker = Thread(
        target=server.serve_forever,
        kwargs={"poll_interval": 0.1},
        name="world-model-grid-http",
        daemon=True,
    )
    worker.start()
    try:
        open_window(url)
    finally:
        server.shutdown()
        worker.join()


def main():
    parser = argparse.ArgumentParser(
        description="Run the Reality / Dream viewer using existing world-model checkpoints."
    )
    for name in ("model-v", "model-m", "controller"):
        parser.add_argument(f"--{name}", type=Path, help="Local .pth checkpoint.")
    parser.add_argument("--seed", type=int, default=42)
    parser.add_argument(
        "--device", default="cuda" if torch.cuda.is_available() else "cpu"
    )
    parser.add_argument("--host", default="127.0.0.1")
    launch = parser.add_mutually_exclusive_group()
    launch.add_argument(
        "--serve",
        action="store_true",
        help="Print the server URL without opening the default browser.",
    )
    launch.add_argument(
        "--desktop",
        action="store_true",
        help="Open the dedicated app window instead of the default browser.",
    )
    parser.add_argument(
        "--port",
        type=int,
        help="HTTP port (default: 8765, or a free port if occupied).",
    )
    parser.add_argument("--bird-image", type=Path)
    parser.add_argument("--obstacle-image", type=Path)
    parser.add_argument(
        "--cutout-sprites",
        action="store_true",
        help="Trim the white bird / orange pig backgrounds.",
    )
    args = parser.parse_args()

    if not args.serve and args.host != "127.0.0.1":
        parser.error("Use --serve to bind to a host other than 127.0.0.1.")
    sprites = {}
    auto_cutouts = []
    extensions = (".png", ".jpg", ".jpeg", ".webp")
    sprite_directory = Path(config.PROJECT_ROOT) / "assets" / "sprites"
    slots = (
        ("bird", args.bird_image, ("bird", "red")),
        ("obstacle", args.obstacle_image, ("pig", "pig3")),
        ("obstacle-crown", None, ("pig-crown", "pig1")),
        ("obstacle-helmet", None, ("pig-helmet", "pig2")),
    )
    for name, explicit_path, filenames in slots:
        route = f"/{name}-sprite"
        path = explicit_path
        if path is None:
            path = next(
                (
                    candidate
                    for filename in filenames
                    for suffix in extensions
                    if (candidate := sprite_directory / f"{filename}{suffix}").is_file()
                ),
                None,
            )
            if path is not None:
                auto_cutouts.append(route)
        if path is None:
            continue
        if not path.is_file() or path.suffix.lower() not in extensions:
            parser.error(f"--{name}-image requires a local PNG, JPEG, or WebP file.")
        sprites[route] = path

    try:
        # Batch-one CPU inference uses tiny matrix-vector products. Avoid
        # starting a parallel BLAS team for each HTTP handler in the viewer.
        if torch.device(args.device).type == "cpu":
            torch.set_num_threads(1)
        simulation = Simulation(load_models(args), args.seed)
    except (FileNotFoundError, KeyError, RuntimeError, ValueError) as exc:
        parser.error(str(exc))
    cutouts = list(sprites) if args.cutout_sprites else auto_cutouts
    try:
        server = server_for(
            simulation,
            args.host,
            8765 if args.port is None else args.port,
            sprites,
            cutouts,
        )
    except OSError as exc:
        if args.port is not None or exc.errno != errno.EADDRINUSE:
            parser.error(str(exc))
        server = server_for(simulation, args.host, 0, sprites, cutouts)
    with server:
        url = f"http://{args.host}:{server.server_port}"
        try:
            if args.desktop:
                run_desktop(server, url)
            else:
                print(f"World Model Grid · {url} · Ctrl+C to stop", flush=True)
                if not args.serve:
                    # The socket is already listening. Some browser launchers
                    # block until the tab closes, so serve on the main thread.
                    Thread(target=open_default_browser, args=(url,), daemon=True).start()
                server.serve_forever()
        except FileNotFoundError as exc:
            parser.error(str(exc))
        except KeyboardInterrupt:
            pass


if __name__ == "__main__":
    main()
