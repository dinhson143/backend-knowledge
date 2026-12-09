BK.topic({
  id: "async-cancellation-timeout",
  track: "cs",
  section: "cs-async",
  title: "Cancellation, Timeout & Deadline",
  goal: "Huỷ việc con khi client bỏ đi và truyền deadline qua các lời gọi",
  needs: ["async-callback-promise-await"],
  tldr: {
    t: "**Timeout** là khoảng thời gian, **deadline** là mốc thời gian, cancellation là tín hiệu dừng. Truyền deadline xuống mọi lời gọi con; client bỏ đi thì huỷ cả cây việc.",
    why: "gRPC mặc định **không đặt deadline**, nên client có thể chờ mãi (https://grpc.io/docs/guides/deadlines/). Chỉ đặt timeout từng lớp thì lớp trong vẫn chạy sau khi lớp ngoài đã trả lỗi.",
  },
  story: {
    problem: "Gateway trả 504 sau 2 giây, query DB vẫn chạy đủ 5 giây, mỗi lần thử lại thêm một cây việc \"ma\".",
    idea: "Request có deadline, mọi lời gọi con nhận cùng deadline; hết hạn hay client ngắt thì huỷ cả cây.",
    tradeoff: "Huỷ là **cooperative**, chỉ dừng ở chỗ kiểm tra tín hiệu, và không hoàn tác việc đã ghi.",
  },
  diagrams: [
    {
      src: "content/svg/async-cancellation-timeout-deadline-tree.svg",
      caption: "Mỗi lớp nhận cùng một deadline và chỉ dùng phần còn lại, nên khi hết hạn hay client bỏ đi thì cả cây việc bị huỷ tới tận query DB.",
      source: "https://grpc.io/docs/guides/deadlines/",
    },
  ],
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
        cells: ["gRPC (mọi ngôn ngữ)", "Client huỷ call", "Deadline trên mỗi call", "Server thấy huỷ, việc dài tự kiểm tra"],
        why: "Hết deadline: server nhận `CANCELLED`, client nhận `DEADLINE_EXCEEDED`. gRPC gửi thời gian **còn lại** để tránh lệch đồng hồ (https://grpc.io/docs/guides/deadlines/).",
      },
    ],
  },
  points: [
    {
      t: "**Truyền deadline, đừng cộng dồn timeout.** Mỗi lớp lấy `min(còn lại, timeout riêng)`.",
      why: "Cộng dồn timeout từng lớp thì tổng có thể vượt ngân sách của lớp ngoài cùng. Không truyền deadline thì lớp trong giữ kết nối cho kết quả không ai nhận; luồng cụ thể ở mục Deadline đi qua các lời gọi.",
    },
    {
      t: "**Client bỏ đi thì huỷ việc của nó.** Go: `r.Context()` bị huỷ khi kết nối đóng, request HTTP/2 bị huỷ, hoặc handler trả về.",
      why: "Bấm tải lại 5 lần là 5 cây việc đúng lúc server quá tải (https://pkg.go.dev/net/http#Request.Context). Huỷ sớm là load shedding mức code, mức hệ thống xem Timeout, Retry & Circuit Breaker.",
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
    "**Huỷ không hoàn tác.** Client timeout nghĩa là không biết kết quả, nên thử lại phải có idempotency key (xem Idempotency).",
  ],
  sections: [
    {
      title: "Deadline đi qua các lời gọi",
      flow: true,
      points: [
        {
          t: "**Request vào** mang mốc deadline, ví dụ bây giờ cộng 2 giây.",
          why: "Deadline là mốc thời gian nên truyền qua nhiều lớp mà không cộng dồn. gRPC mặc định không đặt deadline, nên client có thể chờ mãi (https://grpc.io/docs/guides/deadlines/).",
        },
        {
          t: "**Mỗi lời gọi con** nhận context chứa deadline đó; lớp nào cũng tiêu một phần.",
          why: "Go đặt `ctx` làm tham số đầu của mọi hàm làm I/O, nên tín hiệu đi theo đúng đường gọi (https://pkg.go.dev/context). Không truyền thì lớp trong không biết lớp ngoài đã bỏ cuộc.",
        },
        {
          t: "**Lớp sau dùng phần còn lại**: A tiêu 300 ms thì B chỉ còn 1,7 giây.",
          why: "`WithDeadline` lấy mốc sớm hơn giữa cha và con (https://pkg.go.dev/context). gRPC gửi thời gian còn lại thay vì mốc tuyệt đối để tránh lệch đồng hồ giữa máy (https://grpc.io/docs/guides/deadlines/).",
        },
        {
          t: "**Hết hạn hoặc client ngắt**: huỷ đi xuống cả cây, query DB dừng.",
          why: "Huỷ cha là huỷ mọi context con. Không có bước này thì gateway trả 504 mà query vẫn chạy, và mỗi lần thử lại sinh thêm một cây việc ma.",
        },
      ],
    },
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
