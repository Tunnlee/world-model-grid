<a name="page-top"></a>
<a name="world-model-grid"></a>

# ![World Model Grid](docs/images/fold/world-model-grid.svg)

<p align="center">
  <strong>Tiếng&nbsp;Việt</strong>&nbsp;/&nbsp;<a href="https://github.com/Tunnlee/world-model-grid/tree/english">English</a>&ensp;
  <a href="#cài-đặt">Cài đặt</a>&ensp;
  <a href="#chạy-demo">Chạy demo</a>&ensp;
  <a href="#reality--dream">Reality &amp; Dream</a>&ensp;
  <a href="#experiment-logs">Nhật ký thí nghiệm</a>
</p>

<details>
<summary><strong>Mục lục và tài liệu</strong></summary>

- **[Tổng quan](#tổng-quan)**
- **[Environment](#environment)**
- **[Cài đặt](#cài-đặt)**
- **[Thu thập dữ liệu](#thu-thập-dữ-liệu)**
- **[Model V](#model-v)**
  - [Model V v1](#model-v-v1)
  - [Model V v2](#model-v-v2)
- **[Model M](#model-m)**
  - [Chuẩn bị dữ liệu](#chuẩn-bị-dữ-liệu)
  - [Single-step training](#single-step-training)
  - [Multi-step rollout training](#multi-step-rollout-training)
  - [Evaluation](#evaluation)
- **[Controller](#controller)**
- **[Reality & Dream](#reality--dream)**
  - [Independent](#independent)
  - [Synchronized](#synchronized)
  - [Visual design](#visual-design)
  - [Chạy demo](#chạy-demo)
  - [Kiểm tra demo](#kiểm-tra-demo)
- **[Experiment logs](#experiment-logs)**
- **[Future work](#future-work)**
  - [Long-term direction](#long-term-direction)
- **[AI Use](#ai-use)**
- **[Project structure](#project-structure)**

---

[Hướng dẫn demo](docs/graphic-demo.md) · [Kết quả benchmark](CHECKPOINT.md) · [Nhật ký cá nhân](NOTES.md)

</details>

**World Model Grid** là một dự án cá nhân mà tôi thực hiện trong quá trình tìm hiểu về World Models và Reinforcement Learning. Dự án bắt đầu với một môi trường grid **8×8**, trong đó một agent phải học cách di chuyển và tránh vật cản để sống sót lâu nhất có thể.

Thay vì chỉ học cách hành động trong môi trường, tôi muốn agent có khả năng xây dựng một mô hình về môi trường mà nó đang sống. Agent có thể sử dụng mô hình này để dự đoán hệ quả của các hành động và học cách hành động trong chính môi trường mà nó dự đoán.

Dự án lấy cảm hứng từ *World Models* của David Ha và Jürgen Schmidhuber (2018).

<p align="center">
  <a href="https://arxiv.org/abs/1803.10122">Bài báo</a>&ensp;
  <a href="https://worldmodels.github.io/">Bản trình bày tương tác</a>
</p>

![Reality và Dream cùng đi sang phải ở bước 25. Dream hiển thị 11 vật cản thừa và thiếu 3 vật cản.](docs/images/midnight-fold-step-25.png)

> *The Midnight Fold ở bước 25 trong chế độ Synchronized. Hai bàn cùng nhận action sang phải nhưng khác nhau ở 14/64 ô. Ảnh dùng kịch bản kiểm thử giao diện, không dùng để đánh giá độ chính xác của mô hình đã huấn luyện.*

## <img src="docs/images/fold/icon-overview.svg" width="31" alt="">Tổng quan

Tôi chia hệ thống thành ba thành phần chính: Model V, Model M và Controller.

**Model V** học cách biểu diễn trạng thái của môi trường dưới dạng latent vector. Thay vì làm việc trực tiếp với observation 192 chiều, các model phía sau chỉ cần làm việc với biểu diễn 16 chiều của nó.

**Model M** học dynamics của môi trường trong latent space. Từ trạng thái hiện tại và một action, model dự đoán trạng thái tiếp theo, reward và khả năng episode kết thúc. Bằng cách liên tục sử dụng kết quả dự đoán làm đầu vào cho bước tiếp theo, ta có thể mô phỏng một chuỗi tương tác mà không cần thực sự tương tác với môi trường.

**Controller** sử dụng môi trường được tạo ra bởi Model M để học cách hành động.

<picture>
  <source media="(max-width: 720px)" srcset="docs/images/fold/architecture-compact.svg">
  <img src="docs/images/fold/architecture.svg" alt="Từ observation đến dự đoán trạng thái tiếp theo, reward và termination">
</picture>

<details>
<summary>Sơ đồ dạng văn bản</summary>

```text
Observation
    │
    ▼
 Model V ──► Latent state ──► Controller ──► Action
                  │                            │
                  └───────────┐   ┌────────────┘
                              ▼   ▼
                              Model M
                                 │
                                 ▼
                    Next latent, reward, termination
```

</details>

Hiện tại, cả ba thành phần đã có training pipeline riêng. Controller cũng đã có một lượt baseline được huấn luyện bằng Cross-Entropy Method trong môi trường tưởng tượng. Tuy nhiên, khả năng sống sót của Controller trong môi trường thật vẫn chưa được đánh giá đầy đủ.

## <img src="docs/images/fold/icon-grid.svg" width="31" alt="">Environment

Môi trường `GridEnv8x8` gồm một agent và từ 5 đến 10 vật cản tĩnh. Agent có thể di chuyển theo bốn hướng: lên, xuống, trái và phải.

Observation có dtype `float32` và shape `(3, 8, 8)`. Ba channel lần lượt biểu diễn ô trống, vật cản và agent theo dạng one-hot.

Mỗi bước di chuyển an toàn nhận reward `+1`. Nếu agent va vào vật cản hoặc đi ra ngoài biên, nó nhận reward `-10` và episode kết thúc với `terminated=True`. Nếu agent sống đến giới hạn 100 bước, episode kết thúc với `truncated=True`.

Tôi chọn một môi trường tương đối đơn giản để có thể tập trung vào việc xây dựng và tìm hiểu các model. Với kích thước 8×8, ta cũng có thể dễ dàng quan sát sự khác biệt giữa trạng thái thật và trạng thái được model dự đoán.

## <img src="docs/images/fold/icon-install.svg" width="31" alt="">Cài đặt

Dự án sử dụng **Python 3.14** trở lên và [uv](https://docs.astral.sh/uv/) để quản lý môi trường và dependencies.

Chạy các lệnh sau từ thư mục gốc của repo:

```bash
uv sync --locked
uv run pytest
mkdir -p data weights
```

Tôi sử dụng Weights & Biases để theo dõi quá trình huấn luyện và lưu checkpoint. Nếu chỉ muốn lưu log trên máy khi train Model V hoặc Model M single-step, có thể đặt `WANDB_MODE=offline`.

Các lệnh sử dụng checkpoint từ W&B artifact cần kết nối mạng, đăng nhập và có quyền truy cập artifact tương ứng.

> Dataset và các checkpoint `.pth` không được lưu trực tiếp trên Git.

## <img src="docs/images/fold/icon-data.svg" width="31" alt="">Thu thập dữ liệu

Trước khi huấn luyện các model, ta cần thu thập dữ liệu từ môi trường thật.

Dataset hiện tại gồm **100.000** episode cho training và **10.000** episode cho validation. Trong mỗi split, **70%** số episode được thu thập bằng random policy, **30%** còn lại sử dụng random walk ưu tiên các hành động an toàn ở bước kế tiếp.

Việc kết hợp hai cách thu thập này nhằm giúp dataset có cả những transition dẫn đến va chạm và những episode mà agent sống được nhiều bước liên tiếp.

Trên nhánh `main` và `rewrite-model-v`, có thể thu thập từng split bằng các lệnh sau:

```bash
uv run python -m world_model_grid.collect_data collect train
uv run python -m world_model_grid.collect_data collect val
```

Dữ liệu được lưu tại `data/train_dataset.npz` và `data/val_dataset.npz`. Mỗi episode gồm `states`, `actions`, `rewards`, `next_states` và `terminated`.

Collector dừng khi gặp `terminated` hoặc `truncated`, nhưng chỉ lưu cờ `terminated` vào dataset. Vì các episode thường có độ dài khác nhau, chúng được lưu dưới dạng NumPy array với `dtype=object`.

Khi đọc các dataset do project tạo:

```python
np.load(path, allow_pickle=True)
```

## <img src="docs/images/fold/icon-vision.svg" width="31" alt="">Model V

Nhiệm vụ của Model V là học một biểu diễn có kích thước nhỏ hơn cho observation, đồng thời cố gắng giữ lại những thông tin cần thiết về môi trường.

Model V hiện tại là một **deterministic autoencoder**. Encoder nén observation từ 192 chiều xuống 16 chiều, sau đó decoder sử dụng latent vector này để tái cấu trúc observation. Đầu ra của decoder ở dạng logits và được huấn luyện bằng Cross Entropy Loss.

### Model V v1

Ở phiên bản đầu tiên, tôi sử dụng một MLP tương đối đơn giản với một hidden layer 64 chiều ở mỗi phía của latent:

```text
Encoder: 192 → 64 → 16
Decoder:  16 → 64 → 192
```

Một vấn đề xuất hiện trong quá trình huấn luyện là sự chênh lệch về số lượng giữa các class. Phần lớn observation là ô trống, trong khi số lượng vật cản ít hơn và agent chỉ chiếm một ô.

Tôi sử dụng class weight dựa trên nghịch đảo tần suất của từng class để giảm ảnh hưởng của sự mất cân bằng này. Tuy nhiên, việc đặt trọng số vật cản quá lớn cũng khiến model có xu hướng dự đoán thêm vật cản ở những ô vốn là ô trống.

Trong các lượt train 3–6, tôi thử so sánh trọng số gốc với trọng số được lấy căn bậc hai. Trọng số gốc cho obstacle recall cao hơn, trong khi lấy căn bậc hai cải thiện precision và F1 nhẹ. Ở thời điểm đó, tôi ưu tiên recall vì việc bỏ sót vật cản có thể ảnh hưởng đến khả năng sống sót của agent.

Baseline v1 sử dụng Adam với learning rate `0.0015`, batch size `256` và 50 epoch. Class weight được tính trên từng batch.

> Phiên bản này có thể được đối chiếu tại commit `604deca` trên nhánh `rewrite-model-m`.

```bash
uv run python -m world_model_grid.model_v train
uv run python -m world_model_grid.model_v metrics
uv run python -m world_model_grid.model_v recon
```

Lệnh `train` sử dụng hai split dữ liệu thô và lưu checkpoint có validation loss thấp nhất tại `weights/model_v_parameters.pth`.

Lệnh `metrics` đánh giá agent accuracy, exact-map accuracy, obstacle precision, recall và F1 trên validation dataset. Lệnh `recon` tạo ảnh so sánh giữa observation thật và observation được tái cấu trúc tại `results/model_v_recon.png`.

**[Báo cáo thí nghiệm Model V v1, Runs 3–6](docs/archive/model_v%20v1/obstacle-class-weight-runs-03-06.md)**

### Model V v2

Ở phiên bản thứ hai, tôi tăng thêm một hidden layer cho cả encoder và decoder, nhưng vẫn giữ nguyên kích thước latent.

```text
Encoder: 192 → 64 → 64 → 16
Decoder:  16 → 64 → 64 → 192
```

Phiên bản này sử dụng SiLU. Thay vì tính lại class weight trên từng batch, tôi tính class weight một lần từ toàn bộ training dataset. Trọng số của class vật cản hiện tại được lấy lũy thừa `0.75`.

Cấu hình huấn luyện trên `main`:

| Parameter | Value |
| --- | --- |
| Optimizer | Adam |
| Learning rate | 0.002 |
| Batch size | 1024 |
| Maximum epochs | 1000 |
| Scheduler | ReduceLROnPlateau |
| Scheduler patience | 5 |
| Scheduler factor | 0.5 |
| Early stopping patience | 15 |

Để huấn luyện và quan sát reconstruction:

```bash
uv run python -m world_model_grid.model_v train
uv run python -m world_model_grid.model_v recon
```

Training loss và validation loss được log riêng trên W&B dưới tên `train/avg_loss` và `val/avg_loss`. Checkpoint có validation loss thấp nhất được lưu tại `weights/model_v_parameters.pth` và được log lên W&B với tên artifact `model-v`.

> Lệnh `train` có thể ghi đè checkpoint hiện có trên máy. Lệnh `recon` sử dụng checkpoint và validation dataset để tạo ảnh reconstruction trên CPU tại `results/model_v_recon.png`.

**[Báo cáo các lượt train và thử nghiệm class weight của Model V v2](docs/experiments/model_v%20v2/README.md)** &nbsp; · &nbsp; [↑ Đầu trang](#page-top)

## <img src="docs/images/fold/icon-memory.svg" width="31" alt="">Model M

Sau khi có một biểu diễn cho observation, bước tiếp theo là học cách biểu diễn đó thay đổi khi agent thực hiện một hành động.

Model M nhận latent vector 16 chiều nối với action one-hot 4 chiều. Input 20 chiều này đi qua một backbone gồm ba hidden layer có kích thước lần lượt là 128, 256 và 128. Từ biểu diễn chung, ba head riêng biệt được sử dụng để dự đoán delta latent, reward và termination logit.

<picture>
  <source media="(max-width: 720px)" srcset="docs/images/fold/dynamics-compact.svg">
  <img src="docs/images/fold/dynamics.svg" alt="Model M và ba đầu ra từ latent và action">
</picture>

<details>
<summary>Sơ đồ dạng văn bản</summary>

```text
Latent (16) + Action (4)
           │
           ▼
    20 → 128 → 256 → 128
                     │
          ┌──────────┼──────────┐
          ▼          ▼          ▼
      Delta z      Reward   Termination
        (16)        (1)         (1)
```

</details>

Thay vì dự đoán trực tiếp latent tiếp theo, Model M dự đoán sự thay đổi của latent hiện tại.

### Chuẩn bị dữ liệu

Vì Model V không cần được huấn luyện lại trong quá trình train Model M, ta có thể encode toàn bộ dataset trước khi bắt đầu huấn luyện.

```bash
uv run python -m world_model_grid.collect_data encode train
uv run python -m world_model_grid.collect_data encode val
```

Hai lệnh trên tạo `data/encoded_train_dataset.npz` và `data/encoded_val_dataset.npz`. Observation trong `states` và `next_states` được thay bằng latent vector tương ứng, trong khi action, reward và nhãn termination được giữ nguyên.

> Cả hai split cần được encode bằng cùng một checkpoint Model V. Nếu thay đổi encoder, ta cũng cần encode lại dataset và huấn luyện lại Model M trên latent space mới.

### Single-step training

Ở giai đoạn đầu, Model M học từ từng transition độc lập. Latent tại mỗi bước đều được lấy từ dataset đã encode, thay vì từ kết quả dự đoán trước đó của model.

```bash
uv run python -m world_model_grid.model_m single
```

Cấu hình hiện tại sử dụng Adam với learning rate `0.003`, batch size `1024` và 100 epoch.

Checkpoint tốt nhất được lưu tại `weights/model_m_single_parameters.pth` và được log với tên artifact `model-m-single` trong W&B project `World-model-grid-model-m`.

### Multi-step rollout training

Một model dự đoán tốt ở một bước chưa chắc đã dự đoán tốt qua nhiều bước liên tiếp.

Trong single-step training, input của Model M luôn đến từ observation thật đã được encode. Nhưng khi sử dụng Model M để mô phỏng môi trường, input ở bước tiếp theo lại chính là kết quả mà model vừa dự đoán.

Nếu kết quả đó có sai số, sai số có thể tiếp tục ảnh hưởng đến các dự đoán phía sau. Đây là vấn đề mà tôi muốn tìm hiểu thêm thông qua dự án này.

Tôi chia quá trình huấn luyện thành hai giai đoạn. Sau khi model đã học được dynamics cơ bản từ single-step training, tôi tiếp tục fine-tune model bằng multi-step rollout.

```bash
uv run python -m world_model_grid.model_m rollout
```

Lệnh này nạp model và optimizer từ artifact `model-m-single:v3`, sau đó sử dụng latent được dự đoán ở mỗi bước làm input cho bước tiếp theo.

Horizon mặc định là 30, với batch size `1024` và 100 epoch. Số epoch được cấu hình cho mỗi lượt chạy cũng được log trên W&B dưới tên `epoch_run`.

> Một giới hạn của rollout dataset hiện tại là nó lấy 30 bước đầu tiên từ những episode có độ dài lớn hơn 30 bước. Do đó, các transition được sử dụng trong giai đoạn này đều là những bước an toàn. Đây là một điểm cần được xem xét khi đánh giá khả năng dự đoán reward và termination của model.

Checkpoint tốt nhất được lưu tại `weights/model_m_rollout_parameters.pth` và được log với tên artifact `model-m-rollout`.

### Evaluation

```bash
uv run python -m world_model_grid.model_m metrics
```

Lệnh hiện tại nạp artifact `model-m-rollout:v3` để đánh giá model trên validation dataset.

> Cần lưu ý rằng các metric được báo cáo ở đây vẫn là metric single-step, kể cả khi checkpoint được lấy từ rollout training. Chúng chưa phản ánh đầy đủ khả năng duy trì độ chính xác của model qua nhiều bước liên tiếp.

Các phiên bản artifact hiện đang được ghim trực tiếp trong code. Khi sử dụng checkpoint từ một lượt train mới, cần cập nhật phiên bản artifact tương ứng và đảm bảo nó được huấn luyện trên cùng latent space.

**[Báo cáo thí nghiệm Model M](docs/experiments/model_m/README.md)** &nbsp; · &nbsp; [↑ Đầu trang](#page-top)

## <img src="docs/images/fold/icon-controller.svg" width="31" alt="">Controller

Khi đã có Model V và Model M, agent có thể bắt đầu học cách hành động mà không cần trực tiếp tương tác với môi trường thật trong quá trình huấn luyện Controller.

Controller hiện tại là một linear model nhận latent vector 16 chiều và trả về logit tương ứng với bốn action.

Tôi sử dụng **Cross-Entropy Method (CEM)** để tìm bộ tham số cho Controller. CEM không trực tiếp tìm một chuỗi action cố định, mà tìm bộ tham số của policy được sử dụng để chọn action từ latent state.

Trong mỗi thế hệ, CEM lấy mẫu 1.000 bộ tham số. Mỗi Controller được đánh giá từ 64 trạng thái an toàn lấy trong training dataset.

Từ mỗi trạng thái ban đầu, Controller thực hiện action và Model M dự đoán kết quả của action đó. Quá trình này được lặp lại trong môi trường tưởng tượng với rollout horizon mặc định là 15 bước. Điểm tích lũy được lấy trung bình trên toàn bộ 64 trạng thái để đánh giá từng Controller.

Quá trình tối ưu được thực hiện trong 150 thế hệ.

```bash
uv run python -m world_model_grid.dream_train
```

Lệnh này hiện sử dụng artifact `model-m-single:v3` từ project `World-model-grid-model-m`. Bộ tham số Controller tốt nhất được lưu tại `weights/controller_parameters.pth` và được log với tên artifact `controller` trong project `World-model-grid-controller`.

> Kết quả hiện tại mới phản ánh khả năng đạt reward trong môi trường được Model M dự đoán. Vì Model M không phải là môi trường thật, một Controller đạt điểm cao trong quá trình dream training chưa chắc đã có khả năng sống sót tương đương khi được đưa vào `GridEnv8x8`.

Phần đánh giá này sẽ được triển khai trong `evaluate.py`.

**[Báo cáo baseline Controller](docs/experiments/controller/README.md)** &nbsp; · &nbsp; [↑ Đầu trang](#page-top)

## <img src="docs/images/fold/icon-worlds.svg" width="31" alt="">Reality & Dream

> *The Midnight Fold · World Model Grid*

Trong quá trình huấn luyện, tôi chủ yếu quan sát model thông qua loss, metric và các biểu đồ trên W&B. Tuy nhiên, khi sử dụng một world model, tôi cũng muốn trực tiếp nhìn thấy môi trường mà agent đang tưởng tượng.

Reality & Dream được xây dựng để quan sát cùng một Controller trong hai môi trường đặt cạnh nhau.

<img src="docs/images/fold/icon-grid.svg" width="26" alt="">Ở **Reality**, observation thật được encode bằng Model V. Controller nhận latent, chọn action và thực hiện action đó trong `GridEnv8x8`.

<img src="docs/images/fold/icon-memory.svg" width="26" alt="">Ở **Dream**, quá trình bắt đầu từ cùng một latent state. Tuy nhiên, thay vì tương tác với môi trường thật, trạng thái tiếp theo được dự đoán bởi Model M. Latent được dự đoán sau đó được decode bằng Model V để hiển thị.

Dream tiếp tục sử dụng kết quả dự đoán của chính nó qua từng bước.

Demo hỗ trợ hai chế độ mô phỏng.

### Independent

Controller chọn action dựa trên trạng thái riêng của mỗi thế giới. Khi trạng thái giữa Reality và Dream bắt đầu khác nhau, Controller cũng có thể chọn những action khác nhau.

Nếu một thế giới kết thúc, thế giới còn lại vẫn có thể tiếp tục.

Chế độ này giúp quan sát cách cùng một policy hành động trong môi trường thật và trong môi trường mà Model M dự đoán.

### Synchronized

Cả Reality và Dream đều sử dụng action được chọn từ Reality.

Bằng cách bắt đầu từ cùng một trạng thái và sử dụng cùng một chuỗi action, ta có thể quan sát sự khác biệt giữa hai thế giới mà không bị ảnh hưởng bởi việc Controller chọn các action khác nhau.

Tôi dùng chế độ này để quan sát sai số tích lũy qua các bước rollout. Giao diện chỉ so sánh hai grid khi chúng còn cùng bước. Nếu Reality kết thúc trước, Dream đang chạy sẽ nhận trạng thái `cutoff`.

**Show Discrepancy** bật mặc định trong Synchronized. Trên bàn Dream, viền đỏ có dấu cộng đánh dấu Piggy thừa. Bóng xanh có dấu trừ chỉ vị trí Piggy bị thiếu. Viền vàng chỉ ô khác nhau giữa agent và ô trống.

Mỗi ô khác nhãn được tính đúng một lần trong **State discrepancy**, kể cả khi agent và Piggy đổi chỗ. Mẫu số là 64 ô. Độ rộng phân nhánh của dòng sông tăng theo căn bậc hai của tỷ lệ này. Trong Independent, chuyển động của dòng sông chỉ mang tính trang trí.

**Research View** hiển thị số ô lệch theo từng bước. Di chuột hoặc dùng phím mũi tên trên biểu đồ để xem từng mẫu.

Bước 0 đo sai số tái dựng của Model V. Các bước tiếp theo bao gồm cả sai số rollout và giải mã. Nếu Dream kết thúc trước, biểu đồ dừng ở bước chung cuối cùng và lớp so sánh tắt khi Reality đi tiếp.

**Predicted termination probability** là sigmoid của logit từ Model M cho action vừa thực hiện. Phía Reality dùng latent encode từ observation thật trước action, phía Dream dùng latent của rollout trước action.

Bước 0 chưa có dự đoán cho action đã thực hiện. Cảnh báo trên đầu bàn cờ dành cho action kế tiếp. Reality vẫn kết thúc theo environment, còn Dream dùng điều kiện logit lớn hơn 0.

### Visual design

Bản 2D **The Midnight Fold** đặt bàn đá của The Reverie cạnh mặt kính treo trên kênh Golden Hour. Dòng sông thời gian chạy qua cuốn sách ở giữa. Các nhánh sáng phía Dream tan thành chim giấy. Chọn **Perspective** để xem cả cảnh hoặc **Overhead** để đối chiếu từng ô theo hàng và cột. [Điều khiển và tài nguyên của demo](docs/graphic-demo.md)

Phần giao diện lấy cảm hứng từ Penacony trong *Honkai: Star Rail*.

> Tôi muốn Reality và Dream có sự khác biệt rõ ràng về mặt hình ảnh, nhưng vẫn giữ nguyên logic của hai môi trường. Những khác biệt trong trạng thái của grid cần đến từ kết quả dự đoán của model, chứ không phải từ các hiệu ứng được thêm vào giao diện.

### Chạy demo

Chạy `uv sync --locked` từ thư mục gốc. Đặt ba checkpoint đã huấn luyện vào `weights/` theo [hướng dẫn chuẩn bị checkpoint](docs/graphic-demo.md#chuẩn-bị-checkpoint). Các tệp này được lưu riêng ngoài Git. Dùng đúng encoder Model V đã tạo dữ liệu huấn luyện Model M.

```text
weights/
├── model_v_parameters.pth
├── model_m_single_parameters.pth
└── controller_parameters.pth
```

```bash
uv run graphic.py
```

Lệnh trên mở **trình duyệt mặc định** của hệ điều hành. Trên Windows, demo dùng ứng dụng được chọn để mở liên kết HTTP. Nếu tab chưa hiện, mở địa chỉ in trong terminal. Server ưu tiên `http://127.0.0.1:8765` và tự chọn cổng trống nếu cổng này đang bận.

| Lệnh | Cách mở | Cách dừng server |
| --- | --- | --- |
| `uv run graphic.py` | Tự mở trình duyệt mặc định | Nhấn Ctrl+C trong terminal, kể cả khi đã đóng tab |
| `uv run graphic.py --serve` | Chỉ chạy server, người dùng mở URL in trong terminal | Nhấn Ctrl+C trong terminal |
| `uv run graphic.py --desktop` | Mở cửa sổ ứng dụng riêng | Đóng cửa sổ ứng dụng |

Sau khi cài thư viện và chuẩn bị checkpoint, demo có thể chạy offline. Để thử với cùng bản đồ, chọn **Synchronized**, nhấn **Step** (→) vài lần rồi mở **Research View** để xem số ô sai lệch. Chuyển sang **Independent** để khởi động lại với cùng seed và quan sát quyết định riêng của Controller ở mỗi bên.

### Kiểm tra demo

```bash
uv run pytest -q
node --test tests/graphic_ui.test.mjs
```

Bộ test Python kiểm tra mô phỏng, API, cách khởi động và cách tính thống kê khung hình. Bộ test JavaScript cần Node.js và kiểm tra các lớp vẽ, chuyển động và hiệu ứng. Xem [cách đo trên Chromium](docs/graphic-demo.md#đo-trên-cửa-sổ-chromium) và [kết quả đo trên máy ảo](CHECKPOINT.md). Thời gian giữa hai callback `requestAnimationFrame` có thể bao gồm cả thời gian chờ CPU.

## <img src="docs/images/fold/icon-results.svg" width="31" alt="">Experiment logs

Trong quá trình xây dựng dự án, tôi đã thực hiện nhiều lượt train với những thay đổi về architecture, class weight và training pipeline.

Tôi giữ lại các báo cáo này để có thể đối chiếu giữa các phiên bản, hiểu lý do đằng sau những thay đổi và xem lại những vấn đề chưa được giải quyết.

1. [Model V v1 — Obstacle class weight, Runs 3–6](docs/archive/model_v%20v1/obstacle-class-weight-runs-03-06.md)
2. [Model V v2 — Training experiments](docs/experiments/model_v%20v2/README.md)
3. [Model M — Single-step and rollout training](docs/experiments/model_m/README.md)
4. [Controller — CEM baseline](docs/experiments/controller/README.md)

## <img src="docs/images/fold/icon-future.svg" width="31" alt="">Future work

Một vấn đề tôi nhận thấy khi sử dụng Model M là model đang phải liên tục dự đoán lại những thông tin vốn không thay đổi trong suốt episode.

Trong môi trường hiện tại, bản đồ vật cản là tĩnh. Tuy nhiên, vì vị trí agent và bản đồ vật cản được nén vào cùng một latent vector, mỗi lần Model M dự đoán trạng thái tiếp theo, nó cũng đang gián tiếp dự đoán lại bản đồ.

Qua nhiều bước rollout, ngay cả những thông tin vốn không thay đổi cũng có thể bị ảnh hưởng bởi sai số dự đoán.

Tôi muốn thử tách hai phần thông tin này ra khỏi nhau.

Ở Model V, một encoder sẽ học biểu diễn của bản đồ vật cản, một encoder khác học biểu diễn của agent. Encoder thứ ba sẽ tổng hợp hai latent này thành một biểu diễn chung cho trạng thái hiện tại.

Trong quá trình rollout, bản đồ chỉ cần được encode một lần ở đầu episode. Model M nhận biểu diễn chung và action, nhưng chỉ cần dự đoán sự thay đổi của latent agent, cùng với reward và termination như trước.

Latent agent vừa được dự đoán sau đó được kết hợp với latent bản đồ ban đầu để tạo biểu diễn cho bước tiếp theo.

<picture>
  <source media="(max-width: 720px)" srcset="docs/images/fold/future-compact.svg">
  <img src="docs/images/fold/future.svg" alt="Giả thuyết tách latent bản đồ khỏi latent agent">
</picture>

<details>
<summary>Sơ đồ dạng văn bản</summary>

```text
Static map latent ───────────────────────────┐
       │                                    │
       ▼                                    ▼
 Combined latent                      Combined latent
       │                                    ▲
       ▼                                    │
    Model M ────────► Predicted agent latent
       ▲
       │
     Action
```

</details>

Như vậy, Model M không còn phải vừa dự đoán sự thay đổi của môi trường, vừa cố gắng bảo toàn những thông tin vốn không thay đổi. Tôi muốn xem liệu cách biểu diễn này có thể giảm sai số tích lũy trong quá trình rollout hay không.

> Đây vẫn là một giả thuyết cần được kiểm chứng bằng thực nghiệm.

### Long-term direction

Về lâu dài, tôi muốn mở rộng môi trường hiện tại thành một môi trường có nhiều agent.

Thay vì chỉ là những vật cản tĩnh, các vật cản có thể trở thành những agent có khả năng di chuyển, tấn công, học hành vi của đối phương và xây dựng world model của riêng mình.

Khi đó, dynamics của môi trường không còn chỉ phụ thuộc vào action của một agent, mà còn phụ thuộc vào policy của những agent khác. Nếu các policy này liên tục thay đổi trong quá trình học, world model cũng phải học cách thích nghi với những thay đổi đó.

Một trong những câu hỏi tôi muốn tìm hiểu là làm thế nào để giảm sai số tích lũy trong quá trình rollout của model-based multi-agent reinforcement learning.

Môi trường grid hiện tại là bước đầu tiên để tôi tìm hiểu vấn đề này.

## <img src="docs/images/fold/icon-ai.svg" width="31" alt="">AI Use

Tôi tự thiết kế và triển khai các thành phần machine learning cốt lõi của dự án trong quá trình tìm hiểu về World Models và Reinforcement Learning, bao gồm Model V, Model M, Controller và các training pipeline tương ứng.

Trong suốt quá trình thực hiện dự án, tôi sử dụng AI để hỗ trợ tìm hiểu các khái niệm, thảo luận về kiến trúc model, debug và phân tích shape cũng như các phép toán trên tensor. Song song với đó, tôi dùng AI để hỗ trợ tôi trong việc viết README và docstrings, bước chau chuốt cuối cùng vẫn do tôi tự tay thực hiện.

Phần giao diện đồ họa Reality & Dream chủ yếu được triển khai bởi OpenAI Codex dựa trên những đặc tả, yêu cầu chức năng, định hướng thiết kế và phản hồi của tôi qua từng lần chỉnh sửa.

Tôi lựa chọn cách phân chia công việc này vì mục tiêu chính của dự án là tìm hiểu về World Models và Reinforcement Learning.

## <img src="docs/images/fold/icon-files.svg" width="31" alt="">Project structure

```text
world-model-grid/
├── src/
│   └── world_model_grid/
│       ├── config.py
│       ├── env.py
│       ├── collect_data.py
│       ├── model_v.py
│       ├── model_m.py
│       ├── dream_train.py
│       ├── evaluate.py
│       ├── graphic.py
│       └── graphic_ui/
├── graphic.py
├── tests/
│   ├── graphic_ui.test.mjs
│   ├── measure_graphic.py
│   ├── report_graphic.py
│   ├── test_env.py
│   ├── test_graphic.py
│   └── test_report_graphic.py
├── docs/
│   ├── experiments/
│   ├── archive/
│   ├── images/
│   └── graphic-demo.md
├── data/
├── weights/
├── CHECKPOINT.md
└── README.md
```

---

<p align="center">
  <a href="docs/graphic-demo.md">Hướng dẫn demo</a>&ensp;
  <a href="CHECKPOINT.md">Kết quả benchmark</a>&ensp;
  <a href="NOTES.md">Nhật ký cá nhân</a>&ensp;
  <a href="#page-top">↑ Đầu trang</a>
</p>
