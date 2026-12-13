# Demo Reality & Dream

**The Beautiful Madness** dựng hai grid 8×8 thành hai bàn triển lãm trong cùng một cảnh Godot 3D. The Reverie có đại sảnh, quầy tiếp tân và hành lang vòm. Golden Hour có quảng trường, cầu thang xoắn và thang máy lơ lửng. Dòng Sông Thời Gian chạy giữa hai bàn. Godot dựng cảnh, xử lý cử chỉ và hiển thị số liệu. Python chạy toàn bộ mô phỏng.

Reality lấy observation từ `GridEnv8x8`, encode bằng Model V và dùng Controller để chọn action. Dream nhận cùng latent ban đầu, dùng Model M để dự đoán bước tiếp theo rồi decode toàn bộ grid. Khi Dream sinh nhiều chim hoặc thiếu chim, cả grid và trạng thái hiển thị đúng kết quả đó.

![Hai bàn 8×8 và Dòng Sông Thời Gian, chụp trực tiếp trong Godot với seed 42.](images/beautiful-madness.webp)

[Video 38 giây ghi trực tiếp từ cửa sổ Godot khi chạy offline với seed 42](media/beautiful-madness.mp4)

## Chuẩn bị checkpoint

Cài **Godot 4.7 bản editor** (đã kiểm thử với 4.7.2). Đặt `godot` hoặc `godot4` vào PATH. Cũng có thể đặt biến môi trường `GODOT_BIN` bằng đường dẫn tuyệt đối tới file thực thi, kể cả file `.exe` trên Windows. Blender 4.3 chỉ dùng khi muốn dựng lại hai model nhân vật. Cài dependencies Python trước khi chạy offline:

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

Lệnh này mở cửa sổ Godot. Trước khi mở cảnh, Godot chạy bước import asset local. Python sở hữu một server loopback riêng trên cổng trống và dừng server khi cửa sổ đóng. Có thể truyền `--model-v`, `--model-m`, `--controller`, `--seed` và `--device cpu`. Tất cả checkpoint, mesh, texture, font và âm thanh đều nằm trên máy.

Client đọc `GET /api/state` khi kết nối và gửi `POST /api/step` hoặc `POST /api/reset` khi cần. Mỗi lúc chỉ có một request đang chờ. Client kiểm tra seed, mode và số bước trước khi áp dụng kết quả. Khi kết nối gián đoạn, **Reconnect** đọc lại snapshot hiện tại. FPS của cảnh và tốc độ suy luận được điều khiển riêng.

## Điều khiển bản 3D

- **Play**, **Step**, **Replay**, **New map**, **Speed** và **Mode** điều khiển hai episode. Independent dùng policy trên state của từng thế giới. Synchronized dùng chung action của Reality. Nhấn **Space** để chạy hoặc tạm dừng, **→** để đi một bước, **R** để chạy lại cùng seed và **N** để đổi map. Sau khi nhấn Replay, nút Step sáng lại khi cảnh đã nhận xong trạng thái ban đầu.
- **Perspective**, **Side**, **Reality close** và **Dream close** cho xem bàn từ những góc khác nhau. **Inspection** chuyển sang camera trực giao, hiển thị chỉ số hàng và cột từ 0 đến 7 và tạm ngừng tương tác trình diễn.
- **Ambience** bật hoặc tắt hoạt động của khung cảnh. **Audio** bật tiếng chuông trong không gian. **Light** giảm độ phân giải render và số hạt dòng thời gian. **Enamel** và **Matte** thay chất liệu quân trên bàn.
- Concierge có thể nhấc một Piggie ở ô với tới được khi đang Pause. Vòng kim loại đánh dấu ô gốc. Bấm Step hoặc Replay trả quân về ngay. SoulGlad nhìn theo Red trên grid Dream và tì tay vào mép bàn. Chuyển động của bệ, tay và bóng đổ được tính trong cùng không gian 3D.

![Góc nhìn xiên, góc Inspection với tọa độ 0–7 và hai góc cận cảnh ở seed 42.](images/beautiful-madness-views.webp)

## Tài nguyên bản native

`native/salon.gd` nối snapshot với cảnh và camera. `installation.gd` đặt quân theo hàng và cột. `cast.gd` điều khiển các khớp, `districts.gd` dựng kiến trúc và `time_estuary.gd` dựng dòng thời gian. Hai nhân vật GLB được tạo riêng bằng Blender. Có thể dựng lại bằng `blender -b -P native/cast/build_cast.py`. Geometry kiến trúc và vật liệu được tạo trong Godot. Ba tranh bảng hiệu là minh họa gốc tạo bằng OpenAI ImageGen. Đoạn chuông có mã tạo local tại `native/art/make_carillon.py`. Font tiêu đề lấy từ DejaVu Serif. [Giấy phép font](../native/art/FONT-LICENSE.txt)

