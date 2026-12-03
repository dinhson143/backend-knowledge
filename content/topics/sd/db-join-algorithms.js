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
      t: "**Optimizer** sinh các đường đọc từng bảng, rồi chọn thuật toán và thứ tự join, và giữ plan có chi phí ước lượng thấp nhất.",
      why: "Nó ưu tiên ghép hai bảng có điều kiện join trong `WHERE`; cặp không có điều kiện chỉ xét khi không còn lựa chọn khác.",
    },
    {
      t: "**Số dòng ước lượng quyết định thuật toán.** Thống kê cũ làm ước lượng thấp, optimizer chọn nested loop cho tập lớn.",
      why: "Thống kê cột nằm trong `pg_statistic` do `ANALYZE` cập nhật và luôn gần đúng (https://www.postgresql.org/docs/current/planner-stats.html). So `rows` với `actual rows` trong `EXPLAIN ANALYZE`. Cột tương quan và `CREATE STATISTICS`: xem EXPLAIN & Query Tuning.",
    },
    {
      t: "**Join nhiều bảng làm số thứ tự join tăng rất nhanh.** Dưới `geqo_threshold` (mặc định 12) planner tìm gần đầy đủ, vượt thì dùng heuristic.",
      why: "`join_collapse_limit` (mặc định 8) giới hạn số mục được sắp lại; đặt 1 thì giữ đúng thứ tự `JOIN` bạn viết.",
    },
  ],
  sections: [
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
    ["Vì sao join thêm bảng có thể làm plan tệ đột ngột?", "Số thứ tự join tăng rất nhanh, vượt `geqo_threshold` thì planner dùng heuristic; sai số ước lượng còn nhân lên qua mỗi bước join."],
    ["Merge join cần gì?", "Hai bên được sắp theo khoá join, bằng bước sort hoặc quét qua index trên khoá đó."],
  ],
});
