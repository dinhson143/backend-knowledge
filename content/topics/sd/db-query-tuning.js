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
        cells: ["`Bitmap Heap Scan`", "Gom vị trí thành bitmap, đọc theo page", "Bitmap lossy, xem `Recheck Cond`"],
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
      title: "Mẫu viết lại hay gặp",
      intro: "Tám lỗi viết truy vấn làm planner đọc hoặc sắp xếp dư. Luôn so plan trước và sau khi sửa.",
      table: {
        head: ["Mẫu", "Cách sửa"],
        rows: [
          {
            cells: ["Join hai bảng lớn trong `EXISTS`", "Lồng `EXISTS` để mỗi dòng bảng nhỏ chỉ probe một dòng."],
            why: "Planner thường đổi `EXISTS` thành semi-join dừng ở dòng khớp đầu tiên, nhưng `EXISTS (a JOIN b)` có thể vẫn hash join hai bảng lớn. Hiệu quả tuỳ plan nên phải đo bằng `EXPLAIN (ANALYZE, BUFFERS)`.",
          },
          {
            cells: ["`count(DISTINCT x)` khi unique đã đảm bảo một-một", "Đổi thành `count(*)` để bỏ bước sort."],
            why: "`DISTINCT` trong aggregate phải sắp hoặc hash giá trị, và sort lớn tràn ra đĩa. Chỉ đổi khi unique constraint thật sự bảo đảm không trùng, và đẩy điều kiện xuống `WHERE` để partial index dùng được.",
          },
          {
            cells: ["View join lại chính bảng gốc (self-join ẩn)", "Bỏ join khi cột gốc đã có giá trị cần."],
            why: "View tính giá trị hiệu lực bằng subplan trên bảng lớn, rồi join với bảng gốc dễ thành nested loop hàng triệu vòng. Đọc plan sau khi view được mở rộng, không đọc câu SQL bên ngoài.",
          },
          {
            cells: ["Phân trang `OFFSET` kèm join nhiều bảng", "Deferred join: lấy `LIMIT` khoá trước, rồi join chi tiết."],
            why: "Subquery chọn đúng 25 khoá theo thứ tự index (không sort), rồi `LEFT JOIN` bảng chi tiết chỉ cho 25 dòng đó. Hợp với index dạng `(tenant_id, parent_id, created_at DESC, id)`.",
          },
          {
            cells: ["`COUNT(*)` tổng cho mọi trang", "Cache chỉ filter ít giá trị; trang đầu rỗng thì total = 0."],
            why: "Đếm trên bảng lớn phải quét nhiều dòng. Cache đếm hợp với filter như trạng thái; tìm kiếm tự do thì đếm thật. Offset 0 mà không có dòng nào thì bỏ query đếm thứ hai.",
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
    {
      title: "Quy trình sửa một truy vấn chậm",
      intro: "Năm bước nối tiếp: đo, lấy plan, tìm node đáng ngờ, sửa, xác nhận.",
      flow: true,
      points: [
        "**Lấy câu tốn nhất** — `pg_stat_statements` sắp theo `total_exec_time`, kèm tham số thật.",
        "**Lấy plan thật** — chạy `EXPLAIN (ANALYZE, BUFFERS)` trên dữ liệu thật; câu ghi thì `ROLLBACK`.",
        {
          t: "**Tìm node đáng ngờ** — node tốn thời gian nhất và node ước lượng lệch nhất.",
          why: "Số liệu ở node trong là trung bình mỗi lần lặp, nên phải nhân `loops` mới ra tổng.",
        },
        "**Sửa nguyên nhân** — viết lại điều kiện, index đúng thứ tự cột, `ANALYZE`, extended statistics hoặc keyset.",
        {
          t: "**Xác nhận** — chạy lại `EXPLAIN ANALYZE` và theo dõi chi phí ghi của index mới.",
          why: "Mỗi index làm chậm mọi lần ghi, nên index mới phải đáng giá so với chi phí đó.",
        },
      ],
    },
  ],
  tips: [
    {
      t: "Query chậm thì đừng trả lời “thêm index” ngay: đo bằng `pg_stat_statements`, xem plan, so ước lượng với thực tế, rồi sửa.",
      why: "Thêm index sai khi nguyên nhân là thống kê cũ, hàm bọc cột, N+1 hay OFFSET lớn.",
    },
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
