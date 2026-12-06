BK.topic({
  id: "observability",
  track: "sd",
  section: "sd-core",
  title: "Observability: log, metric, trace",
  goal: "Đặt SLO, đo p99 và lần theo một request qua nhiều service",
  needs: ["numbers", "system-architecture"],
  tldr: {
    t: "Metric báo có vấn đề, trace chỉ chậm ở đâu, log kể chuyện đã xảy ra. SLI đo, SLO là mục tiêu, SLA là cam kết. **Error budget** = 1 − SLO.",
    why: "Metric rẻ, gộp được nên dùng để cảnh báo; log chi tiết nhất nhưng đắt. Đếm lỗi bằng grep log thì vừa tốn vừa chậm phát hiện.",
  },
  story: {
    problem: "Request qua 6 service, user kêu chậm mà dashboard nào cũng \"bình thường\"; cảnh báo CPU 80% kêu suốt đêm vô ích.",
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
        why: "Mỗi tổ hợp giá trị label là một time series: 10 triệu user thành ít nhất 10 triệu chuỗi, nhân thêm với các label khác. Prometheus khuyên không dùng label cho user id, email (https://prometheus.io/docs/practices/naming/).",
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
      t: "**OpenTelemetry** — chuẩn chung cho traces, metrics, logs và baggage.",
      why: "Profiles còn đang phát triển (https://opentelemetry.io/docs/concepts/signals/). Instrument một lần, đổi backend không sửa code. Ba tín hiệu chung trace id nên nhảy từ metric sang trace và log được.",
    },
    {
      t: "**Percentile, không phải trung bình** — gộp nhiều máy bằng **histogram**, không trung bình p99.",
      why: "Trung bình che đuôi chậm: request điển hình ~50ms nhưng 5% chậm gấp ~20 lần (https://sre.google/sre-book/service-level-objectives/). Percentile không cộng được; cộng bucket mọi instance rồi mới `histogram_quantile` (https://prometheus.io/docs/practices/histograms/). Xem Loại metric và histogram.",
    },
    {
      t: "**SLI, SLO, SLA** — SLI là số đo, SLO là mục tiêu, SLA là SLO kèm hậu quả như hoàn tiền.",
      why: "Ví dụ SLI: tỉ lệ request `2xx` trong 300ms; SLO: 99.9% trong 30 ngày. SLO nội bộ đặt chặt hơn SLA để còn biên trước khi vi phạm hợp đồng.",
    },
    {
      t: "**Error budget** = 1 − SLO; còn budget thì ra tính năng, hết thì dừng thay đổi rủi ro.",
      why: "SLO 99.9% trong 30 ngày cho ≈ **43 phút** lỗi. Biến tranh luận \"nhanh hay ổn định\" thành một con số chung. Mỗi số 9 thêm tốn tăng vọt mà user không thấy khác.",
    },
    {
      t: "**Burn rate** — cảnh báo theo tốc độ tiêu budget: page khi tiêu **2% trong 1 giờ**, SLO 99.9%.",
      why: "Còn page khi 5% trong 6 giờ (burn rate 6) và ticket khi 10% trong 3 ngày (https://sre.google/workbook/alerting-on-slos/). 0.02 × 720 giờ = 14.4, giữ tốc độ đó thì hết budget trong ~2 ngày.",
    },
    {
      t: "**RED và USE** — RED đo service (Rate, Errors, Duration); USE đo tài nguyên (Utilization, Saturation, Errors).",
      why: "RED (https://grafana.com/blog/2018/08/02/the-red-method-how-to-instrument-your-services/) và USE (https://www.brendangregg.com/usemethod.html). RED cho biết **có** vấn đề, USE tìm **tài nguyên** gây ra. Dùng 70% vẫn có thể có queue dài. Xem Dashboard theo tầng và dashboard-as-code.",
    },
    {
      t: "**Tracing** — header `traceparent` mang trace id qua mọi service; một service quên truyền là trace đứt tại đó.",
      why: "W3C `traceparent` = `version-traceid-parentid-flags`, trace id 16 byte, parent id 8 byte (https://www.w3.org/TR/trace-context/). Head và tail sampling: xem mục \"Trace qua hop bất đồng bộ\".",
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
        {
          t: "**Logging contract**: bộ trường cố định, bỏ trường chưa biết, kiểm bằng một spec chung cho mọi ngôn ngữ.",
          why: "Bộ trường gồm `ts`, `level`, `service`, `env`, `version`, `trace_id`, `span_id`, `route` (dạng template), `status`, `duration_ms`. Bỏ hẳn trường thiếu thay vì ghi `null` hoặc chuỗi rỗng để truy vấn không lẫn. Spec dùng chung để service Java và Python ra cùng schema.",
        },
        {
          t: "**Một dòng tổng kết cho mỗi đơn vị công việc**, kèm `disposition` như `processed`, `retryable`, `poison`, `duplicate`, `rejected`.",
          why: "Consumer message không có status HTTP, nên disposition thay vai trò đó và cảnh báo được theo loại lỗi. Định danh nhạy cảm như mã thiết bị ghi dưới dạng keyed hash để vẫn nối được các dòng mà không lộ giá trị gốc.",
        },
      ],
    },
    {
      title: "Thu thập: app không tự gửi telemetry",
      points: [
        {
          t: "**App chỉ ghi log JSON ra stdout, mở endpoint metric và gửi trace OTLP tới collector.**",
          why: "Collector chạy cạnh app (agent hoặc DaemonSet) lo gửi tới backend, gắn thêm thuộc tính Kubernetes và chuẩn hóa `level`. Đổi backend log hay trace chỉ sửa cấu hình collector, không build lại app (https://opentelemetry.io/docs/collector/).",
        },
        {
          t: "**Metric thường được kéo (pull)**: Prometheus scrape endpoint của app theo chu kỳ.",
          why: "Pull cho biết ngay target nào chết vì scrape thất bại, và app không cần biết địa chỉ backend. Port metric nên có tên cố định để cấu hình scrape chung cho mọi service (https://prometheus.io/docs/introduction/faq/).",
        },
      ],
    },
    {
      title: "Cardinality: label nào bị cấm",
      points: [
        {
          t: "**Label metric** — chỉ nhận giá trị ít, biết trước: route template, method, nhóm status.",
          why: "Prometheus khuyên giữ cardinality mỗi metric dưới 10 và tìm cách khác nếu vượt 100 (https://prometheus.io/docs/practices/instrumentation/). Nổ series làm tốn RAM và query chậm. Trần và quota để chặn nổ series: xem Telemetry Cost & Governance.",
        },
        {
          t: "**Cấm trong metric label**: tenant id, user id, raw path, command id, trace id, nội dung exception.",
          why: "Route chưa khớp phải báo một giá trị cố định như `NOT_FOUND`, không báo path thô, vì kẻ gọi sinh được vô hạn path.",
        },
        {
          t: "**Dữ liệu cardinality cao đưa vào log và trace**, lọc bằng truy vấn thay vì label.",
          why: "Backend log kiểu Loki chỉ lập chỉ mục trên vài label (cluster, namespace, service, env, level); phần còn lại nằm trong body JSON và lọc lúc truy vấn (https://grafana.com/docs/loki/latest/get-started/labels/).",
        },
      ],
    },
    {
      title: "RED và PromQL cơ bản",
      intro: "Mỗi route cần ba số: số request mỗi giây, tỉ lệ lỗi, độ trễ p95.",
      code: {
        lang: "promql",
        lines: [
          ["sum by (route) (rate(http_server_requests_seconds_count[5m]))", "Rate"],
          [
            "sum by (route) (rate(http_server_requests_seconds_count{outcome=\"SERVER_ERROR\"}[5m]))",
            "Errors: chia cho Rate để ra tỉ lệ",
          ],
          [
            "histogram_quantile(0.95, sum by (le, route) (rate(http_server_requests_seconds_bucket[5m])))",
            "Duration p95",
          ],
        ],
      },
      points: [
        {
          t: "**Dùng `rate()` cho counter** và `histogram_quantile` trên bucket đã gộp theo `le`.",
          why: "Counter chỉ tăng nên giá trị thô vô nghĩa, `rate` cho tốc độ trong cửa sổ. Phải giữ nhãn `le` khi `sum by` thì mới tính được quantile (https://prometheus.io/docs/prometheus/latest/querying/functions/). Tên metric ở đây là ví dụ và phải bật histogram bucket thì mới có `_bucket`.",
        },
      ],
    },
    {
      title: "Trace qua hop bất đồng bộ",
      points: [
        {
          t: "**Lưu `traceparent` cùng message** trong outbox hoặc header queue, consumer lấy ra làm context cha.",
          why: "HTTP có header, nhưng hàng đợi không truyền ngữ cảnh tự động. Producer inject `traceparent` vào thuộc tính message, consumer extract để một trace phủ API, queue và worker. Với outbox, cột `traceparent` phải được ghi cùng giao dịch (https://www.w3.org/TR/trace-context/).",
        },
        {
          t: "**Mỗi đơn vị công việc vào là một span SERVER hoặc CONSUMER**; tên span có cardinality thấp.",
          why: "Tên dạng `METHOD /orders/{id}` (route template), không phải `/orders/42`. Business key như mã đơn đặt vào attribute, không chứa PII. Lỗi bị bắt rồi trả về thất bại phải đặt span status `Error`, nếu không trace trông như thành công (https://opentelemetry.io/docs/specs/semconv/http/http-spans/).",
        },
        {
          t: "**Sampling theo hai tầng**: head giữ theo span cha, collector tail sampling giữ lỗi và trace chậm.",
          why: "Head sampling quyết định lúc bắt đầu, khi chưa biết trace sẽ lỗi, nên head 1% chỉ giữ 1% trace lỗi. Tail sampling quyết định khi trace xong nên giữ được mọi trace lỗi và trace chậm, đổi lại collector phải giữ span trong RAM (https://opentelemetry.io/docs/concepts/sampling/). Xem Distributed Tracing chuyên sâu.",
        },
      ],
    },
    {
      title: "Continuous profiling",
      points: [
        {
          t: "**Profiler lấy mẫu stack liên tục** và vẽ flamegraph theo thời gian và theo version, như tín hiệu thứ tư.",
          why: "Trace nói chậm ở span nào, flamegraph nói hàm nào tốn CPU trong span đó. Dùng sampling profiler ở tần số thấp cố định trong server đa luồng; bật profiler chi tiết như `cProfile` cho từng request dễ xung đột giữa các thread và tốn tài nguyên. OpenTelemetry mới đang chuẩn hóa profiles (https://opentelemetry.io/docs/concepts/signals/).",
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
      "Head sampling 1% có đủ để điều tra lỗi hiếm không?",
      "Không: head quyết định trước khi biết trace lỗi nên chỉ giữ 1% trace lỗi. Dùng tail sampling ở collector để giữ mọi trace lỗi.",
    ],
    [
      "Vì sao cảnh báo theo burn rate tốt hơn CPU 80%?",
      "Burn rate đo trực tiếp user có bị ảnh hưởng và nhanh tới đâu. CPU cao có thể không ảnh hưởng ai.",
    ],
  ],
});
