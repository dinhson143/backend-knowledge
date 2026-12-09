BK.topic({
  id: "distributed-tracing",
  track: "sd",
  section: "sd-core",
  title: "Distributed Tracing chuyên sâu",
  goal: "Ghi span đúng nghĩa, nối batch bằng link, chạy tail sampling, đi từ metric sang trace",
  needs: ["observability", "context-propagation"],
  tldr: {
    t: "Trace có ích khi span **đúng ngữ nghĩa** và batch được nối bằng span link. Tail sampling cần mọi span của một trace về **cùng collector**. **Exemplar** nối metric với trace.",
    why: "Truyền `traceparent` qua service và queue nằm ở hai topic khác. Xem Observability: log, metric, trace. Xem Context Propagation qua Async và Thread. Topic này đi sâu vào việc ghi span, giữ trace nào và tìm trace từ dashboard.",
  },
  story: {
    problem: "Có trace nhưng lỗi vẫn hiện xanh, trace của consumer batch bị đứt, và trace lỗi hiếm đã bị sampling bỏ.",
    idea: "Ghi span theo semantic convention, nối batch bằng link, quyết định giữ trace ở collector sau khi trace xong.",
    tradeoff: "Tail sampling cần collector giữ trạng thái và routing theo trace id, nên vận hành nặng hơn head sampling.",
  },
  diagrams: [
    {
      src: "content/svg/distributed-tracing-tail-sampling.svg",
      caption: "Tail sampling hai tầng: tầng 1 route theo trace id, tầng 2 chặn bộ nhớ, chờ trace xong rồi áp policy và nhớ quyết định cho span muộn.",
      source: "https://github.com/open-telemetry/opentelemetry-collector-contrib/blob/main/processor/tailsamplingprocessor/README.md",
    },
  ],
  sections: [
    {
      title: "Bốn trường quyết định nghĩa của span",
      table: {
        head: ["Trường", "Dùng để", "Lỗi hay gặp"],
        rows: [
          {
            cells: ["Span kind", "Nói span là gọi ra, nhận vào, nội bộ, gửi job hay xử lý job.", "Mọi span để `INTERNAL` nên mất dấu lời gọi giữa các service."],
            why: "OpenTelemetry có năm kind: `CLIENT` và `SERVER` cho lời gọi đồng bộ, `PRODUCER` cho việc tạo job xử lý sau, `CONSUMER` cho việc xử lý job đó, `INTERNAL` cho thao tác không qua biên process (https://opentelemetry.io/docs/concepts/signals/traces/).",
          },
          {
            cells: ["Status", "Đánh dấu span lỗi bằng `Error`; để `Unset` khi thành công.", "Bắt exception rồi trả lỗi nhưng quên đặt `Error`."],
            why: "`Unset` nghĩa là thao tác xong không lỗi. `Ok` là quyết định cuối do developer đặt tường minh, và đa số trường hợp không cần đặt (https://opentelemetry.io/docs/concepts/signals/traces/).",
          },
          {
            cells: ["Span event", "Ghi một thời điểm có ý nghĩa bên trong span.", "Dùng event cho dữ liệu không cần mốc giờ."],
            why: "OpenTelemetry khuyên hỏi một câu: mốc thời gian có quan trọng không. Có thì dùng event, không thì dùng attribute (https://opentelemetry.io/docs/concepts/signals/traces/).",
          },
          {
            cells: ["Span link", "Nối span với một hay nhiều span khác có quan hệ nhân quả.", "Ép batch vào một parent nên mất liên hệ với các producer khác."],
            why: "Link là tuỳ chọn và cho phép một span trỏ tới nhiều span, kể cả span ở trace khác (https://opentelemetry.io/docs/concepts/signals/traces/).",
          },
        ],
      },
    },
    {
      title: "Batch và fan-in: link thay vì parent",
      points: [
        {
          t: "**Span consumer xử lý batch link tới từng message**, vì một span chỉ có một parent.",
          why: "Semantic convention của messaging ghi rõ: span \"Receive\" hoặc \"Process\" nên link tới creation context của mỗi message nó xử lý. Link là cách duy nhất nối producer với consumer khi xử lý theo batch (https://opentelemetry.io/docs/specs/semconv/messaging/messaging-spans/).",
        },
        {
          t: "**Chỉ khi xử lý đúng một message**, span \"Process\" mới được lấy creation context của message làm parent.",
          why: "Spec cho phép (MAY) cách này chỉ với kịch bản một message, và instrumentation nên ghi rõ nó có làm vậy không. Nếu việc xử lý chạy trong một span khác, như span HTTP server, spec không khuyến nghị làm mặc định. Khi vẫn dùng, phải thêm context đang chạy làm link (https://opentelemetry.io/docs/specs/semconv/messaging/messaging-spans/).",
        },
        {
          t: "**Fan-in của job tổng hợp** cũng dùng link tới các span đầu vào.",
          why: "Đây là áp dụng cùng nguyên tắc cho job gom kết quả từ nhiều request, không phải quy định riêng của spec. Backend phải hỗ trợ hiển thị link thì người đọc mới đi theo được.",
        },
      ],
    },
    {
      title: "Tail sampling ở collector",
      intro: "Tail sampling quyết định giữ trace sau khi trace đã xong. Năm bước dưới đây là đường đi của span từ app tới backend.",
      flow: true,
      points: [
        {
          t: "**App gửi mọi span** — head sampling giữ hết hoặc tỉ lệ cao để tail còn dữ liệu chọn.",
          why: "Head sampling quyết định sớm nhất có thể và không nhìn cả trace (https://opentelemetry.io/docs/concepts/sampling/). Span đã bị head bỏ thì tail sampling ở sau không lấy lại được.",
        },
        {
          t: "**Tầng 1 route theo trace id** — load balancing exporter đưa mọi span một trace về một collector.",
          why: "README của tail sampling processor yêu cầu mọi span của một trace phải tới cùng một collector instance. Để scale, nó khuyên hai tầng collector: tầng load balancing exporter và tầng tail sampling (https://github.com/open-telemetry/opentelemetry-collector-contrib/blob/main/processor/tailsamplingprocessor/README.md). Với trace, exporter này mặc định dùng `routing_key` là `traceID` (https://github.com/open-telemetry/opentelemetry-collector-contrib/blob/main/exporter/loadbalancingexporter/README.md).",
        },
        {
          t: "**Tầng 2 chặn bộ nhớ trước** — `memory_limiter` đứng đầu pipeline, quá ngưỡng thì từ chối nhận.",
          why: "Quá soft limit, processor trả lỗi tạm thời cho receiver để phía trước retry; quá hard limit thì ép GC. Nên đặt nó là processor đầu tiên để backpressure tới được receiver (https://github.com/open-telemetry/opentelemetry-collector/blob/main/processor/memorylimiterprocessor/README.md). Định cỡ RAM, queue và scale collector: xem OpenTelemetry Collector khi vận hành.",
        },
        {
          t: "**Chờ trace xong rồi áp policy** — giữ trace lỗi, trace chậm, lấy mẫu phần còn lại.",
          why: "`decision_wait` mặc định 30s, `num_traces` mặc định 50000 trace giữ trong bộ nhớ. Policy có `status_code`, `latency`, `probabilistic`, `rate_limiting` và ghép bằng `and` hoặc `composite` (https://github.com/open-telemetry/opentelemetry-collector-contrib/blob/main/processor/tailsamplingprocessor/README.md).",
        },
        {
          t: "**Nhớ quyết định cho span muộn** — bật `decision_cache` để span trễ theo đúng quyết định cũ.",
          why: "Hai cache `sampled_cache_size` và `non_sampled_cache_size` mặc định 0, tức tắt. README khuyên đặt lớn hơn hẳn `num_traces` để quyết định sống lâu hơn dữ liệu span (https://github.com/open-telemetry/opentelemetry-collector-contrib/blob/main/processor/tailsamplingprocessor/README.md).",
        },
      ],
    },
  ],
  points: [
    {
      t: "**Exemplar** gắn trace id vào một điểm của histogram, nên từ đỉnh p99 trên dashboard bấm thẳng sang trace chậm.",
      why: "Prometheus nhận exemplar qua định dạng OpenMetrics cho counter và histogram; server cần từ v2.26.0 và cờ `--enable-feature=exemplar-storage` (https://prometheus.io/docs/instrumenting/exposition_formats/). Grafana hiện exemplar thành dấu sao trên đồ thị, từ trace ID của nó mở được trace (https://grafana.com/docs/grafana/latest/fundamentals/exemplars/).",
    },
    {
      t: "**Đọc trace theo đường dài nhất**: tối ưu span không nằm trên đường đó thì tổng thời gian không giảm.",
      why: "Suy luận từ cách span con chạy song song: request xong khi nhánh chậm nhất xong. Khoảng trống giữa các span con thường là code chưa được instrument, hoặc thời gian chờ thread và connection pool.",
    },
    {
      t: "**Tail sampling khó vận hành**: collector giữ trạng thái và có thể phải lùi về cách lấy mẫu rẻ hơn khi quá tải.",
      why: "OpenTelemetry nêu ba nhược điểm: khó cài, khó vận hành vì phải giữ nhiều dữ liệu, và hay gắn với công cụ của từng vendor (https://opentelemetry.io/docs/concepts/sampling/).",
    },
    {
      t: "**Tail sampling đứng sau processor cần context**, như `k8sattributes`.",
      why: "Processor gom span thành batch mới nên mất context gốc của request tới collector (https://github.com/open-telemetry/opentelemetry-collector-contrib/blob/main/processor/tailsamplingprocessor/README.md).",
    },
  ],
  tips: [
    "Hỏi \"giữ trace lỗi hiếm thế nào\": head giữ cao, collector hai tầng route theo trace id, policy giữ lỗi và trace chậm.",
    "Nêu exemplar khi bàn alert latency: alert dẫn tới dashboard, dashboard dẫn tới trace cụ thể.",
  ],
  cards: [
    [
      "Consumer đọc batch 100 message từ 100 request khác nhau. Span của nó nối thế nào?",
      "Span xử lý batch có 100 link tới creation context của từng message, vì một span chỉ có một parent.",
    ],
    [
      "Vì sao tail sampling cần load balancing exporter phía trước?",
      "Quyết định cần thấy cả trace, nên mọi span cùng trace id phải tới cùng một collector instance.",
    ],
    [
      "Bắt exception rồi trả 500 nhưng span vẫn xanh. Sai ở đâu?",
      "Span status vẫn `Unset`. Code phải đặt status `Error` khi thao tác thất bại.",
    ],
  ],
});
