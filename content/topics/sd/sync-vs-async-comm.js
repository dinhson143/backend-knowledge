BK.topic({
  id: "sync-vs-async-comm",
  track: "sd",
  section: "sd-core",
  title: "Sync vs Async Communication",
  goal: "Chọn sync hay async communication giữa service theo availability, latency, consistency",
  needs: ["system-architecture", "resilience"],
  tldr: {
    t: "**Sync**: A gọi B rồi chờ response; availability và latency nhân dồn theo chuỗi. **Async**: A gửi message qua broker rồi đi tiếp, đổi lại eventual consistency và message trùng.",
    why: "Sync bắt client và service cùng sống suốt lời gọi; messaging để broker giữ message tới khi consumer sẵn sàng (https://microservices.io/patterns/communication-style/rpi.html, https://microservices.io/patterns/communication-style/messaging.html).",
  },
  story: {
    problem: "5 service nối tiếp mỗi cái 99.9% thì chuỗi còn ~99.5%: ~3.6 giờ lỗi mỗi tháng thay vì 43 phút.",
    idea: "Việc user phải biết ngay thì gọi sync có timeout; việc chỉ cần xảy ra sau thì phát event lên broker.",
    tradeoff: "Async làm dữ liệu lệch tạm thời, thêm broker HA, message trùng, và lỗi nằm ở DLQ thay vì response.",
  },
  diagrams: [
    {
      src: "content/svg/sync-vs-async-comm-chain-availability.svg",
      caption: "Năm service sync nối tiếp mỗi cái 99.9% chỉ còn khoảng 99.5%, còn async đưa service ra khỏi đường đi của request nên không nhân vào availability.",
      source: "https://learn.microsoft.com/en-us/azure/architecture/microservices/design/interservice-communication",
    },
  ],
  table: {
    head: ["Tiêu chí", "Sync (REST, gRPC)", "Async (queue, event stream)"],
    rows: [
      {
        cells: ["Ai phải sống cùng lúc", "Caller và callee, suốt lời gọi", "Producer và broker; consumer bắt kịp sau"],
        why: "Azure gọi đây là **failure isolation**: consumer chết thì sender vẫn gửi được (https://learn.microsoft.com/en-us/azure/architecture/microservices/design/interservice-communication). Còn gọi là temporal coupling.",
      },
      {
        cells: ["Latency user thấy", "Tổng latency cả chuỗi", "Chỉ thời gian ghi vào broker"],
        why: "A gọi B, B gọi C thì latency cộng theo độ sâu chuỗi.",
      },
      {
        cells: ["Consistency", "Đọc được kết quả ngay", "Eventual, cập nhật sau khoảng trễ"],
        why: "UI phải chịu được \"đơn đã đặt nhưng email chưa tới\" hoặc hiện \"đang xử lý\".",
      },
      {
        cells: ["Ai biết có lỗi", "Caller, ngay trong response", "Consumer; caller cần kênh báo lại"],
        why: "Lỗi async xảy ra sau khi caller đi tiếp, nên cần retry, DLQ, có khi event thất bại hoặc saga.",
      },
      {
        cells: ["Số bên nhận", "Một callee mỗi lời gọi", "Một (queue) hoặc nhiều (pub/sub)"],
        why: "Thêm subscriber không ảnh hưởng luồng chính và không phải sửa producer.",
      },
      {
        cells: ["Request/reply", "Có sẵn", "Tự dựng: reply queue + correlation ID"],
        why: "Richardson: request/reply qua messaging phức tạp hơn.",
      },
    ],
  },
  points: [
    {
      t: "**Async I/O khác async protocol.** `await` một lời gọi HTTP vẫn là **giao tiếp đồng bộ**: caller cần response, callee chết thì vẫn lỗi.",
      why: "Azure: \"HTTP is a synchronous protocol, even though an HTTP client might use asynchronous I/O\". Nhầm thì tưởng đã tách phụ thuộc mà availability vẫn nhân dồn.",
    },
    {
      t: "**Availability chuỗi sync nhân dồn** — n service mỗi cái a thì cả chuỗi còn ~aⁿ (0.999⁵ ≈ 0.995).",
      why: "Fan-out cần đủ kết quả cũng nhân dồn như vậy. Công thức giả sử lỗi độc lập. Async đưa service ra khỏi đường đi của request nên chúng ra khỏi tích.",
    },
    {
      t: "**Sync** khi user hay bước sau cần kết quả ngay. **Async** khi được trễ, nhiều bên nhận, cần load leveling, hoặc việc lâu hơn timeout.",
      why: "Drone Delivery của Azure gọi REST vì Scheduler cần response của từng service. Đẩy những việc đó qua queue thì user vẫn phải chờ.",
    },
    {
      t: "**Command khác event** — command (\"hãy làm việc này\") gửi đúng một bên; event (\"việc đã xảy ra\") phát cho ai quan tâm.",
      why: "Ví dụ event: `OrderPlaced`. Đặt tên event kiểu `SendEmail` làm producer ngầm phụ thuộc việc của consumer.",
    },
    {
      t: "**Hai kiểu lai** — API trả `202 Accepted` cho worker xử lý sau, hoặc request/reply qua messaging.",
      why: "Kiểu 202: xem Long-Running Tasks. Kiểu request/reply dùng **correlation ID** và reply queue. RFC 9110 §15.3.3: đã nhận nhưng chưa xử lý xong (https://www.rfc-editor.org/rfc/rfc9110#section-15.3.3). Mỗi reply mang Correlation Identifier (https://www.enterpriseintegrationpatterns.com/patterns/messaging/CorrelationIdentifier.html).",
    },
    {
      t: "**Gọi sync thì luôn đặt deadline** và truyền phần còn lại xuống lời gọi con. gRPC mặc định **không** có deadline.",
      why: "Java, Go tự truyền deadline, ngôn ngữ khác phải bật (https://grpc.io/docs/guides/deadlines/). Xem bài `resilience`.",
    },
    {
      t: "**Messaging kéo theo ba việc**: consumer idempotent, ghi DB và publish nguyên tử (outbox), chỗ chứa message lỗi (DLQ).",
      why: "Broker giao at-least-once khi consumer crash trước ack. Chi tiết ở `idempotency`, `outbox-cdc`, `queue`.",
    },
  ],
  sections: [
    {
      title: "Chọn theo từng bước của một luồng nghiệp vụ",
      table: {
        head: ["Bước trong \"đặt hàng\"", "Kiểu", "Vì sao"],
        rows: [
          {
            cells: ["Kiểm tra tồn kho, giữ hàng", "Sync", "User cần biết ngay còn hàng"],
            why: "Đặt timeout ngắn và có phương án khi Inventory chậm (báo \"thử lại sau\").",
          },
          {
            cells: ["Trừ tiền", "Sync gọi PSP, có idempotency key", "Cần kết quả để báo user"],
            why: "Timeout không cho biết đã trừ tiền chưa, nên phải có key để gửi lại an toàn.",
          },
          {
            cells: ["Gửi email, push", "Async (event `OrderPlaced`)", "Trễ được; lỗi email không hỏng đơn"],
            why: "Notification chết không làm đặt hàng lỗi, latency email không cộng vào thời gian chờ.",
          },
          ["Cập nhật search, analytics, điểm thưởng", "Async (cùng event)", "Nhiều bên nhận, không cần trả lời"],
        ],
      },
    },
    {
      title: "Bẫy hay gặp",
      points: [
        {
          t: "Chuỗi sync sâu giữa service nội bộ (A → B → C → D cho một request đọc).",
          why: "Sửa: gom dữ liệu về service gọi bằng bản sao cập nhật qua event (CQRS), hoặc gọi đồng thời khi các lời gọi độc lập.",
        },
        "Gửi message rồi chờ reply trong request của user: temporal coupling còn nguyên, chỉ thêm broker. Cần ngay thì gọi sync, không thì trả `202`.",
        {
          t: "Coi broker là thứ \"luôn sống\".",
          why: "Broker chết thì mọi producer cùng lỗi, nên cần replication và outbox giữ event tới khi gửi được.",
        },
        {
          t: "Mặc định consumer nhận đúng thứ tự gửi.",
          why: "Kafka chỉ giữ thứ tự **trong một partition**. Chọn partition key theo thực thể (`order_id`) hoặc mang version để bỏ bản cũ.",
        },
      ],
    },
  ],
  tips: [
    "Vẽ HLD thì ghi trên từng mũi tên là **sync hay async**: sync có timeout, async nói broker nào và ai consume.",
    "Nói con số: \"5 service sync nối tiếp, mỗi cái 99.9%, cả chuỗi còn khoảng 99.5%\".",
  ],
  cards: [
    [
      "5 service nối tiếp, mỗi cái 99.9%: cả chuỗi bao nhiêu?",
      "≈ 0.999⁵ ≈ 99.5%. Một tháng ~3.6 giờ lỗi so với ~43 phút của một service.",
    ],
    [
      "Gọi HTTP bằng async/await có phải giao tiếp bất đồng bộ?",
      "Không. Đó là async I/O; về kiến trúc vẫn sync: cần response, callee chết thì lỗi.",
    ],
    [
      "Chuyển lời gọi sync sang event thì phải thêm gì?",
      "Consumer idempotent, outbox, retry + DLQ, và UI chấp nhận eventual consistency.",
    ],
  ],
  related: ["long-task", "queue", "retry-storm"],
});
