# The Midnight Fold

`uv run graphic.py` mở cửa sổ desktop 2D để quan sát một Controller trên hai grid 8×8. Trên mặt bàn đá trong The Reverie, Reality hiển thị observation của `GridEnv8x8`. Bên kia dòng sông thời gian, Golden Hour phản chiếu kết quả Model V decode từ latent của Dream. Số chim và vật cản có thể khác nhau ngay từ bước 0.

## Chuẩn bị checkpoint

Cài dependencies một lần khi có mạng. Trên Linux, demo ưu tiên Chromium hoặc Chrome ở chế độ cửa sổ ứng dụng với profile tạm riêng. Nếu thiếu trình duyệt, pywebview dùng Qt WebEngine. Windows ưu tiên Chrome ở chế độ cửa sổ ứng dụng và dùng WebView2 dự phòng. macOS dùng WKWebView. Cài sẵn runtime tương ứng trên máy.

```bash
uv sync --locked
mkdir -p weights
```

Đặt ba file local sau trong `weights/`.

| File | Nguồn |
| --- | --- |
| `model_v_parameters.pth` | Epoch 216 của run 231 epoch, trọng số vật cản mũ 0.75. Dùng đúng file của tác giả đã dùng để encode dữ liệu train Model M. |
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

Trên Windows, dòng `Chrome App Mode` trong terminal cho biết demo đang mở Chrome với hồ sơ tạm riêng. Nếu Chrome thiếu hoặc không khởi động được, terminal sẽ in `WebView2`. Để so sánh với Chrome dùng hồ sơ cá nhân, chạy `uv run graphic.py --serve` rồi mở địa chỉ in trong terminal.

Mặc định dùng seed 42 và Model M single. Để so sánh với bản rollout, chọn tệp riêng.

```bash
uv run graphic.py --model-m weights/model_m_rollout_parameters.pth --seed 42 --device cpu
uv run graphic.py --serve --port 8765
```

Có thể đổi đường dẫn bằng `--model-v`, `--model-m` và `--controller`. Hai model dùng key `model`, Controller dùng `best_w` và `best_b`. Kiểm tra tên file thực sau khi tải. Không cần đăng nhập W&B lúc chạy. Giữ checkpoint ngoài Git.

Cửa sổ dùng server ở `127.0.0.1`, ưu tiên cổng 8765 và tự chọn cổng trống khi cổng mặc định đã bận. Đóng cửa sổ sẽ dừng server. Với `--serve`, mở địa chỉ in ra trong terminal và dừng bằng Ctrl+C.

## Quan sát hai episode

- **Play / Pause** (Space), **Step** (→), **Replay** (R, giữ seed) và **New Map** (N, đổi seed). Một bước ở 1× cách bước kế tiếp khoảng 640 ms. Chọn 0.5×, 1×, 2× hoặc 4× để đổi nhịp. Pause dừng suy luận, cảnh nền vẫn diễn. Nút hình gió giảm chuyển động. **Audio** (M) mặc định tắt.
- **Independent** cho Controller chọn action từ latent riêng của từng cõi. **Synchronized** dùng action của Reality cho cả hai. Đổi mode bắt đầu lại với cùng seed. Khi Reality dừng trước trong Synchronized, Dream đang chạy nhận `cutoff`. Nếu chỉ một bên dừng trong Independent thì số liệu và grid cuối của bên đó được giữ đến khi bên kia kết thúc.
- **Perspective / Overhead** đổi phép chiếu tại chỗ. Hàng và cột đánh số từ 0 đến 7 trong Overhead. Ở cửa sổ hẹp, kéo xuống để xem Dream. Khi hai bên đều dừng, thanh tổng kết lấy Dream trừ Reality.
- Reality chọn action qua encoder và Controller rồi gọi `env.step`. Risk là dự báo một bước của Model M. Chỉ Reality có va chạm thật. Dream dùng latent khởi đầu từ cùng observation, sau đó lấy next latent của Model M cho bước kế tiếp. Decoder chỉ phục vụ hiển thị. Termination dùng `logit > 0` và được ưu tiên ở bước 100. Reward và total hiển thị làm tròn hai chữ số thập phân, rê chuột để đọc giá trị gốc.
- Xem snapshot bằng `GET /api/state`. Client dùng `POST /api/step` với JSON `{}` và `POST /api/reset` với JSON `{"seed":42,"mode":"independent"}`. Mỗi grid dùng 0 cho ô trống, 1 cho heo và 2 cho Red. Mỗi server giữ một cặp episode.

