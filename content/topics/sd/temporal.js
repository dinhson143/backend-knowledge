BK.topic({
  id: "temporal",
  track: "sd",
  section: "sd-deep",
  title: "Temporal Deep Dive",
  goal: "Viết workflow Temporal đúng: tách activity, giữ determinism, đổi code an toàn",
  needs: ["durable-execution"],
  tldr: {
    t: "Temporal chạy code workflow bền: mỗi bước ghi vào **Event History**; khi worker chết, code chạy lại từ đầu và replay history. Việc có tác dụng phụ nằm trong **activity**.",
    why: "Replay chỉ đúng khi code ra cùng quyết định với cùng history, nên workflow phải deterministic. Event history, replay và quy tắc determinism chung cho mọi engine: xem Durable Execution.",
  },
  story: {
    problem: "Quy trình đặt hàng kéo dài nhiều ngày; worker khởi động lại, deploy bản mới, và trạng thái vẫn phải còn.",
    idea: "Lưu mọi sự kiện đã xảy ra rồi chạy lại code để dựng trạng thái, thay vì lưu trạng thái trung gian.",
    tradeoff: "Code workflow bị ràng buộc deterministic, và đổi code khi còn execution đang chạy cần chiến lược versioning.",
  },
  diagrams: [
    {
      src: "content/svg/temporal-architecture.svg",
      caption: "Kiến trúc Temporal: Client và Worker của bạn đi qua Frontend; History ghi event theo shard vào Persistence DB; Matching giữ Task Queue; Worker long-poll để kéo task; chỉ activity gọi dịch vụ ngoài.",
      source: "https://docs.temporal.io/temporal-service/temporal-server",
    },
  ],
  table: {
    head: ["", "Workflow", "Activity"],
    rows: [
      {
        cells: ["Vai trò", "Điều phối, giữ logic", "Một hành động có tác dụng phụ"],
        why: "Gọi API, truy vấn database hay gọi LLM thuộc activity vì không deterministic (https://docs.temporal.io/workflow-definition).",
      },
      {
        cells: ["Retry mặc định", "Không", "Có, theo Retry Policy"],
        why: "\"Unlike Activities, Workflow Executions do not retry by default\" (https://docs.temporal.io/encyclopedia/retry-policies).",
      },
      {
        cells: ["Ràng buộc", "Deterministic", "Nên idempotent"],
        why: "Activity có thể chạy lại sau khi retry, nên tác dụng phụ trùng lặp phải vô hại (https://docs.temporal.io/activities).",
      },
    ],
  },
  points: [
    {
      t: "**Non-determinism error** xảy ra khi lệnh code phát ra lúc replay không khớp event trong Event History, ví dụ đổi thứ tự timer hoặc activity.",
      why: "Khi code chạy lại, Temporal so từng lệnh với history; khớp thì execution đi tiếp (https://docs.temporal.io/workflows). Timer là event trong history nên không chờ lại khi replay. Đổi cấu trúc lệnh của execution đang chạy làm history cũ không còn khớp.",
    },
    {
      t: "**Đổi code đang chạy** bằng Worker Versioning (khuyến nghị, gắn worker với phiên bản code) hoặc Patching với `Patched` hoặc `GetVersion`.",
      why: "Đổi đối số, tuỳ chọn activity hoặc thời lượng timer thường an toàn; đổi cấu trúc lệnh thì không.",
    },
    {
      t: "**Retry của activity**: mặc định initial interval 1 giây, hệ số backoff 2,0, interval tối đa 100 lần initial, số lần thử không giới hạn.",
      why: "Lỗi đánh dấu non-retryable không bao giờ được retry, kể cả khi policy cho phép. Chỉ dùng cho lỗi vĩnh viễn như đầu vào sai.",
    },
    {
      t: "**Heartbeat** của activity ghi lại tiến độ để lần thử sau tiếp tục từ chỗ dừng thay vì làm lại từ đầu.",
      why: "Không có heartbeat details thì mỗi lần thử bắt đầu lại từ đầu. Heartbeat còn giúp Temporal phát hiện worker chết sớm qua heartbeat timeout, thay vì chờ hết start-to-close timeout.",
    },
    {
      t: "**Event History có giới hạn** 51.200 event hoặc 50 MB; **Continue-As-New** đóng execution, mở execution mới để reset history.",
      why: "Temporal cảnh báo từ 10.240 event hoặc 10 MB (https://docs.temporal.io/workflow-execution/limits). Workflow chạy lâu hoặc lặp vô hạn phải gọi Continue-As-New định kỳ (https://docs.temporal.io/workflow-execution/event).",
    },
  ],
  sections: [
    {
      title: "Kiến trúc: ai chạy gì",
      intro: "Temporal Server gồm bốn service scale độc lập, cộng Persistence DB và Visibility store. Code workflow và activity **không** chạy trên server mà chạy trên Worker do bạn deploy.",
      table: {
        head: ["Thành phần", "Làm gì", "Vì sao quan trọng"],
        rows: [
          { cells: ["Frontend", "Gateway stateless: auth, rate limit, định tuyến mọi lời gọi (start, poll, signal)", "Client và Worker chỉ cần biết một địa chỉ"], why: "Frontend xử lý mọi lời gọi vào, kể cả worker poll và truy vấn visibility (https://docs.temporal.io/temporal-service/temporal-server)." },
          { cells: ["History", "Giữ mutable state, timer, ghi Event History; mỗi workflow thuộc một shard theo hash(namespace, workflowId)", "Số History Shard cố định khi tạo cluster, chọn sai thì không đổi được"], why: "Docs: số shard phải chọn trước khi tích hợp database và không đổi được sau đó; khuyến nghị 1 process History cho mỗi 500 shard (https://docs.temporal.io/temporal-service/temporal-server)." },
          { cells: ["Matching", "Giữ Task Queue, ghép Workflow Task và Activity Task với worker đang poll", "Worker kéo việc nên server không cần biết địa chỉ worker"], why: "Worker poll Task Queue bằng RPC đồng bộ và chỉ poll khi còn chỗ trống (https://docs.temporal.io/task-queue)." },
          { cells: ["Worker Service", "Chạy system workflow nội bộ, replication", "Không phải worker của bạn, dễ nhầm tên"] },
          { cells: ["Persistence DB", "Lưu history, mutable state, task, metadata namespace", "Phụ thuộc bắt buộc duy nhất: Cassandra, PostgreSQL hoặc MySQL"], why: "Mọi trạng thái workflow nằm trong database này, nên nó chậm hoặc chết thì cả cluster dừng; SQLite chỉ dành cho dev và test (https://docs.temporal.io/temporal-service/persistence)." },
          { cells: ["Visibility", "Lưu bản ghi để list và filter workflow", "Production tải cao nên dùng Elasticsearch hoặc OpenSearch"], why: "Tìm workflow theo trạng thái hay search attribute là truy vấn lọc nhiều điều kiện, việc mà kho key-value của history không làm tốt; SQL đủ cho cụm nhỏ, tải cao thì cần search engine (https://docs.temporal.io/temporal-service/visibility)." },
        ],
      },
    },
    {
      title: "Một bước của workflow đi thế nào",
      flow: true,
      points: [
        { t: "**Client** gọi StartWorkflow; History ghi `WorkflowExecutionStarted` và `WorkflowTaskScheduled`.", why: "`WorkflowExecutionStarted` là event đầu tiên của mọi Event History (https://docs.temporal.io/references/events)." },
        { t: "**History** đặt Workflow Task vào Task Queue ở Matching.", why: "Workflow Task đẩy workflow đi thêm một bước; có ba loại task: Workflow, Activity, Nexus (https://docs.temporal.io/tasks)." },
        { t: "**Worker** long-poll, nhận task, replay code theo history và gửi Commands như `ScheduleActivityTask`.", why: "Worker replay toàn bộ execution từ history rồi gửi Commands về server để hoàn tất Workflow Task (https://docs.temporal.io/tasks)." },
        { t: "**History** biến Command thành event, đặt Activity Task; worker chạy activity, báo kết quả.", why: "`ActivityTaskStarted` chỉ được ghi khi activity đóng, nên các lần retry lỗi không làm phình history (https://docs.temporal.io/references/events)." },
        { t: "Có kết quả mới → History tạo Workflow Task tiếp; vòng lặp lặp lại tới `WorkflowExecutionCompleted`.", why: "Mỗi vòng là: tạo task, worker kéo task, worker trả Command hoặc kết quả, History ghi event." },
      ],
    },
  ],
  tips: [
    "Nói rõ phần nào là workflow, phần nào là activity, và activity chạy lâu nào cần heartbeat.",
  ],
  cards: [
    ["Workflow lặp vô hạn hoặc chạy nhiều tháng cần làm gì?", "Gọi Continue-As-New định kỳ: đóng execution, mở execution mới với history mới, trước khi chạm giới hạn 51.200 event hoặc 50 MB."],
    ["Đổi code workflow đang chạy thế nào?", "Worker Versioning hoặc Patching (`Patched`, `GetVersion`) để execution cũ vẫn khớp history."],
    ["Activity retry khác workflow retry ra sao?", "Activity retry mặc định theo Retry Policy. Workflow không retry mặc định; docs chỉ khuyên bật Retry Policy cho workflow trong vài trường hợp."],
  ],
  related: ["durable-replay", "saga"],
});
