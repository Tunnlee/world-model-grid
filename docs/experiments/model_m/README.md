# Model M — Baseline một bước và rollout

Tôi dùng hai lượt train một bước đầu tiên để lấy mốc cho các thí nghiệm Model M. Cả hai được ghi trong project `World-model-grid-model-m` trên W&B.

## Thiết lập

Cả hai lượt dùng batch size `1024`, learning rate ban đầu `0.003` và giới hạn 1.000 epoch.

| Thông tin | `test-run-01` | `test-run-02` |
| --- | ---: | ---: |
| Run ID trên W&B | `9es34icu` | `n1utt3vr` |
| Epoch cuối | 282 | 205 |
| Learning rate cuối | 0,000001 | 0,00000293 |
| Thời gian chạy | 2 giờ 28 phút 36 giây | 4 giờ 8 phút 54 giây |

Cả hai lượt đã hoàn tất trước giới hạn. Log hiện có chưa cho biết lý do dừng, seed, phiên bản dữ liệu hay cấu hình model của từng lượt.

## Kết quả ở epoch cuối được log

| Chỉ số | `test-run-01` | `test-run-02` |
| --- | ---: | ---: |
| Train average loss ↓ | **1,69188** | 1,71553 |
| Validation average loss ↓ | **1,72330** | 1,76151 |
| Validation state loss ↓ | 0,04876 | **0,04681** |
| Validation reward loss ↓ | **1,08415** | 1,09781 |
| Validation termination loss ↓ | **0,59038** | 0,61689 |
| State cosine similarity ↑ | 0,99041 | **0,99105** |
| Reward MAE (safe) ↓ | **0,15799** | 0,15988 |
| Reward MAE (term) ↓ | **5,12304** | 5,16463 |
| Termination precision ↑ | **13,91%** | 13,62% |
| Termination recall ↑ | **79,63%** | 78,79% |
| Termination F1 ↑ | **23,69%** | 23,23% |
| State step-copy ratio ↓ | 1,72% | **1,65%** |

`test-run-01` có validation loss cuối thấp hơn **2,17%**. `test-run-02` có state loss thấp hơn **4,00%** và cosine similarity nhỉnh hơn. `step_copy_ratio` lấy tổng sai số bình phương của dự đoán chia cho tổng sai số khi lấy state hiện tại làm dự đoán cho bước kế tiếp.

Cả hai lượt bắt được khoảng **79–80%** số bước termination thật, nhưng precision chỉ khoảng **14%**. Tập validation có 336.590 bước safe và 7.006 bước termination, chênh khoảng **48:1**. Tôi ghi nhận độ lệch này khi đọc kết quả. Hai lượt chạy chưa đủ để xác định nguyên nhân precision thấp.

## Checkpoint trên W&B

Khi đối chiếu sáu phiên bản artifact trong project, alias `best` của `model-m-single` đang trỏ tới checkpoint của `test-run-02`. Alias được gán khi mỗi lượt upload checkpoint tốt nhất của mình. Để so chất lượng hai checkpoint, cần đối chiếu validation loss tại epoch đã lưu của từng checkpoint. Bảng trên ghi số liệu ở epoch cuối mỗi lượt.

## Rollout — `rollout-run-01`

Ở đầu run, state loss có lúc tăng lên gần 2,9. Trong đoạn đó, term loss, reward loss và safe reward MAE giảm sau cú nhảy đầu run. Cosine similarity cũng giảm, còn step-copy ratio tăng lên gần 1. Khi state loss hạ dần, term loss và hai chỉ số reward lại tăng.

Điều tôi thấy lạ nhất là **cả sáu đường validation cùng chững lại** vào khoảng `Step` 25–40 trên W&B. Trục này đánh số các lần log theo epoch. Từ đó, state loss giữ quanh 2,37, step-copy ratio quanh 0,96 và cosine similarity quanh 0,18. Term loss giữ quanh 2,65, reward loss quanh 7,3 và safe reward MAE quanh 1,23.

Nhìn các đường phẳng cùng lúc, tôi nghi optimizer đã tìm được một nghiệm thỏa hiệp giữa dự đoán state, reward và termination rồi khó thoát khỏi vùng đó. Tôi tạm để ngỏ nguyên nhân.

### Hai lượt rollout từ cùng baseline

Cả hai lượt bắt đầu từ cùng baseline và đều mang tên `rollout-run-01` trên W&B. Sau đoạn dao động đầu run, hai lượt chững lại ở hai mức khác nhau. Đường đỏ có state loss quanh **2,37**, step-copy ratio **0,96** và cosine similarity **0,18**. Đường tím lần lượt quanh **4,1**, **1,02** và **−0,05**. Ratio trên 1 nghĩa là ở lượt tím, dự đoán state có sai số cao hơn phép giữ nguyên latent của bước rollout trước.

Lượt tím có term loss thấp hơn, khoảng **2,25 so với 2,65**. Reward loss của hai lượt khá sát nhau quanh 7, còn lượt đỏ có safe reward MAE thấp hơn, khoảng **1,23 so với 1,30**. Tôi tạm để ngỏ vì sao hai lượt từ cùng baseline lại cho kết quả khác nhau rõ nhất ở state.
