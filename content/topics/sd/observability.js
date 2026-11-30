BK.topic({
  id: "observability",
  track: "sd",
  section: "sd-core",
  title: "Observability: log, metric, trace",
  goal: "Đặt SLO, đo p99 và lần theo một request qua nhiều service",
  needs: ["numbers", "system-architecture"],
  tldr: {
    t: "**Metric**: có vấn đề không. **Trace**: chậm ở đâu. **Log**: chuyện gì đã xảy ra. SLI đo, SLO là mục tiêu, SLA là cam kết; **error budget** = 1 − SLO.",
    why: "Metric rẻ, gộp được nên dùng để cảnh báo; log chi tiết nhất nhưng đắt. Đếm lỗi bằng grep log thì vừa tốn vừa chậm phát hiện.",
  },
  story: {
    problem: "Request đi qua 6 service, user kêu chậm mà dashboard từng team đều \"bình thường\"; cảnh báo CPU 80% kêu suốt đêm vô ích.",
    idea: "Đo từ góc nhìn user, đặt SLO, gắn **trace id** vào mỗi request và log, truyền qua mọi service.",
    tradeoff: "Telemetry tốn tiền, nên phải sampling trace, giới hạn label metric, chọn mức log và thời gian lưu.",
  },
  diagrams: [
    {
      src: "content/svg/observability-trace-waterfall.svg",
      caption: "Waterfall cho thấy thời gian nằm ở service nào; `traceparent` giữ trace-id, đổi parent-id mỗi chặng.",
      source: "https://github.com/w3c/trace-context/blob/main/spec/20-http_request_header_format.md",
    },
  ],
  table: {
    head: ["Tín hiệu", "Trả lời câu hỏi", "Đặc điểm", "Dùng sai thì"],
    rows: [
      {
        cells: ["Metric", "Có vấn đề không, xu hướng?", "Số theo thời gian, gộp được", "Label `user_id` làm nổ time series"],
        why: "Mỗi tổ hợp label là một chuỗi: 10 triệu user là 1 tỉ chuỗi. Prometheus khuyên không dùng label cho user id, email (https://prometheus.io/docs/practices/naming/).",
      },
      {
        cells: ["Trace", "Chậm ở service nào, bước nào?", "Cây span của một request", "Giữ 100% trace thì tốn bằng tải thật"],
        why: "Mỗi span ghi bắt đầu, kết thúc và span cha, nên thấy gọi tuần tự hay song song.",
      },
      {
        cells: ["Log", "Chuyện gì xảy ra với đơn X?", "Sự kiện rời rạc, chi tiết nhất", "Dùng để đếm, cảnh báo: chậm, tốn"],
        why: "Đếm lỗi bằng quét log phải đọc lại toàn bộ dữ liệu; counter metric trả lời ngay.",
      },
    ],
  },
  points: [
    {
      t: "**OpenTelemetry** chuẩn hoá traces, metrics, logs và baggage; profiles còn đang phát triển (https://opentelemetry.io/docs/concepts/signals/).",
      why: "Instrument một lần, đổi backend không sửa code. Ba tín hiệu chung trace id nên nhảy từ metric sang trace và log được.",
    },
    {
      t: "**Percentile, không phải trung bình.** Request điển hình ~50ms nhưng 5% chậm gấp ~20 lần (https://sre.google/sre-book/service-level-objectives/). Gộp nhiều máy bằng **histogram**, không trung bình p99.",
      why: "Percentile không cộng được; cộng bucket mọi instance rồi mới `histogram_quantile` (https://prometheus.io/docs/practices/histograms/).",
    },
    {
      t: "**SLI → SLO → SLA.** SLI: tỉ lệ request `2xx` trong 300ms. SLO: 99.9% trong 30 ngày. SLA: có hậu quả như hoàn tiền; không hậu quả thì là SLO.",
      why: "SLO nội bộ đặt chặt hơn SLA để còn biên trước khi vi phạm hợp đồng.",
    },
    {
      t: "**Error budget** = 1 − SLO: 99.9% trong 30 ngày cho ≈ **43 phút** lỗi. Còn budget thì ra tính năng; hết thì dừng thay đổi rủi ro.",
      why: "Biến tranh luận \"nhanh hay ổn định\" thành một con số chung. Mỗi số 9 thêm tốn tăng vọt mà user không thấy khác.",
    },
    {
      t: "**Cảnh báo bằng burn rate.** SLO 99.9%: page khi tiêu **2% budget trong 1 giờ** (14.4) hoặc 5% trong 6 giờ (6); ticket khi 10% trong 3 ngày (https://sre.google/workbook/alerting-on-slos/).",
      why: "0.02 × 720 giờ = 14.4, giữ tốc độ đó thì hết budget trong ~2 ngày. CPU 80% chỉ là nguyên nhân có thể, không chắc user bị ảnh hưởng.",
    },
    {
      t: "**RED cho service, USE cho tài nguyên.** RED: Rate, Errors, Duration (https://grafana.com/blog/2018/08/02/the-red-method-how-to-instrument-your-services/). USE: Utilization, Saturation, Errors (https://www.brendangregg.com/usemethod.html).",
      why: "RED cho biết **có** vấn đề, USE tìm **tài nguyên** gây ra. Dùng 70% vẫn có thể có queue dài.",
    },
    {
      t: "**Tracing**: W3C `traceparent` = `version-traceid-parentid-flags`, trace id 16 byte, parent id 8 byte. **Head sampling** rẻ nhưng bỏ sót trace lỗi; **tail sampling** giữ được nhưng tốn bộ nhớ.",
      why: "Một service quên truyền header là trace đứt tại đó. Lúc bắt đầu chưa biết trace sẽ lỗi, nên head 1% chỉ giữ 1% trace lỗi (https://opentelemetry.io/docs/concepts/sampling/).",
    },
  ],
  sections: [
    {
      title: "Log ở mức code",
      points: [
        {
          t: "**Structured log**: mỗi dòng là JSON có trường cố định (`ts`, `level`, `msg`, `trace_id`, `order_id`).",
          why: "Lọc chính xác `order_id = 42` thay vì regex, và nối với trace qua `trace_id`.",
        },
        {
          t: "**Correlation id**: mọi dòng log của một request mang cùng trace id, kể cả qua thread pool hay queue.",
          why: "Ngữ cảnh thread cũ không tự đi theo, nên phải mang id tường minh.",
        },
        {
          t: "**Mức log** có nghĩa thống nhất; không log secret, token, mật khẩu, số thẻ.",
          why: "`ERROR` phải là thứ cần người xem. Log được nhiều người đọc và lưu lâu hơn dữ liệu gốc.",
        },
      ],
    },
  ],
  table2Title: "Mỗi số 9 cho phép bao nhiêu thời gian lỗi (kỳ 30 ngày)",
  table2: {
    head: ["SLO", "Error budget", "Lỗi cho phép / 30 ngày"],
    rows: [
      ["99%", "1%", "7.2 giờ"],
      ["99.9%", "0.1%", "≈ 43 phút"],
      ["99.95%", "0.05%", "≈ 22 phút"],
      { cells: ["99.99%", "0.01%", "≈ 4.3 phút"], why: "Tính bằng (1 − SLO) × 43200 phút. Với 4 phút mỗi tháng, deploy lỗi phải được rollback tự động vì người không kịp phản ứng." },
    ],
  },
  tips: [
    "Nêu NFR \"99.9%, p99 < 200ms\" thì nói luôn đo ở đâu, bằng **histogram**, cảnh báo bằng **burn rate**.",
    "Hỏi \"chậm ở đâu\" thì trả lời theo thứ tự: RED dashboard, trace của request chậm, rồi log theo trace id.",
  ],
  cards: [
    [
      "Vì sao không lấy trung bình p99 của 10 server?",
      "Percentile không cộng được, nhất là khi tải mỗi máy khác nhau. Cộng bucket histogram rồi tính quantile.",
    ],
    [
      "SLO 99.9% trong 30 ngày cho phép bao nhiêu phút lỗi?",
      "0.1% × 43200 phút ≈ 43 phút.",
    ],
    [
      "Vì sao cảnh báo theo burn rate tốt hơn CPU 80%?",
      "Burn rate đo trực tiếp user có bị ảnh hưởng và nhanh tới đâu. CPU cao có thể không ảnh hưởng ai.",
    ],
  ],
});
