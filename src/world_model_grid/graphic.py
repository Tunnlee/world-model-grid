"""Run the Reality / Dream viewer using existing world-model checkpoints."""

import argparse
import errno
import json
import mimetypes
import sys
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


class Models:
    """

    Attributes
    ----------
    vision : ModelV
        Encoder và decoder dùng cho hai thế giới.
    dynamics : ModelM
        Model dự đoán transition của Dream.
    controller : Controller
        Policy dùng chung.
    actions : torch.Tensor
        Bảng action one-hot trên thiết bị inference.
    """
    def __init__(self, vision, dynamics, controller, device):
        """

        Parameters
        ----------
        vision : ModelV
            Autoencoder đã nạp checkpoint.
        dynamics : ModelM
            Dynamics model đã nạp checkpoint.
        controller : Controller
            Policy đã nạp weights và bias.
        device : torch.device
            Thiết bị dùng cho tensor và phép tính.
        """
        self.vision = vision
        self.dynamics = dynamics
        self.controller = controller
        self.device = device
        self.actions = torch.tensor(config.ACTION_LOOKUP, device=device)

    def encode(self, state):
        """

        Parameters
        ----------
        state : numpy.ndarray
            Observation float32 shape (channels, height, width).

        Returns
        -------
        torch.Tensor
            Latent một chiều.
        """
        return self.vision.encoder(torch.from_numpy(state).to(self.device).flatten())

    def decode(self, latent):
        """

        Parameters
        ----------
        latent : torch.Tensor
            Latent một chiều để decode.

        Returns
        -------
        list of list of int
            Chỉ số lớp trên từng ô lưới.
        """
        return (
            self.vision.decoder(latent).reshape(config.STATE_SHAPE).argmax(0).tolist()
        )

    def action(self, latent):
        """

        Parameters
        ----------
        latent : torch.Tensor
            Latent một chiều đưa vào Controller.

        Returns
        -------
        int
            Chỉ số action có logit cao nhất.
        """
        return int(self.controller(latent).argmax())

    def predict(self, latent, action):
        """

        Parameters
        ----------
        latent : torch.Tensor
            Latent hiện tại.
        action : int
            Chỉ số action trong bảng one-hot.

        Returns
        -------
        next_latent : torch.Tensor
            Latent cho bước kế tiếp.
        reward : float
            Reward dự đoán.
        terminated : bool
            True khi termination logit lớn hơn 0.
        """
        next_latent, reward, logit = self.dynamics(latent, self.actions[action])
        # DreamTrainer uses a strict comparison at zero.
        return next_latent, float(reward.item()), bool(logit.item() > 0)


@dataclass
class World:
    """

    Attributes
    ----------
    grid : list of list of int
        Lưới chỉ số lớp.
    step : int
        Số bước đã thực hiện.
    reward, total : float
        Reward của bước gần nhất và tổng reward.
    action : int or None
        Action gần nhất hoặc None khi chưa đi bước nào.
    status : str
        Running, terminated, survived hoặc cutoff ở dạng chữ thường.
    risk : bool
        Cờ termination dự đoán cho bước sắp tới.
    impact : list of int or None
        Hàng và cột tại điểm va chạm thật, nếu có.
    pig_hit : bool
        Điểm va chạm có vật cản.
    """
    grid: list[list[int]]
    step: int = 0
    reward: float = 0.0
    total: float = 0.0
    action: int | None = None
    status: str = "running"
    risk: bool = False
    impact: list[int] | None = None
    pig_hit: bool = False

    def advance(self, grid, action, reward, terminated, truncated=False):
        """

        Parameters
        ----------
        grid : list of list of int
            Lưới sau bước vừa thực hiện.
        action : int
            Chỉ số action đã dùng.
        reward : float
            Reward của bước này.
        terminated : bool
            Cờ kết thúc do va chạm hoặc dự đoán kết thúc.
        truncated : bool, optional
            Cờ kết thúc do giới hạn bước của môi trường thật.
        """
        self.grid = grid
        self.step += 1
        self.reward = reward
        self.total += reward
        self.action = action
        if terminated:
            self.status = "terminated"
        elif truncated or self.step == config.MAX_STEPS_PER_EPISODE:
            self.status = "survived"


