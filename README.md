# World Model Grid

Môi trường grid 8×8 để học và thử nghiệm world model cho bài toán học tăng cường. Mục tiêu cuối cùng là giúp agent sống sót lâu nhất có thể.

Dự án lấy cảm hứng từ *World Models* của David Ha và Jürgen Schmidhuber (2018). [Bài báo](https://arxiv.org/abs/1803.10122) · [Bản trình bày tương tác](https://worldmodels.github.io/)

## Trạng thái dự án

- **Môi trường** `GridEnv8x8` có 5–10 vật cản tĩnh và một agent với bốn hành động. Observation là mảng `float32` shape `(3, 8, 8)`, với ba kênh one-hot cho ô trống, vật cản và agent. Bước an toàn thưởng `+1`. Va chạm hoặc ra ngoài biên thưởng `-10` và bật `terminated`. Episode sống đến giới hạn 100 bước sẽ bật `truncated`.
- **Model V** là autoencoder xác định, nén 192 giá trị của observation xuống latent 16 chiều. Decoder dự đoán ba lớp cho mỗi ô bằng cross-entropy có trọng số lớp.
- **Model M** nhận latent hiện tại và action one-hot để dự đoán latent kế tiếp, reward và termination logit. Pipeline hỗ trợ huấn luyện một bước rồi fine-tune rollout nhiều bước.
- **Policy** sẽ được huấn luyện trong môi trường tưởng tượng, sau đó đánh giá theo khả năng sống sót.

## Cài đặt và chạy test

Cần Python 3.14 trở lên và [uv](https://docs.astral.sh/uv/). Chạy các lệnh từ thư mục gốc repo.

```bash
uv sync --locked
uv run pytest
```

Các lệnh train dùng Weights & Biases để log. Đặt `WANDB_MODE=offline` khi muốn lưu log trên máy.

## Thu thập dữ liệu

Collector tạo 100.000 episode train hoặc 10.000 episode validation. Mỗi split gồm 70% episode dùng policy ngẫu nhiên và 30% dùng random walk ưu tiên hành động an toàn ở bước kế tiếp. Trên `rewrite-model-v`, dùng CLI để tạo từng split.

```bash
mkdir -p data
uv run python -m world_model_grid.collect_data collect train
uv run python -m world_model_grid.collect_data collect val
```

Trên `main`, gọi trực tiếp `collect()`.

```bash
mkdir -p data
uv run python -c 'from world_model_grid.collect_data import collect; collect("train")'
uv run python -c 'from world_model_grid.collect_data import collect; collect("val")'
```

Dữ liệu thô nằm trong `data/train_dataset.npz` và `data/val_dataset.npz`. Mỗi episode lưu `states`, `actions`, `rewards`, `next_states` và `terminated`. Collector dùng `truncated` để dừng episode. Các episode có độ dài khác nhau và dùng mảng NumPy `dtype=object`. Khi tự đọc các file do project tạo, dùng `np.load(path, allow_pickle=True)`. Collector giữ toàn bộ split trong RAM trước khi ghi file.

## Model V

### Baseline trên `main`

Kiến trúc MLP dùng một lớp ẩn 64 chiều ở mỗi phía của latent. Cấu hình baseline là Adam, LR `0.0015`, batch size `256` và `50` epoch. Cross-entropy dùng trọng số nghịch đảo tần suất lớp được tính theo batch.

```bash
uv run python -m world_model_grid.model_v train
uv run python -m world_model_grid.model_v metrics
uv run python -m world_model_grid.model_v recon
```

- `train` dùng hai split dữ liệu thô, log lên Weights & Biases và lưu checkpoint có validation loss thấp nhất vào `weights/model_v_parameters.pth`.
- `metrics` nạp checkpoint và báo agent accuracy, exact-map accuracy, obstacle precision, recall và F1 trên validation.
- `recon` nạp checkpoint và lưu ảnh so sánh reconstruction ở `results/model_v_recon.png`.

### Bản đang thử trên `rewrite-model-v`

Bản viết lại thêm một lớp `Linear(64, 64)` vào encoder và một lớp vào decoder, dùng SiLU và tính class weight một lần từ tập train. Cấu hình hiện tại lấy riêng trọng số vật cản lũy thừa `0.75`, dùng Adam với batch size `1024` và LR ban đầu `0.002`. Scheduler `ReduceLROnPlateau` dùng `patience=3` và `factor=0.5`. Early stopping dùng `patience=15` với giới hạn 1.000 epoch.

```bash
uv run python -m world_model_grid.model_v train
uv run python -m world_model_grid.model_v recon
```

- `train` dùng hai split dữ liệu thô, log `train/avg_loss` và `val/avg_loss` riêng, rồi lưu checkpoint có validation loss thấp nhất vào `weights/model_v_parameters.pth`. Lệnh này có thể ghi đè checkpoint đi kèm repo.
- `recon` dùng checkpoint và tập validation để tạo ảnh reconstruction trên CPU tại `results/model_v_recon.png`.

Checkpoint trên nhánh này bọc weights trong key `model` cùng optimizer state và epoch. `recon` và `collect_data.encode()` đọc weights từ key này. [Báo cáo các lượt train và thử nghiệm trọng số vật cản của Model V v2](docs/experiments/model_v%20v2/README.md)

## Model M

Các lệnh dưới đây áp dụng cho pipeline `single` và `rollout` trên cả `main` và `rewrite-model-v`. Trước khi train, encode hai split bằng checkpoint Model V của nhánh đang dùng. Khi đổi encoder, cần encode lại hai split và huấn luyện lại Model M theo latent mới.

```bash
uv run python -m world_model_grid.collect_data encode train
uv run python -m world_model_grid.collect_data encode val
uv run python -m world_model_grid.model_m single
uv run python -m world_model_grid.model_m rollout
```

Hai lệnh encode tạo `data/encoded_train_dataset.npz` và `data/encoded_val_dataset.npz`. Chúng thay observation trong `states` và `next_states` bằng latent, đồng thời giữ action, reward và nhãn termination.

Cả hai giai đoạn train dùng batch size `1024` và `20` epoch. `single` khởi tạo Adam với LR `0.003`.

`single` học từ từng transition và lưu checkpoint tốt nhất vào `weights/model_m_single_parameters.pth`. `rollout` nạp model và optimizer từ checkpoint này, đưa latent dự đoán ở mỗi bước vào bước tiếp theo và lưu checkpoint tốt nhất vào `weights/model_m_rollout_parameters.pth`. Horizon mặc định là 30. Dataset rollout lấy 30 bước đầu của các episode dài hơn 30 bước, nên các prefix này chỉ chứa bước an toàn.

## Kho lưu trữ thí nghiệm

**Model V v1, Runs 3–6.** Báo cáo so sánh trọng số vật cản gốc với trọng số lấy căn bậc hai. Trọng số gốc cho recall cao hơn nhưng dự đoán thêm vật cản ở ô trống. Lấy căn bậc hai cải thiện precision và F1 nhẹ. Baseline ưu tiên recall để giảm bỏ sót vật cản. Báo cáo bao gồm biểu đồ W&B và hai ví dụ reconstruction. [Báo cáo Runs 3–6](docs/archive/model_v%20v1/obstacle-class-weight-runs-03-06.md)

## Future work

Thử tách bản đồ vật cản bất biến khỏi phần trạng thái thay đổi theo từng bước.

1. **Model V** dùng một encoder cho kênh vật cản và một encoder cho kênh agent. Encoder thứ ba tổng hợp hai latent thành biểu diễn chung. Khi rollout, latent bản đồ được encode từ đầu episode và dùng lại ở mọi bước.
2. **Model M** nhận biểu diễn chung và action để dự đoán thay đổi của latent agent, reward và termination ở mỗi bước. Latent agent vừa dự đoán được ghép lại với latent bản đồ cho bước kế tiếp. Reward và termination tiếp tục được học từ dữ liệu.

## Cấu trúc mã nguồn

- `src/world_model_grid/config.py` chứa cấu hình môi trường, đường dẫn và siêu tham số.
- `src/world_model_grid/env.py` triển khai luật môi trường grid.
- `src/world_model_grid/collect_data.py` thu thập và encode dữ liệu.
- `src/world_model_grid/model_v.py` huấn luyện và đánh giá autoencoder.
- `src/world_model_grid/model_m.py` huấn luyện mô hình dynamics.
- `src/world_model_grid/dream_train.py` và `src/world_model_grid/evaluate.py` dành cho huấn luyện và đánh giá policy.
- `tests/test_env.py` kiểm thử môi trường.
- `docs/archive/` lưu các báo cáo và hình ảnh thí nghiệm cũ.
