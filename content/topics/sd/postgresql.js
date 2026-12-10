BK.topic({
  id: "postgresql",
  track: "sd",
  section: "sd-deep",
  title: "PostgreSQL Deep Dive",
  goal: "Giải thích MVCC và VACUUM, chọn loại index, biết khi nào PostgreSQL hết scale ghi",
  needs: ["indexing", "db-isolation-anomalies"],
  tldr: {
    t: "PostgreSQL dùng **MVCC**: UPDATE tạo bản dòng mới, bản cũ thành dead tuple chờ **VACUUM** dọn. Sáu loại index cho sáu kiểu query. Replica scale đọc; scale ghi phải shard.",
    why: "Bản cũ phải còn cho transaction khác đang đọc snapshot cũ. Chỉ một primary nhận ghi, nên ghi vượt một máy thì phải chia dữ liệu.",
  },
  diagrams: [
    {
      src: "content/svg/postgresql-mvcc-vacuum-hot.svg",
      caption: "UPDATE để lại dead tuple cho VACUUM dọn; HOT update giữ bản mới cùng trang nên index không phải ghi thêm.",
      source: "https://www.postgresql.org/docs/current/storage-hot.html",
    },
  ],
  story: {
    problem: "Bảng bị update liên tục phình gấp nhiều lần dữ liệu thật, query chậm dần dù số dòng không đổi.",
    idea: "Hiểu MVCC để biết dead tuple từ đâu ra, để autovacuum dọn kịp và tránh transaction treo lâu.",
    tradeoff: "Đọc không chặn ghi, đổi lại phải dọn rác liên tục và canh transaction ID wraparound.",
  },
  sections: [
    {
      title: "MVCC và VACUUM",
      points: [
        {
          t: "**MVCC và dead tuple** — UPDATE và DELETE giữ lại bản cũ cho snapshot còn thấy nó, nên đọc và ghi không chặn nhau.",
          why: "Lock lấy cho đọc không xung đột với lock lấy cho ghi, kể cả ở Serializable nhờ SSI (https://www.postgresql.org/docs/current/mvcc-intro.html). Khi không transaction nào còn cần bản cũ, `VACUUM` đánh dấu chỗ đó dùng lại được (https://www.postgresql.org/docs/current/routine-vacuuming.html). Snapshot và transaction dài được giải thích kỹ ở bài MVCC & Snapshot.",
        },
        {
          t: "**VACUUM** chạy song song với đọc ghi, trả chỗ cho chính bảng; **VACUUM FULL** viết lại bảng, giữ `ACCESS EXCLUSIVE` lock suốt lúc chạy.",
          why: "VACUUM FULL chặn mọi truy cập và cần thêm chỗ đĩa cỡ bằng bảng, nên docs khuyên dùng VACUUM thường.",
        },
        {
          t: "**Autovacuum** bật mặc định, tự chạy khi số dòng chết vượt ngưỡng theo tỉ lệ kích thước bảng.",
          why: "Ngưỡng = base threshold + scale factor × số dòng, nên bảng càng lớn càng chờ nhiều dòng chết. Bảng nóng thường đặt ngưỡng riêng.",
        },
        {
          t: "**Transaction dài** hoặc prepared transaction bỏ quên giữ snapshot cũ, nên VACUUM không dọn được và bảng phình.",
          why: "Dead tuple chỉ dọn được khi mọi snapshot đang mở đều không còn thấy nó.",
        },
        {
          t: "**XID wraparound** — transaction ID 32-bit; mỗi bảng phải được vacuum ít nhất một lần mỗi 2 tỷ transaction.",
          why: "PostgreSQL 19: còn 100 triệu thì log cảnh báo; còn dưới 3 triệu thì database ngừng cấp XID mới, chỉ còn đọc được (https://www.postgresql.org/docs/19/routine-vacuuming.html). Bản 18 cảnh báo muộn hơn, khi còn 40 triệu (https://www.postgresql.org/docs/18/routine-vacuuming.html).",
        },
        {
          t: "**HOT update** — update không đổi cột nào có index và trang còn chỗ thì không phải ghi index mới.",
          why: "Hạ `fillfactor` để mỗi trang chừa chỗ cho bản mới. Theo dõi tỉ lệ bằng `n_tup_hot_upd` trong `pg_stat_all_tables` (https://www.postgresql.org/docs/current/storage-hot.html).",
        },
      ],
    },
    {
      title: "Kiểm tra bảng phình và wraparound",
      code: {
        lang: "sql",
        lines: [
          ["SELECT relname, n_live_tup, n_dead_tup, last_autovacuum", "Dead tuple nhiều mà last_autovacuum cũ: autovacuum không theo kịp."],
          "FROM pg_stat_user_tables",
          "ORDER BY n_dead_tup DESC LIMIT 10;",
          "",
          ["SELECT datname, age(datfrozenxid) FROM pg_database;", "Tuổi XID của từng database; tiến gần 2 tỷ là nguy hiểm."],
          "",
          ["SELECT relname, n_tup_upd, n_tup_hot_upd", "Tỉ lệ HOT thấp: update đang đụng cột có index."],
          "FROM pg_stat_all_tables WHERE relname = 'accounts';",
          "",
          ["ALTER TABLE accounts SET (fillfactor = 70);", "Chừa 30% mỗi trang cho bản mới của HOT update."],
        ],
      },
    },
    {
      title: "Chọn loại index",
      table: {
        head: ["Loại", "Hợp với", "Ví dụ"],
        rows: [
          {
            cells: ["B-tree (mặc định)", "So sánh bằng, khoảng, sắp xếp", "`created_at > now() - '1 day'`"],
            why: "B-tree hỗ trợ `<`, `<=`, `=`, `>=`, `>`, `BETWEEN`, `IN` và trả dòng đã sắp (https://www.postgresql.org/docs/current/indexes-types.html).",
          },
          ["Hash", "Chỉ so sánh bằng", "`token = '…'`"],
          {
            cells: ["GIN", "Giá trị nhiều phần: array, jsonb, full-text", "`tags @> ARRAY['pg']`"],
            why: "GIN là inverted index, mỗi phần tử một entry. Có operator class `jsonb_ops`, `jsonb_path_ops`, `tsvector_ops` (https://www.postgresql.org/docs/current/gin.html).",
          },
          ["GiST", "Hình học, nearest-neighbor", "`ORDER BY location <-> point`"],
          ["SP-GiST", "Quadtree, radix trie", "Điểm trong vùng, tiền tố"],
          {
            cells: ["BRIN", "Bảng lớn, giá trị tăng dần khi ghi", "`created_at` của bảng log"],
            why: "BRIN chỉ lưu tóm tắt từng dải block nên rất nhỏ, nhưng chỉ hiệu quả khi giá trị đi theo thứ tự vật lý.",
          },
        ],
      },
      points: [
        {
          t: "**GIN thay B-tree** khi query hỏi một phần của giá trị: phần tử trong array, key trong jsonb, từ trong văn bản.",
          why: "Ghi vào GIN đắt vì một dòng sinh nhiều entry. `fastupdate` hoãn vào pending list, đổi lại search phải quét thêm list đó. GIN với `gin_trgm_ops` phục vụ `LIKE '%abc%'`: xem Full-text Search.",
        },
      ],
    },
    {
      title: "Replication và giới hạn scale",
      table: {
        head: ["Cách", "Làm gì", "Dùng khi"],
        rows: [
          {
            cells: ["Streaming replication", "Gửi WAL, standby đọc được", "Scale đọc, failover"],
            why: "Physical replication chép cả server, chọn đồng bộ (không mất dữ liệu khi primary chết) hay bất đồng bộ (https://www.postgresql.org/docs/current/different-replication-solutions.html).",
          },
          {
            cells: ["Logical replication", "Publish/subscribe theo bảng", "Nâng cấp version, chép vài bảng"],
            why: "Logical replication dựng stream thay đổi theo dòng từ WAL, chọn được từng bảng.",
          },
          {
            cells: ["Partitioning", "Chia bảng trong một server", "Bảng lớn, xoá theo khoảng"],
            why: "Xoá dữ liệu cũ bằng `DROP` một partition thay vì DELETE hàng loạt, nên không sinh dead tuple.",
          },
          {
            cells: ["Sharding", "Chia dữ liệu ra nhiều server", "Ghi vượt một primary"],
            why: "PostgreSQL không có multi-master đồng bộ sẵn; chia dữ liệu ra nhiều server do app hoặc extension lo.",
          },
        ],
      },
      points: [
        "**Thứ tự scale**: tối ưu query và index → connection pool → read replica + cache → partitioning → shard.",
        {
          t: "**Dấu hiệu phải shard**: primary đã ở máy lớn nhất hợp lý mà vẫn nghẽn ghi, WAL hoặc dung lượng một máy không chứa nổi.",
          why: "Replica chỉ chia tải đọc; mọi lần ghi vẫn đi qua một primary.",
        },
        {
          t: "**Xung đột trên hot standby** — query đọc chạy lâu trên replica có thể bị huỷ giữa chừng vì nó chặn việc replay WAL.",
          why: "Hot standby là replica nhận query đọc trong lúc vẫn replay WAL, tức áp dụng lại các thay đổi nhận từ primary. Hay gặp nhất là dọn dẹp sớm: VACUUM trên primary xoá dòng mà snapshot của query trên standby còn thấy, nên bảng bị update nhiều nhanh chóng làm huỷ query chạy lâu. Ngoài ra còn lock `ACCESS EXCLUSIVE` do DDL hoặc lệnh `LOCK` trên primary, và việc xoá database hay tablespace đang được dùng (https://www.postgresql.org/docs/current/hot-standby.html#HOT-STANDBY-CONFLICT). Standby chờ tối đa `max_standby_streaming_delay` (mặc định 30 giây) rồi huỷ query. Mốc này là tổng thời gian áp dụng WAL đã nhận, không tính riêng từng query: query trước đã làm replay chậm thì query xung đột sau còn rất ít thời gian chờ (https://www.postgresql.org/docs/current/runtime-config-replication.html#GUC-MAX-STANDBY-STREAMING-DELAY).",
        },
        {
          t: "**Gỡ xung đột** — tăng delay, bật `hot_standby_feedback`, hoặc tách replica riêng cho báo cáo; cách nào cũng có giá.",
          why: "Tăng delay thì replica tụt xa primary hơn, nên tài liệu PostgreSQL khuyên replica dùng cho failover để delay ngắn. Replica chuyên chạy query dài thì có thể để delay lớn, thậm chí `-1` (chờ đến khi query xong) (https://www.postgresql.org/docs/current/hot-standby.html#HOT-STANDBY-CONFLICT). `hot_standby_feedback` báo cho primary biết standby đang chạy query nào để VACUUM giữ lại dòng standby còn cần, đổi lại primary có thể phình (bloat) (https://www.postgresql.org/docs/current/runtime-config-replication.html#GUC-HOT-STANDBY-FEEDBACK). Số query bị huỷ theo từng nguyên nhân xem qua view `pg_stat_database_conflicts` trên chính standby (https://www.postgresql.org/docs/current/monitoring-stats.html#MONITORING-PG-STAT-DATABASE-CONFLICTS-VIEW). Khi nào nên đưa báo cáo sang kho riêng: xem OLAP, Column Store & Warehouse.",
        },
      ],
    },
  ],
  tips: [
    "Nói kèm cách theo dõi: `n_dead_tup`, tuổi XID (`age(datfrozenxid)`), tỉ lệ HOT update.",
  ],
  cards: [
    [
      "Vì sao bảng update nhiều bị phình?",
      "Mỗi UPDATE để lại dead tuple. Autovacuum chậm hoặc transaction dài giữ snapshot cũ thì chỗ không được dùng lại.",
    ],
    [
      "Khi nào dùng GIN thay B-tree?",
      "Khi query hỏi phần tử bên trong giá trị: array, key jsonb, từ trong `tsvector`.",
    ],
    [
      "PostgreSQL scale ghi tới đâu thì phải shard?",
      "Khi một primary đã tối ưu vẫn nghẽn ghi hoặc không chứa nổi dữ liệu; replica chỉ giúp đọc.",
    ],
  ],
});
