# Demo Reality & Dream

Demo hiển thị hai grid 8×8 chạy từ cùng seed. Trong **The Midnight Premiere — The River of Time**, bàn Reality nằm trên bệ đồng trong đại sảnh The Reverie, còn bàn Dream là điểm xem giữa quảng trường Golden Hour. Qua góc nhìn **Perspective**, hai bàn cùng độ nghiêng và có thể chuyển sang **Overhead** để đối chiếu từng ô. Dòng Sông Thời Gian chạy giữa hai cảnh. Ánh vàng tụ quanh vòng cơ khí phía Reality rồi tách thành các vệt tím và lam phía Dream.

Khi tạm dừng ở góc nhìn Perspective, nhân viên khách sạn có thể nhấc một Piggie để quan sát rồi đặt lại. Ô gốc vẫn có dấu vị trí. Ở Golden Hour, khách SoulGlad tựa tay vào mép bàn và phản ứng với bước đi hoặc dự đoán vừa xuất hiện. Chuyển động của khách và bệ bàn thuộc phần trình diễn. Khi Dream kết thúc, ánh sáng quảng trường dịu xuống và grid giữ bước cuối để đối chiếu. Giao diện dùng tiếng Anh.

Reality lấy state từ `GridEnv8x8`, encode bằng Model V và dùng Controller để chọn action. Dream nhận latent ban đầu từ cùng observation, sau đó đưa latent dự đoán của Model M sang bước kế tiếp. Mỗi khung Dream vẽ toàn bộ lớp decode được, kể cả khi model sinh thừa heo, thiếu chim hoặc đặt sai vị trí.

## Chuẩn bị checkpoint

Cài dependencies trước khi chạy offline:

```bash
uv sync --locked
mkdir -p weights
```

Đặt ba file local sau trong `weights/`:

| File | Nguồn |
| --- | --- |
| `model_v_parameters.pth` | Checkpoint của encoder đã dùng để train Model M và Controller |
| `model_m_single_parameters.pth` | `tunnlee-uit/World-model-grid-model-m/model-m-single:v3` |
| `controller_parameters.pth` | `tunnlee-uit/World-model-grid-controller/controller:v0` |

Nếu cần tải hai artifact từ W&B, thực hiện riêng bước này lúc có Internet và quyền đọc artifact. `wandb login` cấu hình quyền trên máy chạy lệnh tải.

```bash
uv run wandb artifact get --root weights tunnlee-uit/World-model-grid-model-m/model-m-single:v3
uv run wandb artifact get --root weights tunnlee-uit/World-model-grid-controller/controller:v0
```

## Chạy offline

```bash
uv run graphic.py
```

Lệnh này mở cửa sổ desktop bằng pywebview. Server localhost chạy nền trong cùng tiến trình và dừng khi đóng cửa sổ. Demo ưu tiên cổng 8765 và tự chọn cổng còn trống nếu cổng đó đang bận. `--model-v`, `--model-m` và `--controller` nhận đường dẫn tới file `.pth` nếu các file nằm ngoài `weights/`. Có thể chọn `--device cpu`, `--seed 42` hoặc `--port 8765`.

Trên Linux, demo dùng Qt WebEngine và cần phiên desktop có hiển thị. Windows dùng Microsoft Edge WebView2 Runtime, còn macOS dùng WKWebView có sẵn. Có thể chạy `uv run graphic.py --serve` để phục vụ giao diện qua HTTP khi cần kiểm thử headless.

Mọi file giao diện và font được phục vụ từ máy chủ local. Âm thanh được tổng hợp bằng Web Audio. Khi chạy, `graphic.py` đọc checkpoint local và báo file thiếu ngay lúc khởi động.

### Ảnh nhân vật riêng

Bấm **Sprites** để chọn chim và ba mẫu heo trên máy. Demo cần đủ bốn ảnh trước khi cho chạy. Mỗi ô chọn đều một trong ba mẫu heo (1/3 mỗi mẫu), dùng chung mẫu cho hai thế giới và giữ nguyên theo seed. Sau khi cắt nền, sprite được phóng vừa cùng khung và căn cùng chân ô. **Trim backgrounds and borders** bỏ phần trắng bên ngoài của ảnh chim và tách phần heo khỏi nền cam. Phần ảnh được giữ lại lấy trực tiếp từ tệp đã chọn. Với PNG đã tách nền, có thể bỏ chọn ô này. Ảnh chọn trong cửa sổ dùng cho lượt mở hiện tại.