### Đọc sai lệch trong Synchronized

**Show Discrepancy** bật mặc định. Trên bàn Dream, viền đỏ có dấu cộng chỉ Piggy thừa, bóng mờ viền xanh nét đứt có dấu trừ chỉ Piggy thiếu. Ô viền vàng chỉ khác biệt giữa Red và ô trống. Trường hợp agent thay thế Piggy hoặc ngược lại chỉ tính vào nhóm Piggy. Tắt lớp này để xem grid giải mã ban đầu. Independent không có lớp đánh dấu hay phép đo sai số.

**State discrepancy** là số ô khác nhãn chia cho 64. Ở bước 0, sai số đến từ tái dựng của Model V. Các bước sau bao gồm sai số rollout và giải mã. Dòng vàng trôi đều ở bờ Reality. Độ mở các nhánh sáng phía Dream tăng theo căn bậc hai tỷ lệ ô lệch, có nội suy chuyển động. Trong Independent chuyển động chỉ mang tính trang trí. Nếu Dream dừng sớm, khi Reality đi tiếp lớp so sánh tắt và lịch sử dừng tại bước chung cuối cùng.

**Research View** tạm dừng phát. Di chuột, chạm hoặc dùng phím mũi tên trên biểu đồ để xem số ô lệch và tỷ lệ tại từng bước. Esc đóng biểu đồ.

**P(terminate)** là sigmoid của logit Model M cho action đã thực hiện, dùng latent từ observation trước action bên Reality hoặc latent trước action bên Dream. Bước 0 chưa có action. Cảnh báo trên bàn dành cho action tiếp theo. Nhãn trạng thái cho biết kết quả của environment hoặc dự đoán của Dream.

## Ảnh và âm thanh

`assets/sprites/` hỗ trợ PNG, JPEG và WebP. Thứ tự tên ưu tiên là `bird` / `red`, `pig` / `pig3`, `pig-crown` / `pig1` và `pig-helmet` / `pig2`. Có thể truyền `--bird-image`, `--obstacle-image` và `--cutout-sprites`. Bấm **Sprites** để thay từng ảnh trong cửa sổ hiện tại. Ảnh không gửi lên server. Có thể bỏ chọn cắt nền với ảnh đã xử lý. Cùng seed và ô dùng chung biến thể heo ở cả hai cõi.

Bốn ảnh local đã có từ trước thuộc chủ sở hữu tương ứng. Repo chưa ghi nhận quyền phân phối lại các ảnh này. Bản này dùng trực tiếp đường dẫn cũ. Tranh nền `panorama.webp` là minh họa gốc tạo bằng OpenAI ImageGen cho demo. Mặt bàn, chuyển động, biểu tượng và hiệu ứng được dựng bằng Canvas, CSS và SVG. Web Audio tổng hợp âm thanh tại chỗ. [Giấy phép font DejaVu](../src/world_model_grid/graphic_ui/FONT-LICENSE.txt)

## Kiểm tra demo

```bash
uv run pytest -q
node --test tests/graphic_ui.test.mjs
```

Các test Python kiểm tra riêng va chạm biên, va chạm heo, ưu tiên termination ở bước 100, hai chế độ, các trường hợp kết thúc sớm và vòng đời server. Các tình huống dùng `ScriptedModels` là dữ liệu kiểm thử. Ba test Node kiểm tra chân sprite, quy tắc ghép cặp thoại và biến thể heo. Lượt kiểm tra dùng Node 24.

### Đối chiếu với bản 2D cũ

Đã đối chiếu 4.478 snapshot của 52 episode với `9eabe18` trên CPU. Mỗi cấu hình dùng 13 seed, gồm 0, 42, 1, 2, 3, 5, 9, 17, 41, 48, 68, 99 và 175. Cả hai mode và hai bản Model M đều dùng cùng Model V epoch 216 và Controller do tác giả cung cấp. Toàn bộ grid, action, reward, total, step, trạng thái, risk, dữ liệu va chạm và latent Dream sau mỗi bước đều khớp. Các ca dưới đây chỉ dùng để kiểm tra hồi quy.

