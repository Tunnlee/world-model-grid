# Model V v2 — Ba lượt train đầu

Ba lượt chạy này thử cùng Model V v2 với thời lượng train khác nhau. Động cơ ban đầu khi thực hiện thí nghiệm là vì tôi nhận ra các logs metric vẫn chưa hội tụ đẹp trên W&B.

## Thiết lập

Cả ba lượt dùng batch size `1024` và learning rate ban đầu `0.002`.

| Tên trên W&B | Cách dừng |
| --- | --- |
| `test-run-01` | Chạy 80 epoch |
<<<<<<< Updated upstream
| `test-run-02` | Chạy 100 epoch |
=======
| `test-run-02` | `test-run-02` | Chạy 100 epoch |
>>>>>>> Stashed changes
| `long-run-01` | Early stopping với `patience=15` và giới hạn cứng 1.000 epoch |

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

Exact-map accuracy và obstacle precision tăng rõ nhất qua ba lượt. Từ lượt đầu đến lượt cuối, exact-map tăng **8,69 điểm phần trăm**, còn precision tăng **7,06 điểm phần trăm**. Recall cũng tăng từ **97,33% lên 98,52%**.
<<<<<<< Updated upstream
=======

![W&B Log](Images/1796379202522_62997682325115431_7800274134629818808_49a9fcbfc039b5ff9a3a363c75022d7e.jpg)
>>>>>>> Stashed changes

## Thí nghiệm tiếp theo

Thử thay riêng trọng số của lớp vật cản bằng `obstacle_weight ** 0.75`, với hy vọng tăng **obstacle recall**. Giữ trọng số hai lớp còn lại và các thiết lập train để dễ đối chiếu với lượt dùng trọng số gốc. Khi xem kết quả, đọc recall cùng precision và exact-map accuracy để biết có bắt thêm đá thật không, có sinh thêm đá giả không và bản đồ có được tái tạo tốt hơn không.

Model V v1 từng thử lấy căn bậc hai trọng số vật cản. Các run đó tăng precision nhưng giảm recall, nên với mũ ¾ mình sẽ kiểm tra lại cả hai chỉ số trên v2. [Báo cáo Runs 3–6 của Model V v1](../../archive/model_v%20v1/obstacle-class-weight-runs-03-06.md)

## Kết quả thử trọng số vật cản mũ ¾

Ở lượt này, tôi so run `new-obstacle-class-weight(^0.75)` với `long-run-01`. Tôi muốn xem thay đổi trọng số có giúp model bắt được thêm vật cản thật hay không, đồng thời theo dõi precision và exact-map accuracy.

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

### Biểu đồ W&B

Trên biểu đồ, đường nâu là run mũ ¾, còn đường xanh lá là `long-run-01`. Exact Map và precision của run mũ ¾ tách lên khá rõ sau giai đoạn đầu. F1 cũng giữ được mức cao hơn về cuối, dù vẫn có vài lần tụt ngắn. Hai đường recall nằm sát nhau, với `long-run-01` nhỉnh hơn ở lần log cuối.

Kết quả chưa đạt mục tiêu tăng recall. Tôi ghi nhận model bỏ sót thêm một phần nhỏ vật cản thật, trong khi precision, F1 và exact-map accuracy đều tăng. Run mũ ¾ cũng kết thúc sớm hơn 100 epoch và mất ít hơn khoảng 34 phút.
