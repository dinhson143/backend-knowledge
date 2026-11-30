BK.topic({
  id: "db-join-algorithms",
  track: "sd",
  section: "sd-core",
  title: "Join Algorithms & Query Optimizer",
  goal: "Giải thích nested loop, hash join, merge join và vì sao optimizer chọn sai plan",
  needs: ["db-query-tuning", "indexing"],
  tldr: {
    t: "Database nối hai bảng bằng một trong ba thuật toán: **nested loop**, **hash join**, **merge join**. **Optimizer** ước lượng chi phí từng plan bằng thống kê và chọn plan rẻ nhất.",
    why: "Chi phí tuỳ số dòng thật; thống kê sai thì ước lượng sai, và plan tưởng rẻ hoá ra rất đắt.",
  },
  story: {
    problem: "Cùng một truy vấn join chạy 20 ms hôm qua, hôm nay chạy 40 giây dù code không đổi.",
    idea: "Optimizer chọn thuật toán join và thứ tự join theo số dòng ước lượng, nên bạn đọc plan bằng chính con số đó.",
    tradeoff: "Thống kê chỉ là mẫu gần đúng; càng nhiều bảng join, optimizer càng phải tìm kiếm gần đúng.",
  },
  table: {
    head: ["Thuật toán", "Cách chạy", "Hợp khi", "Hỏng khi"],
    rows: [
      {
        cells: ["Nested loop", "Mỗi dòng bảng ngoài, tra bảng trong", "Bảng ngoài nhỏ, bảng trong có index", "Bảng trong quét tuần tự"],
        why: "Bảng phải được quét một lần cho mỗi dòng bên trái; nếu quét bảng phải bằng index scan thì đây là chiến lược tốt (https://www.postgresql.org/docs/current/planner-optimizer.html).",
      },
      {
        cells: ["Hash join", "Nạp một bảng vào hash table, dò bảng kia", "Join bằng `=`, không cần thứ tự", "Hash table vượt bộ nhớ"],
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
      t: "**Số dòng ước lượng quyết định tất cả.** Thống kê cột lưu trong `pg_statistic` do `ANALYZE` cập nhật, và luôn chỉ gần đúng.",
      why: "Số dòng và số trang của bảng trong `pg_class` không cập nhật tức thì nên thường hơi cũ; planner chỉ co giãn theo kích thước vật lý hiện tại.",
    },
    {
      t: "**Thống kê cũ làm plan sai.** Sau khi nạp hàng loạt, ước lượng vẫn thấp: optimizer chọn nested loop cho một tập thật sự lớn.",
      why: "Chạy `ANALYZE` hoặc để auto-analyze làm việc; so `rows` ước lượng với `actual rows` trong `EXPLAIN ANALYZE`.",
    },
    {
      t: "**Hai cột tương quan** (thành phố và mã bưu chính) khiến planner nhân hai độ chọn lọc và ước lượng quá thấp.",
      why: "`CREATE STATISTICS ... (dependencies)` cho planner biết sự phụ thuộc; chỉ áp dụng cho điều kiện bằng hằng số.",
    },
    {
      t: "**Join nhiều bảng làm số thứ tự join tăng rất nhanh.** Dưới `geqo_threshold` (mặc định 12 mục `FROM`) planner tìm gần như đầy đủ, vượt ngưỡng thì dùng heuristic.",
      why: "`join_collapse_limit` (mặc định 8) giới hạn số mục được sắp lại; đặt 1 thì giữ đúng thứ tự `JOIN` bạn viết.",
    },
    "Join hai bảng lớn không index: hash join (hoặc merge join sau khi sort cả hai) thường thắng nested loop, vì nested loop quét lại bảng trong cho mỗi dòng ngoài.",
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
    ["Thống kê cũ làm plan sai thế nào?", "Số dòng ước lượng thấp hơn thật nên optimizer chọn nested loop cho tập lớn; `ANALYZE` sửa lại ước lượng."],
    ["Merge join cần gì?", "Hai bên được sắp theo khoá join, bằng bước sort hoặc quét qua index trên khoá đó."],
  ],
});