| Model M | Seed | Mode | Reality | Dream |
| --- | ---: | --- | --- | --- |
| Single | 0 | Independent | Đụng heo ở bước 2 | Dự đoán kết thúc ở bước 3 |
| Single | 0 | Synchronized | Đụng heo ở bước 2 | Cutoff ở bước 2 |
| Single | 42 | Independent | Sống đủ 100 bước | Dự đoán kết thúc ở bước 21 |
| Single | 42 | Synchronized | Sống đủ 100 bước | Dự đoán kết thúc ở bước 15 |
| Rollout | 42 | Independent | Sống đủ 100 bước | Dự đoán sống đủ 100 bước |
| Rollout | 42 | Synchronized | Sống đủ 100 bước | Dự đoán kết thúc ở bước 12 |

### Đo trên cửa sổ Chromium

Trên Linux, mở server riêng với bộ single rồi chạy script trong terminal thứ hai. Script cần Playwright cho Python và Chromium hoặc Chrome trên PATH. Việc chuẩn bị Playwright có thể cần Internet một lần. Demo không phụ thuộc Playwright.

```bash
uv run graphic.py --serve --port 8765

# Terminal thứ hai
uv run --with playwright python tests/measure_graphic.py --port 8765 --output /tmp/grid-frames
```

Thêm `--mode synchronized` để đo với lớp sai lệch bật. Mỗi lần đo dùng thư mục output mới. Script reset server về seed 42, mặc định chạy Independent với âm thanh và chuyển động bật, sau đó dùng seed 0 để kiểm tra va chạm. Giữ cửa sổ hiển thị suốt lượt đo. Có thể truyền `--software` cho script để so sánh khi buộc Chromium dựng bằng CPU. `report.json` chứa số đo tổng hợp. Mỗi dòng dữ liệu trong các mảng JSON còn lại ghi thời gian từ đầu mẫu, khoảng cách giữa hai callback tính bằng ms, bước Reality và bước Dream.

Để đối chiếu nhiều lần chạy đã lưu, dùng `python tests/report_graphic.py /tmp/grid-frames` và thêm các thư mục khác sau đường dẫn đầu tiên. Công cụ xuất CSV, kiểm tra lại `report.json` và xét ngưỡng 60 FPS trước khi làm tròn. P95/P99 đo khoảng giữa hai mốc rAF. Do độ phân giải đồng hồ, một nhịp đều vẫn có thể xen kẽ 16,6 và 16,7 ms. Cột `over_16_67_ms` đếm ngưỡng thô. Cột `over_25_ms` cho biết các khoảng dài hơn 1,5 chu kỳ 60 Hz. Để xác định thời gian CPU hay thời điểm trình chiếu cần trace riêng. Hai cửa sổ kết thúc lấy từ 4×, tránh cộng trùng khi thống kê toàn bộ lượt đo.

### Đo trên máy Linux dùng Xorg ảo

Giữ nguyên phiên desktop khi đo trên màn hình thật. Với máy CI đã cấu hình driver `dummy` cho Xorg, hãy chạy Xorg và Chromium trong cùng một phiên shell và cùng IPC namespace. Khi đó trình duyệt có thể dùng MIT-SHM để chuyển khung hình. Nếu chỉ dùng chung socket X11, trình duyệt có thể phải sao chép toàn bộ khung qua socket. `xdpyinfo` chỉ xác nhận máy chủ có hỗ trợ MIT-SHM. Để kiểm tra việc sử dụng thực tế, xem `ipcs -m` trong cùng phiên khi Chromium đang chạy và đối chiếu kích thước vùng nhớ với cửa sổ, cột `nattch` từ 2 trở lên.

Ví dụ sau dùng màn hình ảo riêng `:89` khi số này còn trống và server demo đã chạy ở cổng 8765. Kiểm tra dòng có dấu `*` của `xrandr` để ghi nhận tần số đang dùng. Dùng thư mục kết quả mới cho mỗi lượt.

