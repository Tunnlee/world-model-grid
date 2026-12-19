# The Midnight Fold

`uv run graphic.py` mở cửa sổ desktop 2D để quan sát một Controller trên hai grid 8×8. Trên mặt bàn đá trong The Reverie, Reality hiển thị observation của `GridEnv8x8`. Bên kia những trang sổ đang gấp thành chim giấy, Golden Hour phản chiếu kết quả Model V decode từ latent của Dream. Số chim và vật cản có thể khác nhau ngay từ bước 0.

## Chuẩn bị checkpoint

Cài dependencies một lần khi có mạng. Trên Linux, demo ưu tiên Chromium hoặc Chrome ở chế độ cửa sổ ứng dụng với profile tạm riêng. Nếu thiếu trình duyệt, pywebview dùng Qt WebEngine. Windows dùng WebView2, macOS dùng WKWebView. Cài sẵn runtime tương ứng trên máy.

```bash
uv sync --locked
mkdir -p weights
```

Đặt ba file local sau trong `weights/`:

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

## Ảnh và âm thanh

`assets/sprites/` hỗ trợ PNG, JPEG và WebP. Thứ tự tên ưu tiên là `bird` / `red`, `pig` / `pig3`, `pig-crown` / `pig1` và `pig-helmet` / `pig2`. Có thể truyền `--bird-image`, `--obstacle-image` và `--cutout-sprites`. Bấm **Sprites** để thay từng ảnh trong cửa sổ hiện tại. Ảnh không gửi lên server. Có thể bỏ chọn cắt nền với ảnh đã xử lý. Cùng seed và ô dùng chung biến thể heo ở cả hai cõi.

Bốn ảnh local đã có từ trước thuộc chủ sở hữu tương ứng. Repo chưa ghi nhận quyền phân phối lại các ảnh này. Bản này dùng trực tiếp đường dẫn cũ. Tranh nền `panorama.webp` là minh họa gốc tạo bằng OpenAI ImageGen cho demo. Mặt bàn, chuyển động, biểu tượng và hiệu ứng được dựng bằng Canvas, CSS và SVG. Web Audio tổng hợp âm thanh tại chỗ. [Giấy phép font DejaVu](../src/world_model_grid/graphic_ui/FONT-LICENSE.txt)
