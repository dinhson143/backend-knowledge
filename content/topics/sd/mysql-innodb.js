BK.topic({
  id: "mysql-innodb",
  track: "sd",
  section: "sd-deep",
  title: "MySQL InnoDB Deep Dive",
  goal: "Giải thích đường ghi của InnoDB và chọn kiểu replication cho MySQL",
  needs: ["indexing", "storage-engines", "db-mvcc"],
  tldr: {
    t: "**InnoDB** xếp dòng theo khoá chính (**clustered index**), giữ bản cũ trong undo log và chỉ báo commit xong khi cả redo log lẫn **binlog** đã xuống đĩa.",
    why: "Secondary index chỉ lưu khoá chính, nên đọc qua nó phải tra thêm clustered index (https://dev.mysql.com/doc/refman/8.4/en/innodb-index-types.html). Redo log dùng để chữa crash, còn binlog dùng cho replication và point-in-time recovery. Hai log được giữ khớp nhau bằng two-phase commit nội bộ (https://dev.mysql.com/doc/refman/8.4/en/binary-log.html).",
  },
  story: {
    problem: "Mang thói quen PostgreSQL sang MySQL thì gặp ba chuyện: khoá chính ngẫu nhiên làm ghi chậm, gap lock gây deadlock, failover mất commit.",
    idea: "Biết dòng nằm ở đâu, bản cũ nằm ở đâu và commit chờ những log nào thì đoán được mỗi tham số đổi gì.",
    tradeoff: "Bền nhất là fsync cả redo lẫn binlog mỗi commit; nới hai tham số này thì nhanh hơn nhưng crash có thể mất transaction.",
  },
  diagrams: [
    {
      src: "content/svg/mysql-innodb.svg",
      caption: "Một UPDATE sửa trang trong buffer pool và ghi undo, redo; commit chỉ xong sau khi redo rồi binlog được fsync, còn trang dữ liệu được flush nền sau đó.",
      source: "https://dev.mysql.com/doc/refman/8.4/en/binary-log.html",
    },
  ],
  sections: [
    {
      title: "Đường đi của một UPDATE",
      intro: "Bảy bước dưới đây khớp số trên sơ đồ. Bốn bước đầu diễn ra trong bộ nhớ; ba bước cuối là commit và quyết định độ bền.",
      flow: true,
      points: [
        {
          t: "**Tìm trang theo khoá chính** — InnoDB đi xuống B-tree của clustered index; trang chưa có trong **buffer pool** thì đọc từ đĩa vào.",
          why: "Buffer pool là vùng RAM cache trang của bảng và index; máy chỉ chạy database thường dành tới 80% RAM cho nó (https://dev.mysql.com/doc/refman/8.4/en/innodb-buffer-pool.html). Nó dùng LRU có điểm chèn ở giữa danh sách để một lần quét bảng không đẩy hết trang nóng; cơ chế này có ở bài Cache Eviction: LRU, LFU, TinyLFU. Mỗi trang mặc định 16KB (https://dev.mysql.com/doc/refman/8.4/en/innodb-physical-structure.html).",
        },
        {
          t: "**Khoá bản ghi index** — UPDATE giữ record lock trên dòng tới hết transaction; quét theo khoảng ở Repeatable Read thì khoá cả khoảng trống.",
          why: "Next-key lock là record lock cộng gap lock trên khoảng trống ngay trước bản ghi, nhờ vậy chặn được phantom (https://dev.mysql.com/doc/refman/8.4/en/innodb-locking.html). Ví dụ deadlock do gap lock có ở bài Database Locking.",
        },
        {
          t: "**Ghi undo** — bản cũ của dòng đi vào undo log; con trỏ `DB_ROLL_PTR` trong dòng trỏ tới bản ghi undo đó.",
          why: "Undo phục vụ hai việc: rollback, và dựng lại bản cũ cho transaction khác đang đọc snapshot (https://dev.mysql.com/doc/refman/8.4/en/innodb-undo-logs.html). Mỗi dòng còn mang `DB_TRX_ID` 6 byte, là ID của transaction sửa nó gần nhất (https://dev.mysql.com/doc/refman/8.4/en/innodb-multi-versioning.html).",
        },
        {
          t: "**Sửa trang, ghi redo** — dòng được sửa trong buffer pool và thay đổi được ghi vào redo log buffer; data file chưa đổi.",
          why: "Trang đã sửa (dirty page) được flush xuống đĩa sau, từng lô nhỏ, gọi là fuzzy checkpointing (https://dev.mysql.com/doc/refman/8.4/en/innodb-checkpoints.html). Trước khi vào data file, trang đi qua doublewrite buffer, nên crash giữa lúc ghi một trang vẫn còn bản tốt để khôi phục (https://dev.mysql.com/doc/refman/8.4/en/innodb-doublewrite-buffer.html).",
        },
        {
          t: "**Prepare và fsync redo** — khi COMMIT, InnoDB chuyển transaction sang prepare; `innodb_flush_log_at_trx_commit=1` (mặc định) flush redo xuống đĩa ngay.",
          why: "Giá trị 0 ghi và flush redo mỗi giây; giá trị 2 ghi mỗi commit nhưng flush mỗi giây, nên cả hai có thể mất transaction chưa flush khi crash (https://dev.mysql.com/doc/refman/8.4/en/innodb-parameters.html). Mỗi bản ghi redo mang một LSN (log sequence number) tăng dần; khi khởi động lại, InnoDB phát lại redo từ checkpoint cuối (https://dev.mysql.com/doc/refman/8.4/en/innodb-redo-log.html).",
        },
        {
          t: "**Ghi binlog** — transaction được ghi vào binlog theo thứ tự commit; `sync_binlog=1` (mặc định) fsync binlog ở mỗi lần ghi.",
          why: "Binlog được ghi trước khi nhả lock và trước khi commit, nên thứ tự trong binlog chính là thứ tự commit (https://dev.mysql.com/doc/refman/8.4/en/binary-log.html). Với semi-sync, source chờ replica ack ngay sau bước này, trước khi commit vào engine, vì `rpl_semi_sync_source_wait_point` mặc định là `AFTER_SYNC` (https://dev.mysql.com/doc/refman/8.4/en/replication-options-source.html).",
        },
        {
          t: "**Commit trong InnoDB** — engine đánh dấu commit, nhả lock và trả OK cho client; bản cũ trong undo chờ purge dọn.",
          why: "Crash giữa bước 6 và bước này thì lúc khởi động MySQL đọc file binlog cuối và commit các transaction đã prepare có mặt trong đó. Transaction chưa vào binlog bị rollback, còn phần binlog ghi dở bị cắt bỏ (https://dev.mysql.com/doc/refman/8.4/en/binary-log.html). Nhờ two-phase commit nội bộ này, dữ liệu trên source khớp với những gì replica và PITR nhận từ binlog.",
        },
      ],
    },
    {
      title: "Clustered index và khoá chính",
      points: [
        {
          t: "**Dòng nằm trong clustered index** — có PRIMARY KEY thì dùng nó; không có thì dùng UNIQUE NOT NULL đầu tiên, cuối cùng là `GEN_CLUST_INDEX` ẩn.",
          why: "`GEN_CLUST_INDEX` dựa trên row ID 6 byte tăng dần, nên dòng nằm theo thứ tự chèn và ứng dụng không tra cứu theo nó được. Docs khuyên mọi bảng có khoá chính; không có cột phù hợp thì thêm cột auto-increment (https://dev.mysql.com/doc/refman/8.4/en/innodb-index-types.html).",
        },
        {
          t: "**Secondary index lưu khoá chính** — đọc qua nó là hai lần tra B-tree: tìm khoá chính, rồi tìm dòng trong clustered index.",
          why: "Khoá chính dài làm mọi secondary index phình theo, nên docs khuyên khoá chính ngắn (https://dev.mysql.com/doc/refman/8.4/en/innodb-index-types.html). Covering index tránh lần tra thứ hai khi index đã chứa đủ cột cần đọc; xem bài Database Indexing.",
        },
        {
          t: "**Khoá ngẫu nhiên làm trang thưa** — chèn theo thứ tự thì trang đầy khoảng 15/16; chèn ngẫu nhiên như UUIDv4 thì chỉ đầy 1/2 tới 15/16.",
          why: "Trang thưa hơn thì cùng lượng dữ liệu chiếm nhiều trang hơn, buffer pool chứa được ít dòng hơn (https://dev.mysql.com/doc/refman/8.4/en/innodb-physical-structure.html). `UUID_TO_BIN(uuid, 1)` đưa phần thời gian lên trước, nhưng chỉ có ích với UUID version 1 như hàm `UUID()` sinh ra (https://dev.mysql.com/doc/refman/8.4/en/miscellaneous-functions.html). UUIDv7 và Snowflake có ở bài Distributed ID Generation.",
        },
        {
          t: "**Transaction dài giữ undo** — purge chỉ xoá bản cũ khi không snapshot nào còn cần; `History list length` tăng mãi là dấu hiệu.",
          why: "DELETE cũng chỉ đánh dấu dòng; dòng và bản ghi index của nó bị xoá thật khi purge bỏ bản ghi undo tương ứng (https://dev.mysql.com/doc/refman/8.4/en/innodb-purge-configuration.html). Docs khuyên commit đều đặn, kể cả transaction chỉ đọc, nếu không undo tablespace có thể đầy (https://dev.mysql.com/doc/refman/8.4/en/innodb-multi-versioning.html). So sánh với VACUUM của PostgreSQL có ở bài MVCC & Snapshot.",
        },
      ],
    },
    {
      title: "Repeatable Read hay Read Committed",
      intro: "InnoDB mặc định chạy Repeatable Read. Khác biệt lớn nhất giữa hai mức là có khoá khoảng trống khi tìm kiếm hay không.",
      table: {
        head: ["Mức", "Gap lock khi tìm kiếm", "Chọn khi"],
        rows: [
          {
            cells: ["Repeatable Read (mặc định)", "Có: next-key lock chặn dòng mới chen vào khoảng đã quét.", "Logic cần quét lại cùng một khoảng mà không thấy dòng mới chen vào."],
            why: "InnoDB dùng next-key lock cho tìm kiếm và quét index ở mức này để chặn phantom (https://dev.mysql.com/doc/refman/8.4/en/innodb-locking.html).",
          },
          {
            cells: ["Read Committed", "Không, trừ lúc kiểm tra khoá ngoại và kiểm tra trùng giá trị unique (duplicate-key).", "Nhiều insert đồng thời hay bị deadlock vì gap lock."],
            why: "Read Committed tắt gap lock cho tìm kiếm và quét index (https://dev.mysql.com/doc/refman/8.4/en/innodb-locking.html). Group Replication ở chế độ multi-primary cũng nên chạy mức này, vì bước certification (kiểm tra xung đột giữa các thành viên) không thấy gap lock (https://dev.mysql.com/doc/refman/8.4/en/group-replication-limitations.html).",
          },
        ],
      },
    },
    {
      title: "Chọn kiểu replication",
      table: {
        head: ["Kiểu", "Commit chờ gì", "Rủi ro"],
        rows: [
          {
            cells: ["Async (mặc định)", "Không chờ replica nào.", "Primary chết có thể mất transaction replica chưa nhận."],
            why: "Replication bất đồng bộ là mặc định; replica không cần kết nối liên tục để nhận thay đổi (https://dev.mysql.com/doc/refman/8.4/en/replication.html).",
          },
          {
            cells: ["Semi-sync", "Ít nhất một replica đã ghi event vào relay log.", "Hết timeout không ai ack thì tự lùi về async."],
            why: "Replica ack khi event đã vào relay log và flush xuống đĩa, chưa cần apply (https://dev.mysql.com/doc/refman/8.4/en/replication-semisync.html). `rpl_semi_sync_source_timeout` mặc định 10 giây; `rpl_semi_sync_source_wait_for_replica_count` mặc định 1 (https://dev.mysql.com/doc/refman/8.4/en/replication-options-source.html).",
          },
          {
            cells: ["Group Replication", "Đa số thành viên thống nhất qua Paxos.", "Mất đa số thì nhóm không commit được transaction mới."],
            why: "Nhóm n = 2f + 1 máy chịu được f máy hỏng, tối đa 9 thành viên (https://dev.mysql.com/doc/refman/8.4/en/group-replication-fault-tolerance.html, https://dev.mysql.com/doc/refman/8.4/en/group-replication-limitations.html). Single-primary tự bầu primary mới, nhưng chuyển client cần MySQL Router hoặc tầng trung gian. InnoDB Cluster gói Group Replication cùng MySQL Shell và MySQL Router (https://dev.mysql.com/doc/refman/8.4/en/group-replication.html).",
          },
        ],
      },
      points: [
        {
          t: "**GTID** (`source_id:transaction_id`) định danh mỗi transaction trên mọi server, nên đổi source không cần tên file và vị trí binlog.",
          why: "Với `SOURCE_AUTO_POSITION=1`, replica gửi tập GTID đã nhận hoặc đã commit, và source chỉ gửi những transaction còn thiếu (https://dev.mysql.com/doc/refman/8.4/en/replication-gtids-auto-positioning.html). Server bỏ qua transaction có GTID đã commit, nên không áp một transaction hai lần (https://dev.mysql.com/doc/refman/8.4/en/replication-gtids-concepts.html).",
        },
        {
          t: "**Dùng binlog dạng ROW** — ROW là mặc định, và MySQL 8.4 đánh dấu `binlog_format` là deprecated.",
          why: "Docs ghi rằng STATEMENT và MIXED cũng có thể bị bỏ ở bản sau, nên setup replication mới chỉ nên dùng ROW (https://dev.mysql.com/doc/refman/8.4/en/replication-options-binary-log.html). Vì sao ghi theo câu lệnh làm lệch replica có ở bài Replication & Failover.",
        },
      ],
    },
    {
      title: "Khác PostgreSQL ở đâu",
      intro: "Bảng dưới chỉ so phần lưu trữ và log. Bản cũ nằm đâu, ai dọn và transaction dài gây gì có ở bài MVCC & Snapshot.",
      table: {
        head: ["", "MySQL InnoDB", "PostgreSQL"],
        rows: [
          {
            cells: ["Dòng nằm ở", "Trong clustered index, xếp theo khoá chính.", "Trong heap; mọi index đều là secondary index."],
            why: "PostgreSQL lưu mỗi index tách khỏi vùng dữ liệu chính của bảng, gọi là heap (https://www.postgresql.org/docs/current/indexes-index-only-scans.html).",
          },
          ["Secondary index chứa", "Giá trị khoá chính của dòng.", "Con trỏ tới vị trí dòng trong heap."],
          {
            cells: ["Isolation mặc định", "Repeatable Read.", "Read Committed."],
            why: "Nguồn: https://dev.mysql.com/doc/refman/8.4/en/innodb-locking.html và https://www.postgresql.org/docs/current/transaction-iso.html. Cùng một câu lệnh có thể khoá khác nhau trên hai hệ chỉ vì mức mặc định khác.",
          },
          {
            cells: ["Log cho replication", "Binlog, tách khỏi redo log.", "WAL, cũng chính là log chữa crash."],
            why: "Vì MySQL có hai log, mỗi commit phải giữ chúng khớp nhau bằng two-phase commit nội bộ (https://dev.mysql.com/doc/refman/8.4/en/binary-log.html). PostgreSQL streaming replication gửi thẳng WAL cho standby (https://www.postgresql.org/docs/current/warm-standby.html).",
          },
        ],
      },
    },
    {
      title: "Tìm query chậm và purge tụt lại",
      points: [
        {
          t: "**Slow query log** mặc định tắt; bật lên thì ghi câu chạy lâu hơn `long_query_time` (mặc định 10 giây).",
          why: "Câu còn phải quét ít nhất `min_examined_row_limit` dòng mới bị ghi; `mysqldumpslow` gom file log thành bản tóm tắt (https://dev.mysql.com/doc/refman/8.4/en/slow-query-log.html).",
        },
        {
          t: "**`EXPLAIN ANALYZE`** chạy câu thật và in thời gian, số dòng, số vòng của từng iterator theo dạng cây.",
          why: "`FORMAT=TREE` là dạng duy nhất cho thấy hash join; dạng mặc định của `EXPLAIN` theo biến `explain_format`, giá trị mặc định là `TRADITIONAL` (https://dev.mysql.com/doc/refman/8.4/en/explain.html). Cách đọc plan chung có ở bài EXPLAIN & Query Tuning.",
        },
      ],
      code: {
        lang: "sql",
        lines: [
          ["SHOW ENGINE INNODB STATUS\\G", "Mục TRANSACTIONS: History list length tăng mãi là purge không theo kịp."],
          "",
          ["SET GLOBAL slow_query_log = ON;", "Mặc định tắt."],
          ["SET GLOBAL long_query_time = 1;", "Tính bằng giây, nhận phần lẻ tới micro giây."],
          "",
          ["EXPLAIN FORMAT=TREE", "Plan dự kiến dạng cây, chưa chạy câu."],
          "SELECT * FROM orders WHERE user_id = 7;",
          "",
          ["EXPLAIN ANALYZE", "Chạy thật: có actual time, rows, loops."],
          "SELECT * FROM orders WHERE user_id = 7;",
        ],
      },
    },
  ],
  tips: [
    "Khi được hỏi commit có bền không, kể đủ hai tham số: `innodb_flush_log_at_trx_commit=1` cho redo và `sync_binlog=1` cho binlog.",
    {
      t: "Bảng InnoDB nên có khoá chính ngắn, tăng dần; khoá ngẫu nhiên làm trang thưa và secondary index phình.",
      why: "Mỗi secondary index lặp lại khoá chính, và chèn ngẫu nhiên chỉ lấp trang 1/2 tới 15/16 (https://dev.mysql.com/doc/refman/8.4/en/innodb-physical-structure.html).",
    },
  ],
  cards: [
    [
      "Vì sao đọc qua secondary index của InnoDB tốn hai lần tra?",
      "Secondary index chỉ lưu khoá chính, nên phải tra tiếp clustered index để lấy dòng, trừ khi index đã chứa đủ cột.",
    ],
    [
      "Vì sao MySQL cần two-phase commit nội bộ?",
      "Redo log và binlog là hai log riêng; prepare rồi ghi binlog rồi commit giúp crash lúc nào hai log cũng không lệch nhau.",
    ],
    [
      "Semi-sync chờ replica làm gì trước khi trả OK?",
      "Chờ ít nhất một replica ghi event vào relay log và flush, chưa cần apply; hết timeout thì lùi về async.",
    ],
  ],
});
