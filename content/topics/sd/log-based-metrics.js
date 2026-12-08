BK.topic({
  id: "log-based-metrics",
  track: "sd",
  section: "sd-core",
  title: "Log-based Metrics",
  goal: "Đổi log thành metric để vẽ và alert, và biết khi nào nên phát metric từ code",
  needs: ["log-pipeline-retention", "telemetry-cost-governance"],
  tldr: {
    t: "**Log-based metric** đếm hoặc trích số từ log thành time series để vẽ và alert. Dùng khi không sửa được code; label lấy từ log phải **ít giá trị**.",
    why: "Mỗi tổ hợp giá trị label là một time series riêng, nên trích `request_id` hay IP làm label tạo series mới cho từng dòng log. Trần series và quota theo đội: xem Telemetry Cost & Governance.",
  },
  story: {
    problem: "Service cũ chỉ ghi log, không có metric, và đội cần alert khi lỗi thanh toán tăng.",
    idea: "Đặt filter trên log đang chảy vào kho để đếm dòng lỗi thành metric, rồi alert trên metric đó.",
    tradeoff: "Metric chỉ đúng khi log đủ và định dạng ổn định, và không có số liệu trước lúc tạo filter.",
  },
  diagrams: [
    {
      src: "content/svg/log-based-metrics-path.svg",
      caption: "Từ log tới alert: filter đếm dòng lỗi trong log JSON, chỉ giữ label ít giá trị, ghi thành series rồi alert trên series đó.",
      source: "https://grafana.com/docs/loki/latest/query/metric_queries/",
    },
  ],
  sections: [
    {
      title: "Ba cách làm phổ biến",
      table: {
        head: ["Công cụ", "Cách làm", "Giới hạn chính"],
        rows: [
          {
            cells: ["Loki", "LogQL metric query như `count_over_time`, `rate`, `unwrap`; recording rule ghi kết quả thành series.", "Query trên log thô tốn tài nguyên khi chạy lại nhiều lần."],
            why: "Ví dụ: `sum by (host) (rate({job=\"mysql\"} |= \"error\" [1m]))`; `| unwrap` lấy giá trị số từ label để tính `quantile_over_time` (https://grafana.com/docs/loki/latest/query/metric_queries/). Ruler chạy recording rule theo `interval` và gửi kết quả qua remote write tới Prometheus từ v2.25.0, Mimir hoặc Thanos Receiver (https://grafana.com/docs/loki/latest/alert/).",
          },
          {
            cells: ["CloudWatch metric filter", "Filter pattern trên log group; mỗi dòng khớp cộng metric value vào metric.", "Tối đa ba dimension mỗi filter; chỉ chạy với log class Standard."],
            why: "Dimension chỉ dùng được với filter pattern JSON hoặc phân tách bằng khoảng trắng (https://docs.aws.amazon.com/AmazonCloudWatch/latest/logs/FilterAndPatternSyntaxForMetricFilters.html). Metric filter giao ít nhất một lần nên có thể đếm trùng, và có dimension thì không đặt được default value (https://docs.aws.amazon.com/AmazonCloudWatch/latest/logs/MonitoringLogData.html).",
          },
          {
            cells: ["GCP log-based metric", "Metric do user định nghĩa, loại counter hoặc distribution, từ filter trên log entry.", "Tối đa 10 label do user định nghĩa; label tạo rồi không xoá được."],
            why: "Distribution lưu count, mean và histogram bucket, hay dùng cho latency (https://docs.cloud.google.com/logging/docs/logs-based-metrics). Label lấy bằng extractor `REGEXP_EXTRACT(FIELD, REGEXP)` và phải có capture group (https://docs.cloud.google.com/logging/docs/logs-based-metrics/labels).",
          },
        ],
      },
    },
    {
      title: "Từ log tới alert",
      intro: "Bốn bước nối tiếp, bước sau dựa trên trường và label đã chọn ở bước trước.",
      flow: true,
      points: [
        {
          t: "**Chọn log có trường ổn định** — log JSON có `level`, `status`, `route` dễ lọc hơn chuỗi tự do.",
          why: "Filter dựa trên định dạng log, nên đổi câu chữ log làm metric về 0 mà không báo lỗi. Đây là suy luận từ cách filter khớp mẫu. Cách ghi log có cấu trúc: xem Structured Logging: mức, chi phí, PII.",
        },
        {
          t: "**Viết filter và chọn giá trị** — đếm mỗi dòng khớp là 1, hoặc lấy một trường số như latency.",
          why: "CloudWatch cho metric value là hằng số hoặc trường như `$.latency` (https://docs.aws.amazon.com/AmazonCloudWatch/latest/logs/FilterAndPatternSyntaxForMetricFilters.html). Loki dùng `count_over_time` cho đếm và `unwrap` cho giá trị số (https://grafana.com/docs/loki/latest/query/metric_queries/).",
        },
        {
          t: "**Chỉ giữ label ít giá trị** — route, mã lỗi, region; bỏ id, IP, timestamp.",
          why: "GCP ghi rõ không bao giờ trích giá trị duy nhất cho từng entry như `insertId` hay `timestamp`, và mỗi metric giới hạn khoảng 30.000 time series đang hoạt động (https://docs.cloud.google.com/logging/docs/logs-based-metrics/labels). Loki dùng `by` để chỉ giữ label cần (https://grafana.com/docs/loki/latest/query/metric_queries/).",
        },
        {
          t: "**Alert trên series đã ghi**, không trên query log chạy lại mỗi lần đánh giá.",
          why: "Recording rule tính trước query hay dùng hoặc đắt rồi lưu thành metric mới (https://grafana.com/docs/loki/latest/alert/). Metric filter của CloudWatch đã là metric nên đặt alarm trực tiếp được (https://docs.aws.amazon.com/AmazonCloudWatch/latest/logs/MonitoringLogData.html).",
        },
      ],
    },
    {
      title: "Nên và không nên",
      table: {
        head: ["Tình huống", "Chọn", "Lý do"],
        rows: [
          {
            cells: ["Service cũ hoặc phần mềm bên thứ ba không sửa được code", "Log-based metric", "Log là tín hiệu duy nhất có sẵn."],
            why: "Ví dụ hay gặp là log truy cập của nginx hay load balancer: đếm status 5xx theo route mà không cần sửa phần mềm.",
          },
          {
            cells: ["Metric cốt lõi của service mình, như rate, error, duration", "Metric trong code", "Số đếm không phụ thuộc log có tới kho hay không."],
            why: "Suy luận: log bị bỏ ở agent hay bị kho từ chối khi vượt tốc độ ghi thì metric cũng thiếu theo. Riêng GCP, metric do user định nghĩa vẫn tính cả log bị exclusion filter loại khỏi lưu trữ (https://docs.cloud.google.com/logging/docs/logs-based-metrics).",
          },
          {
            cells: ["Cần số liệu của tuần trước", "Query log trực tiếp", "Log-based metric không tính lại log cũ."],
            why: "CloudWatch chỉ phát metric cho sự kiện sau khi filter được tạo (https://docs.aws.amazon.com/AmazonCloudWatch/latest/logs/MonitoringLogData.html). GCP cũng chỉ tính log entry nhận được sau khi metric tồn tại (https://docs.cloud.google.com/logging/docs/logs-based-metrics).",
          },
        ],
      },
    },
  ],
  points: [
    {
      t: "**Dimension nhiều giá trị** trong CloudWatch metric filter có thể làm AWS tắt filter đó.",
      why: "AWS khuyên không dùng trường như `IPAddress` hay `requestID` làm dimension, và có thể tắt filter khi nó sinh 1000 cặp name/value khác nhau trong một khoảng thời gian. Tài liệu không nêu độ dài khoảng đó (https://docs.aws.amazon.com/AmazonCloudWatch/latest/logs/FilterAndPatternSyntaxForMetricFilters.html).",
    },
    {
      t: "**Đặt default value 0** cho filter không có dimension để metric liên tục, alert không nhầm \"không có dữ liệu\" với \"không có lỗi\".",
      why: "Không có default value thì CloudWatch không báo điểm nào ở phút không khớp; phút không có log nào được ghi vào thì cũng không báo giá trị (https://docs.aws.amazon.com/AmazonCloudWatch/latest/logs/MonitoringLogData.html).",
    },
  ],
  tips: [
    "Hỏi \"service cũ chỉ có log, cần alert\": nói metric filter hoặc recording rule, label ít giá trị, sau đó metric trong code.",
  ],
  cards: [
    [
      "Tạo metric filter hôm nay, có vẽ được lỗi của tuần trước không?",
      "Không. Metric filter và log-based metric chỉ tính log đến sau khi tạo; số cũ phải query log trực tiếp.",
    ],
    [
      "Vì sao không lấy `request_id` làm label của log-based metric?",
      "Mỗi giá trị là một time series mới, nên series tăng theo số request, vượt trần và có thể bị tắt hoặc throttle.",
    ],
    [
      "Khi nào nên phát metric từ code thay vì đếm log?",
      "Khi sửa được code và metric là cốt lõi như rate, error, latency: số không thiếu khi log bị bỏ hay đổi định dạng.",
    ],
  ],
});
