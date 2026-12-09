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
        why: "Quy ước thực hành: một dòng ERROR không tự page người trực, cảnh báo đi từ metric và burn rate của SLO (xem Observability: log, metric, trace). Request sai validate không phải ERROR của service: theo định nghĩa của Python, ERROR là phần mềm không làm được một chức năng (https://docs.python.org/3/howto/logging.html). Gom exception thành issue theo release: xem Error Tracking: fingerprint và release.",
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
          why: "Python hoãn định dạng tới khi chắc chắn ghi, nhưng tham số vẫn được tính trước khi gọi (https://docs.python.org/3/howto/logging.html#optimization). Dùng f-string thì chuỗi đã định dạng xong trước khi logger kịp kiểm mức.",
        },
        {
          t: "**Chỉ trường trong allow-list** vào bản ghi, không truyền cả object.",
          why: "Truyền cả object thì mọi trường mà `__repr__` có đều vào log, kể cả trường thêm sau này. OpenTelemetry khuyên chỉ thu dữ liệu phục vụ observability (https://opentelemetry.io/docs/security/handling-sensitive-data/).",
        },
        {
          t: "**Thread request đẩy vào queue** rồi trả request, không chờ I/O.",
          why: "Handler gửi socket, email hay ghi file có thể chặn, nên `QueueHandler` chỉ đặt bản ghi vào queue (https://docs.python.org/3/howto/logging-cookbook.html).",
        },
        {
          t: "**Queue đầy thì bỏ hoặc chặn** — Logback bỏ TRACE, DEBUG, INFO khi đầy 80%, đầy hẳn thì chặn thread gọi.",
          why: "`AsyncAppender` có queue 256 sự kiện và `neverBlock` mặc định `false` (https://logback.qos.ch/manual/appenders-async-sift.html). Không chọn trước thì mặc định chọn thay: request chậm theo tốc độ ghi log.",
        },
        {
          t: "**Thread riêng chạy handler chậm** và ghi một dòng JSON.",
          why: "`QueueListener` lấy bản ghi từ queue và gọi handler thật ở thread của nó (https://docs.python.org/3/howto/logging-cookbook.html).",
        },
        {
          t: "**Collector xoá attribute ngoài allow-list** trước khi lưu.",
          why: "Redaction processor của OpenTelemetry Collector chỉ là lưới cuối: PII đã đi qua mạng và buffer trước khi tới đó (https://opentelemetry.io/docs/security/handling-sensitive-data/).",
        },
      ],
    },
    {
      title: "Chi phí log khi tải cao",
      points: [
        {
          t: "**Định dạng lười**: truyền tham số `logger.debug(\"x %s\", v)` thay vì f-string; tham số đắt thì bọc `isEnabledFor`.",
          why: "Python hoãn định dạng chuỗi tới khi chắc chắn ghi, nhưng vẫn tính tham số trước khi gọi (https://docs.python.org/3/howto/logging.html#optimization). SLF4J dùng `{}` cùng lý do: câu log bị tắt không tốn công nối chuỗi (https://www.slf4j.org/faq.html#logging_performance).",
        },
        {
          t: "**Ghi log qua queue**: thread của request chỉ đẩy vào `QueueHandler`, một thread riêng chạy handler chậm.",
          why: "Docs Python nêu handler gửi email, socket, thậm chí DNS lookup có thể chặn; trong code async, cả handler file cũng chặn event loop (https://docs.python.org/3/howto/logging-cookbook.html). `QueueListener` chạy handler thật ở thread riêng.",
        },
        {
          t: "**Queue log đầy thì phải chọn**: chặn thread gọi hay bỏ bớt log, và mặc định của thư viện đã chọn sẵn.",
          why: "Logback `AsyncAppender`: queue 256 sự kiện; đầy 80% thì bỏ TRACE, DEBUG, INFO; đầy hẳn thì chặn thread gọi vì `neverBlock` mặc định là `false` (https://logback.qos.ch/manual/appenders-async-sift.html). Python `QueueHandler` gặp queue có giới hạn đầy thì gọi `handleError`.",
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
      title: "Chặn PII trong code",
      points: [
        {
          t: "**Allow-list trường**: hàm log chỉ nhận key đã duyệt, không nhận cả object.",
          why: "`log.info(user)` in mọi trường mà `__repr__` hoặc serializer có, kể cả trường thêm sau này. Allow-list làm trường mới mặc định không vào log. OpenTelemetry khuyên chỉ thu dữ liệu phục vụ observability (https://opentelemetry.io/docs/security/handling-sensitive-data/).",
        },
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
        {
          t: "**Collector redaction là lưới cuối**: processor xoá attribute ngoài allow-list trước khi lưu.",
          why: "Redaction processor của OpenTelemetry Collector xoá attribute của span, log, metric không nằm trong danh sách cho phép (https://opentelemetry.io/docs/security/handling-sensitive-data/). README của processor mô tả lọc theo key của attribute, cộng regex `blocked_values` cho giá trị của key được phép. Body log chỉ được xét khi là map; message chuỗi tự do không có key để lọc (https://github.com/open-telemetry/opentelemetry-collector-contrib/blob/main/processor/redactionprocessor/README.md).",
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
