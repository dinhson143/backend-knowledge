BK.topic({
  id: "otel-collector-ops",
  track: "sd",
  section: "sd-core",
  title: "OpenTelemetry Collector khi vận hành",
  goal: "Chọn agent hay gateway, giới hạn RAM, đặt queue gửi đi và scale collector đúng lúc",
  needs: ["observability", "distributed-tracing"],
  tldr: {
    t: "Collector là một hop có thể làm mất telemetry. Chạy **agent** cạnh app, thêm **gateway** khi cần policy chung; chặn RAM bằng `memory_limiter`, đệm bằng **`sending_queue`** của exporter, scale theo metric nội bộ.",
    why: "Queue đầy thì dữ liệu mới bị bỏ để collector không hết RAM; collector crash thì mất phần còn trong queue bộ nhớ (https://opentelemetry.io/docs/collector/resiliency/). Tail sampling hai tầng và cơ chế soft/hard limit: xem Distributed Tracing chuyên sâu.",
  },
  story: {
    problem: "Backend trace chậm vài phút, queue của gateway đầy, collector OOM rồi restart liên tục và mất cả trace lỗi.",
    idea: "Giới hạn RAM ở đầu pipeline, đệm có trần ở exporter, alert trên metric nội bộ của collector trước khi nó gãy.",
    tradeoff: "Thêm tầng gateway tốn tài nguyên và độ trễ; queue trên đĩa bền hơn nhưng chậm hơn và vẫn mất khi đĩa đầy.",
  },
  diagrams: [
    {
      src: "content/svg/otel-collector-ops-pipeline.svg",
      caption: "Thứ tự pipeline của collector: `memory_limiter` đứng đầu, lọc và lấy mẫu sớm, exporter gom batch và có queue giới hạn trước khi retry.",
      source: "https://opentelemetry.io/docs/collector/resiliency/",
    },
  ],
  sections: [
    {
      title: "Agent hay gateway",
      intro: "Cùng một binary collector, khác nhau ở chỗ chạy và việc được giao.",
      table: {
        head: ["Kiểu", "Chạy ở đâu", "Được", "Mất"],
        rows: [
          {
            cells: ["Agent", "Sidecar hoặc DaemonSet, cạnh app.", "Dựng nhanh, mỗi app ghép với collector của mình.", "Khó scale và khó đổi khi hệ lớn dần."],
            why: "Trang deploy agent mô tả collector chạy cùng host với app và liệt kê đúng hai ưu, hai nhược này (https://opentelemetry.io/docs/collector/deploy/agent/).",
          },
          {
            cells: ["Gateway", "Một endpoint OTLP mỗi cluster hoặc region, sau load balancer.", "Credential và policy sampling, lọc nằm ở một chỗ.", "Thêm một thành phần có thể hỏng, thêm độ trễ và chi phí."],
            why: "Theo trang deploy gateway, app hoặc collector khác gửi về một endpoint trung tâm do một hay nhiều collector độc lập phục vụ (https://opentelemetry.io/docs/collector/deploy/gateway/).",
          },
          {
            cells: ["Agent + gateway", "Agent nhận cục bộ, gateway xử lý và gửi tới backend.", "Mỗi chặng có queue và retry riêng.", "Phải vận hành và theo dõi cả hai tầng."],
            why: "Trang resiliency khuyên kiến trúc này và đặt trọng tâm chịu lỗi ở hai chặng agent tới gateway và gateway tới backend (https://opentelemetry.io/docs/collector/resiliency/). Cần bền hơn nữa thì đặt một message queue như Kafka giữa hai tầng.",
          },
        ],
      },
    },
    {
      title: "Thứ tự trong pipeline",
      intro: "Telemetry vào receiver rồi đi qua các bước này trước khi ra backend.",
      flow: true,
      points: [
        {
          t: "**`memory_limiter` đứng đầu** — vượt soft limit thì từ chối nhận để phía trước retry.",
          why: "README dặn đặt nó là processor đầu tiên. Trong container dùng `limit_percentage`, máy thường dùng `limit_mib`; spike mặc định 20% của limit, `check_interval` khuyên 1s, `GOMEMLIMIT` đặt 80% hard limit (https://github.com/open-telemetry/opentelemetry-collector/blob/main/processor/memorylimiterprocessor/README.md). Phía trước không retry thì dữ liệu bị từ chối mất hẳn.",
        },
        {
          t: "**Lọc và lấy mẫu sớm** — processor filter, sampling chạy trước khi gom batch.",
          why: "README của batch processor đặt việc gom sau `memory_limiter` và sau mọi sampling processor (https://github.com/open-telemetry/opentelemetry-collector/blob/main/processor/batchprocessor/README.md). Bỏ dữ liệu sớm thì queue phía sau không phải giữ phần sẽ bị bỏ.",
        },
        {
          t: "**Gom batch ở exporter** — bật `sending_queue.batch`; `batch` processor đã deprecated.",
          why: "Batch processor deprecated cho cả ba tín hiệu từ 2026-11-24 (https://github.com/open-telemetry/opentelemetry-collector/blob/main/processor/batchprocessor/README.md). Nó chỉ đếm item, không giới hạn byte, không có backpressure hay báo lỗi ngược (https://opentelemetry.io/blog/2026/collector-batching-migration/). Mặc định của batch ở exporter: `flush_timeout` 200ms, `min_size` 8192. Cần gom trước một processor khác hoặc dùng chung batch cho nhiều exporter thì README chỉ sang processor `queue_batch`.",
        },
        {
          t: "**Queue rồi retry** — `sending_queue` có trần; đầy thì dữ liệu mới bị bỏ.",
          why: "Mặc định `queue_size` 1000 request, `num_consumers` 10; retry từ 5s tới 30s, bỏ cuộc sau `max_elapsed_time` 300s (https://github.com/open-telemetry/opentelemetry-collector/blob/main/exporter/exporterhelper/README.md). Phần không vào được queue bị bỏ và đếm ở `otelcol_exporter_enqueue_failed_*`.",
        },
      ],
    },
    {
      title: "Ví dụ cấu hình agent",
      code: {
        lang: "yaml",
        lines: [
          "receivers:",
          "  otlp:",
          "    protocols:",
          "      grpc:",
          "        endpoint: 0.0.0.0:4317",
          "extensions:",
          ["  file_storage:", "queue ghi xuống đĩa, sống qua restart"],
          "    directory: /var/lib/otelcol/queue",
          "processors:",
          "  memory_limiter:",
          "    check_interval: 1s",
          ["    limit_percentage: 75", "theo % RAM của container"],
          ["    spike_limit_percentage: 15", "20% của hard limit 75"],
          "exporters:",
          "  otlp:",
          "    endpoint: gateway:4317",
          "    tls:",
          "      insecure: true",
          "    sending_queue:",
          "      enabled: true",
          ["      storage: file_storage", "không còn queue trong bộ nhớ"],
          "      queue_size: 5000",
          ["      batch:", "thay batch processor"],
          "        flush_timeout: 200ms",
          "    retry_on_failure:",
          ["      max_elapsed_time: 10m", "chịu backend chết 10 phút"],
          "service:",
          "  extensions: [file_storage]",
          "  pipelines:",
          "    traces:",
          "      receivers: [otlp]",
          ["      processors: [memory_limiter]", "luôn đứng đầu danh sách"],
          "      exporters: [otlp]",
        ],
      },
      points: [
        {
          t: "**Queue trên đĩa chịu được restart**, nhưng vẫn mất dữ liệu khi đĩa hỏng hoặc đầy.",
          why: "Đặt `sending_queue.storage` trỏ tới extension `file_storage` thì không còn queue trong bộ nhớ; tắt êm cũng không xả hết queue, phần còn lại gửi sau khi chạy lại (https://github.com/open-telemetry/opentelemetry-collector/blob/main/exporter/exporterhelper/README.md). `queue_size` 5000 và `max_elapsed_time` 10m lấy theo ví dụ của trang resiliency (https://opentelemetry.io/docs/collector/resiliency/).",
        },
      ],
    },
    {
      title: "Metric nội bộ cần alert",
      intro: "Collector tự mở metric Prometheus ở cổng 8888; bốn nhóm dưới đây báo nó sắp gãy.",
      table: {
        head: ["Metric", "Nghĩa là", "Làm gì"],
        rows: [
          {
            cells: ["`otelcol_processor_memory_limiter_refused_spans`", "`memory_limiter` đang từ chối dữ liệu.", "Từ chối thường xuyên thì thêm RAM hoặc replica."],
            why: "Trang scaling dùng tín hiệu này để scale up nhưng ghi tên cũ `otelcol_processor_refused_spans` (https://opentelemetry.io/docs/collector/scaling/). Tên hiện hành nằm trong documentation.md của processor (https://github.com/open-telemetry/opentelemetry-collector/blob/main/processor/memorylimiterprocessor/documentation.md). Endpoint mặc định là `http://127.0.0.1:8888/metrics`, counter không có hậu tố `_total` (https://opentelemetry.io/docs/collector/internal-telemetry/).",
          },
          {
            cells: ["`otelcol_exporter_queue_size` chia `otelcol_exporter_queue_capacity`", "Queue gửi đi đang đầy dần.", "Quá 60–70% thì scale trước khi đầy."],
            why: "Mốc 60–70% là hướng dẫn chung của trang scaling (https://opentelemetry.io/docs/collector/scaling/). Queue tăng đều mà backend vẫn khoẻ thì collector thiếu worker hoặc thiếu replica.",
          },
          {
            cells: ["`otelcol_exporter_enqueue_failed_spans`", "Queue đã đầy, dữ liệu đang bị bỏ.", "Page ngay: telemetry đang mất."],
            why: "Khi size vượt capacity, dữ liệu mới bị từ chối và counter này tăng (https://opentelemetry.io/docs/collector/scaling/).",
          },
          {
            cells: ["`otelcol_exporter_send_failed_spans`", "Backend trả lỗi gửi vĩnh viễn.", "Sửa backend; thêm collector không giúp."],
            why: "Trang scaling ghi scale up khi backend lỗi gần như chỉ làm tình hình tệ hơn (https://opentelemetry.io/docs/collector/scaling/). Nhiều collector hơn nghĩa là nhiều request hơn dồn vào backend đang yếu.",
          },
        ],
      },
    },
    {
      title: "Scale collector",
      points: [
        {
          t: "**Component stateless thì thêm replica** sau load balancer L7 cho OTLP gRPC.",
          why: "Load balancer L4 có thể ghim một kết nối gRPC lâu dài vào một replica, nên replica mới không nhận tải (https://opentelemetry.io/docs/collector/scaling/).",
        },
        {
          t: "**Component stateful cần routing** — tail sampling, span metrics phải nhận đủ dữ liệu của một khoá.",
          why: "Thêm replica tuỳ tiện cho kết quả sai; đặt tầng load-balancing exporter phía trước, hash theo trace id hoặc tên service (https://opentelemetry.io/docs/collector/scaling/, https://opentelemetry.io/docs/collector/deploy/gateway/).",
        },
        {
          t: "**Scraper thì chia target**, tự chia hoặc dùng Target Allocator của OpenTelemetry Operator.",
          why: "Scale khi thời gian scrape hết target gần chạm scrape interval. Thêm replica cùng cấu hình thì replica nào cũng scrape mọi target, gây thêm lỗi như mẫu lệch thứ tự (https://opentelemetry.io/docs/collector/scaling/).",
        },
        {
          t: "**Backend nghẽn thì đừng scale** — thêm collector không làm backend nhận nhanh hơn.",
          why: "Database telemetry không theo kịp thì thêm collector vô ích nếu không scale database; mạng tới backend bão hoà thì thêm collector có thể gây hại (https://opentelemetry.io/docs/collector/scaling/).",
        },
      ],
    },
  ],
  tips: [
    "Bị hỏi collector chết thì mất gì: queue bộ nhớ mất khi crash, queue đĩa sống qua restart, queue đầy thì bỏ có đếm.",
    "Vẽ pipeline theo thứ tự `memory_limiter`, lọc và lấy mẫu, rồi exporter có queue và retry.",
  ],
  cards: [
    [
      "Vì sao `memory_limiter` phải là processor đầu tiên?",
      "Nó từ chối dữ liệu ngay tại cửa, nên receiver báo lỗi được cho phía gửi để retry thay vì collector hết RAM.",
    ],
    [
      "`otelcol_exporter_send_failed_spans` tăng, có nên thêm replica?",
      "Không. Backend đang lỗi; thêm replica chỉ dồn thêm request vào backend và làm tình hình tệ hơn.",
    ],
    [
      "Vì sao tail sampling không scale bằng cách thêm replica sau load balancer thường?",
      "Mỗi replica chỉ thấy một phần span của trace nên quyết định sai; cần tầng load-balancing exporter hash theo trace id.",
    ],
  ],
});