class Simulation:
    """

    Attributes
    ----------
    reality, dream : World
        Trạng thái hiển thị của hai thế giới.
    seed : int
        Seed của map hiện tại.
    mode : str
        Chế độ chọn action cho hai thế giới.
    """
    def __init__(self, models, seed, mode="independent"):
        """

        Parameters
        ----------
        models : Models
            Bộ model đã nạp checkpoint.
        seed : int
            Seed không âm nhỏ hơn 2**32.
        mode : {"independent", "synchronized"}
            Chế độ so sánh giữa hai thế giới.
        """
        self.models = models
        self.env = GridEnv8x8()
        self.reset(seed, mode)

    @torch.inference_mode()
    def reset(self, seed, mode):
        """

        Parameters
        ----------
        seed : int
            Seed không âm nhỏ hơn 2**32.
        mode : {"independent", "synchronized"}
            Chế độ so sánh giữa hai thế giới.

        Returns
        -------
        dict[str, object]
            Snapshot chứa seed, mode, giới hạn bước và trạng thái từng thế giới.

        Raises
        ------
        ValueError
            Seed hoặc mode không hợp lệ.
        """
        if mode not in MODES or type(seed) is not int or not 0 <= seed < 2**32:
            raise ValueError("Mode hoặc seed không hợp lệ.")
        self.seed, self.mode = seed, mode
        self.reality_state, _ = self.env.reset(seed=seed)
        self.dream_latent = self.models.encode(self.reality_state)
        self.reality = World(self.reality_state.argmax(0).tolist())
        self.dream = World(self.models.decode(self.dream_latent))
        self.plan()
        return self.snapshot()

    def plan(self):
        """

        Returns
        -------
        None
        """
        self.reality_plan = None
        self.dream_plan = None
        if self.reality.status == "running":
            latent = self.models.encode(self.reality_state)
            self.reality_plan = self.models.action(latent)
            self.reality.risk = self.models.predict(latent, self.reality_plan)[2]
        if self.dream.status == "running":
            action = (
                self.reality_plan
                if self.mode == "synchronized"
                else self.models.action(self.dream_latent)
            )
            self.dream_plan = (action, *self.models.predict(self.dream_latent, action))
            self.dream.risk = self.dream_plan[-1]

    @torch.inference_mode()
    def step(self):
        """

        Returns
        -------
        dict[str, object]
            Snapshot chứa seed, mode, giới hạn bước và trạng thái từng thế giới.
        """
        if self.reality_plan is not None:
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
                self.reality.impact = list(target)
                self.reality.pig_hit = self.env.is_collision(*target)
        if self.dream_plan is not None:
            action, self.dream_latent, reward, terminated = self.dream_plan
            grid = self.models.decode(self.dream_latent)
            self.dream.advance(grid, action, reward, terminated)
        if (
            self.mode == "synchronized"
            and self.reality.status != "running"
            and self.dream.status == "running"
        ):
            self.dream.status = "cutoff"
        self.plan()
        return self.snapshot()

    def snapshot(self):
        """

        Returns
        -------
        dict[str, object]
            Snapshot chứa seed, mode, giới hạn bước và trạng thái từng thế giới.
        """
        return {
            "seed": self.seed,
            "mode": self.mode,
            "limit": config.MAX_STEPS_PER_EPISODE,
            "reality": vars(self.reality).copy(),
            "dream": vars(self.dream).copy(),
        }


