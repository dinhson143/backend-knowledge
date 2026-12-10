BK.topic({
  id: "structured-logging",
  track: "sd",
  section: "sd-core",
  title: "Structured Logging: mức, chi phí, PII",
  goal: "Chọn mức log, giữ log rẻ khi tải cao và chặn PII ngay trong code",
  needs: ["observability"],
  tldr: {
    t: "Mỗi **mức log** gắn với một hành động. Log ở hot path phải **không chặn request** và không tốn khi tắt. PII bị chặn bằng **allow-list trường** ở nguồn; collector chỉ là lưới cuối.",
    why: "Handler ghi file hay gửi mạng có thể chặn thread gọi, kể cả event loop (https://docs.python.org/3/howto/logging-cookbook.html). Che bằng regex ở collector chỉ bắt được mẫu đã biết; trường không được chọn thì không bao giờ rời process.",
  },
  story: {
    problem: "Bật DEBUG khi sự cố, log tăng gấp chục lần, handler chặn request làm p99 tăng, và email khách nằm trong log.",
    idea: "Định nghĩa mức theo hành động, ghi qua queue, định dạng lười, và chỉ log trường nằm trong allow-list.",
    tradeoff: "Queue đầy thì phải chọn chặn request hay bỏ log; allow-list thì thêm trường mới phải sửa code.",
  },
  diagrams: [
    {
      src: "content/svg/structured-logging-hot-path.svg",
      caption: "Một câu log trong process: thread request chỉ kiểm mức, lọc theo allow-list và đẩy vào queue; thread riêng ghi JSON, collector xoá phần lọt lưới.",
      source: "https://docs.python.org/3/howto/logging-cookbook.html",
    },
  ],
  table: {
    head: ["Mức", "Nghĩa", "Hành động", "Ở production"],
    rows: [
      {
        cells: ["DEBUG", "Chi tiết chỉ cần khi chẩn đoán", "Dev đọc khi điều tra", "Tắt; bật tạm cho một logger"],
        why: "Cột \"Nghĩa\" theo bảng \"When it's used\" của Python logging (https://docs.python.org/3/howto/logging.html); cột \"Hành động\" là quy ước thực hành, không trích từ tài liệu đó. Mức mặc định của root logger là `WARNING`, nên `info` và `debug` không in nếu chưa cấu hình.",
      },
      {
        cells: ["INFO", "Xác nhận hệ thống chạy đúng: request xong, job xong", "Không ai bị gọi dậy", "Bật; theo dõi khối lượng theo logger"],
        why: "Khi DEBUG tắt, các mức còn lại chỉ ghi khi có bất thường, nên khối lượng log lúc chạy bình thường đến chủ yếu từ INFO. Một dòng tổng kết mỗi request: xem Observability: log, metric, trace.",
      },
      {
        cells: ["WARNING", "Bất thường nhưng phần mềm vẫn chạy đúng, ví dụ đĩa sắp đầy", "Xem trong giờ làm việc", "Bật"],
        why: "Python ví dụ WARNING bằng \"disk space low\": chưa hỏng gì nhưng sắp có vấn đề (https://docs.python.org/3/howto/logging.html). Theo định nghĩa đó, retry thành công ở lần hai hợp với WARNING hơn ERROR vì chức năng vẫn làm xong.",
      },
      {
        cells: ["ERROR", "Một chức năng không làm được", "Đếm bằng metric, cảnh báo theo tỉ lệ", "Bật"],
        why: "Quy ước thực hành: một dòng ERROR không tự page người trực, cảnh báo đi từ metric và burn rate của SLO (xem SLO & Alerting thực chiến). Request sai validate không phải ERROR của service: theo định nghĩa của Python, ERROR là phần mềm không làm được một chức năng (https://docs.python.org/3/howto/logging.html). Gom exception thành issue theo release: xem Error Tracking: fingerprint và release.",
      },
      {
        cells: ["CRITICAL / FATAL", "Chương trình có thể không chạy tiếp", "Xử lý ngay", "Bật"],
        why: "OpenTelemetry quy mọi thư viện về `SeverityNumber`: 1–4 TRACE, 5–8 DEBUG, 9–12 INFO, 13–16 WARN, 17–20 ERROR, 21–24 FATAL (https://opentelemetry.io/docs/specs/otel/logs/data-model/). Nhờ đó lọc theo mức được dù service viết bằng nhiều ngôn ngữ.",
      },
    ],
  },
  sections: [
    {
      title: "Đường đi của một câu log trong process",
      flow: true,
      points: [
        {
          t: "**Kiểm mức trước** — mức đang tắt thì dừng, chuỗi chưa được định dạng.",
          why: "Python hoãn định dạng tới khi chắc chắn ghi (https://docs.python.org/3/howto/logging.html#optimization). Dùng f-string thì chuỗi đã định dạng xong trước khi logger kịp kiểm mức.",
        },
        {
          t: "**Chỉ trường trong allow-list** vào bản ghi, không truyền cả object.",
          why: "`log.info(user)` in mọi trường mà `__repr__` hoặc serializer có, kể cả trường thêm sau này; allow-list làm trường mới mặc định không vào log. OpenTelemetry khuyên chỉ thu dữ liệu phục vụ observability (https://opentelemetry.io/docs/security/handling-sensitive-data/).",
        },
        {
          t: "**Thread request đẩy vào queue** rồi trả request, không chờ I/O.",
          why: "Handler gửi email, socket, thậm chí DNS lookup có thể chặn; trong code async, cả handler file cũng chặn event loop. Vì vậy `QueueHandler` chỉ đặt bản ghi vào queue (https://docs.python.org/3/howto/logging-cookbook.html).",
        },
        {
          t: "**Queue đầy thì bỏ hoặc chặn** — Logback bỏ TRACE, DEBUG, INFO khi đầy 80%, đầy hẳn thì chặn thread gọi.",
          why: "`AsyncAppender` có queue 256 sự kiện và `neverBlock` mặc định `false` (https://logback.qos.ch/manual/appenders-async-sift.html). Python `QueueHandler` gặp queue có giới hạn đầy thì gọi `handleError`. Không chọn trước thì mặc định của thư viện chọn thay: request chậm theo tốc độ ghi log.",
        },
        {
          t: "**Thread riêng chạy handler chậm** và ghi một dòng JSON.",
          why: "`QueueListener` lấy bản ghi từ queue và gọi handler thật ở thread của nó (https://docs.python.org/3/howto/logging-cookbook.html).",
        },
        {
          t: "**Collector xoá attribute ngoài allow-list** trước khi lưu.",
          why: "Redaction processor của OpenTelemetry Collector xoá attribute của span, log, metric ngoài danh sách cho phép, nhưng chỉ là lưới cuối: PII đã đi qua mạng và buffer trước khi tới đó (https://opentelemetry.io/docs/security/handling-sensitive-data/). Processor lọc theo key, cộng regex `blocked_values` cho giá trị của key được phép; body log chỉ được xét khi là map, message chuỗi tự do không có key để lọc (https://github.com/open-telemetry/opentelemetry-collector-contrib/blob/main/processor/redactionprocessor/README.md).",
        },
      ],
    },
    {
      title: "Chi phí log khi tải cao",
      points: [
        {
          t: "**Định dạng lười**: truyền tham số `logger.debug(\"x %s\", v)` thay vì f-string; tham số đắt thì bọc `isEnabledFor`.",
          why: "Python vẫn tính tham số trước khi gọi, nên tham số đắt cần `isEnabledFor` chặn trước (https://docs.python.org/3/howto/logging.html#optimization). SLF4J dùng `{}` cùng lý do: câu log bị tắt không tốn công nối chuỗi (https://www.slf4j.org/faq.html#logging_performance).",
        },
        {
          t: "**Tắt thông tin caller** (file, dòng, hàm) ở hot path nếu không cần.",
          why: "Logback để `includeCallerData` mặc định `false` vì lấy caller data đắt (https://logback.qos.ch/manual/appenders-async-sift.html). Python cho tắt bằng `logging._srcfile = None` để tránh `sys._getframe()` (https://docs.python.org/3/howto/logging.html#optimization).",
        },
        {
          t: "**Sampling log lặp lại**: giữ N dòng đầu mỗi giây cho cùng mức và message, sau đó chỉ giữ một phần.",
          why: "Zap bật sampling 100:100 trong cấu hình production: sau 100 dòng cùng mức và message trong một giây, chỉ giữ mỗi dòng thứ 100 (https://pkg.go.dev/go.uber.org/zap). Một lỗi lặp trong vòng lặp không còn đè lên mọi log khác.",
        },
      ],
    },
    {
      title: "Bật DEBUG tạm thời khi có sự cố",
      intro: "Mục tiêu là đổi mức log lúc process đang chạy, không cần deploy lại, và chắc chắn mức đó được trả về sau sự cố.",
      flow: true,
      points: [
        {
          t: "**Chọn logger hẹp nhất** — một package hay một nhóm logger, không phải root logger.",
          why: "Bật DEBUG ở root kéo theo log của mọi thư viện (driver DB, HTTP client), khối lượng log tăng vọt và queue log dễ đầy, như đã nói ở phần ghi qua queue. Spring Boot cho đặt mức cho một logger hoặc một logger group (https://docs.spring.io/spring-boot/api/rest/actuator/loggers.html), và đặt cho group thì đổi mức của mọi logger trong group cùng lúc (https://docs.spring.io/spring-boot/reference/features/logging.html).",
        },
        {
          t: "**Đổi mức qua kênh quản trị** — endpoint của framework hoặc một key trong dynamic config (cấu hình đổi được lúc chạy).",
          why: "Với Spring Boot Actuator, `POST /actuator/loggers/{name}` kèm body `{\"configuredLevel\": \"DEBUG\"}` đặt mức cho logger đó (https://docs.spring.io/spring-boot/api/rest/actuator/loggers.html). Nếu dùng dynamic config, service theo dõi key đó rồi gọi `setLevel` cho logger. Python còn có `logging.config.listen()` nhận config mới qua socket localhost. Một phần config đó đi qua `eval()`, nên phải truyền `verify` (https://docs.python.org/3/library/logging.config.html#logging.config.listen; chi tiết ở Bẫy bảo mật riêng của Python). Cách đưa thay đổi config tới mọi instance an toàn: xem Dynamic Config: rollout như deploy.",
        },
        {
          t: "**Thu hẹp theo request hoặc tenant** khi chỉ cần soi một luồng xử lý, thay vì bật cho cả logger.",
          why: "`DynamicThresholdFilter` của Logback đọc một key trong MDC (Mapped Diagnostic Context, map ngữ cảnh gắn với thread), ví dụ `userId`. Ngưỡng mức được chọn theo giá trị của key: `user1` ghi từ DEBUG, user khác chỉ từ ERROR (https://logback.qos.ch/apidocs/ch.qos.logback.classic/ch/qos/logback/classic/turbo/DynamicThresholdFilter.html). Filter chỉ loại sự kiện dưới ngưỡng, còn sự kiện qua được vẫn phải qua mức của logger, nên logger cần đặt mức đủ thấp (ví dụ trong tài liệu đặt TRACE). Giá trị MDC thường lấy từ header hay baggage (cặp key-value đi kèm request qua các service), nên header đó chỉ được tin khi đến từ hệ thống nội bộ.",
        },
        {
          t: "**Hẹn giờ trả mức về** ngay khi bật, không trông vào việc người trực nhớ tắt.",
          why: "API loggers của Actuator chỉ có đặt mức và xoá mức, không có thời hạn. Xoá mức bằng `configuredLevel: null` thì logger quay về cấu hình mặc định (https://docs.spring.io/spring-boot/reference/actuator/loggers.html). Thời hạn phải do công cụ gọi API hoặc key dynamic config có ngày hết hạn đảm nhận. Quên tắt thì chi phí và rủi ro lộ dữ liệu của DEBUG kéo dài sau sự cố.",
        },
        {
          t: "**Giới hạn ai được đổi và ghi lại mỗi lần đổi.**",
          why: "Spring Boot mặc định chỉ mở `health` qua HTTP và dặn đặt endpoint khác sau firewall hoặc Spring Security (https://docs.spring.io/spring-boot/reference/actuator/endpoints.html). Ai gọi được endpoint loggers thì có thể bật TRACE cho mọi logger để làm ngập hệ thống log. Họ cũng làm lộ được dữ liệu mà chỉ mức DEBUG mới in ra. Vì vậy mỗi lần đổi cần ghi ai đổi, logger nào, mức nào, lúc nào.",
        },
      ],
    },
    {
      title: "Chặn PII trong code",
      points: [
        {
          t: "**Đánh dấu trường nhạy cảm ngay ở model**, ví dụ dataclass `field(repr=False)`.",
          why: "Trường có `repr=False` không xuất hiện trong `__repr__` sinh tự động, nên traceback hay log vô tình in object cũng không lộ (https://docs.python.org/3/library/dataclasses.html#dataclasses.field).",
        },
        {
          t: "**Che query string**: log route template và bỏ tham số nhạy cảm khỏi URL.",
          why: "OWASP dặn xoá tham số nhạy cảm trong URL trước khi ghi (https://cheatsheetseries.owasp.org/cheatsheets/Logging_Cheat_Sheet.html). Token reset mật khẩu hay email thường nằm trong query string của access log.",
        },
        {
          t: "**Hash không phải ẩn danh** khi không gian giá trị nhỏ như user id số hay số điện thoại.",
          why: "OpenTelemetry cảnh báo hash đảo ngược được trên thực tế khi đầu vào nhỏ và đoán được; cân nhắc cắt bớt hoặc bỏ hẳn (https://opentelemetry.io/docs/security/handling-sensitive-data/). OWASP xếp hash chung với xoá, che, mã hoá là các cách xử lý trước khi ghi, không phải ẩn danh tự động (https://cheatsheetseries.owasp.org/cheatsheets/Logging_Cheat_Sheet.html).",
        },
      ],
    },
    {
      title: "Ví dụ: log JSON qua queue, giữ request id (Python)",
      code: {
        lang: "python",
        lines: [
          "import contextvars, json, logging, queue",
          "from logging.handlers import QueueHandler, QueueListener",
          "",
          "request_id = contextvars.ContextVar(\"request_id\", default=\"-\")",
          ["ALLOWED = {\"order_id\", \"status\", \"duration_ms\"}", "Allow-list trường được ghi."],
          "",
          "def add_context(record):",
          ["    record.request_id = request_id.get()", "Chạy ở thread gọi, nên còn context."],
          "    return True",
          "",
          "class JsonFormatter(logging.Formatter):",
          "    def format(self, r):",
          "        doc = {\"level\": r.levelname, \"msg\": r.getMessage(),",
          ["               \"request_id\": r.request_id}", "Đọc `request_id.get()` ở đây thì ra `-`: formatter chạy ở thread listener."],
          "        doc.update({k: v for k, v in getattr(r, \"fields\", {}).items()",
          "                    if k in ALLOWED})",
          "        return json.dumps(doc, ensure_ascii=False)",
          "",
          ["q = queue.Queue(10_000)", "Có giới hạn: đầy thì `handleError`, không ăn hết RAM."],
          "out = logging.StreamHandler()",
          "out.setFormatter(JsonFormatter())",
          ["listener = QueueListener(q, out)", "Thread riêng làm I/O."],
          "qh = QueueHandler(q)",
          "qh.addFilter(add_context)",
          "log = logging.getLogger(\"orders\")",
          "log.addHandler(qh)",
          "log.setLevel(logging.INFO)",
          "",
          "listener.start()",
          "request_id.set(\"req-42\")",
          ["log.info(\"order paid\", extra={\"fields\": {\"order_id\": 7, \"email\": \"a@b.c\"}})", "In `{\"level\": \"INFO\", \"msg\": \"order paid\", \"request_id\": \"req-42\", \"order_id\": 7}`."],
          ["log.debug(\"cart %s\", list(range(10**6)))", "Không in, nhưng vẫn dựng list một triệu phần tử."],
          ["if log.isEnabledFor(logging.DEBUG):", "Chặn từ trước khi tính tham số."],
          "    log.debug(\"cart %s\", list(range(10**6)))",
          ["listener.stop()", "Xả queue trước khi thoát; đo trên CPython 3.14.6."],
        ],
      },
    },
  ],
  tips: [
    "Hỏi \"log gì\" thì trả lời theo hành động: mức nào gọi ai dậy, mức nào chỉ để điều tra.",
    "Nói rõ queue log đầy thì chặn hay bỏ; đây là đánh đổi giữa latency và mất log.",
  ],
  cards: [
    [
      "Vì sao `logger.debug(f\"... {big}\")` vẫn tốn khi DEBUG đã tắt?",
      "f-string được tính trước khi gọi hàm. Truyền tham số `%s` để hoãn định dạng; tham số đắt thì bọc `isEnabledFor`.",
    ],
    [
      "Logback `AsyncAppender` mặc định làm gì khi queue gần đầy và đầy hẳn?",
      "Đầy 80% thì bỏ TRACE, DEBUG, INFO; đầy hẳn thì chặn thread gọi, trừ khi bật `neverBlock`.",
    ],
    [
      "Vì sao không chỉ dựa vào redaction ở collector?",
      "Redaction processor lọc theo key của attribute; PII nằm trong message chuỗi tự do không có key để lọc. Chặn ở code bằng allow-list trường.",
    ],
  ],
});
