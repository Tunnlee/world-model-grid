<a name="page-top"></a>

[![World Model Grid](../../images/fold/masthead.svg)](../../../README.md)

<p align="center">
  <a href="../../../README.md">README</a>&ensp;
  <a href="../../../README.md#experiment-logs">Nhật ký thí nghiệm</a>&ensp;
  <strong>Tiếng&nbsp;Việt</strong>&nbsp;/&nbsp;<a href="https://github.com/Tunnlee/world-model-grid/blob/english/docs/experiments/controller/README.md">English</a>
</p>

# Controller — Baseline CEM với rollout 15 bước

<p align="center">
  <a href="../../archive/model_v%20v1/obstacle-class-weight-runs-03-06.md">Model V v1</a>&ensp;
  <a href="../model_v%20v2/README.md">Model V v2</a>&ensp;
  <a href="../model_m/README.md">Model M</a>&ensp;
  <strong>Controller</strong>
</p>

Tôi dùng `test-run-01` làm mốc đầu tiên cho Controller trên W&B. Lượt này dùng Cross-Entropy Method (CEM) để tìm tham số cho policy tuyến tính, với Model M chấm điểm các hành động trong môi trường tưởng tượng.

## <img src="../../images/fold/icon-install.svg" width="31" alt="">Thiết lập

| Thông tin | `test-run-01` |
| --- | ---: |
| Số thế hệ | 150 |
| Số bộ tham số mỗi thế hệ | 1.000 |
| Số state khởi đầu mỗi thế hệ | 64 |
| Horizon rollout | 15 bước |

Ở mỗi thế hệ, các ứng viên dùng chung 64 state an toàn lấy từ tập train. Điểm của một ứng viên là tổng reward dự đoán trung bình qua các state khởi đầu. Sau khi Model M báo termination, các bước sau đó không được cộng vào điểm.

## <img src="../../images/fold/icon-results.svg" width="31" alt="">Kết quả trên W&B

![W&B logs](<Screenshot 2026-12-12 120746.png>)

> Đây là mốc **điểm dự đoán trong rollout của Model M**. Khả năng sống sót của Controller trên `GridEnv8x8` vẫn chờ một lượt đánh giá riêng.

---

<p align="center">
  <a href="../model_m/README.md">← Model M</a>&ensp;
  <a href="#page-top">↑ Đầu trang</a>&ensp;
  <a href="../../graphic-demo.md">The Midnight Fold →</a>
</p>
