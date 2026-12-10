BK.problem({
  id: "observability-pipeline",
  level: 3,
  title: "Pipeline observability cho nền tảng microservice trên Kubernetes",
  summary: "Thu log, metric, trace từ hàng chục service qua collector, truy được một request xuyên HTTP và queue, với chi phí và cardinality có kiểm soát.",
  topics: ["observability", "k8s-operations", "incident-response", "queue", "load-testing"],
  fr: [
    "Thu log, metric, trace (và profile) từ mọi service mà app không tự gửi telemetry",
    "Truy một request xuyên HTTP và queue bằng một trace",
    "Dashboard RED theo route và alert theo SLO",
    "Tìm log theo trace id, service, môi trường",
  ],
  nfr: [
    {
      t: "Chi phí lưu trữ và cardinality có trần",
      why: "Mỗi tổ hợp label là một time series, nên một label như tenant hay raw path làm số series nhân lên và RAM của backend phình theo (https://prometheus.io/docs/practices/naming/#labels). Dữ liệu cardinality cao đi vào log và trace, không vào label metric.",
    },
    {
      t: "Telemetry không làm chậm hay làm chết app",
      why: "App chỉ ghi stdout, mở endpoint metrics và gửi OTLP tới agent cục bộ. Backend chậm thì collector đệm hoặc bỏ dữ liệu, request của người dùng không bị ảnh hưởng.",
    },
    {
      t: "Truy được một request xuyên HTTP và queue",
      why: "Context của trace phải đi theo message thì trace mới không đứt ở queue. Chuẩn W3C Trace Context quy định header `traceparent` (https://www.w3.org/TR/trace-context/).",
    },
    {
      t: "Không lộ PII trong telemetry",
      why: "Log và trace thường được nhiều người đọc và giữ lâu. Định danh cá nhân phải bị loại hoặc hash có khóa (keyed hash) trước khi rời app.",
    },
  ],
  capacity: "Giả định 60 service, mỗi service 8 pod, 100 request/s/pod ở peak, mỗi request 1 dòng log ~500 B. Log: 60×8×100×500 B ≈ 24 MB/s ≈ 2 TB/ngày nếu giữ hết. Trace giữ ~5% sau tail sampling (cộng mọi lỗi và request chậm). Metric: 60 service × 40 route × 12 bucket × 8 pod ≈ 230k series, còn nếu thêm label tenant 500 giá trị thì ≈ 115 triệu series. Đây là cách tính minh hoạ, không phải số đo thật.",
  entities: ["Service", "Collector (agent)", "Gateway collector", "Trace", "SLO"],
  api: [
    "App → stdout: log JSON một dòng mỗi event (trace_id, service, env, route template)",
    "App → GET /metrics (Prometheus scrape) · OTLP :4317 tới agent cục bộ",
    "Query: PromQL (metric), LogQL (log), tìm theo trace id (trace)",
    "Alert: rule theo SLO → Alertmanager → on-call",
  ],
  hldWhy: [
    "**Agent trên mỗi node** đọc log và nhận OTLP cục bộ, để app không biết backend ở đâu hay đang chậm.",
    "**Gateway collector** gom trace theo trace id rồi tail sampling, vì quyết định giữ hay bỏ cần thấy cả trace.",
    "**Backend theo tín hiệu** (metric, log, trace) vì mỗi loại có mô hình lưu và truy vấn khác nhau.",
    "**Queue đệm trước backend** hấp thụ đợt tăng và backend chậm thay vì dồn ngược về app.",
  ],
  hld: {
    id: "hld-observability-pipeline",
    title: "HLD — Pipeline observability",
    h: 370,
    scenario: "App chỉ ghi stdout và gửi OTLP tới agent; collector làm giàu, lấy mẫu rồi đẩy tới backend theo tín hiệu.",
    context: "Log đi đường stdout, metric đi đường scrape, trace đi đường OTLP. Collector là điểm duy nhất biết backend, nên đổi backend hay giảm tải đều làm ở đó.",
    nodes: [
      { id: "app", x: 80, y: 80, label: "Service A,B...", s: "stdout · /metrics · OTLP" },
      { id: "agent", x: 80, y: 300, label: "Agent / node", s: "DaemonSet" },
      { id: "gw", x: 330, y: 190, label: "Gateway collector", w: 160, s: "tail sampling" },
      { id: "buf", x: 330, y: 320, label: "Queue đệm" },
      { id: "prom", x: 580, y: 60, label: "Metric store" },
      { id: "logs", x: 580, y: 190, label: "Log store" },
      { id: "trace", x: 580, y: 320, label: "Trace store" },
    ],
    links: [
      ["app", "agent"],
      ["agent", "gw"],
      ["gw", "buf"],
      ["gw", "trace"],
      ["buf", "logs"],
      ["prom", "app"],
    ],
    variants: [
      {
        name: "Một request xuyên queue",
        steps: [
          {
            note: "Service A nhận request, tạo trace và **gắn `traceparent` vào message** trước khi đẩy lên queue.",
            msgs: [
              ["app", "agent", "OTLP span A"],
              ["app", "agent", "log JSON trace_id=ab12"],
            ],
            detail: "Span A gửi tới agent cục bộ trên cùng node, không đi qua mạng tới backend. Message mang context (`traceparent`) để consumer nối span của mình về span producer (https://opentelemetry.io/docs/specs/semconv/messaging/messaging-spans/).",
          },
          {
            note: "Worker lấy message, **extract context** và tạo span nối về span A.",
            msgs: [["app", "agent", "OTLP span B (nối ab12)"]],
            detail: "OpenTelemetry mặc định dùng span link; span con chỉ là tuỳ chọn khi xử lý từng message. Không extract thì span của worker không nối được về producer và trace đứt ở queue, đúng chỗ khó debug nhất. Span name dùng template, không dùng id thật.",
          },
          {
            note: "Agent đẩy lên **gateway**; gateway gom đủ span của trace rồi mới quyết định giữ.",
            msgs: [["agent", "gw", "span A,B"]],
            detail: "Tail sampling cần thấy cả trace, nên mọi span cùng trace id phải tới cùng một gateway, nhờ load-balancing exporter định tuyến theo trace id (https://github.com/open-telemetry/opentelemetry-collector-contrib/blob/main/exporter/loadbalancingexporter/README.md). Gateway giữ span trong bộ nhớ và chỉ chờ trong một khoảng `decision_wait` (mặc định 30 giây) rồi quyết định, kể cả khi span đến muộn chưa tới (https://github.com/open-telemetry/opentelemetry-collector-contrib/blob/main/processor/tailsamplingprocessor/README.md).",
          },
          {
            note: "Trace có lỗi hoặc chậm thì **giữ**; trace bình thường chỉ giữ một tỉ lệ nhỏ.",
            msgs: [["gw", "trace", "giữ ab12", "ok"]],
            set: { gw: "giữ lỗi + chậm + 5%" },
            lesson: "Head sampling rẻ nhưng bỏ cả trace lỗi; tail sampling giữ đúng cái cần xem với giá bộ nhớ.",
            detail: "Head sampling quyết ngay ở app khi chưa biết trace có lỗi không, nên có thể vứt đúng trace cần điều tra. Tail sampling quyết sau khi trace xong nhưng phải giữ span trong bộ nhớ.",
          },
        ],
      },
      {
        name: "Backend lưu trữ chậm",
        steps: [
          {
            note: "Log store chậm hoặc ngừng nhận.",
            msgs: [["buf", "logs", "ghi chậm", "err"]],
            set: { logs: "quá tải" },
            bad: ["logs"],
            detail: "Nếu app hay agent đồng bộ chờ backend thì request của người dùng bị kéo chậm theo. Đây là lý do app không bao giờ gửi thẳng tới backend.",
          },
          {
            note: "Queue đệm giữ dữ liệu; collector giới hạn bộ nhớ và **bỏ có chủ đích** khi đầy.",
            msgs: [["gw", "buf", "đẩy vào đệm", "warn"]],
            set: { buf: "đang đầy dần" },
            detail: "Collector có `memory_limiter` để từ chối dữ liệu mới trước khi hết RAM (https://github.com/open-telemetry/opentelemetry-collector/blob/main/processor/memorylimiterprocessor/README.md). Hàng đợi gửi của exporter có kích thước hữu hạn, đầy thì bỏ dữ liệu (https://github.com/open-telemetry/opentelemetry-collector/blob/main/exporter/exporterhelper/README.md). Bỏ log là chấp nhận được, app chết thì không.",
          },
          {
            note: "Backend hồi phục, đệm xả dần; dashboard đo độ trễ và số mẫu bị bỏ.",
            msgs: [["buf", "logs", "xả đệm", "ok"]],
            set: { logs: "ổn", buf: "rỗng dần" },
            lesson: "Pipeline phải tự quan sát được: đo số bản ghi bị bỏ và độ trễ từ app tới backend.",
            detail: "Pipeline không có metric của chính nó thì mất dữ liệu mà không ai biết. Cảnh báo khi số mẫu bị bỏ hoặc độ trễ vượt ngưỡng.",
          },
        ],
      },
    ],
  },
  deep: [
    {
      q: "Chọn label nào cho metric?",
      bad: "Gắn tenant id, user id, đường dẫn thật làm label để lọc cho tiện.",
      good: "Chỉ dùng label ít giá trị: service, route template, method, nhóm status.",
      great: "Có danh sách label cho phép và kiểm tự động; chi tiết cardinality cao đi vào log và trace.",
      why: {
        bad: "Mỗi giá trị mới sinh một time series, nên số series bằng tích số giá trị của các label và bùng nổ khi có user id hay raw path (https://prometheus.io/docs/practices/naming/#labels). Chỉ thêm label tenant 500 giá trị đã đẩy khoảng 230 nghìn series lên khoảng 115 triệu, kéo RAM và thời gian query của backend tăng theo.",
        good: "Số series bị chặn bởi tập giá trị nhỏ và biết trước. Còn thiếu cơ chế ngăn một service mới vô tình thêm label xấu.",
        great: "Kiểm danh sách label ở CI hoặc giới hạn series tại collector để lỗi lộ sớm. Câu hỏi theo tenant trả lời bằng log và trace, nơi mỗi bản ghi độc lập. Loki cũng khuyến nghị label ít giá trị (https://grafana.com/docs/loki/latest/get-started/labels/).",
      },
    },
    {
      q: "Lấy mẫu trace thế nào?",
      bad: "Giữ 100% mọi trace.",
      good: "Head sampling 5% ở app.",
      great: "App gửi mọi span tới collector; gateway tail sampling giữ mọi lỗi, mọi request chậm và khoảng 5% phần còn lại.",
      why: {
        bad: "Ở peak giả định 60 service × 8 pod × 100 request/s, tức khoảng 48 nghìn trace mỗi giây, nên chi phí lưu trữ tăng thẳng theo lưu lượng. Phần lớn là trace bình thường không ai đọc, nên tiền lưu trữ vượt giá trị thu được.",
        good: "Head sampling quyết định ngay khi trace bắt đầu nên rẻ và đơn giản, nhưng lúc đó chưa biết trace có lỗi hay chậm. Vì vậy nó bỏ 95% trace lỗi cùng với trace bình thường, đúng loại cần điều tra nhất.",
        great: "Tail sampling quyết định sau khi có đủ span nên giữ được mọi lỗi và request chậm mà lưu trữ vẫn giảm khoảng 20 lần. Đổi lại gateway phải giữ span trong bộ nhớ và mọi span cùng trace id phải tới cùng một instance (https://github.com/open-telemetry/opentelemetry-collector-contrib/blob/main/processor/tailsamplingprocessor/README.md).",
      },
    },
    {
      q: "Alert thế nào cho khỏi ồn?",
      bad: "Alert khi CPU hoặc số lỗi vượt ngưỡng cố định.",
      good: "Alert theo tỉ lệ lỗi và p99 trên cửa sổ trượt.",
      great: "Alert theo SLO bằng burn rate nhiều cửa sổ, chỉ page khi ngân sách lỗi cháy đủ nhanh.",
      why: {
        bad: "Ngưỡng tuyệt đối không phản ánh trải nghiệm người dùng và dao động theo tải, nên vừa ồn vừa sót.",
        good: "Gắn với triệu chứng người dùng thấy, nhưng ngưỡng vẫn chọn tuỳ ý, không gắn với cam kết.",
        great: "Burn rate đo tốc độ tiêu ngân sách lỗi, kết hợp cửa sổ dài và ngắn để vừa phát hiện nhanh vừa không báo nhầm khi sự cố đã qua (https://sre.google/workbook/alerting-on-slos/). Xem SLO & Alerting thực chiến.",
      },
    },
  ],
  sims: ["queue", "retry-storm"],
  tiers: [
    {
      title: "Thu ba tín hiệu từ một service",
      angle: "Thiết kế tối thiểu: một service, một chỗ xem log, metric và trace.",
      points: [
        {
          t: "App ghi log JSON ra stdout, mở `/metrics`, gửi trace OTLP tới collector.",
          why: "App không biết backend là gì nên đổi backend không phải sửa app. Ghi stdout/stderr là cách phổ biến nhất trên Kubernetes, và agent chạy dạng DaemonSet trên mỗi node thu thập mà không phải sửa app (https://kubernetes.io/docs/concepts/cluster-administration/logging/).",
        },
        "Mỗi dòng log có `trace_id`, `service`, `env` để nhảy từ log sang trace.",
        "Dashboard RED (rate, errors, duration) theo route template, không theo đường dẫn thật.",
      ],
    },
    {
      title: "Hàng chục service, tải tăng 100 lần",
      angle: "Khối lượng telemetry tăng tuyến tính theo tải và số service, còn ngân sách thì không.",
      points: [
        {
          t: "Tách agent cục bộ (mỗi node) khỏi gateway collector (gom và lấy mẫu).",
          why: "Agent nhận nhanh để app không chờ. Gateway làm việc cần nhìn toàn cục như tail sampling, định tuyến theo trace id để mọi span cùng trace tới cùng instance (https://github.com/open-telemetry/opentelemetry-collector-contrib/blob/main/exporter/loadbalancingexporter/README.md).",
        },
        {
          t: "Tail sampling: giữ mọi lỗi, mọi request chậm, vài phần trăm phần còn lại.",
          why: "Giảm lưu trữ trace theo bậc độ lớn mà vẫn giữ trace cần điều tra. Cái giá là bộ nhớ gateway giữ span chờ quyết định (https://opentelemetry.io/docs/concepts/sampling/).",
        },
        "Label metric có danh sách cho phép; chi tiết cardinality cao vào log và trace.",
        "Log: chỉ vài label cố định để index, còn lại lọc trong thân JSON lúc query.",
      ],
    },
    {
      title: "Backend chậm hoặc chết",
      angle: "Từ đường chạy thuận sang đường lỗi: pipeline phải giảm cấp có kiểm soát, không kéo app theo.",
      points: [
        {
          t: "Đệm giới hạn ở collector (`memory_limiter`, hàng đợi gửi hữu hạn); đầy thì bỏ có chủ đích.",
          why: "Chọn rõ thứ bỏ trước: trace bình thường và log mức thấp bỏ trước, lỗi giữ lâu hơn. Hết RAM thì collector chết và mất tất cả (https://github.com/open-telemetry/opentelemetry-collector/blob/main/processor/memorylimiterprocessor/README.md).",
        },
        {
          t: "Trace đi xuyên queue bằng `traceparent` trong message.",
          why: "Consumer extract context rồi tạo span link (hoặc span con khi xử lý từng message) về span producer để trace không đứt ở hop bất đồng bộ (https://opentelemetry.io/docs/specs/semconv/messaging/messaging-spans/).",
        },
        "Exception bị bắt mà không ném lại vẫn phải ghi vào span và log, nếu không lỗi biến mất khỏi dashboard.",
        "Pipeline có metric của chính nó: số bản ghi bị bỏ, độ trễ app → backend, độ sâu đệm.",
      ],
    },
    {
      title: "Truy cập, PII và alert đáng tin",
      angle: "Telemetry là dữ liệu nhạy cảm và là nguồn quyết định gọi người dậy lúc nửa đêm.",
      points: [
        {
          t: "Hợp đồng log: tập field cố định, omit field không biết, cấm PII và secret.",
          why: "Cùng một schema cho mọi ngôn ngữ nên query chéo service không phải dịch field. Định danh thiết bị hay người dùng cần hash có khóa trước khi vào log để vẫn tương quan được mà không lộ giá trị thật.",
        },
        {
          t: "Alert theo SLO bằng burn rate nhiều cửa sổ, kèm đường dẫn tới runbook.",
          why: "Ngân sách lỗi cháy nhanh thì gọi người trực (page), cháy chậm thì chỉ mở ticket, nên đêm khuya chỉ bị gọi khi thật sự gấp (https://sre.google/workbook/alerting-on-slos/). Runbook đi kèm giúp người vừa bị gọi dậy biết bước kiểm tra đầu tiên mà không phải đoán.",
        },
        "Phân quyền đọc log theo môi trường; môi trường prod hạn chế người xem.",
        "Môi trường dùng chung cluster tách bằng label `env`, không trộn dữ liệu khi truy vấn.",
      ],
    },
    {
      title: "Chi phí và tiến hoá",
      angle: "Hệ thống chạy ổn, câu hỏi chuyển sang tiền lưu trữ và thay đổi theo thời gian.",
      points: [
        {
          t: "Retention theo tầng: nóng vài ngày query nhanh, nguội lâu hơn trên object storage, metric hạ độ phân giải.",
          why: "Phần lớn truy vấn là về sự cố gần đây. Dữ liệu cũ hiếm đọc nên để ở lưu trữ rẻ và chấp nhận query chậm. Xem Log pipeline và retention theo tầng.",
        },
        "Chi phí tính theo từng service: service nào phát nhiều log nhất thì chủ của nó thấy con số.",
        {
          t: "Đổi backend bằng cách đổi exporter ở collector, không sửa app.",
          why: "Vì app chỉ nói OTLP, stdout và `/metrics` nên migration backend gói gọn ở collector và chạy song song hai đường để so sánh.",
        },
        "Thêm tín hiệu thứ tư (continuous profiling) khi dashboard cho biết chậm ở đâu nhưng không biết hàm nào.",
        "Chạy load test để chỉnh tỉ lệ sampling và kích thước đệm bằng số đo, không đoán.",
      ],
    },
  ],
});
