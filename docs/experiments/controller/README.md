# Controller — Baseline CEM với rollout 15 bước

Tôi dùng `test-run-01` làm mốc đầu tiên cho Controller trên W&B. Lượt này dùng Cross-Entropy Method (CEM) để tìm tham số cho policy tuyến tính, với Model M chấm điểm các hành động trong môi trường tưởng tượng.

## Thiết lập

| Thông tin | `test-run-01` |
| --- | ---: |
| Số thế hệ | 150 |
| Số bộ tham số mỗi thế hệ | 1.000 |
| Số state khởi đầu mỗi thế hệ | 64 |
| Horizon rollout | 15 bước |

Ở mỗi thế hệ, các ứng viên dùng chung 64 state an toàn lấy từ tập train. Điểm của một ứng viên là tổng reward dự đoán trung bình qua các state khởi đầu. Sau khi Model M báo termination, các bước sau đó không được cộng vào điểm.

## Kết quả trên W&B

Mean score tăng từ mức âm lên quanh **3,5–4** sau khoảng 40 thế hệ, rồi dao động quanh vùng này. Best score của từng thế hệ cũng tăng nhanh ở đoạn đầu. Có vài thế hệ vượt **5**, còn về cuối điểm tốt nhất vẫn lên xuống.

Độ lệch chuẩn trung bình của phân phối tham số giảm dần về gần 0. Giá trị trung bình của các tham số chững quanh **−0,05**. CEM lấy mẫu trong một vùng hẹp hơn về cuối run, trong khi điểm vẫn dao động khi các state khởi đầu được lấy lại ở mỗi thế hệ.

Đây là mốc **điểm dự đoán trong rollout của Model M**. Khả năng sống sót của Controller trên `GridEnv8x8` vẫn chờ một lượt đánh giá riêng.
