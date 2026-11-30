BK.topic({
  id: "ml-basics-for-swe",
  track: "sd",
  section: "sd-deep",
  title: "ML Basics for Engineers",
  goal: "Phân biệt train và inference, overfitting, precision/recall, metric offline và online",
  tldr: {
    t: "**Training** (huấn luyện) học tham số từ dữ liệu có nhãn; **inference** (suy luận) dùng model đã học để dự đoán mẫu chưa có nhãn (https://developers.google.com/machine-learning/crash-course/production-ml-systems/static-vs-dynamic-inference). Model tốt **generalize**: đúng cả trên dữ liệu chưa từng thấy.",
    why: "Điểm cao trên dữ liệu đã học không chứng minh gì; chỉ dữ liệu model chưa thấy mới đo được khả năng dự đoán thật (https://developers.google.com/machine-learning/crash-course/overfitting/dividing-datasets).",
  },
  story: {
    problem: "Team ML báo model đạt điểm cao, nhưng sau khi lên production người dùng phàn nàn kết quả tệ.",
    idea: "Tách dữ liệu thành train, validation, test, và đo bằng metric hợp với bài toán.",
    tradeoff: "Metric offline dễ đo nhưng không chắc khớp tác động thật; metric online đúng hơn nhưng chậm và tốn.",
  },
  table: {
    head: ["Tập dữ liệu", "Dùng để", "Lưu ý"],
    rows: [
      ["Training", "Model học tham số", "Điểm trên tập này không đáng tin"],
      ["Validation", "Chỉnh siêu tham số, chọn model", "Dùng lặp nhiều thì bị khớp quá mức"],
      {
        cells: ["Test", "Xác nhận một lần cuối", "Không dùng để chỉnh model"],
        why: "Dùng một test set càng nhiều lần thì model càng khớp riêng tập đó (https://developers.google.com/machine-learning/crash-course/overfitting/dividing-datasets).",
      },
    ],
  },
  points: [
    {
      t: "**Overfitting**: model nhớ tập train quá sát nên dự đoán kém trên dữ liệu mới; đường loss train tiếp tục giảm trong khi loss validation tăng (https://developers.google.com/machine-learning/crash-course/overfitting/overfitting).",
      why: "Hai đường loss tách nhau là dấu hiệu rõ nhất; model khớp tốt thì hai đường có hình dạng giống nhau.",
    },
    {
      t: "**Data leakage**: bản sao của mẫu train nằm trong validation hoặc test làm điểm đo cao giả. Xoá mẫu trùng sau khi chia và trước khi đánh giá (https://developers.google.com/machine-learning/crash-course/overfitting/dividing-datasets).",
      why: "Model được thi đúng đề đã học nên điểm không phản ánh dữ liệu mới.",
    },
    {
      t: "**Precision** = TP/(TP+FP): trong các mẫu model báo dương, bao nhiêu đúng. **Recall** = TP/(TP+FN): trong các mẫu dương thật, bắt được bao nhiêu (https://developers.google.com/machine-learning/crash-course/classification/accuracy-precision-recall).",
      why: "Chọn theo hậu quả: lọc spam ưu tiên precision để khỏi chặn thư thật; sàng lọc bệnh ưu tiên recall để khỏi bỏ sót.",
    },
    {
      t: "**Ngưỡng quyết định**: nâng ngưỡng thì precision thường tăng và recall giảm; hạ ngưỡng thì ngược lại (https://developers.google.com/machine-learning/crash-course/classification/accuracy-precision-recall).",
      why: "Ngưỡng cao ít báo dương sai (FP giảm) nhưng bỏ sót nhiều dương thật (FN tăng).",
    },
    "**Metric offline vs online**: Rules of ML dặn nếu một thay đổi cải thiện log loss nhưng làm hệ thống tệ đi thì tìm hướng khác; hệ thống thật mới là thước đo cuối (https://developers.google.com/machine-learning/guides/rules-of-ml).",
    "**Training-serving skew** là chênh lệch giữa hiệu năng lúc train và lúc serve; Rules of ML khuyên đo nó thường xuyên (https://developers.google.com/machine-learning/guides/rules-of-ml).",
    "**Bắt đầu đơn giản**: đừng ngại ra sản phẩm không có ML, và model đầu tiên nên đơn giản, tập trung làm đúng hạ tầng (https://developers.google.com/machine-learning/guides/rules-of-ml).",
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
    ["Precision và recall đánh đổi thế nào?", "Nâng ngưỡng làm precision tăng, recall giảm; hạ ngưỡng thì ngược lại."],
    ["Model tốt offline mà online tệ vì sao?", "Có thể do dữ liệu rò sang test, chênh lệch train/serve, hoặc metric offline không khớp mục tiêu thật."],
    ["Overfitting nhận ra thế nào?", "Loss train giảm nhưng loss validation tăng; hai đường loss tách nhau."],
  ],
});
