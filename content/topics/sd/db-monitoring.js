BK.topic({
  id: "db-monitoring",
  track: "sd",
  section: "sd-core",
  title: "Monitoring database: kết nối, lag, lock",
  goal: "Chọn metric bên trong database để biết dữ liệu an toàn, DB còn sống và client có đau không",
  needs: ["observability", "postgresql", "replication"],
  tldr: {
    t: "Monitor database bằng ba câu hỏi: **dữ liệu còn an toàn**, **DB còn sống**, **client có đang đau**. Page theo triệu chứng client thấy; connection, lock, lag dùng để tìm nguyên nhân.",
    why: "Một DB có thể vẫn trả lời health check trong khi replica trễ hàng giờ, hoặc 10% query bị kẹt lock. Ba câu hỏi chia tín hiệu theo hậu quả: mất dữ liệu, mất dịch vụ, hay chỉ chậm. Tín hiệu bên trong (USE: Utilization, Saturation, Errors, https://www.brendangregg.com/usemethod.html) chỉ ra tài nguyên nào gây chậm, nên nằm trên dashboard chẩn đoán hơn là trong rule page.",
  },
  story: {
    problem: "Dashboard chỉ có CPU và \"DB up\", nên replica trễ ba giờ và lock chồng chất đều không ai thấy tới khi user kêu.",
    idea: "Đo từ phía client trước, rồi đi vào trong theo thứ tự: connection, session chờ gì, lock, query, ghi đĩa và replication.",
    tradeoff: "Metric bên trong phụ thuộc engine, nhiều view tốn tài nguyên khi đọc dày, và log query đầy đủ có thể làm DB chậm thêm.",
  },
  diagrams: [
    {
      src: "content/svg/db-monitoring-layers.svg",
      caption: "Chẩn đoán database đi từ ngoài vào trong: latency ở app, hàng chờ connection, session chờ gì, ai giữ lock, query nào tốn, rồi checkpoint và replication.",
      source: "https://www.postgresql.org/docs/current/monitoring-stats.html",
    },
  ],
  sections: [
    {
      title: "Ba câu hỏi, ba nhóm tín hiệu",
      intro: "Mỗi câu hỏi ứng với một loại hậu quả. Ví dụ lấy từ PostgreSQL và MySQL; engine khác có view tương đương.",
      table: {
        head: ["Câu hỏi", "Tín hiệu cần có", "Ví dụ metric"],
        rows: [
          {
            cells: ["Dữ liệu còn an toàn?", "Đủ bản sao chạy, replication đang áp, backup gần nhất thành công.", "`pg_stat_replication`, `pg_replication_slots.wal_status`, MySQL `Replica_SQL_Running`."],
            why: "Mất một bản sao không làm user thấy lỗi ngay, nên không có tín hiệu riêng thì không ai biết tới khi bản còn lại cũng hỏng. Backup chỉ tính là an toàn khi restore thử được: xem Backup Strategy & Immutable Backup. `wal_status` cho biết slot còn giữ đủ WAL cho replica hay không (https://www.postgresql.org/docs/current/view-pg-replication-slots.html).",
          },
          {
            cells: ["DB còn sống?", "Check end-to-end đọc thử mỗi shard, cộng dung lượng đĩa và số connection.", "Probe đọc mỗi shard, `max_connections` so với số connection đang mở."],
            why: "Check đọc thật trên từng shard bắt được shard chết mà check \"port mở\" không thấy. Danh sách shard nên lấy tự động từ nơi định tuyến, để thêm shard mới không bị quên check. Đĩa đầy và hết connection là hai cách DB \"còn sống\" mà vẫn từ chối mọi request.",
          },
          {
            cells: ["Client có đang đau?", "Latency và lỗi của lời gọi DB đo ở app, cộng thời gian chờ connection.", "Histogram thời gian query ở app, thời gian chờ pool."],
            why: "Đây là tín hiệu gần trải nghiệm user nhất nên dùng để page. DB có thể đọc được mà không ghi được, hoặc lệnh ghi chờ đa số replica xác nhận bị treo vì replica trễ. Khi đó health check vẫn xanh, chỉ latency ở client lộ ra. Đếm số lời gọi DB trên mỗi endpoint cũng giúp bắt N+1 query.",
          },
        ],
      },
    },
    {
      title: "Chẩn đoán: đi từ ngoài vào trong",
      intro: "Khi latency DB ở app tăng, kiểm theo sáu bước. Bước sau thu hẹp phạm vi mà bước trước đã chỉ ra.",
      flow: true,
      points: [
        {
          t: "**Xác nhận ở client** — latency hoặc lỗi của lời gọi DB tăng, tách theo endpoint và theo DB.",
          why: "Bắt đầu từ client vì đó là thứ user thấy và nó cho biết DB nào, query nào bị ảnh hưởng. Trace có span cho từng query tách được thời gian chờ pool, thời gian qua proxy và thời gian DB chạy query.",
        },
        {
          t: "**Kiểm tầng connection** — so số connection với giới hạn, xem có hàng chờ và lỗi từ chối không.",
          why: "PostgreSQL fork một process cho mỗi connection, nên connection tốn RAM và không mở vô hạn được (https://www.postgresql.org/docs/current/tutorial-arch.html). `max_connections` mặc định thường là 100 và 3 suất giữ cho superuser (https://www.postgresql.org/docs/current/runtime-config-connection.html). Pool đầy 100% kèm hàng chờ dài là thiếu connection hoặc query chậm giữ connection lâu.",
        },
        {
          t: "**Xem session đang chờ gì** — đếm `pg_stat_activity` theo `state` và `wait_event_type`.",
          why: "`state` cho biết session đang chạy (`active`), rảnh (`idle`) hay mở transaction mà không làm gì (`idle in transaction`). `wait_event_type` cho biết nó chờ lock, I/O hay client (https://www.postgresql.org/docs/current/monitoring-stats.html). Nhiều session `active` cùng chờ `Lock` dẫn sang bước 4; chờ `IO` dẫn sang bước 6.",
        },
        {
          t: "**Tìm gốc giữ lock** — `pg_blocking_pids` trả về session đang chặn, thường là transaction treo.",
          why: "Hàm trả về mảng PID đang giữ hoặc xếp trước lock xung đột (https://www.postgresql.org/docs/current/functions-info.html). Lần theo chuỗi PID tới session không bị ai chặn: đó là gốc. Gọi hàm này dày cũng tốn, vì nó cần độc quyền ngắn vào lock manager.",
        },
        {
          t: "**Tìm query tốn nhất** — xếp `pg_stat_statements` theo `total_exec_time`, không chỉ `mean_exec_time`.",
          why: "View gộp các query cùng dạng, thay hằng số bằng `$1`, và đếm `calls`, thời gian, số dòng (https://www.postgresql.org/docs/current/pgstatstatements.html). Query 2 ms chạy một triệu lần tốn hơn query 5 giây chạy một lần. Cách đọc plan của query tìm được: xem EXPLAIN & Query Tuning.",
        },
        {
          t: "**Kiểm ghi đĩa và replication** — checkpoint dày, WAL dồn, replica trễ đều làm ghi chậm.",
          why: "Checkpoint phải ghi mọi trang bẩn ra đĩa và làm WAL tăng sau đó, nên checkpoint quá dày làm I/O tăng (https://www.postgresql.org/docs/current/wal-configuration.html). `pg_stat_checkpointer` đếm riêng checkpoint theo lịch (`num_timed`) và checkpoint được yêu cầu (`num_requested`) (https://www.postgresql.org/docs/current/monitoring-stats.html). Checkpoint chạy khi tới `checkpoint_timeout` hoặc khi WAL sắp vượt `max_wal_size`, nên suy ra: `num_requested` tăng nhanh hơn hẳn `num_timed` thường là dấu hiệu `max_wal_size` nhỏ. Docs cũng khuyên tăng `max_wal_size` khi log hay báo cảnh báo `checkpoint_warning`. Replica đồng bộ trễ làm commit trên primary phải chờ.",
        },
      ],
    },
    {
      title: "Tầng connection theo USE",
      table: {
        head: ["Khía cạnh", "PostgreSQL", "MySQL"],
        rows: [
          {
            cells: ["Utilization: đang dùng bao nhiêu", "Số dòng `pg_stat_activity` so với `max_connections`.", "`Threads_connected` và `Max_used_connections` so với `max_connections`."],
            why: "Giới hạn mặc định có thể thấp hơn nhu cầu thật, nên phải vẽ cả số đang dùng lẫn giới hạn. `Max_used_connections` là đỉnh từ lúc server khởi động (https://dev.mysql.com/doc/refman/8.4/en/server-status-variables.html).",
          },
          {
            cells: ["Saturation: có ai đang chờ", "Thời gian chờ ở pool phía app hoặc PgBouncer.", "Hàng chờ ở pool, `Threads_running` cao kéo dài."],
            why: "Chờ mà utilization chưa đầy nghĩa là nghẽn nằm chỗ khác, ví dụ lock hoặc đĩa. Chờ khi đã 100% là thiếu năng lực thật. USE định nghĩa saturation là phần việc thừa không phục vụ kịp, thường phải xếp hàng (https://www.brendangregg.com/usemethod.html).",
          },
          {
            cells: ["Errors: bị từ chối", "Log `too many clients already`, timeout khi lấy connection ở app.", "`Connection_errors_max_connections`, `Aborted_connects`."],
            why: "`Connection_errors_max_connections` đếm connection bị từ chối vì chạm `max_connections` (https://dev.mysql.com/doc/refman/8.4/en/server-status-variables.html). Lỗi xác thực và timeout mạng cũng hiện ở đây, nên tách theo loại lỗi.",
          },
        ],
      },
    },
    {
      title: "Replication hỏng theo ba cách",
      intro: "Ba trạng thái từ dễ thấy tới khó thấy. Cơ chế replication và read-your-writes: xem Replication & Failover.",
      table: {
        head: ["Trạng thái", "Thấy bằng", "Hậu quả"],
        rows: [
          {
            cells: ["Trễ (lag)", "`replay_lag` trong `pg_stat_replication`; `pg_last_xact_replay_timestamp()` trên replica.", "Replica trả dữ liệu cũ; failover sang nó thì mất phần chưa áp."],
            why: "`write_lag`, `flush_lag`, `replay_lag` đo từ lúc primary flush WAL tới lúc standby báo đã ghi, flush rồi áp (https://www.postgresql.org/docs/current/monitoring-stats.html). Trên replica, so giờ hiện tại với `pg_last_xact_replay_timestamp()`; hàm trả thời điểm primary tạo bản ghi commit cuối đã áp (https://www.postgresql.org/docs/current/functions-admin.html). Primary ít ghi thì hiệu số này tăng dù replica không trễ.",
          },
          {
            cells: ["Gãy", "Thread hoặc process replication dừng, slot `active = false`.", "Lag tăng không giới hạn; slot giữ WAL làm đầy đĩa primary."],
            why: "MySQL báo `Replica_IO_Running` và `Replica_SQL_Running`; lỗi áp nằm ở `Last_SQL_Error` (https://dev.mysql.com/doc/refman/8.4/en/show-replica-status.html). Ở PostgreSQL, slot không ai đọc vẫn giữ WAL; `wal_status` chuyển `unreserved` rồi `lost` nếu đặt `max_slot_wal_keep_size` (https://www.postgresql.org/docs/current/view-pg-replication-slots.html).",
          },
          {
            cells: ["Lệch dữ liệu (drift)", "Checksum từng khoảng dữ liệu trên primary và replica rồi so.", "Replica chạy bình thường nhưng chứa dữ liệu sai."],
            why: "Không metric lag nào thấy drift vì replication vẫn chạy. `pt-table-checksum` chia bảng thành chunk, checksum từng chunk trên source, để câu lệnh replicate sang replica rồi so kết quả (https://docs.percona.com/percona-toolkit/pt-table-checksum.html). Nó giới hạn mỗi chunk khoảng nửa giây và dừng khi replica trễ quá.",
          },
        ],
      },
    },
    {
      title: "Lock và transaction treo",
      points: [
        {
          t: "**Đo thời gian chờ lock** — đây là metric saturation của DB, tăng dần trước khi query timeout.",
          why: "MySQL có `Innodb_row_lock_waits`, `Innodb_row_lock_time` và `Innodb_row_lock_current_waits` (https://dev.mysql.com/doc/refman/8.4/en/server-status-variables.html). PostgreSQL đếm session có `wait_event_type = 'Lock'`. Hàng chờ lock dài thường do transaction giữ lock quá lâu, không phải do thiếu CPU.",
        },
        {
          t: "**Bật log chờ lock** — `log_lock_waits` ghi log khi session chờ quá `deadlock_timeout`, mặc định 1 giây.",
          why: "Từ PostgreSQL 19, `log_lock_waits` mặc định là `on` (https://www.postgresql.org/docs/current/runtime-config-logging.html); bản 18 trở về trước mặc định là `off` (https://www.postgresql.org/docs/18/runtime-config-logging.html), nên kiểm cấu hình đang chạy. Hạ `deadlock_timeout` làm lock chờ hiện sớm hơn trong log, nhưng cũng làm DB kiểm deadlock thường hơn (https://www.postgresql.org/docs/current/runtime-config-locks.html).",
        },
        {
          t: "**Theo dõi deadlock và rollback** — tăng đột ngột nghĩa là app giữ lock sai thứ tự hoặc quá lâu.",
          why: "`pg_stat_database` có `deadlocks`, `xact_commit`, `xact_rollback` (https://www.postgresql.org/docs/current/monitoring-stats.html). Rollback một phần là bình thường; theo dõi tỉ lệ rollback trên commit theo thời gian, không theo con số tuyệt đối.",
        },
        {
          t: "**Chặn `idle in transaction`** — đặt `idle_in_transaction_session_timeout` để DB tự cắt session treo.",
          why: "Mặc định là 0, tức tắt. Session mở transaction rồi ngồi yên vẫn giữ lock, và chặn VACUUM dọn tuple chết làm bảng phình (https://www.postgresql.org/docs/current/runtime-config-client.html). Cơ chế bảng phình: xem PostgreSQL Deep Dive.",
        },
        {
          t: "**Giới hạn query theo role** — `ALTER ROLE app_user SET statement_timeout = '30s'` để một query chạy mãi không giữ lock vô thời hạn.",
          why: "`statement_timeout` huỷ mọi câu lệnh chạy lâu hơn thời gian đã đặt. Mặc định là 0, tức tắt; docs khuyên không đặt trong `postgresql.conf` vì giá trị ở đó áp cho mọi session (https://www.postgresql.org/docs/current/runtime-config-client.html). Đặt theo role thì role của app, vốn chỉ chạy request ngắn, nhận giới hạn chặt, còn role chạy báo cáo hay migration được nới rộng hơn. Giá trị gắn với role chỉ áp cho session đăng nhập sau khi đặt, nên các connection đang mở sẵn trong pool phải được mở lại mới nhận giá trị mới (https://www.postgresql.org/docs/current/sql-alterrole.html).",
        },
        {
          t: "**Huỷ query đang làm nghẽn** — `pg_cancel_backend(pid)` huỷ câu lệnh đang chạy, còn `pg_terminate_backend(pid)` cắt cả session.",
          why: "Nên thử huỷ câu lệnh trước, vì cách này giữ nguyên session và connection của app; `pid` lấy từ `pg_stat_activity` hoặc `pg_blocking_pids`. Chỉ cắt session khi nó đang `idle in transaction` mà vẫn giữ lock, vì lúc đó không có câu lệnh nào đang chạy để huỷ. Mặc định một role chỉ dùng được hai hàm này với session của chính nó (hoặc của role mà nó có quyền), còn superuser dùng được với mọi session. Muốn người trực sự cố dùng được thì cấp cho họ role `pg_signal_backend` (https://www.postgresql.org/docs/current/functions-admin.html). Bên MySQL, `KILL QUERY` huỷ câu lệnh nhưng giữ connection, còn `KILL CONNECTION` đóng hẳn connection; muốn huỷ thread của user khác thì cần quyền `CONNECTION_ADMIN` (https://dev.mysql.com/doc/refman/8.4/en/kill.html).",
        },
      ],
    },
    {
      title: "Bẫy khi đọc metric database",
      points: [
        {
          t: "**Health check nặng đánh sập DB** — check cho load balancer chỉ nên kiểm process sống.",
          why: "Health check của LB chạy từ mọi proxy, vài giây một lần. Nếu mỗi lần chạy một query, gấp đôi số proxy là gấp đôi tải lên DB. Check đọc thật mọi shard nên chạy ở một chỗ riêng, tần suất thấp. Thiết kế health check cho LB: xem LB Health Check & Outlier Detection.",
        },
        {
          t: "**Counter là luỹ kế** — `xact_commit`, `deadlocks`, `blks_hit` cộng dồn từ lần reset, phải lấy tốc độ.",
          why: "Phần lớn cột của view thống kê trả giá trị cộng dồn từ lần reset cuối (https://www.postgresql.org/docs/current/monitoring-stats.html). Vẽ thẳng giá trị thì chỉ thấy đường đi lên. Trong một transaction, giá trị được cache tới cuối transaction, nên exporter nên đọc ngoài transaction dài.",
        },
        {
          t: "**`Seconds_Behind_Source = 0` chưa chắc bắt kịp** — số này chỉ so applier với receiver, không so với source.",
          why: "Mạng chậm thì receiver trễ so với source mà applier vẫn bắt kịp receiver, nên giá trị vẫn là 0 (https://dev.mysql.com/doc/refman/8.4/en/show-replica-status.html). Đồng hồ lệch sau khi khởi động cũng làm số sai. Có GTID thì so `Retrieved_Gtid_Set` với `Executed_Gtid_Set`. Cách khác là ghi một dòng heartbeat có timestamp lên primary rồi đọc ở replica và so với giờ hiện tại, như `pt-heartbeat` làm. Cách này cần đồng hồ hai máy được đồng bộ bằng NTP (https://docs.percona.com/percona-toolkit/pt-heartbeat.html).",
        },
        {
          t: "**Hit ratio chỉ tính buffer cache** — ở PostgreSQL, trang lấy từ page cache của OS vẫn bị tính là đọc.",
          why: "`blks_hit` chỉ đếm lần trúng buffer cache của PostgreSQL, không tính page cache của hệ điều hành (https://www.postgresql.org/docs/current/monitoring-stats.html). Docs cũng nói thống kê I/O của PostgreSQL không phân biệt dữ liệu phải lấy từ đĩa với dữ liệu đã nằm sẵn trong page cache của kernel. Vì vậy một phần `blks_read` thực ra lấy từ RAM của OS. Hit ratio thấp chưa chắc là đọc đĩa thật; xem kèm I/O của host trước khi tăng `shared_buffers`.",
        },
        {
          t: "**Log mọi query làm chậm DB** — chỉ log query vượt ngưỡng, hoặc dùng thống kê gộp.",
          why: "`log_min_duration_statement = 250ms` chỉ log câu chạy từ 250 ms; mặc định -1 là tắt (https://www.postgresql.org/docs/current/runtime-config-logging.html). `pg_stat_statements` gộp số liệu trong shared memory nên rẻ hơn log, nhưng cần nạp qua `shared_preload_libraries` lúc khởi động.",
        },
      ],
    },
  ],
  tips: [
    "Bị hỏi monitor DB: nói ba câu hỏi an toàn, sống, đau; page theo latency client; dùng connection, lock, lag để chẩn đoán.",
    "Nhắc replication drift: lag bằng 0 không chứng minh replica đúng dữ liệu, cần checksum định kỳ.",
  ],
  cards: [
    [
      "Latency DB ở app tăng gấp ba, CPU DB chỉ 30%. Kiểm gì trước?",
      "Xem session chờ gì: nhiều session chờ `Lock` thì tìm gốc bằng `pg_blocking_pids`, thường là transaction treo; pool đầy thì kiểm query giữ connection lâu.",
    ],
    [
      "Vì sao health check của load balancer không nên query database?",
      "Check chạy từ mọi proxy, vài giây một lần; thêm proxy là nhân tải lên DB, có thể tự đánh sập DB.",
    ],
    [
      "Replica báo lag 0 nhưng dữ liệu khác primary. Gọi là gì, phát hiện sao?",
      "Replication drift. Checksum từng chunk dữ liệu trên primary và replica rồi so, ví dụ bằng `pt-table-checksum`.",
    ],
  ],
});
