BK.topic({
  id: "event-driven-architecture",
  track: "sd",
  section: "sd-core",
  title: "Event-Driven Architecture",
  goal: "Chọn event mang id hay mang đủ dữ liệu và đổi schema event mà không phá consumer",
  needs: ["outbox-cdc", "sync-vs-async-comm"],
  tldr: {
    t: "**Event-driven architecture** (service giao tiếp bằng event): producer phát **domain event**, không biết ai nghe. Quyết định chính: event mang gì, ai điều phối, schema đổi thế nào.",
    why: "Thêm consumer không phải sửa producer; đổi lại dữ liệu chỉ eventual consistent và luồng khó nhìn (https://learn.microsoft.com/en-us/azure/architecture/guide/architecture-styles/event-driven).",
  },
  story: {
    problem: "Order gọi thẳng Email, Search, Loyalty; thêm consumer nào cũng phải sửa và deploy lại Order.",
    idea: "Order chỉ phát `OrderPlaced`; ai cần thì subscribe, Order không biết họ tồn tại.",
    tradeoff: "Luồng nghiệp vụ không nằm trong code nào, debug phải ghép log nhiều service bằng correlation ID.",
  },
  diagrams: [
    {
      src: "content/svg/event-driven-architecture-notification-vs-carried.svg",
      caption: "Event notification chỉ mang id nên Shipping phải gọi ngược Order, còn event-carried state transfer mang đủ dữ liệu nên Shipping giữ bản sao và không gọi ngược.",
      source: "https://martinfowler.com/articles/201701-event-driven.html",
    },
  ],
  table: {
    head: ["Kiểu (Fowler)", "Event mang gì", "Lợi", "Giá"],
    rows: [
      {
        cells: ["Event notification", "Id và link để hỏi lại", "Coupling thấp, event nhỏ", "Consumer gọi ngược producer"],
        why: "Event nhỏ nên một system of record và contract đơn giản (https://martinfowler.com/articles/201701-event-driven.html).",
      },
      {
        cells: ["Event-carried state transfer", "Đủ dữ liệu đã đổi", "Không gọi ngược, producer chết vẫn chạy", "Nhiều bản sao, payload lớn"],
        why: "Consumer tự giữ bản sao nên không cần remote call, nhưng phải tự lo duy trì trạng thái đó.",
      },
      {
        cells: ["Event sourcing", "Mọi thay đổi trạng thái", "Audit, dựng lại quá khứ", "Replay khó khi gọi hệ ngoài"],
        why: "Event log là nguồn sự thật: trạng thái hiện tại được dựng lại từ chuỗi event. Xem Stream & Event Sourcing và Event Sourcing chuyên sâu.",
      },
    ],
  },
  points: [
    {
      t: "**Domain event** — sự kiện nghiệp vụ đã xảy ra, đặt tên ở thì quá khứ (`OrderPlaced`).",
      why: "Tên quá khứ vì event là việc đã xong, consumer không từ chối được; command (yêu cầu làm gì) thì đặt tên mệnh lệnh. Phân biệt command và event ở bài Sync vs Async Communication (https://microservices.io/patterns/data/domain-event.html).",
    },
    {
      t: "**Choreography và orchestration** — choreography để mỗi service nghe event rồi phát event kế; orchestration để một bên giữ trạng thái và gửi command.",
      why: "Choreography không có thành phần nào thấy toàn bộ giao dịch đang chạy, nên cần tracing và correlation ID (https://learn.microsoft.com/en-us/azure/architecture/patterns/choreography). So sánh đầy đủ ở Bản đồ Multi-step Processes.",
    },
    {
      t: "**Đổi schema event** — chỉ thêm field tùy chọn, không xoá hay đổi nghĩa field cũ.",
      why: "Producer và consumer deploy độc lập, nên consumer cũ phải đọc được event mới; đổi lớn thì phát event version mới song song. Luật tương thích của từng định dạng nằm ở Tương thích schema & dataflow; cách xử lý event đã lưu nằm ở Event Versioning & Crypto-Shredding.",
    },
    {
      t: "**Ghi DB kèm phát event** — phải nguyên tử: dùng outbox, không ghi DB rồi gọi broker riêng.",
      why: "Hai thao tác riêng có thể một thành công, một thất bại. Xem Outbox & CDC.",
    },
    {
      t: "**Consumer idempotent, chịu sai thứ tự** — lưu id message đã xử lý, mang version để bỏ event cũ.",
      why: "At-least-once và retry sinh bản trùng; nhiều consumer song song có thể xử lý sai thứ tự.",
    },
    {
      t: "**Event storm** — service phản ứng lẫn nhau tạo vòng lặp; chặn bằng lọc event và giới hạn concurrency.",
      why: "Một event nhỏ có thể kéo theo dây chuyền phản ứng không ai thiết kế. Cần luật rõ ai phản ứng với event nào.",
    },
    {
      t: "**Không hợp khi** luồng chỉ là request/response đơn giản, hoặc nghiệp vụ không chịu được eventual consistency.",
    },
  ],
  tips: [
    "Nói event mang gì và vì sao: \"`OrderPlaced` mang đủ địa chỉ và món để Shipping khỏi gọi lại Order\".",
  ],
  cards: [
    [
      "Event nên mang đủ dữ liệu hay chỉ id?",
      "Chỉ id: một nguồn sự thật, consumer phải gọi lại. Đủ dữ liệu: consumer độc lập, nhưng nhiều bản sao và contract lớn.",
    ],
    [
      "Choreography khó debug ở đâu?",
      "Luồng không nằm trong code nào; phải ghép event nhiều service bằng correlation ID và distributed tracing.",
    ],
    [
      "Đổi schema event mà không phá consumer?",
      "Chỉ thêm field tùy chọn, giữ nghĩa field cũ, dùng schema registry; đổi lớn thì phát version mới song song.",
    ],
  ],
  related: ["outbox", "saga"],
});
