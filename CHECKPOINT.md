<a name="page-top"></a>

[![World Model Grid](docs/images/fold/masthead.svg)](README.md)

<p align="center">
  <a href="README.md">README</a>&ensp;
  <a href="README.md#reality--dream">Reality &amp; Dream</a>&ensp;
  <strong>Tiếng&nbsp;Việt</strong>&nbsp;/&nbsp;<a href="https://github.com/Tunnlee/world-model-grid/blob/english/CHECKPOINT.md">English</a>
</p>

# Làm tiếp · Reality & Dream

<details>
<summary><strong>Mục lục</strong></summary>

- **[Nghiệm thu bàn giao · 23cb816](#nghiệm-thu-bàn-giao--23cb816)**
- **[Mốc trước · d7397b6](#mốc-trước--d7397b6)**
- **[Thử Web Worker với OffscreenCanvas](#thử-web-worker-với-offscreencanvas)**
- **[Khởi động lại khi cần](#khởi-động-lại-khi-cần)**

</details>

> **Khởi động hiện tại** — `uv run graphic.py` tự mở trình duyệt mặc định của hệ điều hành. Trên Windows dùng liên kết HTTP qua `os.startfile`. Đóng tab vẫn giữ server, Ctrl+C trong terminal để dừng. `--serve` chỉ in URL và chạy server. Cửa sổ Chrome App Mode và pywebview chỉ còn ở `--desktop`.

**Kiểm tra** — 46 test Python và 9 test JavaScript đạt. Đã kiểm tra URL cổng động, cả hai chế độ trong Chromium trên Linux, server sau khi đóng tab và Ctrl+C. Kiểm thử Windows mô phỏng lời gọi hệ điều hành. Chưa đo FPS trên Windows. Giao diện, mô phỏng và tài nguyên không đổi. Các kết quả benchmark Linux bên dưới thuộc mốc bàn giao trước.

**Bản bàn giao trước trên graphic-demo** — [23cb816](https://github.com/Tunnlee/world-model-grid/commit/23cb8168306d92abe75b9e46afe7826f31afbb3d) bổ sung công cụ kiểm tra dữ liệu benchmark. Mã chạy, tài nguyên, độ phân giải, hiệu ứng, logic mô phỏng và phép đo giữ nguyên từ d7397b6. Tại thời điểm đo, `main` ở `721b2e7`.

**Kiểm tra bàn giao** — 33/33 test Python, 9/9 test JavaScript. Chromium đã chạy qua cả Independent và Synchronized, reset, kết thúc Dream ở bước 11 và 12 với trọng số khởi tạo, chuyển phép chiếu, lớp sai lệch, Research View, giảm chuyển động và tải lại trang. Kịch bản kiểm tra giao diện bước 25 dùng dữ liệu kiểm thử riêng. Chưa đạt 60 FPS ổn định ở mọi pha. Đã hoàn tất cả hai bộ nghiệm thu. Kết quả từng pha ở dưới.

**Đối chứng 60 Hz** — Synchronized chạy 00981da và d7397b6 theo thứ tự A B B A. Trên bốn cửa sổ độc lập, bản cũ đạt 59,405 FPS với 36/5.472 khoảng trên 25 ms, bản hiện tại 59,438 với 27/5.475. Independent 1× chạy B A A B A B B A đạt 58,286 và 57,828 FPS tương ứng. Chênh lệch đổi chiều theo lượt, chưa xác nhận regression. Trang trống chỉ đo rAF cũng gặp khoảng 116,6 ms khi tiến trình quan sát bị ngắt 112 ms. Có cả trễ xử lý, chờ CPU và gián đoạn môi trường.

**Đã loại khỏi bản bàn giao** — worker, thay đổi cơ chế gửi canvas và thử đổi vùng cắt đèn. Phương án đèn sau cùng khớp 32/32 ảnh sau nhân alpha nhưng không xác nhận lợi ích độc lập với tải máy. Giữ các tối ưu đã kiểm tra dưới đây.

> **Chạy trên máy cá nhân** — giữ ba checkpoint đã huấn luyện trong `weights/`, chạy `uv run graphic.py`. Xem [hướng dẫn](docs/graphic-demo.md) để chuẩn bị trọng số và dùng chế độ server. Trọng số thử chưa huấn luyện nằm riêng trong gói tải về.

- **Quan trọng** — Xorg và Chromium phải dùng chung IPC namespace để dùng được MIT-SHM. Ở cloud này hãy khởi động cả hai trong cùng lệnh shell như [hướng dẫn Xorg](docs/graphic-demo.md#đo-trên-máy-linux-dùng-xorg-ảo). Giữ Xorg riêng của demo, đừng chọn màn hình desktop của người dùng. Đã xác nhận hai vùng 6.804.000 byte với `nattch=2`. Tách Xorg sang lệnh khác từng làm Chromium phải sao chép khung qua socket. Vẫn giữ cùng màn hình ảo 1364×1024, cùng viewport và cùng cách tính FPS.

- Chỉ benchmark pha chịu ảnh hưởng, ưu tiên 60 Hz. Chỉ dùng 120 Hz để chẩn đoán hoặc chạy cả hai bộ khi nghiệm thu cuối. Giữ mọi khoảng trễ. Commit từng mốc rồi kiểm tra. Push `graphic-demo` trước. Giữ lịch sử hai nhánh khi merge.

- Lần này lưu lớp gradient kết Dream ở độ phân giải gốc, giữ đủ 28 sao, dùng lại Path2D của chim giấy và các độ lệch cố định trên sông. Giữ kết nối HTTP/1.1 qua nhiều bước rollout. Với cùng seed, 101 phản hồi giống hệt, số kết nối giảm từ 101 xuống 1, trung vị yêu cầu cục bộ giảm từ 1,444 xuống 0,849 ms.

- Đã qua 27 test Python, 9 test JS và kiểm tra trình duyệt. So ảnh riêng lớp kết Dream ở 24 trạng thái, chênh tối đa 2/255 sau nhân alpha. 39 ảnh dòng sông trên nhánh đã đẩy khớp từng pixel với bản trước. Không đổi panorama, bố cục, logic mô hình hay script đo trong repo.

## <img src="docs/images/fold/icon-results.svg" width="31" alt="">Nghiệm thu bàn giao · 23cb816

> **60 Hz đạt 1/12** pha từ 60 FPS trung bình. 3.231/5.367 khoảng rAF trên 16,67 ms, 62 khoảng trên 25 ms. **120 Hz đạt 12/12** trên ngưỡng 60 FPS, 201/10.613 khoảng trên 16,67 ms, 23 khoảng trên 25 ms. Không dùng 120 Hz để xét thay kết quả 60 Hz. Hai pha kết thúc đã nằm trong 4× nên chỉ cộng một lần. Giữ mọi mẫu, kể cả gián đoạn khi bàn giao.

Chromium 156 trên Xorg ảo, viewport 1260×844 DPR 1, CPU dùng chung, không có GPU. Dùng cùng trọng số khởi tạo nêu bên dưới. Thu thêm schedstat bằng tiến trình riêng khoảng 2 ms/lần. P95, P99 và cực đại là khoảng rAF (ms). Nhịp đều 60 Hz vẫn có thể xen kẽ 16,6 và 16,7 ms. Các cột đếm dùng dấu lớn hơn nghiêm ngặt.

| Hz | Mode | Pha | FPS | P95 | P99 | Max | >16,67 | >25 |
|---|---|---|---:|---:|---:|---:|---:|---:|
| 60 | synchronized | idle | 59.015 | 16.8 | 33.4 | 50.1 | 351 | 8 |
| 60 | synchronized | 1x | 57.599 | 16.8 | 33.4 | 133.4 | 414 | 11 |
| 60 | synchronized | 4x | 55.634 | 16.8 | 66.7 | 233.3 | 680 | 27 |
| 60 | synchronized | dream_end | 39.597 | 33.4 | 233.3 | 233.3 | 43 | 8 |
| 60 | synchronized | reality_end | 60.011 | 16.7 | 16.8 | 16.8 | 108 | 0 |
| 60 | synchronized | collision | 58.768 | 16.8 | 16.8 | 83.3 | 143 | 2 |
| 60 | independent | idle | 59.913 | 16.7 | 16.8 | 33.3 | 357 | 1 |
| 60 | independent | 1x | 59.847 | 16.7 | 16.8 | 33.4 | 433 | 2 |
| 60 | independent | 4x | 59.463 | 16.7 | 16.8 | 116.7 | 718 | 5 |
| 60 | independent | dream_end | 58.776 | 16.8 | 49.9 | 49.9 | 56 | 1 |
| 60 | independent | reality_end | 58.022 | 16.7 | 16.8 | 116.7 | 107 | 1 |
| 60 | independent | collision | 55.033 | 16.8 | 83.2 | 100 | 135 | 6 |
| 120 | synchronized | idle | 113.61 | 8.4 | 16.7 | 133.3 | 23 | 5 |
| 120 | synchronized | 1x | 116.174 | 8.4 | 16.7 | 33.4 | 24 | 3 |
| 120 | synchronized | 4x | 115.106 | 8.4 | 16.7 | 66.7 | 54 | 3 |
| 120 | synchronized | dream_end | 115.657 | 8.4 | 16.7 | 25 | 4 | 0 |
| 120 | synchronized | reality_end | 115.351 | 8.4 | 16.7 | 25.1 | 9 | 1 |
| 120 | synchronized | collision | 116.012 | 8.4 | 16.7 | 41.6 | 7 | 1 |
| 120 | independent | idle | 116.507 | 8.4 | 16.7 | 58.3 | 16 | 1 |
| 120 | independent | 1x | 118.506 | 8.4 | 16.6 | 33.3 | 10 | 1 |
| 120 | independent | 4x | 116.206 | 8.4 | 16.7 | 125 | 32 | 4 |
| 120 | independent | dream_end | 119.375 | 8.4 | 8.4 | 16.7 | 1 | 0 |
| 120 | independent | reality_end | 116.012 | 8.4 | 16.7 | 49.9 | 5 | 1 |
| 120 | independent | collision | 99.338 | 16.7 | 33.3 | 125 | 35 | 5 |

**Dấu hiệu ở các khoảng trên 25 ms** — phân nhóm ưu tiên lần lượt theo quota CPU, tiến trình quan sát ngắt trên 16,67 ms, luồng chờ CPU trên 8 ms, hoặc luồng ghi nhận trên 16,67 ms CPU trong cửa sổ. Ở 60 Hz có 9, 21, 9, 18 khoảng tương ứng, 4 chưa rõ và 1 thiếu đầu mẫu. Ở 120 Hz có 5, 5, 6, 7. Đây là dấu hiệu trùng thời gian. Mỗi khoảng có thể chứa nhiều khung đang xử lý song song.

**Trace riêng Synchronized 1×** — mỗi lượt DrawAndSwap trung bình 3,39 ms trôi qua và 2,94 ms CPU, đỉnh 24,63/24,33 ms. Trong trace chi tiết có lượt khác mất 24,31 ms nhưng CPU chỉ chạy 4,85 ms khi cgroup bị giới hạn. Canvas FinalizeFrame cộng dồn 7,71 ms mỗi khung ở trace chi tiết. Trace nhẹ ghi nhận trung vị từ đầu animation tới phản hồi trình chiếu 16,49 ms, P95 30,01 ms. Đây là phản hồi Chromium trên Xorg ảo. Trace có chi phí riêng, không tính vào FPS nghiệm thu.

## <img src="docs/images/fold/icon-data.svg" width="31" alt="">Mốc trước · d7397b6

> **60 Hz đạt 5/12 pha từ 60 FPS trung bình**. Có 21/5.484 khoảng trên 25 ms, dài nhất 99,9 ms. 120 Hz đạt 12/12 trên ngưỡng 60 FPS, vẫn có 33/10.671 khoảng trên 25 ms. Đếm khoảng trễ trên bốn cửa sổ đo riêng mỗi chế độ để tránh đếm lại hai pha kết thúc.

Bản [00981da](https://github.com/Tunnlee/world-model-grid/commit/00981da) từng đạt 8/12 ở 60 Hz, 13/5.500 khoảng trễ. Cả hai bộ dữ liệu đều được giữ. CPU steal toàn máy ở 60 Hz tăng từ 4,71% và 3,62% lên 7,18% và 5,19% theo thứ tự Synchronized và Independent. Hồ sơ Chromium tạm thời lần này nằm trong RAM qua `TMPDIR=/dev/shm`. Chưa thể tách ảnh hưởng của tải máy và thay đổi mã từ hai lần đo này.

| Hz | Chế độ | Chờ | 1× | 4× | Kết Dream | Kết Reality | Va chạm |
|---|---|---:|---:|---:|---:|---:|---:|
| 60 | Synchronized | 59.114 | 58.848 | 59.814 | 60.014 | 60.013 | 58.768 |
| 60 | Independent | 60.013 | 59.930 | 59.463 | 60.014 | 59.682 | 60.014 |
| 120 | Synchronized | 117.807 | 115.091 | 118.855 | 118.750 | 115.684 | 118.255 |
| 120 | Independent | 119.105 | 107.847 | 117.105 | 117.523 | 116.016 | 106.781 |

Chromium 156, Xorg 1364×1024, viewport 1260×844, DPR 1, 3 vCPU với hạn mức 2 CPU, không GPU. Số trên là FPS trung bình theo requestAnimationFrame, hai pha kết thúc trích từ 4×. Giữ nguyên phép đo trong `tests/measure_graphic.py`. Bản chạy cloud dùng thiết lập sandbox mặc định của Playwright vì môi trường không hỗ trợ cấu hình SUID của script gốc.

> **Tải thử** — chạy đủ Model V, Model M, Controller và GridEnv8x8. Thiếu checkpoint huấn luyện nên dùng trọng số khởi tạo CPU PyTorch 2.16, `torch.manual_seed(3316)` trước `ModelV(), ModelM(), Controller()` theo đúng thứ tự. Seed môi trường 42 đi 100 bước, Dream dừng ở 12/11 bước (Synchronized/Independent), seed 0 va chạm bước 2. Không suy diễn chất lượng model từ lượt này.

## <img src="docs/images/fold/icon-memory.svg" width="31" alt="">Thử Web Worker với OffscreenCanvas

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

## <img src="docs/images/fold/icon-install.svg" width="31" alt="">Khởi động lại khi cần

Trong workspace cũ, dữ liệu nằm ở `/workspace/delivery/graphic-demo-d7397b6/` hoặc giải nén gói cùng tên. Bên trong có `acceptance/` chứa JSON gốc, `untrained/` chứa trọng số thử, script tái tạo và ảnh đối chiếu. Không ghi đè `weights/`. Nếu có checkpoint huấn luyện, xem [hướng dẫn](docs/graphic-demo.md).

```bash
cd /workspace/world-model-grid
D=/workspace/delivery/graphic-demo-d7397b6
export PYTHONPATH="$PWD/src:$PWD/tests"
/workspace/scratch/test/bin/python graphic.py --serve --port 8948 --device cpu \
  --model-v "$D/untrained/v.pth" --model-m "$D/untrained/m.pth" --controller "$D/untrained/c.pth"
```

Nếu đã đổi máy, dùng `uv run python` thay đường dẫn venv. Đo riêng 1× bằng `reset(page, url, 42, "synchronized")` rồi `summarize(page.evaluate(SAMPLE, [12000, True]))` từ `tests/measure_graphic.py`. Ở máy cũ có sẵn `/workspace/scratch/target1.py` cho pha này. Chỉ chạy lại sau khi có thay đổi liên quan.

---

<p align="center">
  <a href="docs/graphic-demo.md">← The Midnight Fold</a>&ensp;
  <a href="#page-top">↑ Đầu trang</a>&ensp;
  <a href="README.md">README →</a>
</p>
