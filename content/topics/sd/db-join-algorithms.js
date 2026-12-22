BK.topic({
  id: "db-join-algorithms",
  track: "sd",
  section: "sd-core",
  title: "Join Algorithms & Query Optimizer",
  goal: "Giải thích nested loop, hash join, merge join và vì sao optimizer chọn sai plan",
  needs: ["db-query-tuning"],
  tldr: {
    t: "Database nối hai bảng bằng một trong ba thuật toán: nested loop, hash join, merge join. **Optimizer** ước lượng chi phí từng plan bằng thống kê, chọn plan rẻ nhất.",
    why: "Chi phí tuỳ số dòng thật; thống kê sai thì ước lượng sai, và plan tưởng rẻ hoá ra rất đắt.",
  },
  story: {
    problem: "Cùng một truy vấn join chạy 20 ms hôm qua, hôm nay chạy 40 giây dù code không đổi.",
    idea: "Optimizer chọn thuật toán và thứ tự join theo số dòng ước lượng, nên bạn đọc plan bằng chính con số đó.",
    tradeoff: "Thống kê chỉ là mẫu gần đúng; càng nhiều bảng join, optimizer càng phải tìm kiếm gần đúng.",
  },
  diagrams: [
    {
      src: "content/svg/db-join-algorithms-compare.svg",
      caption: "Ba thuật toán join cho orders và customers: nested loop tra index cho mỗi dòng ngoài, hash join nạp một bảng vào hash table, merge join quét song song hai bên đã sắp.",
      source: "https://www.postgresql.org/docs/current/planner-optimizer.html",
    },
  ],
  table: {
    head: ["Thuật toán", "Cách chạy", "Hợp khi", "Hỏng khi"],
    rows: [
      {
        cells: ["Nested loop", "Mỗi dòng ngoài, tra bảng trong", "Bảng ngoài nhỏ, trong có index", "Bảng trong quét tuần tự"],
        why: "Bảng phải được quét một lần cho mỗi dòng bên trái; nếu quét bảng phải bằng index scan thì đây là chiến lược tốt (https://www.postgresql.org/docs/current/planner-optimizer.html).",
      },
      {
        cells: ["Hash join", "Nạp bảng vào hash table, dò bảng kia", "Join bằng `=`, không cần thứ tự", "Hash table vượt bộ nhớ"],
        why: "Bảng phải được nạp vào hash table theo khoá join, rồi mỗi dòng bảng trái dò vào đó (https://www.postgresql.org/docs/current/planner-optimizer.html).",
      },
      {
        cells: ["Merge join", "Sắp hai bảng theo khoá, quét song song", "Hai bên đã có thứ tự (index)", "Phải sort cả hai bên"],
        why: "Mỗi bảng chỉ cần quét một lần; thứ tự đạt được bằng bước sort hoặc quét theo index trên khoá join (https://www.postgresql.org/docs/current/planner-optimizer.html).",
      },
    ],
  },
  points: [
    {
      t: "**Số dòng ước lượng quyết định thuật toán.** Thống kê cũ làm ước lượng thấp, optimizer chọn nested loop cho tập lớn.",
      why: "Nested loop chỉ rẻ khi bảng ngoài thật sự nhỏ, vì bảng trong bị tra một lần cho mỗi dòng ngoài. So `rows` với `actual rows` trong `EXPLAIN ANALYZE`. Cột tương quan và `CREATE STATISTICS`: xem EXPLAIN & Query Tuning.",
    },
    {
      t: "**Hash join bị giới hạn bộ nhớ** bởi `work_mem` × `hash_mem_multiplier`; vượt mức đó thì phần dư ghi ra file tạm trên đĩa.",
      why: "Mặc định `work_mem` là 4MB và `hash_mem_multiplier` là 2.0 (https://www.postgresql.org/docs/current/runtime-config-resource.html). Mỗi phép sort hoặc hash trong một query được dùng chừng đó, nên tăng `work_mem` cho cả server có thể gây thiếu RAM khi nhiều session chạy cùng lúc.",
    },
  ],
  sections: [
    {
      title: "Optimizer chọn plan",
      intro: "Bốn bước nối tiếp trong planner của PostgreSQL; bước sau dùng ước lượng của bước trước.",
      flow: true,
      points: [
        { t: "**Sinh đường đọc từng bảng** — seq scan, cộng index scan cho mỗi index dùng được.", why: "Planner tạo plan quét cho từng relation trước, rồi mới xét join (https://www.postgresql.org/docs/current/planner-optimizer.html)." },
        { t: "**Ước lượng số dòng** mỗi bước bằng thống kê cột.", why: "Thống kê nằm trong `pg_statistic`, do `ANALYZE` cập nhật và luôn gần đúng (https://www.postgresql.org/docs/current/planner-stats.html). Ước lượng sai một bậc thì mọi cost phía sau sai theo." },
        { t: "**Xét thuật toán, thứ tự join** — nested loop, hash, merge cho từng cặp bảng.", why: "Planner ưu tiên ghép hai bảng có điều kiện join trong `WHERE`; cặp không có điều kiện chỉ xét khi không còn cách khác (https://www.postgresql.org/docs/current/planner-optimizer.html)." },
        { t: "**Giữ plan có cost ước lượng thấp nhất**; nhiều bảng quá thì tìm bằng heuristic.", why: "Từ `geqo_threshold` (mặc định 12) bảng trở lên, planner dùng tìm kiếm di truyền thay vì xét gần đủ các thứ tự. `join_collapse_limit` (mặc định 8) giới hạn số mục được sắp lại; đặt 1 thì giữ đúng thứ tự `JOIN` bạn viết (https://www.postgresql.org/docs/current/runtime-config-query.html). Plan rẻ trên giấy vẫn đắt thật nếu bước 2 sai." },
      ],
    },
    {
      title: "Ví dụ: so plan và kiểm tra thống kê (PostgreSQL)",
      code: {
        lang: "sql",
        lines: [
          ["EXPLAIN ANALYZE SELECT * FROM orders o JOIN customers c ON c.id = o.customer_id;", "Xem node Join và so rows ước lượng với actual"],
          ["SET enable_hashjoin = off;", "Chỉ để thử trong session: không cấm hẳn, chỉ ngăn planner chọn"],
          "EXPLAIN ANALYZE SELECT * FROM orders o JOIN customers c ON c.id = o.customer_id;",
          "RESET enable_hashjoin;",
          ["ANALYZE orders;", "Cập nhật thống kê"],
          "SELECT attname, n_distinct, most_common_vals FROM pg_stats WHERE tablename = 'orders';",
        ],
      },
    },
  ],
  tips: [
    "Gặp truy vấn chậm, so `rows` ước lượng với `actual rows` trước; lệch cả bậc độ lớn thì sửa thống kê, đừng vội ép plan.",
  ],
  cards: [
    ["Khi nào hash join nhanh hơn nested loop?", "Khi bảng trong không có index và cả hai bảng lớn: nested loop quét lại bảng trong cho mỗi dòng ngoài."],
    ["Vì sao join thêm bảng có thể làm plan tệ đột ngột?", "Số thứ tự join tăng rất nhanh; từ `geqo_threshold` bảng trở lên planner bỏ tìm kiếm đầy đủ, chuyển sang heuristic."],
    ["Merge join cần gì?", "Hai bên được sắp theo khoá join, bằng bước sort hoặc quét qua index trên khoá đó."],
  ],
});
