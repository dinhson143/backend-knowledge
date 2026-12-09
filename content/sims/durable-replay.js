BK.sim({
  id: "durable-replay",
  title: "Durable execution: worker chết rồi replay theo event history",
  topics: ["durable-execution"],
  scenario: "Workflow đặt hàng có 3 bước (trừ tiền, giữ hàng, gọi giao hàng); Worker 1 chết sau bước 2 và Worker 2 phải đi tiếp đúng bước 3.",
  context: "Engine lưu **event history** (mỗi bước xong là một event kèm kết quả); worker nhận lại workflow dở thì **replay** code từ đầu, bước nào có kết quả trong history thì lấy ra thay vì gọi lại. Theo dõi history dưới Engine và các lời gọi tới Services; variant 2 cho code đọc giờ hệ thống trực tiếp.",
  nodes: [
    { id: "engine", x: 380, y: 60, label: "Engine", w: 200, s: "history: —" },
    { id: "w1", x: 150, y: 210, label: "Worker 1" },
    { id: "w2", x: 380, y: 210, label: "Worker 2" },
    { id: "svc", x: 640, y: 210, label: "Services", s: "PSP · Kho · Giao hàng" },
  ],
  h: 290,
  variants: [
    {
      name: "Workflow deterministic",
      steps: [
        {
          note: "Worker 1 chạy bước 1: activity `charge` (idempotency key = runId+activityId).",
          msgs: [["engine", "w1", "start order#42"], ["w1", "svc", "charge 100k · key=r1-a1"], ["svc", "w1", "ok pay_9", "ok"], ["w1", "engine", "ActivityCompleted charge=pay_9", "ok"]],
          set: { engine: "history: charge ✓", w1: "bước 1 xong" },
          detail: "PSP trả `pay_9` và kết quả được ghi thành event `ActivityCompleted`. Từ giờ kết quả bước 1 nằm trong engine, không chỉ trong RAM worker.",
        },
        {
          note: "Bước 2: activity `reserve` giữ hàng, kết quả vào history.",
          msgs: [["w1", "svc", "reserve sku#7"], ["svc", "w1", "ok res_3", "ok"], ["w1", "engine", "ActivityCompleted reserve=res_3", "ok"]],
          set: { engine: "history: charge ✓ · reserve ✓", w1: "bước 2 xong" },
          detail: "Kết quả `res_3` thành event. Biến cục bộ, stack, vị trí dòng code của worker **không** được lưu, chỉ có chuỗi event.",
        },
        {
          note: "Worker 1 **chết** (deploy, OOM) trước bước 3.",
          set: { w1: "💥 chết" },
          bad: ["w1"],
          detail: "Engine không thấy worker báo tiến độ, sau timeout thì giao workflow cho worker khác. Không cần cron quét hay bảng trạng thái riêng.",
        },
        {
          note: "Worker 2 **replay** từ đầu: `charge` và `reserve` lấy kết quả từ history, **không** gọi Services.",
          msgs: [["engine", "w2", "history: charge, reserve"], ["w2", "engine", "replay: lệnh khớp history", "ok"]],
          set: { w2: "replay tới bước 3" },
          detail: "Lệnh code phát ra khớp từng event trong history, nên trạng thái dựng lại giống hệt lúc Worker 1 chết.",
        },
        {
          note: "Bước 3 chưa có trong history nên Worker 2 gọi thật `ship`, workflow xong.",
          msgs: [["w2", "svc", "ship order#42"], ["svc", "w2", "ok", "ok"], ["w2", "engine", "WorkflowCompleted", "ok"]],
          set: { engine: "history: charge ✓ · reserve ✓ · ship ✓", w2: "xong" },
          good: ["engine", "svc"],
          lesson: "Replay chạy lại code, lấy kết quả bước cũ từ history và chỉ gọi thật từ bước đầu tiên chưa có kết quả, nên Services thấy mỗi bước một lần.",
          detail: "Tiền chỉ trừ một lần, hàng chỉ giữ một lần. Nếu worker chết **sau** khi PSP trừ tiền nhưng **trước** khi ghi event, `charge` chạy lại và idempotency key `r1-a1` giúp PSP nhận ra lần trùng.",
        },
      ],
    },
    {
      name: "Có `now()` trong workflow",
      steps: [
        {
          note: "Workflow chạy lần đầu lúc 17:59 với code `if now() < 18:00 then charge else schedule_tomorrow`.",
          msgs: [["engine", "w1", "start order#42"], ["w1", "svc", "charge (vì 17:59 < 18:00)"], ["svc", "w1", "ok", "ok"], ["w1", "engine", "ActivityScheduled charge ✓", "ok"]],
          set: { engine: "history: charge ✓", w1: "đọc giờ máy: 17:59" },
          detail: "Code đọc giờ hệ thống thay vì qua API của SDK, rẽ nhánh `charge` và history ghi lệnh `charge`. Giá trị 17:59 **không** vào history.",
        },
        {
          note: "Worker 1 chết, worker 2 nhận lúc 18:02 và replay.",
          set: { w1: "💥 chết", w2: "đọc giờ máy: 18:02" },
          bad: ["w1"],
          msgs: [["engine", "w2", "history: charge"]],
          detail: "Replay chạy lại cùng code, nhưng `now()` giờ trả 18:02.",
        },
        {
          note: "Code rẽ sang `schedule_tomorrow`, lệch lệnh `charge` trong history nên engine báo **non-deterministic error**.",
          msgs: [["w2", "engine", "lệnh: schedule_tomorrow ≠ charge", "err"]],
          set: { engine: "❌ non-determinism", w2: "kẹt" },
          bad: ["w2", "engine"],
          lesson: "Code workflow phải deterministic: giờ, random, I/O đi qua API của SDK hoặc activity để giá trị được ghi vào history.",
          detail: "Engine thấy lệnh lệch history nên dừng với lỗi non-determinism thay vì đoán. Sửa: dùng hàm thời gian của SDK (ghi giá trị lần đầu, trả lại khi replay) hoặc lấy giờ trong activity; đổi code khi workflow đang chạy cũng gây lỗi này nên cần versioning.",
        },
      ],
    },
  ],
});
