BK.topic({
  id: "ml-basics-for-swe",
  track: "sd",
  section: "sd-deep",
  title: "ML Basics for Engineers",
  goal: "Phân biệt train và inference, overfitting, precision/recall, metric offline và online",
  tldr: {
    t: "**Training** (huấn luyện) học tham số từ dữ liệu có nhãn; **inference** (suy luận) dùng model đã học dự đoán mẫu mới. Model tốt generalize: đúng trên dữ liệu mới.",
    why: "Định nghĩa training và inference theo Google ML Crash Course (https://developers.google.com/machine-learning/crash-course/production-ml-systems/static-vs-dynamic-inference). Điểm cao trên dữ liệu đã học không chứng minh gì; chỉ dữ liệu model chưa thấy mới đo được khả năng dự đoán thật (https://developers.google.com/machine-learning/crash-course/overfitting/dividing-datasets).",
  },
  story: {
    problem: "Team ML báo model đạt điểm cao, nhưng sau khi lên production người dùng phàn nàn kết quả tệ.",
    idea: "Tách dữ liệu thành train, validation, test, và đo bằng metric hợp với bài toán.",
    tradeoff: "Metric offline dễ đo nhưng không chắc khớp tác động thật; metric online đúng hơn nhưng chậm và tốn.",
  },
  diagrams: [
    {
      src: "content/svg/ml-basics-for-swe-split-threshold.svg",
      caption: "Ba tập dữ liệu và vai trò của từng tập, cùng đường precision và recall theo ngưỡng tính từ đúng dữ liệu của ví dụ code.",
      source: "https://developers.google.com/machine-learning/crash-course/classification/accuracy-precision-recall",
    },
  ],
  table: {
    head: ["Tập dữ liệu", "Dùng để", "Lưu ý"],
    rows: [
      ["Training", "Model học tham số", "Điểm trên tập này không đáng tin"],
      ["Validation", "Chỉnh hyperparameter, chọn model", "Dùng lặp nhiều thì bị khớp quá mức"],
      {
        cells: ["Test", "Xác nhận một lần cuối", "Không dùng để chỉnh model"],
        why: "Dùng một test set càng nhiều lần thì model càng khớp riêng tập đó (https://developers.google.com/machine-learning/crash-course/overfitting/dividing-datasets).",
      },
    ],
  },
  points: [
    {
      t: "**Overfitting**: model nhớ tập train quá sát nên dự đoán kém trên dữ liệu mới.",
      why: "Dấu hiệu: loss train giảm hoặc đứng yên trong khi loss validation tăng; model khớp tốt có hai đường loss cùng hình dạng (https://developers.google.com/machine-learning/crash-course/overfitting/overfitting).",
    },
    {
      t: "**Data leakage** — mẫu train trùng trong validation hoặc test làm điểm đo cao giả; xoá mẫu trùng sau khi chia, trước khi đánh giá.",
      why: "Model được thi đúng đề đã học nên điểm không phản ánh dữ liệu mới (https://developers.google.com/machine-learning/crash-course/overfitting/dividing-datasets).",
    },
    {
      t: "**Precision** = TP/(TP+FP), tỉ lệ đúng trong các mẫu model báo dương; **recall** = TP/(TP+FN), tỉ lệ bắt được trong các mẫu dương thật.",
      why: "Chọn theo hậu quả: lọc spam ưu tiên precision để khỏi chặn thư thật; sàng lọc bệnh ưu tiên recall để khỏi bỏ sót (https://developers.google.com/machine-learning/crash-course/classification/accuracy-precision-recall).",
    },
    {
      t: "**Ngưỡng quyết định** — nâng ngưỡng thì precision thường tăng và recall giảm; hạ ngưỡng thì ngược lại.",
      why: "Ngưỡng cao ít báo dương sai (FP giảm) nhưng bỏ sót nhiều dương thật (FN tăng). Với dữ liệu lệch lớp, accuracy gây hiểu sai: dương chỉ 1% thì model luôn đoán âm vẫn đạt 99% accuracy (https://developers.google.com/machine-learning/crash-course/classification/accuracy-precision-recall).",
    },
    {
      t: "**Metric offline vs online** — thay đổi làm log loss tốt hơn mà hệ thống tệ đi thì bỏ.",
      why: "Rules of ML #25 khuyên bỏ thay đổi đó rồi tìm feature khác, vì metric của hệ thống mới là đích thật (https://developers.google.com/machine-learning/guides/rules-of-ml).",
    },
    {
      t: "**Training-serving skew** — chênh lệch hiệu năng giữa lúc train và lúc serve.",
      why: "Định nghĩa theo Rules of ML (https://developers.google.com/machine-learning/guides/rules-of-ml). Cách chống: xem Model Serving & Feature Store.",
    },
    {
      t: "**Bắt đầu đơn giản** — đừng ngại ra sản phẩm không có ML.",
      why: "Rules of ML khuyên model đầu tiên nên đơn giản để tập trung làm đúng hạ tầng (https://developers.google.com/machine-learning/guides/rules-of-ml).",
    },
  ],
  sections: [
    {
      title: "Ví dụ: precision và recall đổi theo ngưỡng (Python 3.14)",
      code: {
        lang: "python",
        lines: [
            "labels = [1, 1, 1, 1, 0, 0, 0, 0, 0, 0]",
            ["scores = [0.95, 0.9, 0.6, 0.3, 0.8, 0.4, 0.2, 0.15, 0.1, 0.05]", "Điểm model cho 4 mẫu dương thật và 6 mẫu âm thật."],
            "",
            "def metrics(threshold):",
            "    pred = [s >= threshold for s in scores]",
            "    tp = sum(p and y == 1 for p, y in zip(pred, labels))",
            "    fp = sum(p and y == 0 for p, y in zip(pred, labels))",
            "    fn = sum((not p) and y == 1 for p, y in zip(pred, labels))",
            ["    return tp / (tp + fp), tp / (tp + fn)", "precision = TP/(TP+FP), recall = TP/(TP+FN)."],
            "",
            "low = metrics(0.25)",
            "high = metrics(0.85)",
            ["print(low, high)", "(0.667, 1.0) và (1.0, 0.5)"],
            ["assert low[1] > high[1]", "Hạ ngưỡng: recall tăng."],
            ["assert low[0] < high[0]", "Nâng ngưỡng: precision tăng."],
        ],
      },
    },
  ],
  tips: [
    "Nói precision/recall kèm hậu quả của hai loại sai, rồi mới chọn ngưỡng.",
    "Hỏi lại: metric offline này liên quan gì tới metric kinh doanh, và dữ liệu train có rò sang test không.",
  ],
  cards: [
    ["Vì sao không chọn hyperparameter dựa trên test set?", "Quyết định nhiều lần trên cùng test set làm model khớp riêng tập đó; điểm test không còn đo được dữ liệu mới."],
    ["Model tốt offline mà online tệ vì sao?", "Có thể do dữ liệu rò sang test, chênh lệch train/serve, hoặc metric offline không khớp mục tiêu thật."],
    ["Accuracy 99% trên dữ liệu chỉ 1% dương có tốt không?", "Chưa chắc: model luôn đoán âm cũng đạt 99%. Với dữ liệu lệch lớp, đo precision và recall."],
  ],
});
