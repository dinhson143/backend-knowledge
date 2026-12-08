BK.topic({
  id: "ml-monitoring-drift",
  track: "sd",
  section: "sd-deep",
  title: "Model Monitoring & Drift",
  goal: "Phát hiện model xuống cấp ở production bằng theo dõi skew, drift và chất lượng dự đoán",
  needs: ["ml-serving"],
  tldr: {
    t: "**Model monitoring** so phân phối feature với baseline: **skew** so với tập train, **drift** so với production trước đó. Chất lượng thật chỉ đo được khi có label.",
    why: "Vertex AI định nghĩa skew là phân phối feature ở production lệch khỏi phân phối lúc train, còn drift là phân phối ở production đổi đáng kể theo thời gian (https://docs.cloud.google.com/vertex-ai/docs/model-monitoring/overview). Đo chất lượng lúc serve khó vì dữ liệu thật thường chưa có label (https://developers.google.com/machine-learning/crash-course/production-ml-systems/monitoring).",
  },
  story: {
    problem: "Model chống gian lận vẫn trả 200 OK, latency đẹp, nhưng tỉ lệ bắt gian lận giảm dần suốt ba tháng.",
    idea: "Ghi lại input và dự đoán, so phân phối với baseline theo lịch, cảnh báo khi khoảng cách vượt ngưỡng.",
    tradeoff: "Ngưỡng chặt gây báo động giả, ngưỡng lỏng bỏ sót; và drift chưa chắc làm model tệ đi.",
  },
  diagrams: [
    {
      src: "content/svg/ml-monitoring-drift-loop.svg",
      caption: "Vòng giám sát chạy song song đường serve: ghi input và dự đoán, dựng baseline từ tập train, so theo lịch, cảnh báo kèm feature lệch, rồi điều tra trước khi retrain.",
      source: "https://docs.aws.amazon.com/sagemaker/latest/dg/model-monitor.html",
    },
  ],
  table: {
    head: ["Giám sát", "So với", "Cần label", "Bắt được gì"],
    rows: [
      {
        cells: ["Schema và data quality", "Schema, thống kê kỳ vọng của input", "Không", "Field thiếu, sai kiểu, giá trị lạ."],
        why: "Google khuyên kiểm input liên tục theo một data schema để bắt phân phối bất thường và giá trị category lạ (https://developers.google.com/machine-learning/crash-course/production-ml-systems/monitoring).",
      },
      {
        cells: ["Training-serving skew", "Phân phối feature trong tập train", "Không", "Pipeline serve tính feature khác lúc train."],
        why: "Baseline của skew là phân phối giá trị feature trong dữ liệu train (https://docs.cloud.google.com/vertex-ai/docs/model-monitoring/overview). Cách chống skew từ gốc: xem Model Serving & Feature Store.",
      },
      {
        cells: ["Drift", "Phân phối feature ở production trước đó", "Không", "Hành vi người dùng hoặc thế giới thật thay đổi."],
        why: "Baseline của drift là phân phối giá trị feature đã thấy ở production trong quá khứ (https://docs.cloud.google.com/vertex-ai/docs/model-monitoring/overview).",
      },
      {
        cells: ["Model quality", "Label thật ghép với dự đoán", "Có", "Accuracy, precision giảm thật sự."],
        why: "SageMaker Model Monitor có loại giám sát riêng cho drift của metric chất lượng như accuracy (https://docs.aws.amazon.com/sagemaker/latest/dg/model-monitor.html). Dịch vụ này không còn nhận khách hàng mới, nhưng các bước capture, baseline, so, báo vẫn là khung chung.",
      },
      {
        cells: ["Feature attribution", "Mức đóng góp feature lúc baseline", "Không", "Model dựa vào feature khác với lúc train."],
        why: "Vertex AI bản v2 theo dõi thay đổi đóng góp của feature vào dự đoán bằng giá trị SHAP (https://docs.cloud.google.com/vertex-ai/docs/model-monitoring/overview).",
      },
    ],
  },
  sections: [
    {
      title: "Vòng giám sát một model",
      intro: "Giám sát chạy song song đường serve, qua năm bước nối tiếp nhau.",
      flow: true,
      points: [
        {
          t: "**Ghi input và dự đoán** — endpoint lưu request và output, có thể chỉ lấy mẫu.",
          why: "SageMaker bật data capture trên endpoint để lưu request và dự đoán; capture tự dừng khi đĩa quá đầy, AWS khuyên giữ dưới 75% (https://docs.aws.amazon.com/sagemaker/latest/dg/model-monitor.html). Vertex AI cho đặt tỉ lệ lấy mẫu request để giảm chi phí (https://docs.cloud.google.com/vertex-ai/docs/model-monitoring/overview).",
        },
        {
          t: "**Dựng baseline** — tính thống kê và ràng buộc từ tập dữ liệu đã dùng để train.",
          why: "Baseline của SageMaker tính metric và đề xuất ràng buộc; dự đoán sau đó nằm ngoài ràng buộc thì bị báo violation (https://docs.aws.amazon.com/sagemaker/latest/dg/model-monitor.html).",
        },
        {
          t: "**So theo lịch** — job định kỳ tính khoảng cách giữa phân phối mới và baseline.",
          why: "Vertex AI bản v1 dùng L-infinity distance cho feature category và Jensen-Shannon divergence cho feature số; mặc định mọi feature có ngưỡng 0,3 (https://docs.cloud.google.com/vertex-ai/docs/model-monitoring/overview). Tần suất so do người dùng đặt.",
        },
        {
          t: "**Cảnh báo kèm feature lệch** — violation đi vào alert, chỉ rõ feature nào vượt ngưỡng.",
          why: "Report của SageMaker so dữ liệu mới với baseline; violation và metric đẩy sang CloudWatch để báo (https://docs.aws.amazon.com/sagemaker/latest/dg/model-monitor.html). Biết feature nào lệch thì lần ngược được về nguồn dữ liệu.",
        },
        {
          t: "**Điều tra rồi hành động** — sửa pipeline khi là skew, retrain khi dữ liệu thật đã đổi.",
          why: "AWS liệt kê các hành động: retrain model, kiểm hệ thống upstream, sửa lỗi chất lượng dữ liệu (https://docs.aws.amazon.com/sagemaker/latest/dg/model-monitor.html). Retrain trên dữ liệu lỗi chỉ dạy model học lỗi đó; đây là suy luận.",
        },
      ],
    },
    {
      title: "Ví dụ: khoảng cách phân phối một feature (Python 3)",
      code: {
        lang: "python",
        lines: [
          "from collections import Counter",
          "from math import log2",
          "",
          "def dist(values, keys):",
          "    c = Counter(values)",
          "    return [c[k] / len(values) for k in keys]",
          "",
          ["def l_inf(p, q):", "Chênh lệch lớn nhất giữa hai tỉ lệ của cùng một giá trị."],
          "    return max(abs(a - b) for a, b in zip(p, q))",
          "",
          ["def js(p, q):", "Jensen-Shannon divergence, log cơ số 2 nên nằm trong [0, 1]."],
          "    m = [(a + b) / 2 for a, b in zip(p, q)]",
          "    kl = lambda x, y: sum(a * log2(a / b) for a, b in zip(x, y) if a > 0)",
          "    return (kl(p, m) + kl(q, m)) / 2",
          "",
          "keys = [\"web\", \"ios\", \"android\"]",
          "train = [\"web\"] * 60 + [\"ios\"] * 30 + [\"android\"] * 10",
          ["today = [\"web\"] * 20 + [\"ios\"] * 30 + [\"android\"] * 50", "Hôm nay traffic dồn sang android."],
          "",
          "p, q = dist(train, keys), dist(today, keys)",
          ["print(round(l_inf(p, q), 2))", "0.4"],
          ["print(round(js(p, q), 3))", "0.18"],
          ["assert l_inf(p, q) > 0.3", "Vượt ngưỡng 0,3 thì bật cảnh báo cho feature này."],
          "assert l_inf(p, p) == 0 and js(p, p) == 0",
        ],
      },
    },
    {
      title: "Cần nhớ",
      points: [
        {
          t: "**Drift không đồng nghĩa model tệ** — chỉ label thật mới xác nhận chất lượng giảm.",
          why: "Feature ít ảnh hưởng tới dự đoán có thể lệch mạnh mà kết quả vẫn đúng. Ngược lại, quan hệ giữa feature và label đổi mà phân phối feature giữ nguyên thì drift không bắt được. Đây là suy luận từ việc drift chỉ nhìn input.",
        },
        {
          t: "**Label đến trễ** — trong lúc chờ, theo dõi phân phối feature và phân phối dự đoán làm tín hiệu sớm.",
          why: "Dữ liệu thật thường chưa có label lúc serve (https://developers.google.com/machine-learning/crash-course/production-ml-systems/monitoring), như gian lận chỉ biết khi có chargeback. Tín hiệu sớm này là suy luận, không thay được đo chất lượng.",
        },
        {
          t: "**Bắt cả giảm từ từ** — chất lượng giảm chậm dễ lọt qua ngưỡng so theo ngày, không chỉ giảm đột ngột.",
          why: "Google nhắc giám sát cả hai kiểu xuống cấp của chất lượng dự đoán (https://developers.google.com/machine-learning/crash-course/production-ml-systems/monitoring). So thêm với baseline cố định giúp thấy xu hướng dài; đây là suy luận.",
        },
        {
          t: "**Đặt ngưỡng tuổi model** — cảnh báo khi model quá lâu chưa được train lại trên dữ liệu mới.",
          why: "Google khuyên theo dõi thời gian kể từ lần retrain và đặt ngưỡng tuổi để cảnh báo (https://developers.google.com/machine-learning/crash-course/production-ml-systems/monitoring).",
        },
        {
          t: "**Vẫn giám sát service** — model monitoring bổ sung, không thay theo dõi latency, lỗi, saturation.",
          why: "Model trả sai vẫn có thể trả HTTP 200 nhanh, nên metric service không thấy lỗi chất lượng; ngược lại drift không báo endpoint quá tải. Xem Observability: log, metric, trace.",
        },
      ],
    },
  ],
  tips: [
    "Thiết kế hệ có ML: nói ghi input và dự đoán ở đâu, baseline nào, label về sau bao lâu.",
  ],
  cards: [
    ["Skew và drift khác nhau ở đâu?", "Skew so phân phối feature ở production với tập train; drift so với chính production ở giai đoạn trước."],
    ["Phân phối feature không đổi thì model có chắc ổn không?", "Không: quan hệ giữa feature và label có thể đổi. Chỉ label thật mới đo được chất lượng."],
    ["Vertex AI đo khoảng cách phân phối bằng gì?", "Bản v1: L-infinity distance cho feature category, Jensen-Shannon divergence cho feature số; ngưỡng mặc định 0,3."],
  ],
});
