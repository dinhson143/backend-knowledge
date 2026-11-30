BK.topic({
  id: "durable-execution",
  track: "sd",
  section: "sd-patterns",
  title: "Durable Execution",
  goal: "Chạy quy trình nhiều bước sống qua crash, deploy và chờ nhiều ngày",
  needs: ["idempotency"],
  tldr: {
    t: "Viết quy trình như **một hàm tuần tự**; engine ghi kết quả từng bước vào **event history**. Worker chết thì worker khác replay, đi tiếp. Code phải deterministic, activity idempotent.",
    why: "Trạng thái quy trình dài phải bền hơn RAM của một process. Code deterministic và kết quả I/O lấy từ history nên replay đi đúng đường cũ.",
  },
  story: {
    problem: "Trừ tiền, giữ hàng, gọi giao hàng, chờ 7 ngày bằng queue, bảng, cron: crash giữa chừng thì tự lo khôi phục.",
    idea: "Engine (Temporal, Step Functions, Lambda durable functions) lưu mọi bước đã xong; chờ 7 ngày là timer bền, không giữ máy nào.",
    tradeoff: "Thêm hệ thống phải vận hành, ràng buộc determinism, và đổi code khi workflow đang chạy cần versioning.",
  },
  diagrams: [
    {
      src: "content/svg/durable-execution-three-ways.svg",
      caption: "Worker chết sau bước trừ tiền: cron để đơn kẹt, choreography rải trạng thái, còn engine replay từ history rồi đi tiếp.",
      source: "https://docs.temporal.io/workflow-execution/event",
    },
  ],
  table: {
    head: ["Cách làm", "Trạng thái nằm ở đâu", "Hợp khi", "Đau ở đâu"],
    rows: [
      {
        cells: ["Queue + bảng trạng thái + cron", "`orders.status` + message trong queue", "Luồng 2–3 bước, ít nhánh", "Retry, quét chờ, khôi phục đều viết tay"],
        why: "Dễ bắt đầu, nhưng tổ hợp “crash ở đâu thì làm gì” tăng nhanh theo số bước.",
      },
      {
        cells: ["Saga choreography", "Rải ở các service", "Ít bước, service độc lập", "Không ai biết quy trình ở bước nào"],
        why: "Không có điểm chết chung, nhưng luồng chỉ tồn tại ngầm trong chuỗi event. Mỗi service cần outbox (xem Outbox & CDC).",
      },
      {
        cells: ["Workflow engine (durable execution)", "Event history của từng workflow", "Nhiều bước, chờ lâu, cần compensation", "Determinism, versioning, thêm hệ thống"],
        why: "Quy trình đọc được từ trên xuống. Đơn kẹt thì mở history của workflow đó.",
      },
    ],
  },
  points: [
    {
      t: "**Event history và replay** — engine ghi mỗi lệnh (gọi activity, đặt timer) thành event bền; worker crash thì replay code theo history (https://docs.temporal.io/encyclopedia/event-history).",
      why: "Chỉ lưu **kết quả** từng bước. Gặp activity đã có kết quả thì trả luôn, nên code chạy tới đúng chỗ chưa xong.",
    },
    {
      t: "**Determinism** — không đọc giờ hệ thống, không `random()`, không I/O trực tiếp; lệch history thì Temporal báo **non-deterministic error** (https://docs.temporal.io/workflow-definition).",
      why: "`if (now() > deadline)` có thể rẽ nhánh khác khi replay. API thời gian của SDK ghi giá trị vào history và trả lại đúng giá trị đó.",
    },
    {
      t: "**Activity phải idempotent** — vì activity có side effect và có thể bị chạy lại nhiều lần.",
      why: "Gọi PSP xong rồi chết trước khi ghi history thì activity chạy lại. Exactly-once chỉ đúng trong engine, ở biên vẫn at-least-once, nên cần key gợi ý = Workflow Run Id + Activity Id (https://docs.temporal.io/activity-definition).",
    },
    {
      t: "**Timer bền và tín hiệu** — chờ không giữ thread; timer vẫn kích hoạt dù worker sập (https://docs.temporal.io/workflow-execution/timers-delays). Workflow nhận signal, query, update (https://docs.temporal.io/sending-messages).",
      why: "Worker có thể deploy, scale về 0 trong lúc chờ. Lambda durable functions không tính phí compute khi wait (https://docs.aws.amazon.com/lambda/latest/dg/durable-functions.html).",
    },
    {
      t: "**Đổi code và history dài** — Worker Versioning (khuyên dùng) hoặc patching; history dài thì **Continue-As-New**: cùng Workflow Id, history mới (https://docs.temporal.io/workflow-execution/continue-as-new).",
      why: "Thêm một activity vào giữa làm workflow cũ replay lệch history. Event History có giới hạn, và history dài hoặc lớn làm workflow chậm đi (https://docs.temporal.io/workflow-execution/continue-as-new).",
    },
    {
      t: "**Saga trên workflow** — compensation là `try/catch`: giữ hàng lỗi thì gọi activity hoàn tiền.",
      why: "Thứ tự bù hiện rõ trong code. Nhánh bù cũng được ghi vào history nên worker chết giữa chừng thì replay rồi chạy tiếp (https://docs.temporal.io/encyclopedia/event-history).",
    },
    "**Khi không nên dùng** — luồng ngắn trong một service (một transaction đủ), hoặc sự kiện throughput cao mỗi cái một bước (dùng stream processing).",
  ],
  table2Title: "Các lựa chọn",
  table2: {
    head: ["Engine", "Mô hình", "Ngữ nghĩa và giới hạn"],
    rows: [
      {
        cells: ["Temporal", "Workflow-as-code, tự host hoặc cloud", "Replay theo history; activity at-least-once"],
        why: "Viết bằng ngôn ngữ có SDK như Go, Java, TypeScript, Python nên nhánh và `try/catch` tự nhiên (https://docs.temporal.io/workflow-definition). Determinism nằm trong tay lập trình viên.",
      },
      {
        cells: ["AWS Step Functions Standard", "State machine bằng Amazon States Language", "Tối đa 1 năm, exactly-once, history 90 ngày"],
        why: "Hợp cho thao tác **không idempotent** như thanh toán, vì state không chạy quá một lần trừ khi khai báo `Retry` (https://docs.aws.amazon.com/step-functions/latest/dg/choosing-workflow-type.html).",
      },
      {
        cells: ["AWS Step Functions Express", "Như trên, cho tải lớn", "Tối đa 5 phút; async at-least-once; sync at-most-once"],
        why: "Express không lưu trạng thái giữa các bước và không ghi history, phải bật CloudWatch Logs để xem. Hợp với thao tác idempotent như `PUT` vào DynamoDB (https://docs.aws.amazon.com/step-functions/latest/dg/choosing-workflow-type.html).",
      },
      {
        cells: ["Lambda durable functions", "Checkpoint/replay trong Lambda bằng SDK", "Tối đa 1 năm; step có retry"],
        why: "Chạy lại từ đầu nhưng bỏ qua checkpoint đã xong (https://docs.aws.amazon.com/lambda/latest/dg/durable-functions.html).",
      },
    ],
  },
  tips: [
    {
      t: "Bài có quy trình nhiều bước: workflow engine, mỗi bước là activity idempotent có key, chờ bằng timer bền, lỗi thì compensation.",
      why: "Trả lời trước ba câu: worker chết giữa chừng, gọi ngoài có trùng không, chờ lâu giữ tài nguyên gì.",
    },
    {
      t: "Hỏi vì sao không dùng queue: 2 bước thì queue đủ, 6 bước có chờ và bù thì engine rẻ hơn.",
      why: "Queue không giữ trạng thái giữa các bước, nên chờ lâu và bù lỗi phải tự viết thêm. Engine ghi history bền nên các việc đó có sẵn, và công sức tiết kiệm tăng theo số bước.",
    },
  ],
  cards: [
    [
      "Vì sao `now()` trong workflow làm hỏng replay?",
      "Giá trị khác lần đầu có thể đổi nhánh, sinh lệnh không khớp history. Dùng API của SDK để giá trị được ghi vào history.",
    ],
    [
      "Worker chết sau khi gọi PSP, trước khi ghi history. Cái gì ngăn trừ tiền hai lần?",
      "Engine retry activity. Idempotency key (Run Id + Activity Id) gửi sang PSP để PSP nhận ra lần trùng.",
    ],
    [
      "Step Functions Standard và Express khác gì?",
      "Standard: exactly-once theo state, tối đa 1 năm, có history. Express: tối đa 5 phút, async at-least-once, không lưu history.",
    ],
  ],
  related: ["saga", "long-task", "idem-retry"],
});