def load_models(args):
    """

    Parameters
    ----------
    args : argparse.Namespace
        Thiết bị và các đường dẫn checkpoint từ CLI.

    Returns
    -------
    Models
        Bộ Model V, Model M và Controller ở chế độ eval.
    """
    device = torch.device(args.device)

    def checkpoint(local, default):
        """

        Parameters
        ----------
        local : pathlib.Path or None
            Đường dẫn người dùng cung cấp.
        default : str
            Đường dẫn mặc định trong config.

        Returns
        -------
        dict
            Nội dung checkpoint đọc theo weights_only.

        Raises
        ------
        FileNotFoundError
            Đường dẫn checkpoint không có file.
        """
        path = local or Path(default)
        if not path.is_file():
            raise FileNotFoundError(
                f"Thiếu checkpoint {path}. Đặt file .pth trên máy trước khi chạy."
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
    """

    Parameters
    ----------
    simulation : Simulation
        Trạng thái và bộ model phục vụ API.
    host : str
        Địa chỉ bind.
    port : int
        Cổng HTTP. 0 để hệ điều hành chọn.
    sprites : dict[str, pathlib.Path] or None, optional
        Ánh xạ route sang file ảnh local.
    cutout_sprites : list of str or None, optional
        Các route ảnh được xử lý cắt nền.

    Returns
    -------
    http.server.ThreadingHTTPServer
        Server đã bind cổng và sẵn sàng phục vụ.
    """
    files = {
        "/": UI / "index.html",
        **{
            f"/{name}": UI / name
            for name in (
                "style.css",
                "app.js",
                "art.js",
                "audio.js",
                "sprites.js",
                "sans.woff",
                "sans-bold.woff",
                "serif.woff",
                "serif-italic.woff",
                "mark.png",
            )
        },
        **(sprites or {}),
    }
    lock = Lock()

    class Handler(BaseHTTPRequestHandler):
        """

        Attributes
        ----------
        path : str
            Đường dẫn request do BaseHTTPRequestHandler cung cấp.
        """
        def respond(self, body, content_type, status=HTTPStatus.OK):
            """

            Parameters
            ----------
            body : bytes
                Nội dung phản hồi.
            content_type : str
                MIME type của nội dung.
            status : http.HTTPStatus, optional
                Mã trạng thái HTTP.
            """
            self.send_response(status)
            self.send_header("Content-Type", content_type)
            self.send_header("Content-Length", str(len(body)))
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
            """

            Parameters
            ----------
            data : object
                Dữ liệu có thể serialize thành JSON.
            status : http.HTTPStatus, optional
                Mã trạng thái HTTP.
            """
            self.respond(
                json.dumps(data, allow_nan=False).encode(), "application/json", status
            )

        def do_GET(self):
            """

            Returns
            -------
            None
            """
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
            """

            Returns
            -------
            None
            """
            path = urlsplit(self.path).path
            if path not in ("/api/step", "/api/reset"):
                self.send_error(HTTPStatus.NOT_FOUND)
                return
            try:
                size = int(self.headers.get("Content-Length", 0))
                if (
                    self.headers.get_content_type() != "application/json"
                    or not 0 < size <= 1024
                ):
                    raise ValueError("Yêu cầu JSON không hợp lệ.")
                payload = json.loads(self.rfile.read(size))
                with lock:
                    if path == "/api/reset":
                        state = simulation.reset(payload["seed"], payload["mode"])
                    else:
                        state = simulation.step()
                self.send_json(state)
            except (KeyError, TypeError, ValueError) as exc:
                self.send_json({"error": str(exc)}, HTTPStatus.BAD_REQUEST)

        def log_message(self, format, *args):
            """

            Parameters
            ----------
            format : str
                Mẫu chuỗi log của HTTP handler.
            *args : object
                Giá trị chèn vào mẫu chuỗi.
            """
            if args and str(args[0]).startswith(("GET /api/", "POST /api/")):
                return
            super().log_message(format, *args)

    return ThreadingHTTPServer((host, port), Handler)


def run_desktop(server, url):
    """

    Parameters
    ----------
    server : http.server.ThreadingHTTPServer
        Server đã bind cho phiên desktop.
    url : str
        Địa chỉ local của giao diện.
    """
    import webview

    gui = {"linux": "qt", "win32": "edgechromium"}.get(sys.platform)
    webview.create_window(
        "Khai Thiên Lập Địa · Reality & Dream",
        url,
        width=1260,
        height=1030,
        min_size=(420, 560),
        background_color="#070914",
        text_select=True,
    )
    worker = Thread(
        target=server.serve_forever,
        kwargs={"poll_interval": 0.1},
        name="world-model-grid-http",
        daemon=True,
    )
    worker.start()
    try:
        webview.start(gui=gui, private_mode=True)
    finally:
        server.shutdown()
        worker.join()


def main():
    """

    Returns
    -------
    None
    """
    parser = argparse.ArgumentParser(description=__doc__)
    for name in ("model-v", "model-m", "controller"):
        parser.add_argument(f"--{name}", type=Path, help="Local .pth checkpoint.")
    parser.add_argument("--seed", type=int, default=42)
    parser.add_argument(
        "--device", default="cuda" if torch.cuda.is_available() else "cpu"
    )
    parser.add_argument("--host", default="127.0.0.1")
    parser.add_argument(
        "--serve",
        action="store_true",
        help="Serve the interface without opening a desktop window.",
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
            parser.error(f"--{name}-image cần file PNG, JPG hoặc WebP.")
        sprites[route] = path

    try:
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
            if args.serve:
                print(f"World Model Grid · {url}", flush=True)
                server.serve_forever()
            else:
                run_desktop(server, url)
        except KeyboardInterrupt:
            pass


if __name__ == "__main__":
    main()
