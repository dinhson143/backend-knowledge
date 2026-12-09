BK.topic({
  id: "pattern-multi-step",
  track: "sd",
  section: "sd-patterns",
  title: "Bản đồ Multi-step Processes",
  goal: "Nhận ra khối dựng của quy trình nhiều bước và chọn cách giữ trạng thái",
  needs: ["idempotency"],
  tldr: {
    t: "Quy trình nhiều bước ghép từ 6 khối: chain, fan-out/fan-in, map, choice, wait, compensation. Rồi chọn ai giữ trạng thái: **orchestration** hay **choreography**.",
    why: "Celery, Step Functions, Temporal đặt tên khác nhau cho cùng các khối này. Nắm khối thì đọc được mọi engine.",
  },
  story: {
    problem: "Đặt đơn gồm trừ tiền, giữ hàng, gọi giao hàng ở ba service; bước hai lỗi thì bước một đã commit.",
    idea: "Chia thành bước nhỏ, ghép bằng vài khối chuẩn, mỗi bước có cách retry hoặc cách bù.",
    tradeoff: "Mất ACID chung: phải tự viết bước bù và chịu trạng thái trung gian người khác nhìn thấy.",
  },
  diagrams: [
    {
      src: "content/svg/pattern-multi-step-saga-pivot.svg",
      caption: "Saga có pivot: lỗi trước hoặc tại pivot thì chạy bước bù ngược lại, sau pivot chỉ retry tới khi xong, và mỗi bước phải chịu được chạy nhiều lần.",
      source: "https://learn.microsoft.com/en-us/azure/architecture/patterns/saga",
    },
  ],
  table: {
    head: ["Khối", "Làm gì", "Celery", "Step Functions"],
    rows: [
      {
        cells: ["Chain", "Bước sau nhận kết quả bước trước", "`chain`", "Task nối bằng `Next`"],
        why: "Thứ tự cố định, nên lỗi ở giữa chỉ cần biết dừng ở bước nào (https://docs.celeryq.dev/en/stable/userguide/canvas.html).",
      },
      {
        cells: ["Fan-out", "Chạy nhiều nhánh cùng lúc", "`group`", "`Parallel`"],
        why: "Các nhánh không phụ thuộc nhau, nên tổng thời gian bằng nhánh chậm nhất thay vì tổng các nhánh.",
      },
      {
        cells: ["Fan-in", "Chờ đủ nhánh rồi gộp kết quả", "`chord` (group + callback)", "Output `Parallel` là mảng"],
        why: "Phải có chỗ đếm nhánh đã xong. Celery cần `result_backend` cho chord; `Parallel` trả mảng, mỗi nhánh một phần tử (https://docs.aws.amazon.com/step-functions/latest/dg/state-parallel.html).",
      },
      {
        cells: ["Map", "Cùng các bước cho từng phần tử", "`map`, `starmap`, `chunks`", "`Map`"],
        why: "Số nhánh do dữ liệu quyết định. Celery `map` gửi một message và chạy tuần tự; muốn song song thì dùng `group` hoặc `chunks` (https://docs.celeryq.dev/en/stable/userguide/canvas.html).",
      },
      {
        cells: ["Choice", "Rẽ nhánh theo dữ liệu", "Tự viết trong task", "`Choice`"],
        why: "Engine có `Choice` thì nhánh hiện trong định nghĩa và trong lịch sử chạy (https://docs.aws.amazon.com/step-functions/latest/dg/workflow-states.html).",
      },
      {
        cells: ["Wait", "Chờ một khoảng hoặc tới một mốc", "`countdown`, `eta`", "`Wait`"],
        why: "Celery `eta` là mốc sớm nhất, task có thể chạy muộn hơn (https://docs.celeryq.dev/en/stable/userguide/calling.html).",
      },
      {
        cells: ["Compensation", "Bù bước đã xong khi bước sau lỗi", "Errback `link_error`", "`Catch` sang state bù"],
        why: "Bước trước đã commit ở service khác, không rollback được, chỉ có thể làm thao tác ngược lại.",
      },
    ],
  },
  points: [
    {
      t: "**Saga** — chuỗi transaction cục bộ, mỗi service commit phần mình; bước lỗi thì chạy **compensating transaction** cho các bước đã xong.",
      why: "Mỗi service có database riêng nên không có transaction ACID chung. Bước bù do lập trình viên tự viết (https://learn.microsoft.com/en-us/azure/architecture/patterns/saga).",
    },
    {
      t: "Ba loại bước: **compensable** (bù được), **pivot** (điểm không quay lại), retryable (sau pivot, idempotent, retry tới khi xong).",
      why: "Sau pivot không bù nữa, chỉ đi tiếp. Đặt bước không bù được làm pivot thì saga vẫn có đường về trạng thái nhất quán.",
    },
    {
      t: "Saga **không có isolation** nên gặp lost update, dirty read, fuzzy read; chống bằng semantic lock, commutative update, pessimistic view, reread value.",
      why: "Bước một đã commit nên saga khác đọc được dữ liệu sắp bị bù. Semantic lock đánh dấu bản ghi `PENDING` để bên khác biết.",
    },
    {
      t: "Mỗi bước có thể chạy **hơn một lần** khi retry, nên bước gọi ra ngoài phải idempotent (xem Idempotency).",
      why: "Worker chết sau khi gọi xong nhưng trước khi báo kết quả thì engine gửi lại bước đó.",
    },
    {
      t: "Fan-in tốn: Celery khuyên tránh chord khi có thể và **không để task chờ task khác**.",
      why: "Task đứng chờ giữ một slot worker; đủ nhiều task chờ thì hết worker chạy task con, hệ thống kẹt (https://docs.celeryq.dev/en/stable/userguide/canvas.html).",
    },
    "Nhánh song song lỗi: Step Functions `Parallel` coi cả state lỗi, dừng nhánh khác; header chord lỗi thì task khác vẫn chạy, callback nhận `ChordError`.",
    "Chọn công cụ: chain 2–3 bước dùng queue và task là đủ; nhiều bước, chờ lâu, có bù thì dùng workflow engine (xem Durable Execution).",
  ],
  table2Title: "Orchestration hay choreography",
  table2: {
    head: ["", "Orchestration", "Choreography"],
    rows: [
      ["Ai điều phối", "Orchestrator bảo từng service làm gì", "Service nghe event của nhau"],
      ["Trạng thái quy trình", "Nằm ở orchestrator", "Rải trong event các service"],
      ["Hợp khi", "Nhiều bước, hay thêm bước", "Ít service, luồng đơn giản"],
      {
        cells: ["Đau ở đâu", "Thêm điểm hỏng và logic điều phối", "Khó theo dõi, dễ vòng phụ thuộc"],
        why: "Choreography cần chạy mọi service mới test tích hợp được một luồng, và các service tiêu thụ lệnh của nhau nên dễ phụ thuộc vòng (https://learn.microsoft.com/en-us/azure/architecture/patterns/saga).",
      },
    ],
  },
  tips: [
    "Gặp đề có nhiều service cùng ghi: vẽ chain, đánh dấu pivot, viết bước bù cho mọi bước trước pivot.",
    "Được hỏi vì sao không dùng 2PC: mỗi service một database, 2PC khoá tài nguyên qua mạng và cần mọi bên cùng sống.",
  ],
  cards: [
    ["Fan-out và map khác nhau ở đâu?", "Fan-out chạy các nhánh khác nhau viết sẵn. Map chạy cùng các bước cho từng phần tử, số nhánh theo dữ liệu."],
    ["Pivot transaction là gì?", "Điểm không quay lại của saga. Trước nó bù được; sau nó chỉ có bước retryable chạy tới khi xong."],
    ["Saga khác 2PC ở isolation thế nào?", "2PC giữ khoá tới khi mọi bên commit; saga commit từng bước nên saga khác thấy trạng thái trung gian, phải chống bằng semantic lock hoặc đọc lại giá trị."],
  ],
  related: ["saga", "long-task", "durable-replay"],
});
