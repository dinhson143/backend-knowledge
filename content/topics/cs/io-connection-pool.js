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
        why: "HikariCP khuyên không đặt `minimumIdle` để pool chạy cố định (https://github.com/brettwooldridge/HikariCP). Go mặc định chỉ giữ 2 kết nối idle (https://pkg.go.dev/database/sql).",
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
      why: "Pool nhỏ, nhiều thread chờ là chủ ý: một demo của Oracle giảm pool từ 2048 xuống 96 kết nối mà response từ khoảng 100 ms còn khoảng 2 ms (https://github.com/brettwooldridge/HikariCP/wiki/About-Pool-Sizing).",
    },
    {
      t: "**Little's Law**: kết nối bận trung bình = request/giây × thời gian giữ kết nối, cộng dư cho đỉnh tải.",
      why: "Định luật L = λW gần như không cần giả định về thời gian đến, thời gian phục vụ hay thứ tự phục vụ (https://doi.org/10.1287/opre.1110.0940). Ví dụ 200 request/giây, mỗi request giữ kết nối 50 ms: trung bình 10 kết nối bận. Gọi API ngoài 200 ms ngay trong transaction đẩy thời gian giữ lên 250 ms, nhu cầu thành 50 kết nối. Số đó vượt khởi điểm `core × 2 + số đĩa` thì rút ngắn thời gian giữ, đừng nới pool.",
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
      why: "Exception trước dòng `close()` là nguồn leak phổ biến nhất. Transaction treo còn giữ lock, xem Database Locking.",
    },
    {
      t: "**PgBouncer** khi nhiều instance: **transaction pooling** chỉ gán kết nối DB trong một transaction.",
      why: "Đổi lại mất `SET`, `LISTEN`, `PREPARE` bằng SQL, advisory lock mức session. Prepared statement mức protocol vẫn chạy khi đặt `max_prepared_statements` khác 0 (https://www.pgbouncer.org/features.html).",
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
    {
      title: "DB proxy L7: tách đọc ghi, giấu failover",
      intro: "DB proxy đứng giữa app và DB. Proxy L7 hiểu giao thức DB nên định tuyến theo từng câu lệnh; ProxySQL cho MySQL là ví dụ.",
      points: [
        {
          t: "**Proxy L4 hay L7**: proxy L4 chỉ thấy IP và port; proxy L7 đọc từng câu SQL và định tuyến theo nội dung câu.",
          why: "L4 (tầng transport của mô hình OSI) chia kết nối theo thuật toán cố định, không biết replica nào đang tải nặng hay trễ replication. L7 phải phân tích giao thức DB nên thêm latency nhiều hơn, đổi lại làm được tách đọc ghi, health check, cache kết quả, chặn loại câu lệnh. Chỉ chọn L7 khi thật sự cần các tính năng đó.",
        },
        {
          t: "**Tách đọc ghi**: query rule gửi các câu SELECT đã chọn sang hostgroup replica, mọi câu khác về primary.",
          why: "Hostgroup là nhóm server cùng vai trò. ProxySQL khuyên không gửi mọi `SELECT` sang replica vì gây lỗi với transaction, state session và độ nhất quán. Hãy cho mọi câu về primary trước, rồi dùng `stats_mysql_query_digest` tìm SELECT tốn kém để viết rule riêng (https://proxysql.com/documentation/proxysql-read-write-split-howto/). `SELECT ... FOR UPDATE` luôn phải về primary.",
        },
        {
          t: "**Loại replica trễ**: đặt `max_replication_lag` thì replica trễ quá ngưỡng bị tạm gỡ khỏi việc đọc tới khi bắt kịp.",
          why: "Với replication bất đồng bộ, replica trễ trả dữ liệu cũ. ProxySQL đánh dấu server đó SHUNNED (tạm ngừng dùng); giá trị mặc định 0 là tắt kiểm tra (https://proxysql.com/documentation/main-runtime/mysql-tables). Chia tải không nhìn lag, như DNS round-robin, không làm được điều này.",
        },
        {
          t: "**Giấu failover**: proxy theo dõi cờ `read_only` để biết server nào là primary, app giữ nguyên một địa chỉ kết nối.",
          why: "Trong `mysql_replication_hostgroups`, server có `read_only=0` vào hostgroup ghi, `read_only=1` vào hostgroup đọc; failover đổi cờ thì lần kiểm tra kế tiếp chuyển server sang nhóm mới (https://proxysql.com/documentation/main-runtime/mysql-tables). Việc promote replica vẫn do công cụ failover làm, proxy chỉ nhận ra cờ đã đổi.",
        },
        {
          t: "**Proxy cũng có thể hỏng**: chạy nhiều instance proxy, nếu không nó thành điểm lỗi duy nhất.",
          why: "Proxy chỉ rút ngắn thời gian phục hồi (MTTR) khi chính nó chịu lỗi được. Rule ở proxy còn dễ che nợ kỹ thuật, như query chậm không được sửa trong code, và gắn app chặt hơn vào một loại DB.",
        },
      ],
    },
    {
      title: "RDS Proxy: connection pool do AWS quản lý",
      intro: "RDS Proxy đứng giữa app và RDS, giữ pool kết nối DB dùng chung cho mọi client.",
      points: [
        {
          t: "**Multiplexing**: nhiều kết nối client dùng chung ít kết nối DB; sau mỗi transaction proxy có thể đổi sang kết nối DB khác.",
          why: "Proxy nhận biết transaction kết thúc qua protocol, không dò chữ `COMMIT` (https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/rds-proxy.howitworks.html). Pool hết thì proxy xếp hàng hoặc throttle; vượt giới hạn cấu hình thì từ chối kết nối (https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/rds-proxy.html). Lambda mở nhiều kết nối ngắn nên là trường hợp AWS gợi ý dùng (https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/rds-proxy-planning.html).",
        },
        {
          t: "**Failover**: proxy giữ kết nối client và tự chuyển sang instance chính mới, app không chờ DNS.",
          why: "Với RDS Multi-AZ, proxy nhận kết nối ở cùng địa chỉ IP rồi nối sang standby được nâng lên; chỉ kết nối đang giữa transaction hoặc câu SQL bị huỷ (https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/rds-proxy.howitworks.html). Proxy bỏ qua DNS cache nên rút thời gian failover tới 66% với Multi-AZ DB instance (https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/rds-proxy-planning.html).",
        },
        {
          t: "**Pinning**: client đổi state session thì proxy ghim nó vào một kết nối DB tới khi client ngắt.",
          why: "Mọi engine: câu SQL dài hơn 16 KB. Riêng PostgreSQL: `SET` (trừ `SET LOCAL` trong transaction), `PREPARE`, bảng tạm, `LISTEN`, `pg_advisory_lock`. Kết nối bị ghim không phục vụ client khác, nên ghim nhiều là mất lợi ích pool. Đo bằng metric `DatabaseConnectionsCurrentlySessionPinned`; chuyển `SET` dùng chung vào initialization query của proxy (https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/rds-proxy-pinning.html).",
        },
        {
          t: "**Khác PgBouncer transaction pooling**: PgBouncer bỏ hẳn các tính năng mức session, còn RDS Proxy vẫn giữ đúng chúng bằng cách ghim kết nối.",
          why: "RDS Proxy phát hiện các lệnh mức session ở ý trên và tắt multiplexing cho phần còn lại của phiên: app chạy đúng nhưng chiếm riêng một kết nối DB (https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/rds-proxy.howitworks.html).",
        },
      ],
    },
  ],
  tips: [
    "Hỏi cỡ pool: ước nhu cầu bằng request/giây × thời gian giữ, rồi đối chiếu `max_connections` chia số instance và `core × 2 + số đĩa`.",
    {
      t: "Hỏi DB rảnh mà app báo hết kết nối: nói leak hoặc transaction giữ kết nối, rồi cách đo bằng metric pool.",
      why: "Transaction giữ kết nối thường do gọi dịch vụ ngoài ngay trong transaction. Metric cần xem: kết nối đang dùng, số lần chờ, thời gian chờ.",
    },
  ],
  cards: [
    ["Vì sao pool nhỏ thường nhanh hơn pool lớn?", "Kết nối vượt số core chỉ giành CPU và đĩa của nhau trên DB; thread chờ ở pool rẻ hơn."],
    ["Dấu hiệu connection leak?", "Kết nối đang dùng bằng tối đa, số lần chờ tăng, nhưng DB phần lớn idle."],
    ["PgBouncer transaction pooling mất gì?", "Tính năng gắn với session: `SET`, `LISTEN`, `PREPARE` bằng SQL, advisory lock mức session."],
  ],
});
