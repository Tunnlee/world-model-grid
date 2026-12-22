# Làm tiếp · Reality & Dream

**Điểm dừng** — `graphic-demo`, mã đã đo [d7397b6](https://github.com/Tunnlee/world-model-grid/commit/d7397b6cb036bfa4ebef766c288b44a47bde0dcd). Đã push nhánh này. `main` đang ở `721b2e7`, chưa nhận loạt tối ưu mới. Kiểm tra `git status -sb` và `git log -3 --oneline` trước khi tiếp tục.

**Mục tiêu còn mở** — 60 FPS ổn định trong mọi pha. Giữ panorama, bố cục Midnight Fold, DPR, chuyển động, mật độ hiệu ứng, hành vi Controller và cách đo. Không vẽ luân phiên hai thế giới. Chỉ so sánh sai lệch khi Synchronized còn cùng bước.

**Lần tới** — ưu tiên Synchronized 1× ở 60 Hz. Trên máy này đã quan sát renderer chờ CPU tới 25,8 ms cùng lúc tiến trình quan sát bị ngắt 52 ms. Một lần khác luồng ghép hình Viz bận khoảng 26 ms gần bước 12. Cần tách thời gian chờ CPU khỏi thời gian xử lý Viz và raster bằng trace Chromium quanh bước 12. Đối chiếu trên máy có GPU và màn hình 60 Hz thật khi có điều kiện. Không quy mọi lần trễ cho máy ảo. Đã thử ghim CPU và chuyển riêng dòng sông sang worker, chưa có lợi thế ổn định. Giữ bản vẽ hiện tại.

- **Quan trọng** — Xorg và Chromium phải dùng chung IPC namespace để dùng được MIT-SHM. Ở cloud này hãy khởi động cả hai trong cùng lệnh shell như [hướng dẫn Xorg](docs/graphic-demo.md#đo-trên-máy-linux-dùng-xorg-ảo). Giữ Xorg riêng của demo, đừng chọn màn hình desktop của người dùng. Đã xác nhận hai vùng 6.804.000 byte với `nattch=2`. Tách Xorg sang lệnh khác từng làm Chromium phải sao chép khung qua socket. Vẫn giữ cùng màn hình ảo 1364×1024, cùng viewport và cùng cách tính FPS.
- Chỉ benchmark pha chịu ảnh hưởng, ưu tiên 60 Hz. Chỉ dùng 120 Hz để chẩn đoán hoặc chạy cả hai bộ khi nghiệm thu cuối. Giữ mọi khoảng trễ. Commit từng mốc rồi kiểm tra. Push `graphic-demo` trước. Giữ lịch sử hai nhánh khi merge.
- Lần này lưu lớp gradient kết Dream ở độ phân giải gốc, giữ đủ 28 sao, dùng lại Path2D của chim giấy và các độ lệch cố định trên sông. Giữ kết nối HTTP/1.1 qua nhiều bước rollout. Với cùng seed, 101 phản hồi giống hệt, số kết nối giảm từ 101 xuống 1, trung vị yêu cầu cục bộ giảm từ 1,444 xuống 0,849 ms.
- Đã qua 27 test Python, 9 test JS và kiểm tra trình duyệt. So ảnh riêng lớp kết Dream ở 24 trạng thái, chênh tối đa 2/255 sau nhân alpha. 39 ảnh dòng sông trên nhánh đã đẩy khớp từng pixel với bản trước. Không đổi panorama, bố cục, logic mô hình hay script đo trong repo.

## Nghiệm thu mã d7397b6

**60 Hz đạt 5/12 pha từ 60 FPS trung bình**. Có 21/5.484 khoảng trên 25 ms, dài nhất 99,9 ms. 120 Hz đạt 12/12 trên ngưỡng 60 FPS, vẫn có 33/10.671 khoảng trên 25 ms. Đếm khoảng trễ trên bốn cửa sổ đo riêng mỗi chế độ để tránh đếm lại hai pha kết thúc.

Bản [00981da](https://github.com/Tunnlee/world-model-grid/commit/00981da) từng đạt 8/12 ở 60 Hz, 13/5.500 khoảng trễ. Cả hai bộ dữ liệu đều được giữ. CPU steal toàn máy ở 60 Hz tăng từ 4,71% và 3,62% lên 7,18% và 5,19% theo thứ tự Synchronized và Independent. Hồ sơ Chromium tạm thời lần này nằm trong RAM qua `TMPDIR=/dev/shm`. Chưa thể tách ảnh hưởng của tải máy và thay đổi mã từ hai lần đo này.

| Hz | Chế độ | Chờ | 1× | 4× | Kết Dream | Kết Reality | Va chạm |
|---|---|---:|---:|---:|---:|---:|---:|
| 60 | Synchronized | 59.114 | 58.848 | 59.814 | 60.014 | 60.013 | 58.768 |
| 60 | Independent | 60.013 | 59.930 | 59.463 | 60.014 | 59.682 | 60.014 |
| 120 | Synchronized | 117.807 | 115.091 | 118.855 | 118.750 | 115.684 | 118.255 |
| 120 | Independent | 119.105 | 107.847 | 117.105 | 117.523 | 116.016 | 106.781 |

Chromium 156, Xorg 1364×1024, viewport 1260×844, DPR 1, 3 vCPU với hạn mức 2 CPU, không GPU. Số trên là FPS trung bình theo requestAnimationFrame, hai pha kết thúc trích từ 4×. Giữ nguyên phép đo trong `tests/measure_graphic.py`. Bản chạy cloud dùng thiết lập sandbox mặc định của Playwright vì môi trường không hỗ trợ cấu hình SUID của script gốc.

**Tải thử** — chạy đủ Model V, Model M, Controller và GridEnv8x8. Thiếu checkpoint huấn luyện nên dùng trọng số khởi tạo CPU PyTorch 2.16, `torch.manual_seed(3316)` trước `ModelV(), ModelM(), Controller()` theo đúng thứ tự. Seed môi trường 42 đi 100 bước, Dream dừng ở 12/11 bước (Synchronized/Independent), seed 0 va chạm bước 2. Không suy diễn chất lượng model từ lượt này.

## Thử Web Worker với OffscreenCanvas

Chỉ thử trên bản sao. Giữ cùng thời gian rAF cho cả hai thế giới và dòng sông. Chuyển canvas động một lần, gửi mặt đồng hồ khi đổi kích thước. Mỗi khung gửi số thứ tự, thời gian, cờ giảm chuyển động, cường độ, mốc xung và thời điểm gửi. Đo Synchronized 1× ở 60 Hz theo thứ tự A, B, B, A, mỗi mẫu 12 giây, cùng seed 42. A là mã d7397b6, B chuyển lớp chuyển động của dòng sông sang worker.

| Đo trên mỗi khung | A | B |
|---|---:|---:|
| CPU luồng chính renderer (ms) | 6,929 | 6,569 |
| Thời gian gọi Fold.draw (ms) | 0,307 | 0,068 |
| TaskDuration từ Chromium (ms) | 1,892 | 2,060 |
| CPU worker (ms) | — | 1,961 |
| FPS chung | 59,680 | 59,056 |
| Khoảng trên 25 ms | 2/1.434 | 15/1.419 |

- CPU renderer theo Linux schedstat giảm 0,36 ms/khung (5,2%). Hai lượt B gặp CPU steal cao hơn. Chưa đủ bằng chứng để triển khai worker.
- Cả 1.419 thông điệp đến đúng thứ tự, khớp thời gian, cường độ và xung. Đối chiếu bước của cả hai grid, số ô khác và công thức làm mượt. Khi Dream dừng ở 12 và Reality tiếp tục, xung dừng và cường độ về 0. Independent giữ hiệu ứng nền riêng.
- Trung vị/p95 từ gửi đến lúc worker bắt đầu là 0,10/1,90 ms. Tới lúc phát xong lệnh vẽ là 0,50/2,70 ms, p99 4,60 ms, tối đa 30,10 ms. Một khung vượt 16,67 ms. Không thấy hàng đợi tích tụ. Chưa đo thời điểm pixel thực sự lên màn hình.
- Kiểm tra ảnh riêng phát hiện lệch viền đồng hồ. Bản thử sửa bằng cách cắt trên canvas HTML rồi sao chép khi resize. Trong 48 phép đối chiếu trên hai kích thước và hai chế độ, cường độ khớp 48/48. Ảnh chụp Chromium sau khi sửa khớp 9/10, ảnh đầu ở màn hình hẹp lệch tối đa 3/255 trên 76 pixel. Số hiệu năng B đo trước sửa. Thư mục `worker/` trong gói lưu có cả hai bản thử và log.

## Khởi động lại khi cần

Trong workspace cũ, dữ liệu nằm ở `/workspace/delivery/graphic-demo-d7397b6/` hoặc giải nén gói cùng tên. Bên trong có `acceptance/` chứa JSON gốc, `untrained/` chứa trọng số thử, script tái tạo và ảnh đối chiếu. Không ghi đè `weights/`. Nếu có checkpoint huấn luyện, xem [hướng dẫn](docs/graphic-demo.md).

```bash
cd /workspace/world-model-grid
D=/workspace/delivery/graphic-demo-d7397b6
export PYTHONPATH="$PWD/src:$PWD/tests"
/workspace/scratch/test/bin/python graphic.py --serve --port 8948 --device cpu \
  --model-v "$D/untrained/v.pth" --model-m "$D/untrained/m.pth" --controller "$D/untrained/c.pth"
```

Nếu đã đổi máy, dùng `uv run python` thay đường dẫn venv. Đo riêng 1× bằng `reset(page, url, 42, "synchronized")` rồi `summarize(page.evaluate(SAMPLE, [12000, True]))` từ `tests/measure_graphic.py`. Ở máy cũ có sẵn `/workspace/scratch/target1.py` cho pha này. Chỉ chạy lại sau khi có thay đổi liên quan.
