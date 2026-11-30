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
        why: "Page chưa all-visible trong visibility map vẫn phải đọc heap (https://www.postgresql.org/docs/current/indexes-index-only-scans.html). VACUUM chậm là mất lợi thế.",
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
        why: "Index B-Tree có thứ tự thay được bước sort: `ORDER BY created_at DESC LIMIT 20` chỉ đọc 20 phần tử đầu.",
      },
    ],
  },
  points: [
    {
      t: "**Đọc dòng plan** `(cost=0.29..8.30 rows=1 width=244)`: startup cost, total cost (đơn vị tuỳ ý, `seq_page_cost = 1.0`); `rows` là số dòng node **trả ra** (https://www.postgresql.org/docs/current/using-explain.html).",
      why: "Cost chỉ để so plan với plan. Có `LIMIT` thì planner có thể chọn plan startup thấp dù total cao.",
    },
    {
      t: "**`EXPLAIN ANALYZE` chạy thật**, kể cả `UPDATE`/`DELETE`; bọc trong `BEGIN … ROLLBACK`. PostgreSQL 18 tự bật `BUFFERS` (https://www.postgresql.org/docs/18/sql-explain.html); bản 17 trở về trước phải ghi rõ (https://www.postgresql.org/docs/17/sql-explain.html).",
      why: "`BUFFERS` tách page đọc từ cache (`shared hit`) và từ đĩa (`read`), giải thích vì sao lần đầu chậm.",
    },
    {
      t: "**Ước lượng lệch là manh mối chính** — lệch hàng trăm lần thường do thống kê cũ (`ANALYZE bảng`) hoặc planner coi các cột độc lập.",
      why: "`CREATE STATISTICS … (dependencies)` cho planner biết hai cột phụ thuộc (https://www.postgresql.org/docs/current/planner-stats.html). Mặc định `default_statistics_target = 100`; cột lệch thì tăng bằng `SET STATISTICS`.",
    },
    {
      t: "**Index có mà không dùng được**: hàm bọc cột (`lower(email)`), lệch kiểu dữ liệu, `LIKE '%abc'`, không phải cột trái nhất của composite index.",
      why: "B-Tree sắp theo giá trị gốc. Sửa bằng expression index `ON users (lower(email))` (https://www.postgresql.org/docs/current/indexes-expressional.html); wildcard đầu cần trigram hay full-text.",
    },
    {
      t: "**Covering index** — `ON orders (customer_id) INCLUDE (status, total)` cho index-only scan. `INCLUDE` chỉ có ở B-Tree, GiST, SP-GiST.",
      why: "Cột `INCLUDE` chỉ đi kèm để khỏi đọc heap; index to hơn nên chỉ thêm cột nhỏ cho câu chạy rất nhiều.",
    },
    {
      t: "**Tìm câu cần sửa bằng số liệu** — `pg_stat_statements` sắp theo `total_exec_time` (https://www.postgresql.org/docs/current/pgstatstatements.html); `auto_explain` ghi plan câu chậm (https://www.postgresql.org/docs/current/auto-explain.html). N+1 lộ ra ở `calls` rất lớn.",
      why: "Câu 5ms chạy 10 triệu lần/ngày tốn hơn báo cáo 30 giây chạy một lần. `auto_explain.log_analyze` có thể ảnh hưởng hiệu năng rất nặng.",
    },
    {
      t: "**`OFFSET` lớn chậm dần** — `LIMIT 20 OFFSET 100000` vẫn tính 100.020 dòng (https://www.postgresql.org/docs/current/queries-limit.html). Dùng **keyset**: `WHERE (created_at, id) < ($1, $2)` với index `(created_at, id)`.",
      why: "Keyset nhảy thẳng tới vị trí trong index nên trang 5000 nhanh như trang 1. Cần cột duy nhất (`id`) để không lặp hay sót dòng.",
    },
  ],
  sections: [
    {
      title: "Quy trình sửa một truy vấn chậm",
      points: [
        "1. Lấy câu tốn nhất từ `pg_stat_statements` (theo `total_exec_time`), kèm tham số thật.",
        "2. Chạy `EXPLAIN (ANALYZE, BUFFERS)` trên dữ liệu thật; câu ghi thì `ROLLBACK`.",
        "3. Tìm node tốn thời gian nhất (nhân `loops`) và node ước lượng lệch nhất.",
        "4. Sửa nguyên nhân: viết lại điều kiện, index đúng thứ tự cột, `ANALYZE`, extended statistics, keyset.",
        "5. Chạy lại `EXPLAIN ANALYZE` để xác nhận, theo dõi chi phí ghi của index mới.",
      ],
    },
  ],
  tips: [
    {
      t: "Query chậm thì đừng trả lời “thêm index” ngay: đo bằng `pg_stat_statements`, xem plan, so ước lượng với thực tế, rồi sửa.",
      why: "Thêm index sai khi nguyên nhân là thống kê cũ, hàm bọc cột, N+1 hay OFFSET lớn.",
    },
    "Gắn index với access pattern: feed 20 bài mới nhất của user → index `(user_id, created_at DESC)`, keyset pagination.",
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
