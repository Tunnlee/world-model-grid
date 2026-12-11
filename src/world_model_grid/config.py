"""

Attributes
----------
GRID_SIZE, NUM_CHANNELS : int
    Số ô trên mỗi cạnh và số kênh observation.
STATE_SHAPE : tuple of int
    Shape observation theo thứ tự kênh, hàng, cột.
ACTION_MAP : dict[int, tuple[int, int]]
    Độ lệch hàng và cột theo chỉ số action.
ACTION_LOOKUP : numpy.ndarray
    Bảng float32 để đổi chỉ số action sang one-hot.
REWARD_SAFE_STEP, REWARD_COLLISION : float
    Reward của bước an toàn và bước va chạm.
TRAIN_DATASET_PATH, VAL_DATASET_PATH : str
    Đường dẫn của hai split dữ liệu thô.
ENCODED_TRAIN_DATASET_PATH, ENCODED_VAL_DATASET_PATH : str
    Đường dẫn của hai split dữ liệu latent.
LATENT_DIM : int
    Chiều latent dùng chung giữa Model V, Model M và Controller.
M_ROLLOUT_LENGTH, C_ROLLOUT_LENGTH : int
    Horizon rollout của dynamics và Controller.
NUM_PARAMS : int
    Số weights và bias của mỗi ứng viên Controller.
"""

import os
import numpy as np

# 1. 8x8 Grid
GRID_SIZE = 8
NUM_CHANNELS = 3
STATE_SHAPE = (NUM_CHANNELS, GRID_SIZE, GRID_SIZE)

MIN_OBSTACLES = 5
MAX_OBSTACLES = 10
MAX_STEPS_PER_EPISODE = 100

# 2. Actions
NUM_ACTION = 4
ACTION_UP = 0
ACTION_DOWN = 1
ACTION_LEFT = 2
ACTION_RIGHT = 3

ACTION_MAP = {
    ACTION_UP: (-1, 0),
    ACTION_DOWN: (1, 0),
    ACTION_LEFT: (0, -1),
    ACTION_RIGHT: (0, 1),
}
ACTION_LOOKUP = np.array(
    [[1, 0, 0, 0], [0, 1, 0, 0], [0, 0, 1, 0], [0, 0, 0, 1]], dtype=np.float32
)

# 3. Rewards
REWARD_SAFE_STEP = 1.0
REWARD_COLLISION = -10.0

# 4. File paths
PACKAGE_DIR = os.path.dirname(os.path.abspath(__file__))
PROJECT_ROOT = os.path.abspath(os.path.join(PACKAGE_DIR, "..", ".."))
DATA_DIR = os.path.join(PROJECT_ROOT, "data")
TRAIN_DATASET_PATH = os.path.join(DATA_DIR, "train_dataset.npz")
VAL_DATASET_PATH = os.path.join(DATA_DIR, "val_dataset.npz")
ENCODED_TRAIN_DATASET_PATH = os.path.join(DATA_DIR, "encoded_train_dataset.npz")
ENCODED_VAL_DATASET_PATH = os.path.join(DATA_DIR, "encoded_val_dataset.npz")
WEIGHT_DIR = os.path.join(PROJECT_ROOT, "weights")

MODEL_V_PARAMETERS_PATH = os.path.join(WEIGHT_DIR, "model_v_parameters.pth")
MODEL_V_RECON_PATH = os.path.join(PROJECT_ROOT, "results", "model_v_recon.png")

MODEL_M_SINGLE_PARAMETERS_PATH = os.path.join(
    WEIGHT_DIR, "model_m_single_parameters.pth"
)
MODEL_M_ROLLOUT_PARAMETERS_PATH = os.path.join(
    WEIGHT_DIR, "model_m_rollout_parameters.pth"
)

CONTROLLER_PARAMETERS_PATH = os.path.join(WEIGHT_DIR, "controller_parameters.pth")

WANDB_WEIGHTS_DIR = os.path.join(WEIGHT_DIR, "wandb")

# 5 Collect data
TOTAL_EPISODES_TRAIN = 100000
TOTAL_EPISODES_VAL = 10000

# 6 Model V
FLATTEN_DIM = GRID_SIZE * GRID_SIZE * NUM_CHANNELS
V_HIDDEN_DIM = 64
LATENT_DIM = 16
NUM_SAMPLES = 6
V_TOTAL_EPOCHS = 100
V_BATCH_SIZE = 1024
V_LEARNING_RATE = 0.002


# 7 Model M
M_ROLLOUT_LENGTH = 30
M_HIDDEN_DIM = 128
M_END_DIM = 256
M_TOTAL_EPOCHS = 100
M_LEARNING_RATE = 0.003
M_BATCH_SIZE = 1024

# Long run
MAX_EPOCHS = 1000
PATIENCE = 15


# 8 Controller
POPULATION = 1000
N_GENERATIONS = 150
N_STATE = 64
ELITE_SIZE = int(N_GENERATIONS * 0.1)
C_ROLLOUT_LENGTH = 15
NUM_PARAMS = NUM_ACTION * LATENT_DIM + NUM_ACTION
