# Làm tiếp · Reality & Dream

**Điểm dừng** — `graphic-demo`, mã đã đo [fed6f93](https://github.com/Tunnlee/world-model-grid/commit/fed6f934e65b8a7e2fbff5228208d1c3c0cbbf00). Đã push nhánh này. `main` đang ở `721b2e7`, chưa nhận loạt tối ưu mới. Kiểm tra `git status -sb` và `git log -3 --oneline` trước khi tiếp tục.

**Mục tiêu còn mở** — 60 FPS ổn định trong mọi pha. Giữ panorama, bố cục Midnight Fold, DPR, chuyển động, mật độ hiệu ứng, hành vi Controller và cách đo. Không vẽ luân phiên hai thế giới. Chỉ so sánh sai lệch khi Synchronized còn cùng bước.

**Lần tới** — lấy 60 Hz làm chuẩn. Bắt đầu từ Synchronized 1× ở đoạn Dream có khoảng 50 ô khác nhãn. Đo riêng chi phí dựng lại lớp tĩnh và phân rã trong `Realm.prepareFloor`, `Realm.paint` và `Marks.draw`. Đối chiếu với thời điểm máy ảo ngừng cấp CPU trước khi kết luận. Đọc các file này trong `src/world_model_grid/graphic_ui/` khi cần. Không cần đọc lại hội thoại.

- Tiết kiệm quota. Chỉ đo kịch bản chịu ảnh hưởng. Chỉ dùng 120 Hz để chẩn đoán, dành trọn hai bộ cho nghiệm thu cuối. Giữ mọi khoảng trễ. Commit từng mốc rồi kiểm tra. Push `graphic-demo` trước. Giữ lịch sử hai nhánh khi merge.
- Đã gom mỗi thế giới vào một canvas, tái dùng nền bàn, bóng, sprite theo hàng, viền Path2D theo phép chiếu. Giữ sáu mảnh vỡ và 28 sao. Chỉ dùng lớp riêng lúc kết thúc nếu cần che huy hiệu. Demo CPU dùng một luồng PyTorch. Worker và chia đèn thành nhiều lớp DOM từng chậm hơn trên máy này.
- Đã qua 26 test Python, 6 test JS và kiểm tra trình duyệt về overlay, Research View, hai góc nhìn, giảm chuyển động, reset, hai chế độ và kết thúc sớm.

## Kết quả đã lưu

**60 Hz chưa đạt mục tiêu ở tất cả các pha.** Cả 12 pha ở 120 Hz đạt trên 60 FPS trung bình, vẫn có khung trễ.

| Hz | Chế độ | Chờ | 1× | 4× | Kết Dream | Kết Reality | Va chạm |
|---|---|---:|---:|---:|---:|---:|---:|
| 60 | Synchronized | 59.214 | 57.35 | 59.164 | 59.395 | 57.031 | 59.515 |
| 60 | Independent | 59.315 | 59.514 | 59.264 | 56.298 | 58.685 | 59.764 |
| 120 | Synchronized | 94.226 | 94.437 | 110.108 | 101.454 | 118.011 | 90.068 |
| 120 | Independent | 104.017 | 100.184 | 95.114 | 64.333 | 108.703 | 84.577 |

Chromium 156, Xorg 1364×1024, viewport 1260×844, DPR 1, CPU 2 vCPU, không GPU. Số trên là FPS trung bình theo requestAnimationFrame, hai pha kết thúc trích từ 4×. Giữ nguyên phép đo trong `tests/measure_graphic.py`. Bản chạy cloud dùng thiết lập sandbox mặc định của Playwright do thiếu SUID helper.

**Tải thử** — chạy đủ Model V, Model M, Controller và GridEnv8x8. Thiếu checkpoint huấn luyện nên dùng trọng số khởi tạo CPU PyTorch 2.16, `torch.manual_seed(3316)` trước `ModelV(), ModelM(), Controller()` theo đúng thứ tự. Seed môi trường 42 đi 100 bước, Dream dừng ở 12/11 bước (Synchronized/Independent), seed 0 va chạm bước 2. Không suy diễn chất lượng model từ lượt này.

## Khởi động lại khi cần

Trong workspace cũ, dữ liệu nằm ở `/workspace/delivery/graphic-demo-fed6f93/` hoặc giải nén gói cùng tên. Bên trong có `acceptance/` chứa JSON gốc, `untrained/` chứa trọng số thử, script tái tạo và ảnh đối chiếu. Không ghi đè `weights/`. Nếu có checkpoint huấn luyện, xem [hướng dẫn](docs/graphic-demo.md).

```bash
cd /workspace/world-model-grid
D=/workspace/delivery/graphic-demo-fed6f93
export PYTHONPATH="$PWD/src:$PWD/tests"
/workspace/scratch/test/bin/python graphic.py --serve --port 8948 --device cpu \
  --model-v "$D/untrained/v.pth" --model-m "$D/untrained/m.pth" --controller "$D/untrained/c.pth"
```

Nếu đã đổi máy, dùng `uv run python` thay đường dẫn venv. Đo riêng 1× bằng `reset(page, url, 42, "synchronized")` rồi `summarize(page.evaluate(SAMPLE, [12000, True]))` từ `tests/measure_graphic.py`. Ở máy cũ có sẵn `/workspace/scratch/target1.py` cho pha này. Chỉ chạy lại sau khi có thay đổi liên quan.
