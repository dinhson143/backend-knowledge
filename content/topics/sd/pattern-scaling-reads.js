BK.topic({
  id: "pattern-scaling-reads",
  track: "sd",
  section: "sd-patterns",
  title: "Scaling Reads",
  goal: "Ghép index, cache, replica, CDN thành đường đọc và nói rõ mỗi tầng trả giá gì",
  needs: ["indexing", "caching", "replication"],
  tldr: {
    t: "Đọc nhiều thì leo thang: **index**, rồi cache, read replica, CDN; query nặng thì tính sẵn. Mỗi tầng đổi **độ tươi** lấy tốc độ.",
    why: "Đọc không đổi dữ liệu nên chép ra nhiều chỗ được. Bản chép nào cũng có thể cũ hơn bản gốc.",
  },
  story: {
    problem: "Feed đọc gấp trăm lần ghi, một database chính hết CPU dù dữ liệu mới vài chục GB.",
    idea: "Đưa câu trả lời lại gần người đọc: index trong DB, cache trong RAM, replica, edge của CDN.",
    tradeoff: "Mỗi bản sao thêm một chỗ có thể cũ, thêm đường invalidate và thêm chỗ phải giám sát.",
  },
  diagrams: [
    {
      src: "content/svg/pattern-scaling-reads-ladder.svg",
      caption: "Đường đọc từ client tới primary: miss ở tầng nào thì đi tiếp, và mỗi tầng ghi rõ dữ liệu được cũ bao lâu.",
      source: "https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/Expiration.html",
    },
  ],
  table: {
    head: ["Tầng", "Giải gì", "Trả giá"],
    rows: [
      {
        cells: ["Index", "Query quét bảng", "Ghi chậm hơn, tốn disk"],
        why: "Rẻ nhất và không thêm hệ thống mới, nên làm trước khi nghĩ tới cache (xem Database Indexing).",
      },
      {
        cells: ["Denormalize, materialized view", "JOIN và aggregate nặng mỗi lần đọc", "Ghi nhiều bản, view cũ"],
        why: "Materialized view lưu kết quả như bảng và chỉ mới lại khi `REFRESH`, nên dữ liệu không luôn hiện hành (https://www.postgresql.org/docs/current/rules-materializedviews.html).",
      },
      {
        cells: ["Cache (in-process, Redis)", "Cùng key bị đọc lặp", "Stale data, invalidate, stampede"],
        why: "Chọn cache-aside hay write-through, TTL và cách xoá ở topic Caching; ở đây chỉ cần nói tầng nào cache gì.",
      },
      {
        cells: ["Read replica", "CPU, I/O của primary", "Replication lag"],
        why: "Primary chép thay đổi sang replica bất đồng bộ, nên replica có thể chậm hơn primary (https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/USER_ReadRepl.html).",
      },
      {
        cells: ["CDN", "Nội dung tĩnh, người đọc xa", "Invalidate khó, chỉ hợp dữ liệu chung"],
        why: "Edge giữ object theo `Cache-Control: max-age` hoặc `s-maxage`; không có header thì dùng default TTL (https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/Expiration.html).",
      },
    ],
  },
  points: [
    {
      t: "Thứ tự nói khi phỏng vấn: đo query chậm, thêm index, rồi cache, rồi replica. Nhảy thẳng vào cache là bỏ lời giải rẻ nhất.",
      why: "Cache che một query thiếu index nhưng miss vẫn quét bảng. Lúc cache trống sau deploy, DB nhận cả tải đó.",
    },
    {
      t: "Mỗi luồng đọc phải ghi rõ **được cũ bao lâu**: số like cũ vài giây được, số dư ví thì không.",
      why: "Con số này quyết định tầng nào được dùng. Luồng không chịu được cũ thì đọc primary.",
    },
    {
      t: "**Read-your-writes** trên replica: đọc primary trong vài giây sau khi user ghi, hoặc ghim user vào primary theo phiên (xem Replication & Failover).",
      why: "Không có cách này thì user sửa xong reload lại thấy bản cũ, vì request đọc rơi vào replica chưa nhận thay đổi.",
    },
    {
      t: "**Hot key**: một key nhận phần lớn traffic thì thêm node không giúp. Dùng local cache ngắn hạn hoặc chép key ra nhiều bản.",
      why: "Key hash về đúng một node, nên node đó quá tải còn node khác rảnh. `redis-cli --hotkeys` tìm được hot key khi `maxmemory-policy` là LFU (https://redis.io/docs/latest/develop/tools/cli/).",
    },
    {
      t: "Tính sẵn khi đọc đắt hơn ghi nhiều lần: đếm like vào cột riêng, dựng feed sẵn cho từng user (fan-out on write).",
      why: "Chuyển chi phí từ lúc đọc sang lúc ghi. Đáng khi số lần đọc vượt xa số lần ghi. Xem Fan-out on Write & Fan-out on Read.",
    },
    "Replica và cache có thể dùng cùng lúc: cache đỡ hot key, replica đỡ phần đuôi dài đọc rải rác.",
  ],
  sections: [
    {
      title: "Read/write splitting ở tầng ứng dụng",
      points: [
        {
          t: "**Hai pool, một chỗ chọn** — chỗ mở transaction quyết định đi reader pool (đọc-only) hay writer pool.",
          why: "Gom quyết định vào một chỗ thì code nghiệp vụ không rải logic chọn DB. Reader pool trỏ vào endpoint cân bằng nhiều replica, nên thêm replica không cần đổi code. Môi trường chưa có replica thì reader trỏ về writer.",
        },
        {
          t: "**Chỉ đọc chịu lag đi replica** — dashboard, search, listing, audit append-only.",
          why: "Mọi luồng ghi và đọc-trước-khi-ghi (kiểm tra trùng tên, `SELECT ... FOR UPDATE`) phải ở writer vì replica có thể chưa thấy bản ghi mới. Response của POST/PUT đọc lại ngay trong cùng write transaction nên luôn mới.",
        },
        {
          t: "**Bảo vệ bằng read-only transaction** — `SET TRANSACTION READ ONLY` làm câu ghi nhầm lỗi ngay.",
          why: "PostgreSQL từ chối `INSERT`/`UPDATE`/`DELETE` trong transaction read-only với lỗi `cannot execute INSERT in a read-only transaction` (https://www.postgresql.org/docs/current/sql-set-transaction.html). Nhờ đó route sai bị phát hiện cả ở môi trường chưa có replica thật.",
        },
      ],
    },
  ],
  table2Title: "Chọn tầng theo dữ liệu",
  table2: {
    head: ["Dữ liệu", "Tầng hợp", "Vì sao không tầng khác"],
    rows: [
      ["Ảnh, JS, video chung", "CDN", "Giống nhau cho mọi người, đổi ít"],
      ["Profile, sản phẩm", "Redis + TTL", "Theo key, chịu cũ vài giây"],
      ["Danh sách lọc, pagination", "Read replica + index", "Nhiều tổ hợp, cache khó trúng"],
      ["Thống kê, bảng xếp hạng", "Materialized view, pre-aggregate", "Aggregate mỗi lần đọc quá đắt"],
      ["Số dư, tồn kho khi đặt", "Primary", "Không chịu được dữ liệu cũ"],
    ],
  },
  tips: [
    "Vẽ đường đọc từ client tới DB, ghi tên tầng và thời gian cũ chấp nhận được bên cạnh mỗi tầng.",
  ],
  cards: [
    ["Vì sao index đứng trước cache?", "Index rẻ, không thêm hệ thống và không có dữ liệu cũ. Cache trên query thiếu index vẫn quét bảng mỗi lần miss."],
    ["User sửa profile xong reload thấy bản cũ, sửa thế nào?", "Read-your-writes: đọc primary một lúc sau khi user đó ghi, hoặc ghim phiên của user vào primary."],
    ["Thêm node cache có giải được hot key không?", "Không. Key hash về một node. Cần local cache ngắn hạn hoặc chép key ra nhiều bản."],
  ],
  related: ["cache-aside", "replica-lag", "stampede"],
});
