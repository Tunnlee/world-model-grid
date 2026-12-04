# Model V v2 — Thí nghiệm tái tạo bản đồ

## Ba lượt train đầu

Mình thử cùng Model V v2 với ba thời lượng train để xem cho model học lâu hơn có giúp tái tạo chính xác nhiều bản đồ hơn và giảm bớt đá dự đoán dư hay không.

### Thiết lập

Cả ba lượt dùng batch size `1024` và learning rate ban đầu `0.002`.

| Lượt | Tên trên W&B | Cách dừng |
| --- | --- | --- |
| `test-run-01` | `test-run-01` | Chạy 80 epoch |
| `test-run-02` | `test-run-02` | Chạy 100 epoch |
| `test-run-03` | `long-run-01` | Early stopping với `patience=15` và giới hạn cứng 1.000 epoch |

### Kết quả ở epoch cuối được log

| Metric | `test-run-01` | `test-run-02` | `long-run-01` |
| --- | ---: | ---: | ---: |
| Epoch đã chạy | 80 | 100 | 331 |
| Average loss ↓ | 0.0754 | 0.0625 | 0.0576 |
| Exact-map accuracy ↑ | 9.00% | 14.13% | 17.69% |
| Obstacle precision ↑ | 68.32% | 73.00% | 75.38% |
| Obstacle recall ↑ | 97.33% | 98.24% | 98.52% |
| Obstacle F1 ↑ | 80.29% | 83.76% | 85.41% |
| Agent accuracy ↑ | 99.40% | 99.97% | 99.97% |
| Thời gian chạy | 29.6 phút | 33.8 phút | 107.5 phút |

Từ lượt 01 sang lượt 02, số epoch cấu hình tăng từ 80 lên 100. `test-run-02` và `long-run-01` hiển thị cùng cấu hình trên W&B. Trong thực tế, `long-run-01` dừng ở epoch 331 với LR cuối là `0.000001`, còn `test-run-02` kết thúc ở LR `0.00025`.

Exact-map accuracy và obstacle precision tăng rõ nhất qua ba lượt. Từ lượt đầu đến lượt cuối, exact-map tăng **8,69 điểm phần trăm**, còn precision tăng **7,06 điểm phần trăm**. Recall cũng tăng từ **97,33% lên 98,52%**. Model vừa giảm tỷ lệ đá giả trong các ô dự đoán là vật cản, vừa bắt được tỷ lệ vật cản thật cao hơn. Agent accuracy đạt 99,97% ở lượt 02 và giữ mức đó ở lượt cuối.

## Thử trọng số vật cản mũ ¾

Sau `long-run-01`, mình thử thay trọng số của lớp vật cản bằng `obstacle_weight ** 0.75` với hy vọng tăng recall. Kết quả cho thấy model tái tạo đúng nhiều bản đồ hơn và dự đoán ít đá giả hơn theo tỷ lệ, còn recall giảm nhẹ.

### Kết quả ở epoch cuối được log

| Chỉ số | `long-run-01` | Run mũ ¾ | Thay đổi |
| --- | ---: | ---: | ---: |
| Exact-map accuracy ↑ | 17,69% | **26,95%** | **+9,25 điểm %** |
| Obstacle F1 ↑ | 85,41% | **88,24%** | **+2,82 điểm %** |
| Obstacle precision ↑ | 75,38% | **80,31%** | **+4,93 điểm %** |
| Obstacle recall ↑ | **98,52%** | 97,89% | −0,63 điểm % |
| Agent accuracy ↑ | 99,970% | **99,978%** | Gần như tương đương |
| Average loss ↓ | 0,05759 | **0,05038** | Giảm 12,5% |
| Epoch đã ghi | 331 | **231** | Ít hơn 100 epoch |
| Thời gian chạy | 1 giờ 47 phút | **1 giờ 13 phút** | Ngắn hơn khoảng 32% |

Cột thay đổi giữ theo số liệu tổng hợp. Nếu trừ trực tiếp các tỷ lệ đã làm tròn trong bảng, kết quả có thể khác 0,01 điểm phần trăm.

### Cải thiện qua các epoch

- **Trung bình 20 epoch cuối**, exact-map accuracy đạt **26,40% so với 17,80%**, còn obstacle F1 đạt **88,11% so với 85,44%**.
- **Ở epoch 100**, lượt mũ ¾ đã dẫn ở cả hai chỉ số. Exact-map accuracy đạt **16,59% so với 13,63%**, còn obstacle F1 đạt **85,11% so với 83,21%**.
- **Exact-map accuracy cuối lượt** đạt **26,95%**, cao hơn cả mức tốt nhất **18,12%** của `long-run-01`.

Lợi thế về exact-map accuracy và F1 đã xuất hiện ở epoch 100 và vẫn rõ khi lấy trung bình 20 epoch cuối. Đổi lại, tỷ lệ vật cản thật được nhận ra giảm từ **98,52% xuống 97,89%**. Với mục tiêu giảm bỏ sót vật cản, mình sẽ theo dõi riêng phần giảm recall này khi so sánh các cấu hình sau.

Trade-off giữa precision và recall cũng xuất hiện khi thử lấy căn bậc hai trọng số vật cản ở Model V v1. [Báo cáo Runs 3–6 của Model V v1](../../archive/model_v%20v1/obstacle-class-weight-runs-03-06.md)
