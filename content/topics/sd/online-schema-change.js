BK.topic({
  id: "online-schema-change",
  track: "sd",
  section: "sd-core",
  title: "Online schema change cho bảng lớn",
  goal: "Đổi schema bảng lớn không khoá ghi bằng lock_timeout, backfill theo lô và gh-ost",
  needs: ["deployment-safety", "db-locking", "postgresql"],
  tldr: {
    t: "Bảng lớn: hỏi thao tác **viết lại bảng** hay chỉ đổi metadata. Đổi metadata: chạy với **`lock_timeout`** ngắn, thử lại. Viết lại: cột mới và backfill theo lô, hoặc **gh-ost** trên MySQL.",
    why: "Thời gian giữ khoá tăng theo số dòng mà thao tác phải chạm, nên thao tác viết lại bảng giữ khoá suốt thời gian chạm từng dòng. Thao tác chỉ đổi metadata thì khoá rất ngắn, nhưng nếu phải xếp hàng chờ khoá thì vẫn chặn cả bảng. Vì vậy cần cả hai: chọn đúng thao tác và giới hạn thời gian chờ.",
  },
  story: {
    problem: "Một `ALTER TABLE` đổi kiểu cột trên bảng 500 triệu dòng giữ khoá suốt lúc viết lại bảng, mọi request ghi vào bảng đó timeout.",
    idea: "Phân loại thao tác, giữ khoá thật ngắn kèm timeout; việc nặng thì chép sang bảng mới theo lô rồi đổi tên.",
    tradeoff: "Migration chạy hàng giờ, tốn thêm đĩa, cần công cụ và người theo dõi thay vì một câu SQL.",
  },
  diagrams: [
    {
      src: "content/svg/online-schema-change-gh-ost.svg",
      caption: "gh-ost đổi schema bảng MySQL: ALTER trên bảng ghost rỗng, chép dòng cũ theo lô, áp thay đổi mới từ binlog, throttle khi replica trễ, rồi đổi tên nguyên tử.",
      source: "https://github.com/github/gh-ost",
    },
  ],
  table: {
    head: ["Thao tác", "PostgreSQL", "MySQL InnoDB"],
    rows: [
      {
        cells: [
          "Thêm cột cho phép NULL hoặc có default không volatile.",
          "Chỉ ghi vào metadata, không viết lại bảng, khoá rất ngắn.",
          "`ALGORITHM=INSTANT`, mặc định từ MySQL 8.0.12.",
        ],
        why: "Default volatile là biểu thức cho giá trị khác nhau mỗi lần gọi. PostgreSQL tính default không volatile một lần rồi lưu vào metadata; default volatile như `clock_timestamp()` thì vẫn viết lại cả bảng và index (https://www.postgresql.org/docs/current/sql-altertable.html). MySQL ghi mỗi lần thêm hoặc xoá cột kiểu INSTANT thành một row version, tối đa 64 (255 từ MySQL 9.1.0); quá mức thì báo lỗi 4092 và phải dựng lại bảng (https://dev.mysql.com/doc/refman/8.4/en/innodb-online-ddl-operations.html).",
      },
      {
        cells: [
          "Đổi kiểu cột, ví dụ `int` sang `bigint`.",
          "Viết lại bảng và index, giữ `ACCESS EXCLUSIVE` suốt thời gian đó.",
          "Chỉ có `ALGORITHM=COPY`: dựng lại bảng, không cho ghi đồng thời.",
        ],
        why: "`ACCESS EXCLUSIVE` chặn cả `SELECT` thường (https://www.postgresql.org/docs/current/explicit-locking.html). Viết lại cần tới gấp đôi dung lượng đĩa trong lúc chạy; ngoại lệ là khi kiểu cũ tương thích nhị phân với kiểu mới và giá trị không đổi (https://www.postgresql.org/docs/current/sql-altertable.html). Vì thế trên PostgreSQL ta thêm cột mới rồi backfill, trên MySQL ta dùng gh-ost hoặc pt-online-schema-change.",
      },
      {
        cells: [
          "Thêm index trên bảng đang có traffic.",
          "`CREATE INDEX CONCURRENTLY`: không chặn ghi nhưng chậm hơn.",
          "Secondary index tạo tại chỗ, vẫn cho ghi đồng thời.",
        ],
        why: "Bản concurrent quét bảng hai lần, chờ các transaction cũ kết thúc và không chạy được trong transaction block. Lỗi giữa chừng để lại index INVALID vẫn tốn chi phí khi ghi, phải xoá rồi tạo lại (https://www.postgresql.org/docs/current/sql-createindex.html). MySQL: https://dev.mysql.com/doc/refman/8.4/en/innodb-online-ddl-operations.html.",
      },
    ],
  },
  sections: [
    {
      title: "Chạy một lần ALTER an toàn trên PostgreSQL",
      intro: "Áp cho thao tác chỉ cần khoá ngắn. Mục tiêu: giữ khoá dưới một giây và không đứng chờ khoá lâu trong hàng.",
      flow: true,
      points: [
        {
          t: "**Tìm transaction đang mở lâu** — xem `pg_stat_activity` theo `xact_start`, nhất là phiên `idle in transaction`.",
          why: "Một transaction đọc bảng vẫn giữ `ACCESS SHARE` tới khi kết thúc, và `ALTER` phải chờ nó (https://www.postgresql.org/docs/current/explicit-locking.html). Phiên `idle in transaction` là phiên đang ở trong transaction nhưng không chạy câu nào (https://www.postgresql.org/docs/current/monitoring-stats.html); hay gặp khi app mở transaction rồi quên commit. Kết thúc hoặc chờ chúng xong trước khi chạy.",
        },
        {
          t: "**Đặt `lock_timeout` ngắn** — ví dụ `SET lock_timeout = '2s'` trong session chạy migration, không đặt cho cả server.",
          why: "`ALTER` đang chờ khoá nằm trong hàng đợi và chặn luôn các truy vấn đến sau trên cùng bảng, kể cả `SELECT` (https://docs.gitlab.com/development/migration_style_guide/). Có timeout thì app chỉ khựng vài giây rồi `ALTER` tự bỏ cuộc. Tài liệu khuyên không đặt trong `postgresql.conf` vì ảnh hưởng mọi session (https://www.postgresql.org/docs/current/runtime-config-client.html); giá trị mặc định xem Database Locking.",
        },
        {
          t: "**Chạy thao tác chỉ đổi metadata** — phần nặng đã tách ra bước riêng, như ràng buộc `NOT VALID` rồi validate sau.",
          why: "Đổi kiểu cột hay thêm cột với default volatile là thao tác viết lại bảng. Những thao tác đó thì không đưa vào bước này mà chuyển thành cột mới cộng backfill theo lô.",
        },
        {
          t: "**Lỗi chờ khoá thì thử lại** — nghỉ vài giây rồi chạy lại, có giới hạn số lần, không tăng timeout.",
          why: "Lỗi hết thời gian chờ khoá không làm hỏng gì vì `ALTER` chưa chạy. GitLab dùng `with_lock_retries`, thử tối đa 50 lần, mỗi lần nghỉ để database xử lý truy vấn khác (https://docs.gitlab.com/development/migration_style_guide/). Hết lượt vẫn thất bại thì đi tìm phiên đang giữ khoá.",
        },
        {
          t: "**Theo dõi sau khi chạy** — xem tỉ lệ lỗi app, độ trễ truy vấn và replication lag.",
          why: "DDL và backfill sinh nhiều WAL, làm replica trễ và giảm độ an toàn nếu cần failover. Nếu metric xấu đi thì dừng các bước tiếp theo trước khi tìm nguyên nhân.",
        },
      ],
    },
    {
      title: "gh-ost: đổi bảng MySQL qua bảng ghost",
      intro: "Dùng khi thao tác MySQL phải dựng lại bảng. Năm bước khớp với số trên sơ đồ.",
      flow: true,
      points: [
        {
          t: "**Tạo bảng ghost** — tạo bảng ghost giống bảng gốc rồi chạy `ALTER` trên bảng rỗng này.",
          why: "Bảng gốc vẫn nhận đọc ghi như thường. Hai bảng phải chung `PRIMARY KEY` hoặc một `UNIQUE KEY` để ghép dòng; gh-ost không hỗ trợ khoá ngoại và trigger (https://github.com/github/gh-ost/blob/master/doc/requirements-and-limitations.md).",
        },
        {
          t: "**Chép dòng cũ theo lô** — đọc từng khoảng theo khoá chính và chép sang bảng ghost.",
          why: "Mỗi lô là một transaction ngắn nên tải lên primary thấp và không giữ khoá lâu (https://github.com/github/gh-ost). pt-online-schema-change cũng chép theo lô, tự chỉnh kích thước để mỗi lô chạy khoảng `--chunk-time` 0,5 giây (https://docs.percona.com/percona-toolkit/pt-online-schema-change.html).",
        },
        {
          t: "**Áp thay đổi mới từ binlog** — song song, gh-ost đọc binlog và áp insert, update, delete mới lên bảng ghost.",
          why: "Binlog là nhật ký thay đổi MySQL dùng cho replication; gh-ost cần một server ghi binlog dạng row (https://github.com/github/gh-ost/blob/master/doc/requirements-and-limitations.md). Không dùng trigger nên mỗi lần ghi vào bảng gốc không phải làm thêm việc trong cùng câu lệnh.",
        },
        {
          t: "**Throttle khi quá tải** — tải hoặc replica lag vượt ngưỡng thì dừng hẳn việc chép và áp binlog.",
          why: "Khi throttle, gh-ost ngừng mọi ghi lên primary nên tạm dừng được thật (https://github.com/github/gh-ost). pt-online-schema-change tạm dừng khi `Threads_running` vượt 25, huỷ khi vượt 50, và chờ khi replica trễ quá 1 giây (https://docs.percona.com/percona-toolkit/pt-online-schema-change.html).",
        },
        {
          t: "**Cut-over đổi tên nguyên tử** — bảng ghost bắt kịp thì một lệnh `RENAME` đổi chỗ hai bảng.",
          why: "Đổi tên hai bước để lại khoảng bảng không tồn tại và truy vấn lỗi; gh-ost giữ khoá trên một kết nối và dùng bảng sentry chặn `RENAME` tới khi kiểm xong. Hết thời gian hay mất kết nối thì bảng gốc còn nguyên và gh-ost thử lại (https://github.com/github/gh-ost/blob/master/doc/cut-over.md). Có thể hoãn cut-over tới giờ có người trực.",
        },
      ],
    },
    {
      title: "Chọn cách nào",
      table: {
        head: ["Cách", "Hợp khi", "Không dùng khi"],
        rows: [
          {
            cells: ["DDL gốc của database", "Thao tác chỉ đổi metadata hoặc tạo index đồng thời.", "Thao tác phải viết lại hoặc dựng lại bảng lớn."],
            why: "Đây là đường rẻ nhất: không cần công cụ ngoài, không tốn thêm đĩa. Vẫn phải đi kèm `lock_timeout` và thử lại.",
          },
          {
            cells: ["pt-online-schema-change", "MySQL, bảng có khoá ngoại tham chiếu tới.", "Bảng đã có trigger hoặc ghi quá dày."],
            why: "Công cụ dùng trigger để chép thay đổi mới, nên mỗi lần ghi gốc kéo theo ghi bảng mới. Bảng đã có trigger thì không chạy, trừ khi dùng `--preserve-triggers`. Khoá ngoại tham chiếu tới bảng cần chọn `--alter-foreign-keys-method` (https://docs.percona.com/percona-toolkit/pt-online-schema-change.html).",
          },
          {
            cells: ["gh-ost", "MySQL ghi nhiều, cần tạm dừng và chọn giờ cut-over.", "Bảng có khoá ngoại, trigger, hoặc không có binlog dạng row."],
            why: "`--test-on-replica` chạy thử trên replica, để lại hai bảng để so mà bảng gốc không đổi (https://github.com/github/gh-ost). Giới hạn: https://github.com/github/gh-ost/blob/master/doc/requirements-and-limitations.md.",
          },
          {
            cells: ["Đổi trên bản sao rồi switchover", "Thao tác khoá nặng mà vẫn tương thích replication.", "Đổi tên cột hoặc tên bảng."],
            why: "RDS Blue/Green dựng môi trường xanh đồng bộ bằng replication; thêm cột cuối bảng thì replication vẫn chạy, đổi tên cột hay bảng thì làm hỏng nó. Giới hạn này áp cho MySQL và PostgreSQL dùng logical replication; với PostgreSQL dùng physical replication thì môi trường xanh chỉ đọc, không ghi được (https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/blue-green-deployments-best-practices.html). Switchover có downtime, thường dưới một phút nhưng có thể lâu hơn tuỳ tải (https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/blue-green-deployments-overview.html).",
          },
        ],
      },
    },
    {
      title: "Biến thao tác nặng thành nhẹ",
      points: [
        {
          t: "**`SET NOT NULL` không quét bảng** — thêm `CHECK (col IS NOT NULL) NOT VALID`, validate, rồi `SET NOT NULL`.",
          why: "`VALIDATE CONSTRAINT` chỉ lấy `SHARE UPDATE EXCLUSIVE` nên ghi vẫn chạy trong lúc quét. Khi đã có CHECK hợp lệ, `SET NOT NULL` bỏ qua bước quét toàn bảng; sau đó có thể xoá CHECK thừa (https://www.postgresql.org/docs/current/sql-altertable.html).",
        },
        {
          t: "**Đổi kiểu cột bằng cột mới** — thêm cột kiểu mới, ghi cả hai, backfill theo lô, đổi đọc, rồi xoá cột cũ.",
          why: "Tránh hẳn lần viết lại bảng dưới `ACCESS EXCLUSIVE`. Trình tự expand/contract và lý do mỗi bước là một lần deploy riêng: xem Zero-downtime Deployment.",
        },
        {
          t: "**Backfill có checkpoint** — mỗi lô một transaction ngắn theo khoảng khoá chính, lưu id cuối để chạy tiếp.",
          why: "Backfill là điền giá trị cho các dòng đã có sẵn. Lô nhỏ giữ khoá ngắn và cho replica kịp áp. Có checkpoint thì dừng giữa chừng khi replica trễ rồi chạy tiếp được. GitLab chạy loại backfill này như job nền (batched background migration) và cấm nó đổi schema (https://docs.gitlab.com/development/migration_style_guide/).",
        },
        {
          t: "**Xoá theo thời gian bằng partition** — `DROP` hoặc `DETACH PARTITION` thay cho `DELETE` hàng triệu dòng.",
          why: "Bỏ một partition nhanh hơn xoá từng dòng và không để lại việc dọn cho `VACUUM`. `DETACH ... CONCURRENTLY` chỉ cần `SHARE UPDATE EXCLUSIVE` trên bảng cha (https://www.postgresql.org/docs/current/ddl-partitioning.html).",
        },
        {
          t: "**CI chặn migration nguy hiểm** — báo lỗi khi gặp `UPDATE`/`DELETE` không `WHERE`, `ALTER` trên bảng lớn, hoặc khoá ngoại thiếu index.",
          why: "Các kiểu thay đổi rủi ro khá hữu hạn và lặp lại, nên có thể viết thành luật tự động để bắt trước khi tới production. Thêm một bước kiểm tra rollback: áp migration, rollback, áp lại, sau mỗi lần chạy nhanh bộ test tích hợp để chắc kịch bản rollback dùng được.",
        },
      ],
    },
  ],
  tips: [
    {
      t: "Với mỗi migration, trả lời ba câu: có **viết lại bảng** không, khoá gì và bao lâu, chờ khoá thì chuyện gì xảy ra.",
      why: "Câu thứ ba hay bị bỏ qua: thao tác chỉ khoá vài mili giây vẫn làm sập API nếu nó đứng sau một transaction dài và chặn mọi truy vấn phía sau.",
    },
    {
      t: "Trước khi chạy trên bảng lớn, phải có `lock_timeout`, cách tạm dừng, và đường lui đã thử.",
      why: "Ba thứ này biến một migration hỏng từ sự cố thành một lần thử lại.",
    },
  ],
  cards: [
    [
      "Vì sao `ADD COLUMN` chỉ đổi metadata vẫn làm API trên PostgreSQL treo?",
      "Nó chờ `ACCESS EXCLUSIVE` sau một transaction dài, và mọi truy vấn đến sau xếp hàng sau nó. Đặt `lock_timeout` ngắn rồi thử lại.",
    ],
    [
      "gh-ost khác pt-online-schema-change ở đâu?",
      "Cả hai chép sang bảng mới rồi đổi tên. pt-osc bắt thay đổi bằng trigger; gh-ost đọc binlog nên tạm dừng hẳn được, không thêm việc cho mỗi lần ghi.",
    ],
    [
      "Đổi `int` sang `bigint` cho bảng một tỷ dòng trên PostgreSQL thế nào?",
      "Không dùng `ALTER TYPE` vì nó viết lại bảng dưới `ACCESS EXCLUSIVE`. Thêm cột `bigint`, ghi cả hai, backfill theo lô, đổi đọc, rồi xoá cột cũ.",
    ],
  ],
});
