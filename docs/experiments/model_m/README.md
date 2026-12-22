<a name="page-top"></a>

[![World Model Grid](../../images/fold/masthead.svg)](../../../README.md)

<p align="center">
  <a href="../../../README.md">README</a>&ensp;
  <a href="../../../README.md#experiment-logs">Nhật ký thí nghiệm</a>&ensp;
  <strong>Tiếng&nbsp;Việt</strong>&nbsp;/&nbsp;<a href="https://github.com/Tunnlee/world-model-grid/blob/english/docs/experiments/model_m/README.md">English</a>
</p>

# Model M — Baseline một bước và rollout

<p align="center">
  <a href="../../archive/model_v%20v1/obstacle-class-weight-runs-03-06.md">Model V v1</a>&ensp;
  <a href="../model_v%20v2/README.md">Model V v2</a>&ensp;
  <strong>Model M</strong>&ensp;
  <a href="../controller/README.md">Controller</a>
</p>

<details>
<summary><strong>Mục lục</strong></summary>

- **[Thiết lập](#thiết-lập)**
- **[Kết quả ở epoch cuối được log](#kết-quả-ở-epoch-cuối-được-log)**
- **[Checkpoint trên W&B](#checkpoint-trên-wb)**
- **[Rollout — `rollout-run-01`](#rollout--rollout-run-01)**

</details>

Tôi dùng hai lượt train một bước đầu tiên để lấy mốc cho các thí nghiệm Model M. Cả hai được ghi trong project `World-model-grid-model-m` trên W&B.

## <img src="../../images/fold/icon-install.svg" width="31" alt="">Thiết lập

Cả hai lượt dùng batch size `1024`, learning rate ban đầu `0.003` và giới hạn 1.000 epoch.

| Thông tin | `test-run-01` | `test-run-02` |
| --- | ---: | ---: |
| Run ID trên W&B | `9es34icu` | `n1utt3vr` |
| Epoch cuối | 282 | 205 |
| Learning rate cuối | 0,000001 | 0,00000293 |
| Thời gian chạy | 2 giờ 28 phút 36 giây | 4 giờ 8 phút 54 giây |

Cả hai lượt đã hoàn tất trước giới hạn. Log hiện có chưa cho biết lý do dừng, seed, phiên bản dữ liệu hay cấu hình model của từng lượt.

## <img src="../../images/fold/icon-results.svg" width="31" alt="">Kết quả ở epoch cuối được log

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

> Cả hai lượt bắt được khoảng **79–80%** số bước termination thật, nhưng precision chỉ khoảng **14%**. Tập validation có 336.590 bước safe và 7.006 bước termination, chênh khoảng **48:1**. Tôi ghi nhận độ lệch này khi đọc kết quả. Hai lượt chạy chưa đủ để xác định nguyên nhân precision thấp.

## <img src="../../images/fold/icon-files.svg" width="31" alt="">Checkpoint trên W&B

Khi đối chiếu sáu phiên bản artifact trong project, alias `best` của `model-m-single` đang trỏ tới checkpoint của `test-run-02`. Alias được gán khi mỗi lượt upload checkpoint tốt nhất của mình. Để so chất lượng hai checkpoint, cần đối chiếu validation loss tại epoch đã lưu của từng checkpoint. Bảng trên ghi số liệu ở epoch cuối mỗi lượt.

## <img src="../../images/fold/icon-memory.svg" width="31" alt="">Rollout — `rollout-run-01`

Ở đầu run, state loss có lúc tăng lên gần 2,9. Trong đoạn đó, term loss, reward loss và safe reward MAE giảm sau cú nhảy đầu run. Cosine similarity cũng giảm, còn step-copy ratio tăng lên gần 1. Khi state loss hạ dần, term loss và hai chỉ số reward lại tăng.

> Điều tôi thấy lạ nhất là **cả sáu đường validation cùng chững lại** vào khoảng `Step` 25–40 trên W&B.

Nhìn các đường phẳng cùng lúc, tôi nghi optimizer đã tìm được một nghiệm thỏa hiệp giữa dự đoán state, reward và termination rồi khó thoát khỏi vùng đó. Tôi tạm để ngỏ nguyên nhân.

![W&B logs](<Screenshot 2026-12-12 120912.png>)

---

<p align="center">
  <a href="../model_v%20v2/README.md">← Model V v2</a>&ensp;
  <a href="#page-top">↑ Đầu trang</a>&ensp;
  <a href="../controller/README.md">Controller →</a>
</p>
