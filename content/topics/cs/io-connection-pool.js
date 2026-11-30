BK.topic({
  id: "io-connection-pool",
  track: "cs",
  section: "cs-os",
  title: "Connection Pool",
  goal: "Chọn số connection tới DB và nhận ra connection leak",
  needs: ["thr-thread-pool"],
  tldr: {
    t: "**Connection pool** (nhóm kết nối mở sẵn): request mượn kết nối rồi trả. Pool nhỏ thường nhanh hơn pool lớn. Pool cạn trong khi DB rảnh là dấu hiệu **leak**.",
    why: "Mỗi kết nối PostgreSQL là một backend process riêng (https://www.postgresql.org/docs/current/connect-estab.html). Kết nối vượt xa số core chỉ giành CPU của nhau (https://github.com/brettwooldridge/HikariCP/wiki/About-Pool-Sizing).",
  },
  story: {
    problem: "Autoscale lên 40 pod, mỗi pod pool 20: 800 kết nối trong khi `max_connections` là 100, pod mới không kết nối được.",
    idea: "Mỗi instance một pool nhỏ, cố định; tính trước tổng mọi instance, đông hơn nữa thì đặt PgBouncer ở giữa.",
    tradeoff: "Pool nhỏ thì request xếp hàng chờ kết nối, nên phải đặt timeout chờ để lỗi nhanh thay vì treo.",
  },
  diagrams: [
    {
      src: "content/svg/io-connection-pool-budget.svg",
      caption: "40 pod × pool 20 nối thẳng vượt xa max_connections mặc định 100, còn PgBouncer transaction pooling cho 800 kết nối client dùng chung vài chục kết nối server.",
      source: "https://www.postgresql.org/docs/current/runtime-config-connection.html",
    },
  ],
  table: {
    head: ["Tham số", "Đặt thế nào", "Sai thì sao"],
    rows: [
      {
        cells: ["Kích thước tối đa", "Khởi điểm `core × 2 + số đĩa`", "Lớn: DB giành CPU, latency tăng"],
        why: "Máy 4 core, 1 đĩa thì pool khoảng 10; data nằm hết trong cache thì số đĩa tính là 0 (https://github.com/brettwooldridge/HikariCP/wiki/About-Pool-Sizing).",
      },
      {
        cells: ["Timeout chờ kết nối", "Ngắn hơn timeout của request", "Dài: request treo, thread dồn ứ"],
        why: "HikariCP `connectionTimeout` và SQLAlchemy `pool_timeout` đều mặc định 30 giây (https://github.com/brettwooldridge/HikariCP; https://docs.sqlalchemy.org/en/20/core/pooling.html). Gateway thường cắt request sớm hơn thế.",
      },
      {
        cells: ["Tuổi tối đa của kết nối", "Ngắn hơn timeout của DB, LB, firewall", "Kết nối chết, query đầu tiên lỗi"],
        why: "HikariCP `maxLifetime` mặc định 30 phút; Go `SetConnMaxLifetime` mặc định không giới hạn tuổi (https://pkg.go.dev/database/sql). `pool_pre_ping` thử kết nối mỗi lần mượn.",
      },
      {
        cells: ["Số kết nối idle giữ lại", "Bằng tối đa: pool cố định", "Ít: tải tăng là mở kết nối mới"],
        why: "HikariCP khuyên để pool cố định. Go mặc định chỉ giữ 2 kết nối idle (https://pkg.go.dev/database/sql).",
      },
    ],
  },
  points: [
    {
      t: "**Ngân sách tổng**: số instance × pool mỗi instance ≤ `max_connections` trừ phần dự trữ. Tính cả job, migration, công cụ admin.",
      why: "PostgreSQL mặc định 100 kết nối, giữ 3 cho superuser, đổi phải khởi động lại (https://www.postgresql.org/docs/current/runtime-config-connection.html).",
    },
    {
      t: "**Không tăng `max_connections` cho xong**: PostgreSQL cấp shared memory theo giá trị này, mỗi kết nối thêm một process.",
      why: "Pool nhỏ, nhiều thread chờ là chủ ý: một demo của Oracle giảm pool mà response từ khoảng 100 ms còn khoảng 2 ms (https://github.com/brettwooldridge/HikariCP/wiki/About-Pool-Sizing).",
    },
    {
      t: "**Worker vượt số kết nối**: phần dư đứng chờ ở pool.",
      why: "Ví dụ 200 worker trên 50 kết nối thì 150 worker chờ, như ở `thr-thread-pool`. Chờ ở pool rẻ hơn mở thêm kết nối.",
    },
    {
      t: "**Deadlock trong pool**: mỗi thread giữ nhiều kết nối cùng lúc thì pool phải ít nhất `Tn × (Cm − 1) + 1`.",
      why: "`Tn` là số thread, `Cm` là số kết nối một thread giữ cùng lúc. Cách tốt hơn: mỗi đơn vị việc chỉ một kết nối.",
    },
    {
      t: "**Connection leak**: mượn không trả. Triệu chứng: kết nối đang dùng bằng tối đa, số lần chờ tăng, còn DB phần lớn idle.",
      why: "Go có `DBStats.InUse`, `WaitCount`, `WaitDuration`; HikariCP có `leakDetectionThreshold` (mặc định 0 là tắt) để log khi kết nối ra khỏi pool quá lâu.",
    },
    {
      t: "**Trả kết nối trong `finally`**: `with`, try-with-resources, `defer rows.Close()`. Không giữ kết nối hay transaction khi gọi HTTP ra ngoài.",
      why: "Exception trước dòng `close()` là nguồn leak phổ biến nhất. Transaction treo còn giữ lock, xem `db-locking`.",
    },
    {
      t: "**PgBouncer** khi nhiều instance: **transaction pooling** chỉ gán kết nối DB trong một transaction.",
      why: "Đổi lại mất `SET`, `LISTEN`, `PREPARE`, advisory lock mức session (https://www.pgbouncer.org/features.html).",
    },
  ],
  sections: [
    {
      title: "Ví dụ: pool tối giản bằng queue, thấy leak làm pool cạn",
      code: {
        lang: "python",
        lines: [
          "import contextlib, queue, sqlite3",
          "",
          ["pool = queue.Queue(maxsize=2)", "Pool 2 kết nối, mở sẵn một lần."],
          "for _ in range(2):",
          "    pool.put(sqlite3.connect(\":memory:\", check_same_thread=False))",
          "",
          "@contextlib.contextmanager",
          "def borrow(timeout=0.5):",
          ["    conn = pool.get(timeout=timeout)", "Hết kết nối thì chờ tối đa 0,5 giây rồi ném `queue.Empty`."],
          "    try:",
          "        yield conn",
          "    finally:",
          ["        pool.put(conn)", "Trả lại kể cả khi query lỗi."],
          "",
          "with borrow() as conn:",
          "    print(conn.execute(\"select 1\").fetchone())",
          "",
          ["leak1, leak2 = pool.get(), pool.get()", "Mượn không trả: leak."],
          "try:",
          "    with borrow() as conn:",
          "        pass",
          "except queue.Empty:",
          "    print(\"pool cạn sau 0,5 s: connection leak\")",
        ],
      },
    },
  ],
  tips: [
    "Hỏi cỡ pool thì tính ngược từ `max_connections`: chia cho số instance, trừ dự trữ, rồi kiểm bằng công thức `core × 2 + số đĩa`.",
    {
      t: "Hỏi DB rảnh mà app báo hết kết nối: nói leak hoặc transaction giữ kết nối, rồi cách đo bằng metric pool.",
      why: "Transaction giữ kết nối thường do gọi dịch vụ ngoài ngay trong transaction. Metric cần xem: kết nối đang dùng, số lần chờ, thời gian chờ.",
    },
  ],
  cards: [
    ["Vì sao pool nhỏ thường nhanh hơn pool lớn?", "Kết nối vượt số core chỉ giành CPU và đĩa của nhau trên DB; thread chờ ở pool rẻ hơn."],
    ["Dấu hiệu connection leak?", "Kết nối đang dùng bằng tối đa, số lần chờ tăng, nhưng DB phần lớn idle."],
    ["PgBouncer transaction pooling mất gì?", "Tính năng gắn với session: `SET`, `LISTEN`, `PREPARE`, advisory lock mức session."],
  ],
});
