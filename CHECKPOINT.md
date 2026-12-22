# Làm tiếp · Reality & Dream

**Điểm dừng** — `graphic-demo`, mã đã đo [443cc4a](https://github.com/Tunnlee/world-model-grid/commit/443cc4a39dbb62596a11021f0098552325ae0fa2). Đã push nhánh này. `main` đang ở `721b2e7`, chưa nhận loạt tối ưu mới. Kiểm tra `git status -sb` và `git log -3 --oneline` trước khi tiếp tục.

**Mục tiêu còn mở** — 60 FPS ổn định trong mọi pha. Giữ panorama, bố cục Midnight Fold, DPR, chuyển động, mật độ hiệu ứng, hành vi Controller và cách đo. Không vẽ luân phiên hai thế giới. Chỉ so sánh sai lệch khi Synchronized còn cùng bước.

**Lần tới** — chỉ đọc file này. Tập trung vào thời gian ghép hình và xuất khung trong Chromium ở 60 Hz, trước hết ở Synchronized 1×. So sánh cùng lúc với CPU steal trong `/proc/stat` và throttling trong `/sys/fs/cgroup/cpu.stat`. Tách thời gian JS, raster, ghép hình và những khoảng máy ảo bị dừng. Không bỏ mẫu trễ. Nếu có máy GPU và màn hình 60 Hz thật, đối chiếu để xác định giới hạn của máy đo. Chưa có bằng chứng quy được toàn bộ trễ cho máy ảo.

- Tiết kiệm quota. Chỉ đo kịch bản chịu ảnh hưởng. Chỉ dùng 120 Hz để chẩn đoán, dành trọn hai bộ cho nghiệm thu cuối. Giữ mọi khoảng trễ. Commit từng mốc rồi kiểm tra. Push `graphic-demo` trước. Giữ lịch sử hai nhánh khi merge.
- Đã gom mỗi thế giới vào một canvas, tái dùng nền bàn, bóng, sprite theo hàng, viền Path2D theo phép chiếu. Giữ sáu mảnh vỡ và 28 sao. Chỉ dùng lớp riêng lúc kết thúc nếu cần che huy hiệu. Demo CPU dùng một luồng PyTorch. Worker và chia đèn thành nhiều lớp DOM từng chậm hơn trên máy này.
- `fe3feb7` lưu viền theo ô ở tọa độ pixel thiết bị. `7b372dc` dùng chung phép biến đổi sáu mảnh trong từng bước, giữ độc lập hai đợt phân rã chồng nhau ở 4×, tái dùng đường viền đèn và bỏ sao chép vùng trong suốt phía trên bàn. Xem `cast.js`, `discrepancy.js`, `theatre.js` trong `src/world_model_grid/graphic_ui/`. Đã hoàn tác thử nghiệm gộp lớp dòng sông vì ảnh 390 px lệch màu.
- Đo riêng khi cache đã nóng, Dream bước 4 có 50 đối tượng và 15 đối tượng đang phân rã. Trung vị dựng lại nền từ 3,6 còn 0,9 ms, vẽ cả Dream từ 3,8 còn 3,4 ms. So với `fed6f93`, 36 ảnh lớp vẽ ở bước 4 và 12, hai góc nhìn, DPR 1/1,25/2 cho thấy Reality trùng từng pixel, Dream lệch tối đa 3/255 mỗi kênh. Trên máy này có `/workspace/scratch/micro.py`, `cost.py`, `still.py` và `scan.py`. Trace 4 giây trước tối ưu ghi nhận Display::DrawAndSwap trung bình 10,46 ms. Tránh dùng số đo khi đang trace làm FPS nghiệm thu.
- Đã qua 26 test Python, 7 test JS và kiểm tra trình duyệt về overlay, Research View, hai góc nhìn, giảm chuyển động, reset, hai chế độ và kết thúc sớm.

## Kết quả đã lưu

**60 Hz mới đạt 1/12 pha từ 60 FPS trung bình.** Ở 120 Hz cả 12 pha vượt 60 FPS trung bình, vẫn có khung trễ. So với lần trước, Synchronized 1× ở 60 Hz giảm từ 57,350 xuống 55,602 FPS. Chưa xác nhận cải thiện FPS toàn ứng dụng. Mức CPU steal toàn máy trong hai lượt 60 Hz lần lượt là 10,93% và 8,79%. Xem dữ liệu cũ trong `git show e9ccd5e:CHECKPOINT.md`.

| Hz | Chế độ | Chờ | 1× | 4× | Kết Dream | Kết Reality | Va chạm |
|---|---|---:|---:|---:|---:|---:|---:|
| 60 | Synchronized | 56.519 | 55.602 | 57.515 | 58.773 | 59.009 | 57.026 |
| 60 | Independent | 51.526 | 59.098 | 59.264 | 59.395 | 60.011 | 59.017 |
| 120 | Synchronized | 102.832 | 83.862 | 106.560 | 81.430 | 116.016 | 90.564 |
| 120 | Independent | 95.724 | 94.355 | 106.903 | 98.246 | 116.016 | 97.301 |

Chromium 156, Xorg 1364×1024, viewport 1260×844, DPR 1, 3 vCPU với hạn mức 2 CPU, không GPU. Số trên là FPS trung bình theo requestAnimationFrame, hai pha kết thúc trích từ 4×. Giữ nguyên phép đo trong `tests/measure_graphic.py`. Bản chạy cloud dùng thiết lập sandbox mặc định của Playwright vì môi trường không hỗ trợ cấu hình SUID của script gốc.

**Tải thử** — chạy đủ Model V, Model M, Controller và GridEnv8x8. Thiếu checkpoint huấn luyện nên dùng trọng số khởi tạo CPU PyTorch 2.16, `torch.manual_seed(3316)` trước `ModelV(), ModelM(), Controller()` theo đúng thứ tự. Seed môi trường 42 đi 100 bước, Dream dừng ở 12/11 bước (Synchronized/Independent), seed 0 va chạm bước 2. Không suy diễn chất lượng model từ lượt này.

## Khởi động lại khi cần

Trong workspace cũ, dữ liệu nằm ở `/workspace/delivery/graphic-demo-443cc4a/` hoặc giải nén gói cùng tên. Bên trong có `acceptance/` chứa JSON gốc, `untrained/` chứa trọng số thử, script tái tạo và ảnh đối chiếu. Không ghi đè `weights/`. Nếu có checkpoint huấn luyện, xem [hướng dẫn](docs/graphic-demo.md).

```bash
cd /workspace/world-model-grid
D=/workspace/delivery/graphic-demo-443cc4a
export PYTHONPATH="$PWD/src:$PWD/tests"
/workspace/scratch/test/bin/python graphic.py --serve --port 8948 --device cpu \
  --model-v "$D/untrained/v.pth" --model-m "$D/untrained/m.pth" --controller "$D/untrained/c.pth"
```

Nếu đã đổi máy, dùng `uv run python` thay đường dẫn venv. Đo riêng 1× bằng `reset(page, url, 42, "synchronized")` rồi `summarize(page.evaluate(SAMPLE, [12000, True]))` từ `tests/measure_graphic.py`. Ở máy cũ có sẵn `/workspace/scratch/target1.py` cho pha này. Chỉ chạy lại sau khi có thay đổi liên quan.