Chạy `TEST_NATIVE_GODOT=1 uv run pytest -q` để kiểm tra chuỗi snapshot thật. Bộ test này cần Godot cùng ba checkpoint. Sau khi import project, chạy `godot --headless --path native --script res://cast/verify_contacts.gd` để kiểm tra bàn tay chạm đúng mép bệ và Piggie về đúng ô.

### Số đo trên Cloud

Với seed 42, góc Perspective và tốc độ 1×, Godot 4.7.2 chạy bằng Mesa llvmpipe trên CPU cho các số đo dưới đây. Mỗi lần lấy mẫu kéo dài 4 giây sau khi làm nóng cảnh. P95 là thời gian mà 95% số khung hình hoàn thành trong khoảng đó.

| Độ phân giải | FPS trung bình | P95 | P99 |
| --- | ---: | ---: | ---: |
| 1440 × 980 | 11,92 | 89,93 ms | 91,84 ms |
| 1920 × 1080 | 11,84 | 91,57 ms | 97,84 ms |

Cùng hai độ phân giải, góc Inspection đạt lần lượt 34,80 và 37,48 FPS. Mục tiêu 60 FPS vẫn cần kiểm chứng trên máy có GPU.

## Bản legacy — The River of Time

Chạy `uv run graphic.py --legacy` để mở bản pywebview. Lệnh `uv run graphic.py --serve` phục vụ giao diện web và cùng API trên localhost. Trên Linux, bản legacy dùng Qt WebEngine. Windows dùng WebView2, macOS dùng WKWebView. Các tùy chọn sprite dưới đây dành cho bản legacy.

### Ảnh nhân vật riêng

Bấm **Sprites** để chọn chim và ba mẫu heo trên máy. Demo cần đủ bốn ảnh trước khi cho chạy. Mỗi ô chọn đều một trong ba mẫu heo (1/3 mỗi mẫu), dùng chung mẫu cho hai thế giới và giữ nguyên theo seed. Sau khi cắt nền, sprite được phóng vừa cùng khung và căn cùng chân ô. **Trim backgrounds and borders** bỏ phần trắng bên ngoài của ảnh chim và tách phần heo khỏi nền cam. Phần ảnh được giữ lại lấy trực tiếp từ tệp đã chọn. Với PNG đã tách nền, có thể bỏ chọn ô này. Ảnh chọn trong cửa sổ dùng cho lượt mở hiện tại.

Demo tự nạp và cắt nền các ảnh local trong `assets/sprites/` lúc khởi động. Đặt tên các tệp lần lượt là `bird.png`, `pig.png`, `pig-crown.png` và `pig-helmet.png`. JPG, JPEG và WebP cũng được hỗ trợ. Bộ ảnh trong repo dùng tên `red.png`, `pig3.webp`, `pig1.webp` và `pig2.jpg` theo thứ tự trên. Sau khi cắt nền, ảnh nhỏ được nội suy lên tối thiểu 256 px ở cạnh dài. Nhân vật giữ tỉ lệ gốc và cùng khung hiển thị 58 × 52 trên lưới.

Có thể truyền đường dẫn khác qua CLI:

```bash
uv run graphic.py --legacy \
  --bird-image /path/to/bird.png --obstacle-image /path/to/pig.png --cutout-sprites
```

Khi dùng ảnh trong bản trình chiếu công khai, chọn ảnh ông có quyền sử dụng.

### Điều khiển bản legacy

- **Independent (Độc lập)** cho Controller chọn action theo state của mỗi thế giới. Mỗi bên tự dừng khi termination hoặc đủ 100 bước.
- **Synchronized (Đồng bộ)** dùng cùng action từ Reality. Dream có thể dừng trước, còn phần so sánh kết thúc khi Reality hết action.
- Trong **View**, chọn **Perspective** để nhìn xiên hoặc **Overhead** để xem lưới từ trên xuống. Đổi góc nhìn giữ nguyên lượt mô phỏng.
- **Replay** giữ seed và bố cục địa hình. **New Map** đổi seed cho cả hai bên. Đổi chế độ bắt đầu lượt mới với seed hiện tại.
- Bấm **Space** để chạy hoặc tạm dừng, **→** để đi một bước khi đã tạm dừng, **R** để chạy lại, **N** để đổi map và **M** để bật/tắt âm thanh. Điều khiển bằng chuột luôn có sẵn trên thanh công cụ.

### Tổ chức và tài nguyên bản legacy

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
