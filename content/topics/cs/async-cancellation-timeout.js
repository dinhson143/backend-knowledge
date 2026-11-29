BK.topic({
  id: "async-cancellation-timeout",
  track: "cs",
  section: "cs-async",
  title: "Cancellation, Timeout & Deadline",
  goal: "Huỷ việc con khi client bỏ đi và truyền deadline qua các lời gọi",
  needs: ["async-callback-promise-await"],
  tldr: {
    t: "**Timeout** là khoảng thời gian, **deadline** là mốc thời gian, **cancellation** là tín hiệu dừng. Truyền deadline xuống mọi lời gọi con; client bỏ đi thì **huỷ cả cây việc con**.",
    why: "gRPC mặc định **không đặt deadline**, nên client có thể chờ mãi (https://grpc.io/docs/guides/deadlines/). Chỉ đặt timeout từng lớp thì lớp trong vẫn chạy sau khi lớp ngoài đã trả lỗi.",
  },
  story: {
    problem: "Gateway trả 504 sau 2 giây, nhưng query DB vẫn chạy đủ 5 giây, mỗi lần thử lại thêm một cây việc \"ma\".",
    idea: "Request có deadline, mọi lời gọi con nhận cùng deadline; hết hạn hay client ngắt thì huỷ cả cây.",
    tradeoff: "Huỷ là **cooperative**, chỉ dừng ở chỗ kiểm tra tín hiệu, và không hoàn tác việc đã ghi.",
  },
  table: {
    head: ["Ngôn ngữ", "Huỷ", "Giới hạn thời gian", "Việc con nhận tín hiệu thế nào"],
    rows: [
      {
        cells: ["Python asyncio", "`task.cancel()`", "`asyncio.timeout(2)` (3.11+), `wait_for`", "`CancelledError` ở điểm `await` kế tiếp"],
        why: "`cancel()` không bảo đảm task bị huỷ. `asyncio.timeout` đổi `CancelledError` thành `TimeoutError`, bắt **bên ngoài** khối `async with` (https://docs.python.org/3/library/asyncio-task.html).",
      },
      {
        cells: ["JavaScript", "`AbortController.abort()`", "`AbortSignal.timeout(ms)`, `AbortSignal.any([...])`", "Truyền `signal`, nghe `abort` hoặc kiểm tra `aborted`"],
        why: "Timeout abort với `TimeoutError`, abort tay là `AbortError` (https://developer.mozilla.org/en-US/docs/Web/API/AbortSignal/timeout_static). Promise không tự huỷ: chỉ thao tác nhận `signal` mới dừng (https://developer.mozilla.org/en-US/docs/Web/API/AbortController).",
      },
      {
        cells: ["Go", "`context.WithCancel(parent)`", "`WithTimeout`, `WithDeadline`", "`select` trên `ctx.Done()`, đọc `ctx.Err()`"],
        why: "Huỷ cha là huỷ mọi context con; deadline của con không muộn hơn của cha (https://pkg.go.dev/context). `ctx` là tham số đầu của mọi hàm làm I/O.",
      },
      {
        cells: ["gRPC (mọi ngôn ngữ)", "Client huỷ call", "Deadline trên mỗi call", "Server thấy call bị huỷ, việc dài tự kiểm tra"],
        why: "Hết deadline: server nhận `CANCELLED`, client nhận `DEADLINE_EXCEEDED`. gRPC gửi thời gian **còn lại** để tránh lệch đồng hồ (https://grpc.io/docs/guides/deadlines/).",
      },
    ],
  },
  points: [
    {
      t: "**Truyền deadline, đừng cộng dồn timeout.** Gateway cho 2 giây, A dùng 300 ms thì lời gọi xuống B còn 1,7 giây. Mỗi lớp lấy `min(còn lại, timeout riêng)`.",
      why: "Go `WithDeadline` tự lấy deadline sớm hơn của cha (https://pkg.go.dev/context). Không truyền thì lớp trong giữ kết nối cho kết quả không ai nhận.",
    },
    {
      t: "**Client bỏ đi thì huỷ việc của nó.** Go: `r.Context()` bị huỷ khi kết nối đóng, request HTTP/2 bị huỷ, hoặc handler trả về.",
      why: "Bấm tải lại 5 lần là 5 cây việc đúng lúc server quá tải (https://pkg.go.dev/net/http#Request.Context). Huỷ sớm là load shedding mức code, mức hệ thống xem `resilience`.",
    },
    {
      t: "**Huỷ là yêu cầu, không phải mệnh lệnh.** Vòng lặp CPU không có `await` hay không kiểm tra `ctx` sẽ chạy tới hết.",
      why: "Dừng hàm giữa chừng không an toàn vì có thể đang giữ lock. `wait_for` chờ việc huỷ xong nên tổng thời gian có thể vượt timeout.",
    },
    {
      t: "**Dọn dẹp trong `finally`, rồi `raise` lại `CancelledError`.** Nó kế thừa `BaseException`, nên `except Exception` không bắt.",
      why: "`TaskGroup` và `asyncio.timeout` dựa vào cancellation, nuốt `CancelledError` làm chúng chạy sai (https://docs.python.org/3/library/asyncio-task.html).",
    },
    {
      t: "**Việc không được huỷ giữa chừng** (commit, audit log): Python `asyncio.shield(aw)`, Go 1.21+ `context.WithoutCancel(ctx)`. Dùng ít.",
      why: "Phải giữ tham chiếu tới task được shield. Mỗi chỗ shield là một chỗ có thể chạy quá deadline.",
    },
    "**Huỷ không hoàn tác.** Client timeout nghĩa là không biết kết quả, nên thử lại phải có idempotency key (xem `idempotency`).",
  ],
  sections: [
    {
      title: "Ba mẫu hay dùng",
      table: {
        head: ["Mẫu", "Code mẫu", "Dùng khi"],
        rows: [
          ["Giới hạn một khối việc", "Python: `async with asyncio.timeout(1.5):`", "Nhóm lời gọi chung ngân sách thời gian"],
          ["Truyền deadline qua hàm", "Go: `db.QueryContext(ctx, …)`", "Mọi hàm I/O, ctx là tham số đầu"],
          ["Huỷ theo client", "JS: `AbortSignal.any([req.signal, AbortSignal.timeout(2000)])`", "Client bỏ đi **hoặc** hết hạn"],
        ],
      },
    },
  ],
  tips: [
    "Phỏng vấn thì nói: mỗi request có deadline truyền xuống, client ngắt thì huỷ cả cây, ghi thì có idempotency key.",
    "Phân biệt với `resilience`: đó là **chọn** timeout/retry, đây là **cơ chế trong code** để huỷ thật sự có tác dụng.",
  ],
  cards: [
    ["Timeout khác deadline thế nào?", "Timeout là khoảng (2 giây), deadline là mốc (trước 10:00:02). Qua nhiều lớp thì truyền deadline."],
    ["Vì sao nói huỷ là cooperative?", "Runtime chỉ gửi tín hiệu; code chỉ dừng ở chỗ nó kiểm tra tín hiệu."],
    ["Client timeout sau khi server đã ghi DB, thử lại có an toàn?", "Chỉ khi idempotent hoặc có idempotency key."],
  ],
});
