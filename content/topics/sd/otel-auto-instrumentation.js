BK.topic({
  id: "otel-auto-instrumentation",
  track: "sd",
  section: "sd-core",
  title: "OpenTelemetry Auto-instrumentation",
  goal: "Bật trace không sửa code bằng Java agent, Python và Operator, biết lúc phải thêm span tay",
  needs: ["distributed-tracing"],
  tldr: {
    t: "**Zero-code instrumentation** (auto-instrumentation) gắn instrumentation vào thư viện lúc chạy, nên HTTP, DB và queue có span mà không sửa code. Code nghiệp vụ vẫn cần span tay.",
    why: "Tuỳ ngôn ngữ, cơ chế là sửa bytecode, monkey patch hoặc eBPF. OpenTelemetry ghi rõ code của ứng dụng thường không được instrument; muốn có span cho logic riêng thì dùng code-based instrumentation (https://opentelemetry.io/docs/concepts/instrumentation/zero-code/).",
  },
  story: {
    problem: "Hai mươi service chưa có trace, sửa code từng service mất nhiều tháng.",
    idea: "Gắn agent lúc khởi động để có span ở mọi biên HTTP, DB, queue ngay, rồi thêm span tay chỗ cần.",
    tradeoff: "Agent tốn thêm CPU, heap và thời gian khởi động, và chỉ thấy thư viện nó hỗ trợ.",
  },
  diagrams: [
    {
      src: "content/svg/otel-auto-instrumentation-operator.svg",
      caption: "OpenTelemetry Operator inject agent: tạo `Instrumentation`, gắn annotation vào pod template, rollout để pod mới có init container chép agent và biến `JAVA_TOOL_OPTIONS`.",
      source: "https://opentelemetry.io/docs/platforms/kubernetes/operator/automatic/",
    },
  ],
  sections: [
    {
      title: "Cách bật theo nền tảng",
      table: {
        head: ["Nền tảng", "Cách gắn", "Cấu hình"],
        rows: [
          {
            cells: ["Java", "Thêm `-javaagent:opentelemetry-javaagent.jar` vào lệnh `java` hoặc `JAVA_TOOL_OPTIONS`.", "System property `otel.*` hoặc biến `OTEL_*`, như `OTEL_SERVICE_NAME`."],
            why: "Agent là một JAR gắn vào ứng dụng Java 8 trở lên và ghi telemetry ở biên như request vào và HTTP gọi ra (https://opentelemetry.io/docs/zero-code/java/agent/). Lệnh mẫu: `java -javaagent:path/to/opentelemetry-javaagent.jar -Dotel.service.name=your-service-name -jar myapp.jar` (https://opentelemetry.io/docs/zero-code/java/agent/getting-started/).",
          },
          {
            cells: ["Python", "Chạy `opentelemetry-bootstrap -a install`, rồi khởi động bằng `opentelemetry-instrument python app.py`.", "Cờ CLI như `--service_name`, hoặc biến `OTEL_*`."],
            why: "Cần cài `opentelemetry-distro` trước. `opentelemetry-bootstrap` đọc các package trong site-packages và cài instrumentation tương ứng, ví dụ có Flask thì cài instrumentation Flask (https://opentelemetry.io/docs/zero-code/python/).",
          },
          {
            cells: ["Kubernetes", "OpenTelemetry Operator inject agent khi pod có annotation `instrumentation.opentelemetry.io/inject-<ngôn ngữ>`.", "Custom resource `Instrumentation`: endpoint, propagator, sampler."],
            why: "Operator hỗ trợ .NET, Java, Node.js, Python và Go (https://opentelemetry.io/docs/zero-code/). Go tắt mặc định, dùng sidecar eBPF cần `privileged: true` và `runAsUser: 0` (https://opentelemetry.io/docs/platforms/kubernetes/operator/automatic/).",
          },
        ],
      },
    },
    {
      title: "Operator inject vào pod",
      intro: "Năm bước nối tiếp, từ khai báo cấu hình tới pod chạy có agent.",
      flow: true,
      points: [
        {
          t: "**Tạo `Instrumentation` trước** — khai báo endpoint collector, propagator và sampler.",
          why: "Tài liệu nhấn mạnh thứ tự: resource `Instrumentation` phải có trước khi deploy ứng dụng. Thiếu `spec.exporter.endpoint` thì mặc định là `http://localhost:4317`, thường không gửi được đi đâu (https://opentelemetry.io/docs/platforms/kubernetes/operator/automatic/).",
        },
        {
          t: "**Gắn annotation vào pod template** — `spec.template.metadata.annotations`, không phải metadata của Deployment.",
          why: "Giá trị `\"true\"` dùng `Instrumentation` mặc định trong namespace, tên riêng thì chọn resource đó, dạng `namespace/tên` lấy từ namespace khác. Gắn annotation lên namespace thì mọi service trong đó cùng được inject (https://opentelemetry.io/docs/platforms/kubernetes/operator/automatic/).",
        },
        {
          t: "**Operator thêm init container** chép agent vào volume chung và đặt biến môi trường cho container app.",
          why: "Với Java, init container chạy `cp /javaagent.jar` sang thư mục chung và Operator thêm ` -javaagent:/otel-auto-instrumentation-java-<tên container>/javaagent.jar` vào `JAVA_TOOL_OPTIONS` (https://github.com/open-telemetry/opentelemetry-operator/blob/main/internal/instrumentation/javaagent.go). Với Python, biến tương ứng là `PYTHONPATH` (https://github.com/open-telemetry/opentelemetry-operator/blob/main/internal/instrumentation/python.go).",
        },
        {
          t: "**Rollout lại Deployment** để pod mới được tạo ra có agent.",
          why: "Operator inject lúc pod khởi động, nên pod đang chạy không đổi tới khi bị thay bằng pod mới (https://opentelemetry.io/docs/platforms/kubernetes/operator/automatic/).",
        },
        {
          t: "**Kiểm event của init container** `opentelemetry-auto-instrumentation` khi không thấy trace.",
          why: "Chạy `kubectl get events -n <namespace>` tìm event Created và Started của init container; `kubectl describe otelinst` kiểm resource. Python do Operator inject mặc định gửi `http/protobuf` tới cổng 4318 và chưa hỗ trợ gRPC (https://opentelemetry.io/docs/platforms/kubernetes/operator/automatic/).",
        },
      ],
    },
    {
      title: "Giới hạn của auto",
      table: {
        head: ["Giới hạn", "Hệ quả", "Cách xử lý"],
        rows: [
          {
            cells: ["Không thấy code nghiệp vụ", "Trace chỉ có span ở biên: HTTP vào, DB, gọi ra.", "Thêm `@WithSpan` hoặc span tay qua API."],
            why: "`@WithSpan` từ artifact `opentelemetry-instrumentation-annotations` tạo một span mỗi lần method được gọi; `@SpanAttribute` ghi tham số thành attribute. Method trả `CompletableFuture`, `Mono` hay `Flux` giữ span mở tới khi future xong (https://opentelemetry.io/docs/zero-code/java/agent/annotations/).",
          },
          {
            cells: ["Chỉ thư viện có hỗ trợ", "Client tự viết hoặc thư viện chưa hỗ trợ không có span.", "Kiểm danh sách hỗ trợ, thêm span tay ở chỗ thiếu."],
            why: "OpenTelemetry chỉ nói auto \"thường\" thêm instrumentation cho thư viện đang dùng, không hứa phủ mọi thư viện (https://opentelemetry.io/docs/concepts/instrumentation/zero-code/).",
          },
          {
            cells: ["Overhead", "Tốn thêm CPU, heap và thời gian khởi động.", "Bật sampling, tắt instrumentation không cần."],
            why: "Instrumentation tạo nhiều object sống ngắn; label nhiều giá trị trong metric tăng bộ nhớ. Đặt `@WithSpan` lên mọi method làm số span tăng vọt (https://opentelemetry.io/docs/zero-code/java/agent/performance/).",
          },
          {
            cells: ["Span quá nhiều", "Một instrumentation như JDBC có thể sinh quá nhiều span.", "Tắt bằng `OTEL_INSTRUMENTATION_[NAME]_ENABLED=false`."],
            why: "Tài liệu hiệu năng khuyên tắt instrumentation không cần hoặc sinh quá nhiều span (https://opentelemetry.io/docs/zero-code/java/agent/performance/). Muốn chỉ bật vài instrumentation: đặt `OTEL_INSTRUMENTATION_COMMON_DEFAULT_ENABLED=false` rồi bật từng cái. Tắt hẳn agent bằng `OTEL_JAVAAGENT_ENABLED=false` (https://opentelemetry.io/docs/zero-code/java/agent/disable/).",
          },
          {
            cells: ["Python pre-fork server", "Gunicorn nhiều `--workers` có thể làm hỏng metric.", "Khởi tạo OpenTelemetry trong từng worker sau khi fork, như gọi `initialize()` trong hook `post_fork`."],
            why: "Sau fork, thread nền và lock của SDK không khớp giả định trong process con, ví dụ thread export metric không chạy. Chế độ debug của Flask bật reloader cũng phá instrumentation; đặt `use_reloader=False` (https://opentelemetry.io/docs/zero-code/python/troubleshooting/).",
          },
        ],
      },
    },
  ],
  points: [
    {
      t: "**Auto trước, span tay sau**: span cha dài mà span con thưa là chỗ cần thêm span tay.",
      why: "Đây là cách làm suy luận từ giới hạn ở trên. Đọc khoảng trống giữa các span con: xem Distributed Tracing chuyên sâu. Agent gửi OTLP tới collector; chạy collector: xem OpenTelemetry Collector khi vận hành. eBPF instrumentation không cần runtime agent nhưng cũng không thấy ý nghĩa nghiệp vụ: xem eBPF cho Observability.",
    },
  ],
  tips: [
    "Bị hỏi \"thêm tracing cho nhiều service cũ\": nói agent zero-code cho biên, Operator inject trên Kubernetes, rồi span tay cho logic nghiệp vụ.",
  ],
  cards: [
    [
      "Auto-instrumentation cho span ở đâu, và thiếu ở đâu?",
      "Có span ở thư viện biên như HTTP server, client, DB, queue; thiếu span cho logic nghiệp vụ trong code của mình.",
    ],
    [
      "Đã gắn annotation inject-java mà pod không có trace. Kiểm gì trước?",
      "Annotation có nằm trong pod template không, `Instrumentation` có tạo trước không, pod đã rollout lại chưa, init container có chạy không.",
    ],
    [
      "Agent Java sinh quá nhiều span JDBC. Làm gì?",
      "Tắt instrumentation đó bằng `OTEL_INSTRUMENTATION_JDBC_ENABLED=false`, hoặc giảm sampling.",
    ],
  ],
});