```bash
(
  set -eu
  umask 077
  tmp=$(mktemp -d)
  export DISPLAY=:89 XAUTHORITY="$tmp/auth"
  touch "$XAUTHORITY"
  xauth add "$DISPLAY" . "$(mcookie)"
  Xorg "$DISPLAY" -nolisten tcp -noreset -auth "$XAUTHORITY" >"$tmp/xorg.log" 2>&1 &
  server=$!
  trap 'kill "$server" 2>/dev/null || true' EXIT
  for i in {1..50}; do
    kill -0 "$server"
    if xrandr --current >"$tmp/modes" 2>/dev/null; then break; fi
    sleep .1
  done
  grep '[*]' "$tmp/modes"
  uv run --with playwright python tests/measure_graphic.py --port 8765 \
    --mode synchronized --output "$tmp/synchronized"
  echo "$tmp/synchronized"
)
```

Nếu ổ đĩa của máy ảo có độ trễ cao và `/dev/shm` còn nhiều dung lượng, có thể đặt `TMPDIR=/dev/shm` cho tiến trình chạy demo hoặc benchmark. Python sẽ tạo profile Chromium tạm trên RAM. Kiểm tra trước bằng `df -h /dev/shm`, đặc biệt trong container có vùng nhớ chung nhỏ. Thư mục này tự xóa khi đóng cửa sổ. Đây là tùy chọn riêng với MIT-SHM. Ghi lại vị trí profile và giữ nguyên khi so sánh hai phiên bản.

Ghi lại tần số, viewport, DPR, chế độ dựng hình và cấu hình bộ nhớ khi so hai phiên. FPS tính từ tất cả khoảng cách giữa các callback `requestAnimationFrame`. Kiểm tra thêm `max_ms` và `over_25_ms` để nhận ra các khung trễ ngay cả khi FPS trung bình cao.

### Kết quả trên máy Cloud Linux

Bản giao diện `7a0b90a` chạy trên Debian 13, CPU AMD EPYC 9V74 giới hạn 2 vCPU, không có GPU phần cứng. Chromium 156.0.8078.79 ở chế độ app, màn hình 1364×1024, 60,01 Hz. Cửa sổ mặc định yêu cầu 1260×900, viewport thực 1180×812, DPR 1. Dùng Python 3.14, PyTorch 2.15.0 CPU, các file tác giả cung cấp gồm Model V epoch 216, Model M single epoch 98 và Controller. Tất cả hiệu ứng bật, Independent, Perspective. Đo riêng với lượt ghi hình.

Bảng dưới ghi nhịp callback `requestAnimationFrame` ở lượt Chromium mặc định, chưa đo thời điểm compositor đưa từng frame lên màn hình. Hai hàng kết thúc là phần trích trong mẫu 4×. Hai cột cuối đếm khoảng frame dài hơn ngưỡng.

| Pha | Giây | Bước cuối Reality / Dream | FPS | p95 ms | p99 ms | >25 ms | >50 ms |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Idle | 10,01 | 0 / 0 | 57,82 | 16,8 | 49,9 | 10 | 2 |
| 1× | 12,01 | 19 / 19 | 57,02 | 16,8 | 33,4 | 16 | 5 |
| 4× | 20,01 | 100 / 21 | 56,82 | 16,8 | 50,0 | 32 | 9 |
| Dream kết thúc | 1,70 | 30 / 21 | 58,25 | 16,8 | 49,9 | 2 | 0 |
| Reality đạt 100 | 3,10 | 100 / 21 | 58,72 | 16,8 | 50,0 | 2 | 0 |
| Va chạm, seed 0 | 4,02 | 2 / 3 | 57,77 | 16,8 | 33,3 | 8 | 0 |

15 giây đầu ở 4× đạt 56,02 FPS, Reality đi được 93 bước. Kết quả còn dao động. Một lượt có truy vấn WebGL nhận diện SwiftShader đạt 56,42 / 51,36 / 53,72 FPS ở Idle / 1× / 4×. Lượt ép dựng bằng CPU đạt 55,42 / 56,85 / 58,41 FPS. Chưa đạt 60 FPS ổn định. Chưa đo trên RTX 5080, Windows hay macOS.

Đã kiểm tra 844 lần hiển thị với cả hai góc nhìn, đối chiếu 108.032 ô và 19.790 vị trí sprite với chuyển động giảm để đọc tọa độ chân. Không có lỗi JS hoặc request ra ngoài localhost trong lượt này. Đã kiểm tra đổi mode, đổi map liên tiếp, Replay, ảnh thay thế và bố cục từ 320 đến 1920 px. Đã thử đóng cửa sổ khi 8765 bận và xác nhận cổng phụ được giải phóng.
