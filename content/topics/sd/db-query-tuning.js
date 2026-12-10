BK.topic({
  id: "db-query-tuning",
  track: "sd",
  section: "sd-core",
  title: "EXPLAIN & Query Tuning",
  goal: "Đọc query plan và sửa truy vấn không dùng được index",
  needs: ["indexing"],
  tldr: {
    t: "Đọc **query plan** trước khi sửa. `EXPLAIN` in plan dự kiến; `EXPLAIN ANALYZE` chạy thật. Nhìn đầu tiên: dòng nào có **ước lượng lệch xa số thật**.",
    why: "Planner chọn plan theo chi phí ước lượng từ thống kê. Thống kê sai thì thêm index cũng không chữa được.",
  },
  story: {
    problem: "API chạy 30ms ở staging, 4 giây ở production: bảng 50 triệu dòng, một khách hàng chiếm 30% số đơn.",
    idea: "Đo trước, sửa sau: tìm câu tốn nhất, lấy plan thật, sửa đúng nguyên nhân.",
    tradeoff: "Mỗi index làm chậm mọi lần ghi, và plan tốt hôm nay có thể đổi khi dữ liệu lớn lên.",
  },
  diagrams: [
    {
      src: "content/svg/db-query-tuning-workflow.svg",
      caption: "Năm bước sửa một truy vấn chậm, kèm ví dụ plan ước 1 dòng nhưng thực tế ra 48.210 dòng và lý do phải nhân thời gian với loops.",
      source: "https://www.postgresql.org/docs/current/using-explain.html",
    },
    {
      src: "content/svg/db-query-tuning-offset-keyset.svg",
      caption: "OFFSET 100000 vẫn tính 100.020 dòng để lấy 20 dòng, còn keyset dùng index (created_at, id) nhảy thẳng tới vị trí của trang.",
      source: "https://www.postgresql.org/docs/current/queries-limit.html",
    },
  ],
  table: {
    head: ["Node trong plan", "Nghĩa", "Khi nào là dấu hiệu xấu"],
    rows: [
      {
        cells: ["`Seq Scan`", "Đọc toàn bộ bảng tuần tự", "`Rows Removed by Filter` rất lớn"],
        why: "Cần phần lớn bảng thì seq scan rẻ hơn. Xấu khi đọc cả bảng để lấy vài dòng (https://www.postgresql.org/docs/current/using-explain.html).",
      },
      {
        cells: ["`Index Scan`", "Theo index rồi đọc heap", "Trả rất nhiều dòng, đọc ngẫu nhiên"],
        why: "Mỗi dòng nhảy sang heap một lần. Vài trăm nghìn dòng rải khắp bảng thì đắt hơn seq scan.",
      },
      {
        cells: ["`Index Only Scan`", "Đủ cột trong index, khỏi đọc heap", "`Heap Fetches` cao"],
        why: "Chỉ `Heap Fetches: 0` khi bảng được VACUUM đủ gần. Page chưa all-visible trong visibility map vẫn phải đọc heap (https://www.postgresql.org/docs/current/indexes-index-only-scans.html). VACUUM chậm là mất lợi thế.",
      },
      {
        cells: ["`Bitmap Heap Scan`", "Gom vị trí thành bitmap, đọc theo page", "`Heap Blocks: lossy` > 0 vì `work_mem` nhỏ"],
        why: "Đọc ngẫu nhiên thành gần tuần tự, hợp với số dòng trung bình hoặc kết hợp nhiều index.",
      },
      {
        cells: ["`Nested Loop`", "Mỗi dòng ngoài, tra bên trong", "Ước 1 dòng nhưng `loops` rất lớn"],
        why: "Số liệu ở node trong là **trung bình mỗi lần lặp**, phải nhân `loops` mới ra tổng.",
      },
      {
        cells: ["`Hash Join` / `Merge Join`", "Hash một bên / trộn hai bên đã sắp", "`Batches` > 1 vì `work_mem` nhỏ"],
        why: "Bảng hash vượt `work_mem` thì chia lô, nghĩa là dùng đĩa.",
      },
      {
        cells: ["`Sort`", "Sắp cho `ORDER BY`, `DISTINCT`, merge join", "`Sort Method` cho thấy dùng đĩa"],
        why: "`Sort Method: external merge Disk` hoặc `temp read/written` (có `BUFFERS`) là tín hiệu spill ra đĩa; nên giảm dữ liệu cần sắp trước khi tăng `work_mem` (https://www.postgresql.org/docs/current/using-explain.html). Index B-Tree có thứ tự thay được bước sort: `ORDER BY created_at DESC LIMIT 20` chỉ đọc 20 phần tử đầu.",
      },
    ],
  },
  points: [
    {
      t: "**Đọc dòng plan** `(cost=0.29..8.30 rows=1 width=244)` — startup cost, total cost và số dòng node trả ra.",
      why: "Cost có đơn vị tuỳ ý (`seq_page_cost = 1.0`) và chỉ để so plan với plan; `rows` là số dòng node trả ra (https://www.postgresql.org/docs/current/using-explain.html). Có `LIMIT` thì planner có thể chọn plan startup thấp dù total cao.",
    },
    {
      t: "**`EXPLAIN ANALYZE` chạy thật** — kể cả `UPDATE`/`DELETE`, nên bọc trong `BEGIN … ROLLBACK`.",
      why: "`BUFFERS` tách page đọc từ cache (`shared hit`) và từ đĩa (`read`), giải thích vì sao lần đầu chậm. PostgreSQL 18 tự bật `BUFFERS` (https://www.postgresql.org/docs/18/sql-explain.html); bản 17 trở về trước phải ghi rõ (https://www.postgresql.org/docs/17/sql-explain.html).",
    },
    {
      t: "**Ước lượng lệch** — lệch hàng trăm lần thường do thống kê cũ hoặc planner coi các cột độc lập.",
      why: "Sửa thống kê cũ bằng `ANALYZE bảng`. `CREATE STATISTICS … (dependencies)` cho planner biết hai cột phụ thuộc (https://www.postgresql.org/docs/current/planner-stats.html). Mặc định `default_statistics_target = 100`; cột lệch thì tăng bằng `SET STATISTICS`.",
    },
    {
      t: "**Index có mà không dùng được** — hàm bọc cột, lệch kiểu dữ liệu, `LIKE '%abc'`, hoặc không phải cột trái nhất của composite index.",
      why: "B-Tree sắp theo giá trị gốc. Ví dụ `lower(email)` sửa bằng expression index `ON users (lower(email))` (https://www.postgresql.org/docs/current/indexes-expressional.html); wildcard đầu cần trigram hay full-text.",
    },
    {
      t: "**Covering index** — `INCLUDE (status, total)` cho index-only scan khỏi đọc heap.",
      why: "Ví dụ `ON orders (customer_id) INCLUDE (status, total)`. `INCLUDE` chỉ có ở B-Tree, GiST, SP-GiST. Cột `INCLUDE` chỉ đi kèm để khỏi đọc heap; index to hơn nên chỉ thêm cột nhỏ cho câu chạy rất nhiều.",
    },
    {
      t: "**Tìm câu cần sửa** — `pg_stat_statements` sắp theo `total_exec_time`; `auto_explain` ghi plan câu chậm.",
      why: "Câu 5ms chạy 10 triệu lần/ngày tốn hơn báo cáo 30 giây chạy một lần; N+1 lộ ra ở `calls` rất lớn (https://www.postgresql.org/docs/current/pgstatstatements.html). `auto_explain.log_analyze` có thể ảnh hưởng hiệu năng rất nặng (https://www.postgresql.org/docs/current/auto-explain.html).",
    },
    {
      t: "**`OFFSET` lớn chậm dần** — dùng keyset `WHERE (created_at, id) < ($1, $2)` với index `(created_at, id)`.",
      why: "`LIMIT 20 OFFSET 100000` vẫn tính 100.020 dòng (https://www.postgresql.org/docs/current/queries-limit.html). Keyset nhảy thẳng tới vị trí trong index nên trang 5000 nhanh như trang 1; cần cột duy nhất (`id`) để không lặp hay sót dòng.",
    },
  ],
  sections: [
    {
      title: "Quy trình sửa một truy vấn chậm",
      intro: "Năm bước nối tiếp: đo, lấy plan, tìm node đáng ngờ, sửa, xác nhận.",
      flow: true,
      points: [
        "**Lấy câu tốn nhất** — `pg_stat_statements` sắp theo `total_exec_time`, kèm tham số thật.",
        "**Lấy plan thật** — chạy `EXPLAIN (ANALYZE, BUFFERS)` trên dữ liệu thật; câu ghi thì `ROLLBACK`.",
        "**Tìm node đáng ngờ** — node tốn thời gian nhất (nhân `loops`) và node ước lượng lệch nhất.",
        "**Sửa nguyên nhân** — viết lại điều kiện, index đúng thứ tự cột, `ANALYZE`, extended statistics hoặc keyset.",
        {
          t: "**Xác nhận** — chạy lại `EXPLAIN ANALYZE` và theo dõi chi phí ghi của index mới.",
          why: "Mỗi index làm chậm mọi lần ghi, nên index mới phải đáng giá so với chi phí đó.",
        },
      ],
    },
    {
      title: "Chạy tay thì nhanh, từ app thì chậm: plan cache",
      intro: "Driver và ORM thường dùng prepared statement, nên plan mà app đang chạy có thể khác plan bạn thấy khi tự chạy câu đó trong psql.",
      points: [
        {
          t: "**Custom plan và generic plan** — custom plan lập theo giá trị tham số của lần gọi; generic plan dùng chung cho mọi giá trị.",
          why: "Prepared statement được parse một lần rồi chạy nhiều lần với các tham số khác nhau. Với `plan_cache_mode = auto` (mặc định), 5 lần chạy đầu dùng custom plan. Sau đó PostgreSQL lập generic plan và dùng nó nếu chi phí ước lượng không cao hơn nhiều so với trung bình của các custom plan (https://www.postgresql.org/docs/current/sql-prepare.html). Generic plan tiết kiệm thời gian lập plan, đổi lại planner không biết giá trị tham số.",
        },
        {
          t: "**Dữ liệu lệch** — khách hàng lớn cần seq scan, khách hàng nhỏ cần index scan; generic plan chỉ chọn được một.",
          why: "Ở ví dụ đầu bài, một khách hàng chiếm 30% số đơn nên cần plan khác hẳn khách hàng nhỏ. Khi plan tốt nhất phụ thuộc nhiều vào giá trị tham số, generic plan có thể kém hiệu quả (https://www.postgresql.org/docs/current/runtime-config-query.html#GUC-PLAN-CACHE-MODE). Vì PostgreSQL chỉ cân nhắc chuyển sang generic plan sau lần chạy thứ năm, cùng một câu có thể chạy nhanh vài lần đầu rồi đột ngột chậm trên cùng một kết nối. SQL Server gọi hiện tượng gần giống này là parameter sniffing.",
        },
        {
          t: "**Xem đúng plan app đang dùng** — `PREPARE q(int) AS …` rồi chạy `EXPLAIN EXECUTE q(42)` từ sáu lần trở lên.",
          why: "Plan còn ký hiệu `$1` là generic plan; plan đã thay giá trị thật là custom plan (https://www.postgresql.org/docs/current/sql-prepare.html). Còn `EXPLAIN` một câu đã điền sẵn giá trị thì luôn ra custom plan, nên không tái hiện được lỗi của app.",
        },
        {
          t: "**Cách sửa** — đặt `force_custom_plan` cho session hoặc role cần, tăng thống kê cột lệch, hoặc tách câu cho nhóm giá trị lớn.",
          why: "Đặt `plan_cache_mode = force_custom_plan` thì PostgreSQL bỏ quy tắc tự chọn và lập plan mới ở mỗi lần chạy. Cách này tốn thêm thời gian lập plan, nên chỉ đặt cho phạm vi thật sự cần (https://www.postgresql.org/docs/current/runtime-config-query.html#GUC-PLAN-CACHE-MODE). Tăng mức thống kê của cột lệch bằng `ALTER TABLE … ALTER COLUMN … SET STATISTICS` giúp planner ước lượng số dòng sát hơn, nhờ đó cả custom plan lẫn phép so sánh chi phí với generic plan đều chính xác hơn.",
        },
        {
          t: "**Qua PgBouncer transaction pooling** — cần `max_prepared_statements` khác 0 (bản hiện tại mặc định 200); chi tiết xem bài Connection Pool.",
          why: "Khi tính năng này bật, PgBouncer theo dõi prepared statement mức protocol và chuẩn bị lại nó trên kết nối server mà client nhận được. Ngược lại, `PREPARE` viết bằng SQL được chuyển thẳng xuống PostgreSQL và không được theo dõi (https://www.pgbouncer.org/config.html#max_prepared_statements).",
        },
      ],
    },
    {
      title: "Mẫu viết lại hay gặp",
      intro: "Bảy lỗi viết truy vấn làm planner đọc hoặc sắp xếp dư. Luôn so plan trước và sau khi sửa.",
      table: {
        head: ["Mẫu", "Cách sửa"],
        rows: [
          {
            cells: ["Join hai bảng lớn trong `EXISTS`", "Lồng `EXISTS` để mỗi dòng bảng nhỏ chỉ probe một dòng."],
            why: "Planner thường đổi `EXISTS` thành semi-join dừng ở dòng khớp đầu tiên, nhưng `EXISTS (a JOIN b)` có thể vẫn hash join hai bảng lớn. Hiệu quả tuỳ plan nên phải đo bằng `EXPLAIN (ANALYZE, BUFFERS)`.",
          },
          {
            cells: ["`count(DISTINCT x)` khi unique đã đảm bảo một-một", "Đổi thành `count(*)` để bỏ bước sort."],
            why: "`DISTINCT` trong aggregate phải sắp hoặc hash giá trị, và sort lớn tràn ra đĩa. Chỉ đổi khi unique constraint thật sự bảo đảm không trùng.",
          },
          {
            cells: ["Phân trang `OFFSET` kèm join nhiều bảng", "Deferred join: lấy `LIMIT` khoá trước, rồi join chi tiết."],
            why: "Subquery chọn đúng 25 khoá theo thứ tự index (không sort), rồi `LEFT JOIN` bảng chi tiết chỉ cho 25 dòng đó. Hợp với index dạng `(tenant_id, parent_id, created_at DESC, id)`.",
          },
          {
            cells: ["`COUNT(*)` tổng cho mọi trang", "Cache chỉ filter ít giá trị; trang đầu rỗng thì total = 0."],
            why: "Đếm trên bảng lớn phải quét nhiều dòng. Cache đếm hợp với filter như trạng thái; tìm kiếm tự do thì đếm thật.",
          },
          {
            cells: ["CTE gọi hàm đắt", "Dùng `MATERIALIZED` để hàm chạy đúng một lần."],
            why: "Từ PostgreSQL 12, CTE không đệ quy và không side effect được tham chiếu một lần sẽ bị inline; tham chiếu nhiều lần thì mặc định materialize. `MATERIALIZED` ép tính một lần, `NOT MATERIALIZED` ép inline (https://www.postgresql.org/docs/current/queries-with.html).",
          },
          {
            cells: ["`WHERE (? IS NULL OR col = ?)` cho mọi filter", "Dựng `WHERE` động, chỉ gồm filter có giá trị."],
            why: "Điều kiện `OR` kiểu kitchen-sink làm planner khó chọn index cho từng tổ hợp filter. Câu SQL động chỉ chứa điều kiện thật, giá trị vẫn truyền bằng tham số bind để tránh SQL injection.",
          },
          {
            cells: ["Tra ngược từ bảng con sang cha bằng seq scan", "Thêm index dẫn đầu bằng cột khoá join."],
            why: "Join theo `(tenant_id, parent_id)` mà index không bắt đầu bằng các cột đó thì planner phải quét bảng con. `Rows Removed by Filter` lớn là dấu hiệu.",
          },
        ],
      },
    },
  ],
  tips: [
    {
      t: "Đo trước và sau trên dữ liệu đủ lớn, lệch giống thật: ghi ms, buffers, temp blocks, và kiểm cả end-to-end.",
      why: "Plan ở bảng vài nghìn dòng khác hẳn bảng vài triệu dòng, và lần chạy cold khác warm cache. Buffers ổn định hơn ms nên là số đáng so sánh.",
    },
  ],
  cards: [
    [
      "`EXPLAIN` và `EXPLAIN ANALYZE` khác gì?",
      "`EXPLAIN` in plan dự kiến. `EXPLAIN ANALYZE` chạy thật (có side effect), in số dòng, thời gian thật, `loops`.",
    ],
    [
      "Index trên `email` mà `WHERE lower(email) = ?` vẫn seq scan?",
      "Index lưu giá trị gốc. Tạo expression index `ON users (lower(email))`, hoặc chuẩn hoá email khi ghi.",
    ],
    [
      "Plan ước 10 dòng, thực tế 500.000. Nguyên nhân?",
      "Thống kê cũ (`ANALYZE`), phân bố lệch cần `SET STATISTICS`, hoặc cột phụ thuộc nhau cần `CREATE STATISTICS`.",
    ],
  ],
  related: ["n-plus-one"],
});
