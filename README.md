# World Model Grid

Môi trường grid 8×8 để học và thử nghiệm world model cho bài toán học tăng cường. Mục tiêu cuối cùng là giúp agent sống sót lâu nhất có thể.

Dự án lấy cảm hứng từ *World Models* của David Ha và Jürgen Schmidhuber (2018). [Bài báo](https://arxiv.org/abs/1803.10122) · [Bản trình bày tương tác](https://worldmodels.github.io/)

## Trạng thái dự án

- **Môi trường** `GridEnv8x8` có 5–10 vật cản tĩnh và một agent với bốn hành động. Observation là mảng `float32` shape `(3, 8, 8)`, với ba kênh one-hot cho ô trống, vật cản và agent. Bước an toàn thưởng `+1`. Va chạm hoặc ra ngoài biên thưởng `-10` và bật `terminated`. Episode sống đến giới hạn 100 bước sẽ bật `truncated`.
- **Model V** là autoencoder xác định, nén 192 giá trị của observation xuống latent 16 chiều. Decoder dự đoán ba lớp cho mỗi ô bằng cross-entropy có trọng số lớp.
- **Model M** nhận latent hiện tại và action one-hot để dự đoán latent kế tiếp, reward và termination logit. Pipeline hỗ trợ huấn luyện một bước rồi fine-tune rollout nhiều bước.
- **Policy** có Controller tuyến tính và một lượt baseline huấn luyện bằng CEM trong môi trường tưởng tượng. Phần đánh giá khả năng sống sót trong môi trường thật đang để trống.

## Cài đặt và chạy test

Cần Python 3.14 trở lên và [uv](https://docs.astral.sh/uv/). Chạy các lệnh từ thư mục gốc repo.

```bash
uv sync --locked
uv run pytest
mkdir -p data weights
```

Các lệnh train dùng Weights & Biases để log. Đặt `WANDB_MODE=offline` khi muốn lưu log trên máy cho Model V và Model M single-step. Các lệnh tải artifact cần kết nối W&B, đăng nhập và có quyền đọc phiên bản checkpoint tương ứng. Dữ liệu và checkpoint `.pth` được giữ ngoài Git.

## Thu thập dữ liệu

Collector tạo 100.000 episode train hoặc 10.000 episode validation. Mỗi split gồm 70% episode dùng policy ngẫu nhiên và 30% dùng random walk ưu tiên hành động an toàn ở bước kế tiếp. Trên `main` và `rewrite-model-v`, dùng CLI để tạo từng split.

```bash
mkdir -p data
uv run python -m world_model_grid.collect_data collect train
uv run python -m world_model_grid.collect_data collect val
```

Trên `main`, cũng có thể gọi trực tiếp `collect()`.

```bash
mkdir -p data
uv run python -c 'from world_model_grid.collect_data import collect; collect("train")'
uv run python -c 'from world_model_grid.collect_data import collect; collect("val")'
```

Dữ liệu thô nằm trong `data/train_dataset.npz` và `data/val_dataset.npz`. Mỗi episode lưu `states`, `actions`, `rewards`, `next_states` và `terminated`. Collector dừng khi gặp `terminated` hoặc `truncated` và chỉ lưu cờ `terminated`. Các episode thường có độ dài khác nhau và được lưu bằng mảng NumPy `dtype=object`. Khi tự đọc các file do project tạo, dùng `np.load(path, allow_pickle=True)`. Collector giữ toàn bộ split trong RAM trước khi ghi file.

## Model V

### Baseline Model V v1

Kiến trúc MLP dùng một lớp ẩn 64 chiều ở mỗi phía của latent. Cấu hình baseline là Adam, LR `0.0015`, batch size `256` và `50` epoch. Cross-entropy dùng trọng số nghịch đảo tần suất lớp được tính theo batch. Các lệnh dưới đây thuộc bản v1, có thể đối chiếu ở commit `604deca` trên nhánh `rewrite-model-m`.

```bash
uv run python -m world_model_grid.model_v train
uv run python -m world_model_grid.model_v metrics
uv run python -m world_model_grid.model_v recon
```

- `train` dùng hai split dữ liệu thô, log lên Weights & Biases và lưu checkpoint có validation loss thấp nhất vào `weights/model_v_parameters.pth`.
- `metrics` nạp checkpoint và báo agent accuracy, exact-map accuracy, obstacle precision, recall và F1 trên validation.
- `recon` nạp checkpoint và lưu ảnh so sánh reconstruction ở `results/model_v_recon.png`.

### Model V v2 trên `main`

Bản viết lại thêm một lớp `Linear(64, 64)` vào encoder và một lớp vào decoder, dùng SiLU và tính class weight một lần từ tập train. Cấu hình hiện tại lấy riêng trọng số vật cản lũy thừa `0.75`, dùng Adam với batch size `1024` và LR ban đầu `0.002`. Scheduler `ReduceLROnPlateau` dùng `patience=5` và `factor=0.5` trên `main`. Nhánh `rewrite-model-v` dùng `patience=3` cho scheduler. Early stopping dùng `patience=15` với giới hạn 1.000 epoch.

```bash
uv run python -m world_model_grid.model_v train
uv run python -m world_model_grid.model_v recon
```

- `train` dùng hai split dữ liệu thô, log `train/avg_loss` và `val/avg_loss` riêng, rồi lưu checkpoint có validation loss thấp nhất vào `weights/model_v_parameters.pth`. Lệnh này có thể ghi đè checkpoint đã có trên máy. Trên `main`, checkpoint cũng được log lên W&B với tên artifact `model-v`.
- `recon` dùng checkpoint và tập validation để tạo ảnh reconstruction trên CPU tại `results/model_v_recon.png`.

Checkpoint v2 bọc weights trong key `model` cùng optimizer state và epoch. `recon` và `collect_data.encode()` đọc weights từ file local này. Trên bản clone mới, chạy `train` hoặc đặt checkpoint Model V v2 đã chọn tại `weights/model_v_parameters.pth` trước khi chạy `recon` hay `encode`. Kết quả đánh giá validation được log trong lúc train. [Báo cáo các lượt train và thử nghiệm trọng số vật cản của Model V v2](docs/experiments/model_v%20v2/README.md)

## Model M

Luồng dưới đây mô tả `main`. Trước khi train, encode hai split bằng cùng checkpoint Model V đã chọn. Khi đổi encoder, cần encode lại hai split và huấn luyện lại Model M theo latent mới. Nhánh `rewrite-model-v` có pipeline `single` và `rollout` dùng checkpoint local.

```bash
uv run python -m world_model_grid.collect_data encode train
uv run python -m world_model_grid.collect_data encode val
uv run python -m world_model_grid.model_m single
uv run python -m world_model_grid.model_m rollout
uv run python -m world_model_grid.model_m metrics
```

Hai lệnh encode tạo `data/encoded_train_dataset.npz` và `data/encoded_val_dataset.npz`. Chúng thay observation trong `states` và `next_states` bằng latent, đồng thời giữ action, reward và nhãn termination.

Cả hai giai đoạn train dùng batch size `1024` và `100` epoch. W&B ghi số epoch cấu hình cho lượt chạy ở `epoch_run`. `single` khởi tạo Adam với LR `0.003`. Backbone nhận latent 16 chiều nối với action one-hot 4 chiều, đi qua các lớp 128, 256 và 128 chiều. Ba head dự đoán phần thay đổi của latent, reward và termination logit.

- `single` học từ từng transition, lưu checkpoint tốt nhất vào `weights/model_m_single_parameters.pth` và log artifact `model-m-single` trong project `World-model-grid-model-m`.
- `rollout` nạp model và optimizer từ artifact `model-m-single:v3` đã ghim trong code. Lệnh đưa latent dự đoán ở mỗi bước vào bước tiếp theo, lưu checkpoint tốt nhất vào `weights/model_m_rollout_parameters.pth` và log artifact `model-m-rollout`. Horizon mặc định là 30. Dataset rollout lấy 30 bước đầu của các episode dài hơn 30 bước, nên các prefix này chỉ chứa bước an toàn.
- `metrics` nạp artifact `model-m-rollout:v3` và báo metric validation **một bước**, với latent thật làm đầu vào ở từng transition.

Các phiên bản artifact đã ghim cần có sẵn trong W&B và được train bằng cùng encoder đã dùng để tạo dữ liệu latent. Khi dùng checkpoint từ một lượt chạy mới, cập nhật phiên bản artifact tương ứng trong code.

## Controller

`dream_train.py` có Controller tuyến tính nhận latent và xuất logit cho bốn hành động. Cross-Entropy Method (CEM) lấy mẫu 1.000 bộ tham số mỗi thế hệ trong 150 thế hệ. Mỗi bộ được chấm trên 64 state an toàn lấy từ tập train. Model M rollout tối đa 15 bước và điểm là tổng reward dự đoán trung bình qua các state khởi đầu. Reward sau bước Model M báo termination được bỏ khỏi tổng.

```bash
uv run python -m world_model_grid.dream_train
```

Luồng này nạp `model-m-single:v3` từ project `World-model-grid-model-m`, lưu bộ tham số Controller tốt nhất tại `weights/controller_parameters.pth` và log artifact `controller` trong project `World-model-grid-controller`. `evaluate.py` đang để trống, nên bước đánh giá policy trên `GridEnv8x8` vẫn chưa có. [Báo cáo Controller](docs/experiments/controller/README.md)

## Demo Reality & Dream

`graphic.py` mở cửa sổ desktop **The Midnight Premiere · Reality & Dream** để quan sát cùng một Controller trong hai môi trường. **Reality** encode observation thật bằng Model V rồi thực hiện action trong `GridEnv8x8`. **Dream** bắt đầu từ cùng latent, sau đó dùng dự đoán của Model M cho bước kế tiếp và decode latent để hiển thị.

Giao diện mặc định có **River of Time** và **Research View**. Khi chạy với `--serve`, thêm `/fold` vào địa chỉ của server để mở giao diện cũ. Bản 2D **The Midnight Fold** đặt bàn đá của The Reverie cạnh mặt kính treo trên kênh Golden Hour. Các trang sổ ở giữa tách thành chim giấy. Chọn **Perspective** để xem cả cảnh hoặc **Overhead** để đối chiếu từng ô theo hàng và cột. [Điều khiển và tài nguyên của demo](docs/graphic-demo.md)

- **Independent (Độc lập)** chọn action riêng từ state của mỗi thế giới. Khi một bên kết thúc, bên còn lại tiếp tục.
- **Synchronized (Đồng bộ)** dùng action của Reality cho cả hai bên để so sánh cùng một chuỗi hành động. Phần so sánh kết thúc khi Reality hết action.

**Show Discrepancy** bật mặc định trong Synchronized. Trên bàn Dream, viền đỏ có dấu cộng đánh dấu Piggy thừa. Bóng xanh có dấu trừ chỉ vị trí Piggy bị thiếu. Góc vàng chỉ ô khác nhau giữa agent và ô trống. Mỗi ô khác nhãn được tính đúng một lần trong **State discrepancy**, kể cả khi agent và Piggy đổi chỗ. Mẫu số là 64 ô. Độ rộng phân nhánh của dòng sông tăng theo căn bậc hai của tỷ lệ này. Trong Independent, chuyển động của dòng sông chỉ mang tính trang trí.

**Research View** hiển thị số ô lệch theo từng bước. Di chuột hoặc dùng phím mũi tên trên biểu đồ để xem từng mẫu. Bước 0 đo sai số tái dựng của Model V. Các bước tiếp theo bao gồm cả sai số rollout và giải mã. Nếu Dream kết thúc trước, biểu đồ dừng ở bước chung cuối cùng và lớp so sánh tắt khi Reality đi tiếp.

**Predicted termination probability** là sigmoid của logit từ Model M cho action vừa thực hiện. Phía Reality dùng latent encode từ observation thật trước action, phía Dream dùng latent của rollout trước action. Bước 0 chưa có dự đoán cho action đã thực hiện. Cảnh báo trên đầu bàn cờ dành cho action kế tiếp. Reality vẫn kết thúc theo environment, còn Dream dùng điều kiện logit lớn hơn 0.

Cài dependencies và tạo thư mục checkpoint trước khi chạy offline.

```bash
uv sync --locked
mkdir -p weights
```

Đặt đúng checkpoint Model V đã dùng để encode dữ liệu train của checkpoint Model M tại `weights/model_v_parameters.pth`. Chuẩn bị thêm `weights/model_m_single_parameters.pth` và `weights/controller_parameters.pth` từ các artifact tương ứng. [Checkpoint và yêu cầu hệ thống](docs/graphic-demo.md#chuẩn-bị-checkpoint)

```bash
uv run graphic.py
```

Sau bước chuẩn bị, demo chạy offline. Đóng cửa sổ để dừng cả demo và server localhost. Lệnh `uv run graphic.py --serve` phục vụ API và giao diện web qua localhost. [Hướng dẫn chạy demo](docs/graphic-demo.md)

## Kho lưu trữ thí nghiệm

**Model V v1, Runs 3–6.** Báo cáo so sánh trọng số vật cản gốc với trọng số lấy căn bậc hai. Trọng số gốc cho recall cao hơn nhưng dự đoán thêm vật cản ở ô trống. Lấy căn bậc hai cải thiện precision và F1 nhẹ. Baseline ưu tiên recall để giảm bỏ sót vật cản. Báo cáo bao gồm biểu đồ W&B và hai ví dụ reconstruction. [Báo cáo Runs 3–6](docs/archive/model_v%20v1/obstacle-class-weight-runs-03-06.md)

**Controller.** Báo cáo ghi lại baseline CEM với rollout 15 bước và các metric theo thế hệ. [Báo cáo Controller](docs/experiments/controller/README.md)

**Model M.** Báo cáo ghi lại hai lượt train một bước làm baseline và hai lượt rollout từ cùng baseline. Các lượt rollout chững lại ở những mức khác nhau, với chênh lệch rõ nhất ở dự đoán state. [Báo cáo Model M](docs/experiments/model_m/README.md)

## AI Use

I designed and implemented the core machine learning components as part of my own study of world models and reinforcement learning. This includes Model V, Model M, the Controller, and their training pipelines. I used AI to explain concepts, discuss architecture, debug issues, and reason about tensor shapes and operations.

OpenAI Codex primarily implemented the Reality & Dream graphical demo based on my specification, functional requirements, visual direction, and iterative feedback. I chose this division of work so I could focus my learning on world models and reinforcement learning.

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
- `src/world_model_grid/dream_train.py` triển khai Controller và CEM. `src/world_model_grid/evaluate.py` dành cho phần đánh giá policy.
- `graphic.py` ở thư mục gốc khởi chạy demo. `src/world_model_grid/graphic.py` quản lý hai lượt mô phỏng. Phần hiển thị 2D nằm trong `src/world_model_grid/graphic_ui/`.
- `tests/test_env.py` kiểm thử môi trường. `tests/test_graphic.py` kiểm thử vòng đời hai thế giới và server desktop.
- `docs/archive/` lưu các báo cáo và hình ảnh thí nghiệm cũ.
