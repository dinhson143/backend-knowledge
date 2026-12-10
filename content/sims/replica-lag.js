BK.sim({
  id: "replica-lag",
  title: "Read replica và replication lag",
  topics: ["pattern-scaling-reads", "patterns", "cap", "replication", "follower-reads"],
  scenario: "User đổi tên rồi reload ngay, lần đọc rơi vào replica đang trễ 2 giây.",
  context: "Primary nhận mọi lệnh ghi rồi replicate **bất đồng bộ** (asynchronous: không chờ replica xác nhận) sang Read Replica, ở đây đang trễ khoảng 2 giây; app route mọi lệnh đọc sang replica. Streaming replication của PostgreSQL mặc định là bất đồng bộ (https://www.postgresql.org/docs/current/warm-standby.html#STREAMING-REPLICATION). Theo dõi dòng `name=` dưới hai DB và request đọc đi vào DB nào.",
  nodes: [
    { id: "user", x: 90, y: 150, label: "User" },
    { id: "app", x: 310, y: 150, label: "App" },
    { id: "primary", x: 590, y: 65, label: "Primary DB", s: "name=Old" },
    { id: "replica", x: 590, y: 225, label: "Read Replica", s: "name=Old" },
  ],
  links: [["primary", "replica"]],
  variants: [
    {
      name: "Luôn đọc replica",
      steps: [
        {
          note: "App ghi tên mới **Son** vào primary.",
          msgs: [
            ["user", "app", "PATCH name=Son"],
            ["app", "primary", "UPDATE"],
            ["primary", "app", "ok", "ok"],
            ["app", "user", "200", "ok"],
          ],
          set: { primary: "name=Son" },
          detail: "Primary commit rồi ack ngay, **không chờ** replica, nên ghi nhanh và app trả `200`.",
        },
        {
          note: "Thay đổi được replicate **bất đồng bộ** sang replica, lúc này đang trễ khoảng 2 giây.",
          set: { replica: "name=Old (đang trễ)" },
          msgs: [["primary", "replica", "replicate… lag 2s", "warn"]],
          detail: "Replica vẫn `name=Old` dù primary đã gửi WAL (PostgreSQL) hoặc binlog (MySQL). Trễ do mạng, do đang áp transaction lớn hoặc chịu quá nhiều query đọc.",
        },
        {
          note: "User reload ngay, lần đọc vào replica nên thấy **tên cũ** và tưởng lưu lỗi.",
          msgs: [
            ["user", "app", "GET profile"],
            ["app", "replica", "SELECT"],
            ["replica", "app", "name=Old", "err"],
            ["app", "user", "Old ❌", "err"],
          ],
          bad: ["replica"],
          lesson: "Read replica giảm tải đọc cho primary, nhưng vì replication lag nên user có thể không đọc thấy chính dữ liệu mình vừa ghi.",
          detail: "Dữ liệu trên primary vẫn đúng, nhưng user vi phạm **read-your-writes** nên tưởng lỗi và sửa lại hoặc báo bug. Khó debug vì chỉ xảy ra khi đọc ngay sau ghi, và lag tăng mạnh lúc tải cao.",
        },
      ],
    },
    {
      name: "Read-your-writes",
      steps: [
        {
          note: "App ghi tên mới **Son** vào primary.",
          msgs: [
            ["user", "app", "PATCH name=Son"],
            ["app", "primary", "UPDATE"],
            ["primary", "app", "ok", "ok"],
            ["app", "user", "200", "ok"],
          ],
          set: { primary: "name=Son" },
          detail: "Giống kịch bản trước: primary commit rồi trả `200` ngay, không chờ replica.",
        },
        {
          note: "App ghi nhớ thời điểm ghi gần nhất `last_write_at` của user, trong session hoặc cookie.",
          set: { app: "user vừa ghi < 5s", replica: "name=Old (đang trễ)" },
          msgs: [["primary", "replica", "replicate… lag 2s", "warn"]],
          detail: "Fix **không làm replication nhanh hơn**, chỉ đổi nơi đọc; lưu trong session, cookie hoặc Redis theo user id. Ngưỡng 5s lớn hơn lag thường gặp (2s) để có biên an toàn.",
        },
        {
          note: "Trong 5s sau khi ghi, app route đọc của **chính user đó** về primary.",
          msgs: [
            ["user", "app", "GET profile"],
            ["app", "primary", "SELECT"],
            ["primary", "app", "name=Son", "ok"],
            ["app", "user", "Son ✓", "ok"],
          ],
          good: ["primary"],
          detail: "Tải primary tăng theo tỉ lệ người vừa ghi, và lag vượt 5s thì lỗi quay lại; chặt hơn là lưu LSN/GTID của lần ghi, chỉ đọc replica khi nó đã áp tới đó. `last_write_at` trong cookie thì thiết bị khác vẫn có thể thấy tên cũ.",
        },
        {
          note: "Replica bắt kịp sau khoảng 2 giây; người khác vẫn đọc replica và chấp nhận eventual consistency.",
          set: { replica: "name=Son ✓" },
          msgs: [["app", "replica", "SELECT (user khác)"]],
          lesson: "Read-your-writes: route đọc của người vừa ghi về primary trong một khoảng ngắn.",
          detail: "Phần lớn tải đọc vẫn nằm trên replica. Người khác có thể thấy tên cũ trong lúc replica còn trễ (khoảng 2 giây ở ví dụ này, lâu hơn khi lag tăng), và chấp nhận được vì họ không biết vừa có thay đổi.",
        },
      ],
    },
  ],
});
