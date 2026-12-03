BK.topic({
  id: "temporal",
  track: "sd",
  section: "sd-deep",
  title: "Temporal Deep Dive",
  goal: "Viết workflow Temporal đúng: tách activity, giữ determinism, đổi code an toàn",
  needs: ["durable-execution"],
  tldr: {
    t: "Temporal chạy code workflow bền: mỗi bước ghi vào **Event History**; khi worker chết, code chạy lại từ đầu và replay history. Việc có tác dụng phụ nằm trong **activity**.",
    why: "Replay chỉ đúng khi code ra cùng quyết định với cùng history, nên workflow phải deterministic. Khái niệm nền: xem `durable-execution`.",
  },
  story: {
    problem: "Quy trình đặt hàng kéo dài nhiều ngày; worker khởi động lại, deploy bản mới, và trạng thái vẫn phải còn.",
    idea: "Lưu mọi sự kiện đã xảy ra rồi chạy lại code để dựng trạng thái, thay vì lưu trạng thái trung gian.",
    tradeoff: "Code workflow bị ràng buộc deterministic, và đổi code khi còn execution đang chạy cần chiến lược versioning.",
  },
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
      t: "**Event History** là bản ghi đầy đủ, có thứ tự, của mọi điều đã xảy ra trong workflow; nó là nguồn sự thật.",
      why: "Khi code chạy lại, các lệnh nó phát ra được so với history; khớp thì execution đi tiếp (https://docs.temporal.io/workflows).",
    },
    {
      t: "**Workflow không dùng giờ hệ thống, số ngẫu nhiên hay gọi mạng**; lấy giờ và ngẫu nhiên từ SDK, lời gọi ngoài đặt trong activity.",
      why: "Giá trị không nằm trong history có thể khác ở lần replay và rẽ workflow sang nhánh khác.",
    },
    {
      t: "**Non-determinism error** xảy ra khi lệnh phát ra không khớp event trong history, ví dụ đổi thứ tự timer hoặc activity của execution đang chạy.",
      why: "Timer là event trong history nên không chờ lại khi replay; thay đổi kiểu này làm history cũ không còn khớp.",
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
  tips: [
    "Trả lời \"vì sao workflow phải deterministic\" bằng cơ chế: replay chạy lại code, mọi lệnh phải khớp history.",
  ],
  cards: [
    ["Vì sao workflow code phải deterministic?", "Replay chạy lại code từ đầu và so lệnh phát ra với Event History; khác nhau thì lỗi non-determinism."],
    ["Đổi code workflow đang chạy thế nào?", "Worker Versioning hoặc Patching (`Patched`, `GetVersion`) để execution cũ vẫn khớp history."],
    ["Activity retry khác workflow retry ra sao?", "Activity retry mặc định theo Retry Policy. Workflow không retry mặc định; docs chỉ khuyên bật Retry Policy cho workflow trong vài trường hợp."],
  ],
  related: ["durable-replay", "saga"],
});
