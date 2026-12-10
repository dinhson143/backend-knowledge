BK.topic({
  id: "db-table-partitioning",
  track: "sd",
  section: "sd-core",
  title: "Partitioning bảng trong PostgreSQL",
  goal: "Chia bảng lớn theo range, list, hash để pruning query và xoá dữ liệu cũ bằng detach",
  needs: ["postgresql", "indexing", "db-query-tuning"],
  tldr: {
    t: "**Declarative partitioning** chia bảng lớn thành nhiều bảng con trong cùng server theo một **partition key**. Query lọc theo key chỉ đọc partition liên quan (**pruning**); dữ liệu cũ bỏ cả partition một lần.",
    why: "Bảng cha không tự lưu dòng nào: mỗi dòng nằm ở đúng một partition, chọn theo giá trị key (https://www.postgresql.org/docs/current/ddl-partitioning.html). Nhờ vậy index mỗi partition nhỏ hơn, và xoá một tháng dữ liệu là thao tác trên metadata thay vì `DELETE` hàng triệu dòng.",
  },
  story: {
    problem: "Bảng `events` 2 tỷ dòng: query 7 ngày gần nhất chậm dần, còn `DELETE` dữ liệu quá 90 ngày chạy hàng giờ.",
    idea: "Chia `events` theo tháng của `created_at`: query mới chỉ chạm một hai partition, tháng hết hạn thì detach rồi drop.",
    tradeoff: "Unique key phải chứa partition key, query thiếu key quét mọi partition, và phải có job tạo partition trước.",
  },
  diagrams: [
    {
      src: "content/svg/db-table-partitioning-lifecycle.svg",
      caption: "Bảng events chia range theo tháng: INSERT được định tuyến theo created_at, query có điều kiện thời gian chỉ quét partition khớp, tháng cũ được detach rồi drop.",
      source: "https://www.postgresql.org/docs/current/ddl-partitioning.html",
    },
  ],
  table: {
    head: ["Kiểu", "Chia theo", "Hợp khi", "Cần nhớ"],
    rows: [
      {
        cells: ["`RANGE`", "Khoảng giá trị không chồng nhau, ví dụ từng tháng.", "Dữ liệu theo thời gian: event, log, đơn hàng.", "Cận dưới tính, cận trên không tính."],
        why: "`FOR VALUES FROM ('2026-12-01') TO ('2027-01-01')` nhận đúng tháng 12, nên các tháng nối nhau không trùng ranh. Range partition không nhận `NULL` ở key (https://www.postgresql.org/docs/current/sql-createtable.html).",
      },
      {
        cells: ["`LIST`", "Danh sách giá trị liệt kê rõ, ví dụ vùng hay loại.", "Key có ít giá trị, query thường lọc theo một giá trị.", "Chỉ một list partition được nhận `NULL`."],
        why: "Ví dụ `FOR VALUES IN ('vn', 'th')`. Giá trị mới chưa có partition nào nhận thì INSERT lỗi, trừ khi có default partition.",
      },
      {
        cells: ["`HASH`", "Hash của key chia cho `MODULUS`, lấy `REMAINDER`.", "Không có range tự nhiên, cần rải đều ghi và kích thước.", "Không pruning cho range query, không có default partition."],
        why: "`FOR VALUES WITH (MODULUS 4, REMAINDER 0)` nhận các dòng có hash chia 4 dư 0 (https://www.postgresql.org/docs/current/sql-createtable.html). Hash xáo thứ tự nên `created_at > x` vẫn phải đọc mọi partition, và không xoá được dữ liệu cũ theo khối.",
      },
    ],
  },
  sections: [
    {
      title: "Vòng đời bảng partition theo thời gian",
      intro: "Sáu bước từ lúc chọn key tới lúc bỏ dữ liệu hết hạn. Bước 2 và 5 thường do một job định kỳ chạy.",
      flow: true,
      points: [
        {
          t: "**Chọn partition key** — chọn cột xuất hiện trong `WHERE` của phần lớn query, ở đây là `created_at`.",
          why: "Tài liệu PostgreSQL khuyên chọn cột hay có trong `WHERE` nhất (https://www.postgresql.org/docs/current/ddl-partitioning.html). Key đó cũng quyết định cách xoá: chia theo thời gian thì bỏ được cả tháng; chia theo `user_id` thì không.",
        },
        {
          t: "**Tạo partition trước khi cần** — job tạo sẵn partition tháng sau trước khi tháng đó bắt đầu.",
          why: "INSERT vào bảng cha mà không partition nào khớp key sẽ lỗi, trừ khi có default partition (https://www.postgresql.org/docs/current/ddl-partitioning.html). Quên tạo partition tháng mới là sự cố ghi lúc 0 giờ ngày 1.",
        },
        {
          t: "**Ghi được định tuyến** — INSERT vào bảng cha, PostgreSQL đặt dòng vào partition có khoảng chứa giá trị key.",
          why: "Ứng dụng không cần biết tên partition. `UPDATE` đổi key ra ngoài khoảng của partition hiện tại sẽ chuyển dòng sang partition khác, tức là xoá ở chỗ cũ và thêm ở chỗ mới (https://www.postgresql.org/docs/current/ddl-partitioning.html).",
        },
        {
          t: "**Đọc được pruning** — query có điều kiện trên key chỉ quét partition có thể chứa kết quả.",
          why: "Pruning chạy lúc lập plan khi giá trị đã biết, lúc khởi tạo plan với tham số, và trong lúc thực thi với giá trị đến từ subquery hay join. Partition bị loại lúc khởi tạo không hiện trong `EXPLAIN`, chỉ đếm ở `Subplans Removed`; loại lúc thực thi thì hiện `(never executed)` (https://www.postgresql.org/docs/current/ddl-partitioning.html).",
        },
        {
          t: "**Tách partition hết hạn** — `DETACH PARTITION ... CONCURRENTLY` gỡ tháng cũ khỏi bảng cha mà không chặn đọc ghi.",
          why: "Ví dụ `ALTER TABLE events DETACH PARTITION events_2026_09 CONCURRENTLY`. Có `CONCURRENTLY`, bảng cha chỉ bị khoá `SHARE UPDATE EXCLUSIVE` nên đọc ghi vẫn chạy; lệnh dùng hai transaction và chờ các transaction đang dùng bảng xong. Không chạy được trong transaction block, và bị cấm khi bảng có default partition (https://www.postgresql.org/docs/current/sql-altertable.html).",
        },
        {
          t: "**Lưu trữ rồi drop** — partition đã tách là bảng thường: dump sang kho lạnh nếu cần, rồi `DROP TABLE`.",
          why: "Drop một bảng không phải xoá từng dòng, nên không sinh dead tuple cần `VACUUM`. Drop thẳng partition khi chưa detach thì giữ khoá `ACCESS EXCLUSIVE` trên bảng cha (https://www.postgresql.org/docs/current/ddl-partitioning.html). Chính sách giữ bao lâu: xem Retention & Deletion quy mô lớn.",
        },
      ],
    },
    {
      title: "Ví dụ: bảng events chia theo tháng",
      code: {
        lang: "sql",
        lines: [
          "CREATE TABLE events (",
          "  id         bigint      NOT NULL,",
          "  created_at timestamptz NOT NULL,",
          "  user_id    bigint      NOT NULL,",
          "  payload    jsonb,",
          ["  PRIMARY KEY (id, created_at)", "PK phải chứa partition key"],
          ") PARTITION BY RANGE (created_at);",
          "",
          "CREATE TABLE events_2026_12 PARTITION OF events",
          ["  FOR VALUES FROM ('2026-12-01') TO ('2027-01-01');", "cận trên không tính"],
          "",
          ["CREATE INDEX ON events (user_id, created_at);", "tạo index tương ứng trên mọi partition"],
          "",
          "EXPLAIN SELECT count(*) FROM events",
          ["  WHERE created_at >= '2026-12-01';", "plan chỉ còn events_2026_12"],
        ],
      },
    },
    {
      title: "Giới hạn và bẫy",
      intro: "Những điểm làm partitioning chậm hơn hoặc khó vận hành hơn một bảng thường.",
      points: [
        {
          t: "**Unique key phải chứa partition key** — `PRIMARY KEY (id)` đơn lẻ không tạo được trên bảng chia theo `created_at`.",
          why: "Mỗi index chỉ kiểm unique trong partition của nó, nên PostgreSQL buộc cột của constraint chứa mọi cột partition key để chính cách chia bảo đảm không trùng giữa partition (https://www.postgresql.org/docs/current/ddl-partitioning.html). Cần `id` unique toàn bảng thì dùng sequence hay UUID, hoặc bảng tra riêng.",
        },
        {
          t: "**Query thiếu key quét mọi partition** — `WHERE user_id = 42` không có `created_at` phải mở từng partition.",
          why: "Pruning chỉ dựa vào điều kiện trên partition key (https://www.postgresql.org/docs/current/ddl-partitioning.html). Ví dụ minh hoạ suy ra từ đó: bảng giữ 36 tháng thì câu này thành 36 lần index scan nhỏ. Tổng lại có khi chậm hơn một index scan trên bảng không chia.",
        },
        {
          t: "**Số partition vừa phải** — planner xử lý tốt tới vài nghìn partition, miễn query thường pruning còn ít.",
          why: "Quá ít partition thì index vẫn to và cache hit thấp; quá nhiều thì tốn thời gian lập plan và bộ nhớ (https://www.postgresql.org/docs/current/ddl-partitioning.html). Tài liệu dặn không mặc định nhiều hơn là tốt hơn, nên đo với tải thật.",
        },
        {
          t: "**Thêm index không chặn ghi** — bảng cha không nhận `CREATE INDEX CONCURRENTLY`, nên tạo `ON ONLY` rồi attach index từng partition.",
          why: "`ON ONLY` tạo index ở bảng cha ở trạng thái invalid. Sau đó tạo index từng partition bằng `CREATE INDEX CONCURRENTLY` và `ALTER INDEX ... ATTACH PARTITION`; attach đủ thì index cha thành valid (https://www.postgresql.org/docs/current/ddl-partitioning.html). Trang `CREATE INDEX` cũng ghi rõ chưa hỗ trợ build concurrent cho index trên bảng partition, và partition tạo sau này bằng `PARTITION OF` tự có index khớp (https://www.postgresql.org/docs/current/sql-createindex.html).",
        },
        {
          t: "**Default partition có giá** — mỗi lần thêm partition, PostgreSQL quét default partition để kiểm dòng lạc.",
          why: "Default nhận mọi giá trị không khớp partition nào, nên khi thêm partition mới phải chắc default không giữ dòng thuộc khoảng đó; default to thì lệnh chậm (https://www.postgresql.org/docs/current/sql-createtable.html). Có default cũng cấm `DETACH ... CONCURRENTLY`.",
        },
        {
          t: "**Attach kèm `CHECK` sẵn** — bảng có sẵn cần `CHECK` khớp khoảng để `ATTACH PARTITION` bỏ qua bước quét kiểm tra.",
          why: "Không có `CHECK`, PostgreSQL quét toàn bảng sắp attach trong khi giữ khoá `ACCESS EXCLUSIVE` trên nó. Attach xong thì drop `CHECK` thừa (https://www.postgresql.org/docs/current/sql-altertable.html).",
        },
      ],
    },
    {
      title: "Khi nào không nên chia",
      table: {
        head: ["Tình huống", "Làm gì thay"],
        rows: [
          {
            cells: ["Bảng còn nhỏ hơn RAM của server.", "Giữ một bảng, sửa index và query trước."],
            why: "Tài liệu PostgreSQL đưa quy tắc kinh nghiệm: chỉ đáng chia khi bảng lớn hơn bộ nhớ vật lý của server (https://www.postgresql.org/docs/current/ddl-partitioning.html). Bảng nhỏ hơn thì phần lớn đã nằm trong cache.",
          },
          {
            cells: ["Query chính không lọc theo cột nào ổn định.", "Index phù hợp, xem lại bài EXPLAIN & Query Tuning."],
            why: "Không có cột chung trong `WHERE` thì không có pruning, chỉ còn chi phí lập plan qua nhiều partition.",
          },
          {
            cells: ["Một server không đủ CPU, RAM hay đĩa.", "Sharding sang nhiều máy, xem Sharding & Partitioning."],
            why: "Partitioning vẫn ở trong một instance PostgreSQL: chung CPU, bộ nhớ, WAL và giới hạn ghi của một primary.",
          },
        ],
      },
    },
  ],
  tips: [
    {
      t: "Phỏng vấn bảng event lớn: nói chia `RANGE` theo thời gian, ví dụ query có pruning, rồi xoá dữ liệu cũ bằng detach.",
      why: "Ba ý này cho thấy bạn hiểu partitioning giải quyết cả đường đọc lẫn retention. Nêu thêm giới hạn unique key để cho thấy bạn biết giá phải trả.",
    },
    "Partitioning là chia trong một server; cần thêm máy thì mới nói tới sharding.",
  ],
  cards: [
    [
      "Vì sao không tạo được `PRIMARY KEY (id)` trên bảng chia theo `created_at`?",
      "Index chỉ kiểm unique trong từng partition. PK phải chứa partition key, ví dụ `(id, created_at)`, để không thể trùng giữa partition.",
    ],
    [
      "Làm sao biết query có được pruning?",
      "Chạy `EXPLAIN`: plan chỉ liệt kê partition khớp. Với tham số, xem `Subplans Removed`; partition bị loại khi chạy hiện `(never executed)`.",
    ],
    [
      "Bỏ dữ liệu tháng cũ mà không chặn ghi?",
      "`DETACH PARTITION ... CONCURRENTLY` rồi `DROP TABLE`. Bảng không được có default partition, và lệnh không chạy trong transaction block.",
    ],
  ],
});
