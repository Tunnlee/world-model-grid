# Model V v2 — Ba lượt train đầu

Ba lượt chạy này thử cùng Model V v2 với thời lượng train khác nhau. Mình muốn xem cho model học lâu hơn thì có tái tạo được nhiều bản đồ chính xác hơn và giảm bớt đá dự đoán dư hay không.

## Thiết lập

Cả ba lượt dùng batch size `1024` và learning rate ban đầu `0.002`.

| Lượt | Tên trên W&B | Cách dừng |
| --- | --- | --- |
| `test-run-01` | `test-run-01` | Chạy 80 epoch |
| `test-run-02` | `test-run-02` | Chạy 100 epoch |
| `test-run-03` | `long-run-01` | Early stopping với `patience=15` và giới hạn cứng 1.000 epoch |

## Kết quả ở epoch cuối được log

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

## Thí nghiệm tiếp theo

Thử thay riêng trọng số của lớp vật cản bằng `obstacle_weight ** 0.75`, với hy vọng tăng **obstacle recall**. Giữ trọng số hai lớp còn lại và các thiết lập train để dễ đối chiếu với lượt dùng trọng số gốc. Khi xem kết quả, đọc recall cùng precision và exact-map accuracy để biết có bắt thêm đá thật không, có sinh thêm đá giả không và bản đồ có được tái tạo tốt hơn không.

Model V v1 từng thử lấy căn bậc hai trọng số vật cản. Các run đó tăng precision nhưng giảm recall, nên với mũ ¾ mình sẽ kiểm tra lại cả hai chỉ số trên v2. [Báo cáo Runs 3–6 của Model V v1](../../archive/model_v%20v1/obstacle-class-weight-runs-03-06.md)
