# Làm tiếp · Reality & Dream

**Điểm dừng** — `graphic-demo`, mã đã đo [00981da](https://github.com/Tunnlee/world-model-grid/commit/00981da233527d9a5b81549b13bdea00e6b2b276). Đã push nhánh này. `main` đang ở `721b2e7`, chưa nhận loạt tối ưu mới. Kiểm tra `git status -sb` và `git log -3 --oneline` trước khi tiếp tục.

**Mục tiêu còn mở** — 60 FPS ổn định trong mọi pha. Giữ panorama, bố cục Midnight Fold, DPR, chuyển động, mật độ hiệu ứng, hành vi Controller và cách đo. Không vẽ luân phiên hai thế giới. Chỉ so sánh sai lệch khi Synchronized còn cùng bước.

**Lần tới** — đọc file này, kiểm tra Git và giữ cách chạy Xorg bên dưới. Còn bốn pha 60 Hz. Ưu tiên Synchronized 1×, sau đó pha chờ và 4× của Synchronized, 1× của Independent. Ghi thời gian từng luồng Chromium (renderer, compositor, GPU process) và thời gian chờ CPU quanh khung trễ. Có thể dùng `/proc/<pid>/task/<tid>/schedstat` trên máy hỗ trợ. Đối chiếu trên máy có GPU và màn hình 60 Hz thật khi có điều kiện. Không quy mọi lần trễ cho máy ảo.

- **Quan trọng** — Xorg và Chromium phải dùng chung IPC namespace để dùng được MIT-SHM. Ở cloud này hãy khởi động cả hai trong cùng lệnh shell như [hướng dẫn Xorg](docs/graphic-demo.md#đo-trên-máy-linux-dùng-xorg-ảo). Giữ Xorg riêng của demo, đừng chọn màn hình desktop của người dùng. Đã xác nhận hai vùng 6.804.000 byte với `nattch=2`. Tách Xorg sang lệnh khác từng làm Chromium phải sao chép khung qua socket. Vẫn giữ cùng màn hình ảo 1364×1024, cùng viewport và cùng cách tính FPS.
- Chỉ benchmark pha chịu ảnh hưởng, ưu tiên 60 Hz. Chỉ dùng 120 Hz để chẩn đoán hoặc chạy cả hai bộ khi nghiệm thu cuối. Giữ mọi khoảng trễ. Commit từng mốc rồi kiểm tra. Push `graphic-demo` trước. Giữ lịch sử hai nhánh khi merge.
- Lần này thu hẹp lớp chứa thoại và huy hiệu, giữ mô tả trợ năng trên canvas. Lớp nền dòng sông nhận mặt nạ mờ lúc resize, vẫn giữ canvas chuyển động riêng. Sprite dùng bitmap bất biến cho cả sáu mảnh. Khi chỉ Red di chuyển, giữ lại bóng chướng ngại Reality và cập nhật vị trí thoại nếu bị che. Không đổi panorama, bố cục, logic mô hình hay script đo trong repo.
- Đã qua 26 test Python, 8 test JS và kiểm tra trình duyệt về overlay, Research View, hai góc nhìn, giảm chuyển động, reset, hai chế độ và kết thúc sớm. Kiểm tra ảnh của 36 lớp canvas và 4 ảnh dòng sông đều khớp từng pixel với mốc so sánh. Thay đổi phân lớp DOM gây khác biệt nhỏ ở rìa một số huy hiệu và bóng thoại. Các thử nghiệm cũ ghi tại `git show 774ecb3:CHECKPOINT.md`.

## Kết quả đã lưu

**60 Hz đạt 8/12 pha từ 60 FPS trung bình** (lần trước 1/12). 13 khoảng trên 25 ms trong bốn cửa sổ đo độc lập của hai chế độ cộng lại. Khoảng dài nhất 99,9 ms. CPU steal toàn máy lần lượt 4,71% và 3,62%. 120 Hz đạt 12/12, vẫn có khung trễ. Cả cách chạy Xorg, mã ứng dụng và tải máy đều khác lần trước.

Lượt chẩn đoán Synchronized 1× riêng sau nghiệm thu đạt 59,597 FPS, 5 khoảng 33 ms. Trong các khoảng này, tiến trình quan sát mỗi 2 ms chỉ ghi nhận độ trễ tối đa khoảng 7 ms. Không thấy cgroup bị throttle trong mẫu. Chưa xác định được nguyên nhân chung. Không thay số nghiệm thu bằng số đo riêng.

| Hz | Chế độ | Chờ | 1× | 4× | Kết Dream | Kết Reality | Va chạm |
|---|---|---:|---:|---:|---:|---:|---:|
| 60 | Synchronized | 59.015 | 59.180 | 59.814 | 60.014 | 60.015 | 60.013 |
| 60 | Independent | 60.014 | 59.680 | 60.013 | 60.014 | 60.013 | 60.013 |
| 120 | Synchronized | 119.306 | 118.006 | 118.156 | 116.279 | 117.337 | 117.010 |
| 120 | Independent | 119.705 | 117.923 | 117.206 | 119.381 | 119.673 | 119.256 |

Chromium 156, Xorg 1364×1024, viewport 1260×844, DPR 1, 3 vCPU với hạn mức 2 CPU, không GPU. Số trên là FPS trung bình theo requestAnimationFrame, hai pha kết thúc trích từ 4×. Giữ nguyên phép đo trong `tests/measure_graphic.py`. Bản chạy cloud dùng thiết lập sandbox mặc định của Playwright vì môi trường không hỗ trợ cấu hình SUID của script gốc.

**Tải thử** — chạy đủ Model V, Model M, Controller và GridEnv8x8. Thiếu checkpoint huấn luyện nên dùng trọng số khởi tạo CPU PyTorch 2.16, `torch.manual_seed(3316)` trước `ModelV(), ModelM(), Controller()` theo đúng thứ tự. Seed môi trường 42 đi 100 bước, Dream dừng ở 12/11 bước (Synchronized/Independent), seed 0 va chạm bước 2. Không suy diễn chất lượng model từ lượt này.

## Khởi động lại khi cần

Trong workspace cũ, dữ liệu nằm ở `/workspace/delivery/graphic-demo-00981da/` hoặc giải nén gói cùng tên. Bên trong có `acceptance/` chứa JSON gốc, `untrained/` chứa trọng số thử, script tái tạo và ảnh đối chiếu. Không ghi đè `weights/`. Nếu có checkpoint huấn luyện, xem [hướng dẫn](docs/graphic-demo.md).

```bash
cd /workspace/world-model-grid
D=/workspace/delivery/graphic-demo-00981da
export PYTHONPATH="$PWD/src:$PWD/tests"
/workspace/scratch/test/bin/python graphic.py --serve --port 8948 --device cpu \
  --model-v "$D/untrained/v.pth" --model-m "$D/untrained/m.pth" --controller "$D/untrained/c.pth"
```

Nếu đã đổi máy, dùng `uv run python` thay đường dẫn venv. Đo riêng 1× bằng `reset(page, url, 42, "synchronized")` rồi `summarize(page.evaluate(SAMPLE, [12000, True]))` từ `tests/measure_graphic.py`. Ở máy cũ có sẵn `/workspace/scratch/target1.py` cho pha này. Chỉ chạy lại sau khi có thay đổi liên quan.