Demo tự nạp và cắt nền các ảnh local trong `assets/sprites/` lúc khởi động. Đặt tên các tệp lần lượt là `bird.png`, `pig.png`, `pig-crown.png` và `pig-helmet.png`. JPG, JPEG và WebP cũng được hỗ trợ. Bộ ảnh trong repo dùng tên `red.png`, `pig3.webp`, `pig1.webp` và `pig2.jpg` theo thứ tự trên. Sau khi cắt nền, ảnh nhỏ được nội suy lên tối thiểu 256 px ở cạnh dài. Nhân vật giữ tỉ lệ gốc và cùng khung hiển thị 58 × 52 trên lưới.

Có thể truyền đường dẫn khác qua CLI:

```bash
uv run graphic.py \
  --bird-image /path/to/bird.png --obstacle-image /path/to/pig.png --cutout-sprites
```

Khi dùng ảnh trong bản trình chiếu công khai, chọn ảnh ông có quyền sử dụng.

## Điều khiển

- **Independent (Độc lập)** cho Controller chọn action theo state của mỗi thế giới. Mỗi bên tự dừng khi termination hoặc đủ 100 bước.
- **Synchronized (Đồng bộ)** dùng cùng action từ Reality. Dream có thể dừng trước, còn phần so sánh kết thúc khi Reality hết action.
- Trong **View**, chọn **Perspective** để nhìn xiên hoặc **Overhead** để xem lưới từ trên xuống. Đổi góc nhìn giữ nguyên lượt mô phỏng.
- **Replay** giữ seed và bố cục địa hình. **New Map** đổi seed cho cả hai bên. Đổi chế độ bắt đầu lượt mới với seed hiện tại.
- Bấm **Space** để chạy hoặc tạm dừng, **→** để đi một bước khi đã tạm dừng, **R** để chạy lại, **N** để đổi map và **M** để bật/tắt âm thanh. Điều khiển bằng chuột luôn có sẵn trên thanh công cụ.

## Tổ chức và tài nguyên

`graphic.py` nạp checkpoint, quản lý vòng đời hai episode và phục vụ các file local. `graphic_ui/app.js` quản lý điều khiển và HUD, `art.js` vẽ grid, sprite và hiệu ứng nhân vật, `installations.css` đặt phép chiếu cho hai grid, `style.css` dàn cảnh và ánh sáng, `time-river.js` ghép lớp cơ khí và dòng thời gian, `salon-visitors.js` điều phối cử chỉ của khách theo vị trí trên hai bàn, `carnival-motion.js` diễn bảng hiệu, `reverie-motion.js` vẽ cơ cấu trong đại sảnh, còn `audio.js` phát âm thanh sự kiện. WebView dùng một bộ đếm thời gian riêng cho các bước mô phỏng và `requestAnimationFrame` cho phần vẽ.

Địa hình, biểu cảm và âm thanh là tài nguyên tự tạo cho demo. Hai khung cảnh và hai khách chính là minh họa tạo riêng cho demo bằng OpenAI ImageGen. Sprite chim và heo được nạp từ tệp local. Font local là DejaVu Sans và DejaVu Serif dạng WOFF đã rút gọn. [Giấy phép font](../src/world_model_grid/graphic_ui/FONT-LICENSE.txt)

Bốn sprite Angry Birds đã có trong thư mục `assets/sprites/` từ commit `0df3e97`. Repo chưa có thông tin giấy phép phân phối cho các ảnh đó. Khi đóng gói hoặc phân phối lại demo, dùng các sprite có quyền phân phối. Thư mục này cũng hỗ trợ ảnh thay thế trên máy.

Module đồ họa được triển khai với sự hỗ trợ trực tiếp của Codex. Core World Model do tác giả dự án xây dựng với sự hỗ trợ học tập và trao đổi kỹ thuật từ AI.

## Kiểm thử

`uv run --offline --no-sync pytest -q` kiểm tra các luật môi trường và vòng đời Reality/Dream, gồm hai chế độ, action tách nhau sau bước đầu, thứ tự kết thúc, giữ nguyên điểm khi episode đã dừng và va chạm đúng bước 100. Kiểm thử giao diện trên Chromium sử dụng server local và chặn mọi request ngoài localhost. Phần đánh giá khả năng sống sót của Controller đã train trên grid thật là một bước đánh giá riêng.

Với Model V epoch 216, Controller đã tải về và seed 42, mình đã thử cả hai chế độ với hai checkpoint Model M. Khi dùng checkpoint single-step, Reality sống đủ 100 bước ở cả hai chế độ. Dream dự đoán termination ở bước 21 trong chế độ độc lập và bước 15 trong chế độ đồng bộ. Đây là kết quả một seed dùng để kiểm tra demo.

Có thể dùng checkpoint rollout đã tải để so sánh, trong khi giữ cùng Model V, Controller và seed:

```bash
uv run graphic.py \
  --model-m weights/model_m_rollout_parameters.pth --seed 42
```
