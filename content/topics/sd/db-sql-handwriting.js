BK.topic({
  id: "db-sql-handwriting",
  track: "sd",
  section: "sd-core",
  title: "Viết SQL tay",
  goal: "Viết join, group by, window function cho câu hỏi phỏng vấn",
  needs: ["core-db"],
  tldr: {
    t: "Nhớ **thứ tự chạy**: FROM/JOIN, WHERE, GROUP BY, HAVING, SELECT, ORDER BY, LIMIT. \"Top N mỗi nhóm\" dùng **window function** trong subquery rồi lọc ở ngoài.",
    why: "Mỗi bước chỉ thấy kết quả của bước trước, nên WHERE không dùng được alias hay window function của SELECT (https://www.postgresql.org/docs/current/sql-select.html).",
  },
  story: {
    problem: "Đề \"top 2 lương mỗi phòng ban\" mà viết `GROUP BY` thì chỉ lấy được một dòng mỗi nhóm.",
    idea: "Window function tính trên nhóm nhưng giữ nguyên từng dòng, nên xếp hạng được trong nhóm.",
    tradeoff: "Phải bọc thêm một tầng subquery hoặc CTE để lọc theo hạng.",
  },
  diagrams: [
    {
      src: "content/svg/db-sql-handwriting-window-top-n.svg",
      caption: "Năm dòng lương trong một phòng ban cho thấy row_number, rank và dense_rank khác nhau ở chỗ đồng hạng, và rnk phải tính ở subquery rồi lọc ở query ngoài.",
      source: "https://www.postgresql.org/docs/current/functions-window.html",
    },
  ],
  table: {
    head: ["Mệnh đề", "Lọc gì", "Bẫy"],
    rows: [
      ["WHERE", "Từng dòng, trước khi gom nhóm", "Không dùng được aggregate"],
      {
        cells: ["HAVING", "Từng nhóm, sau khi gom", "Không dùng alias của SELECT"],
        why: "Alias chỉ dùng được ở ORDER BY và GROUP BY; ở WHERE, HAVING phải viết lại biểu thức (https://www.postgresql.org/docs/current/sql-select.html).",
      },
      {
        cells: ["ON của LEFT JOIN", "Trước khi nối", "Chuyển sang WHERE là mất dòng NULL"],
        why: "Điều kiện ở WHERE chạy sau khi nối, loại luôn dòng được thêm vì không khớp; với INNER JOIN thì không khác (https://www.postgresql.org/docs/current/queries-table-expressions.html).",
      },
      ["Window function", "Không lọc; thêm cột", "Chỉ được ở SELECT và ORDER BY"],
    ],
  },
  points: [
    {
      t: "**LEFT JOIN** giữ mọi dòng bảng trái; dòng không khớp có NULL ở cột bảng phải. Đếm bằng `COUNT(e.id)`, không phải `COUNT(*)`.",
      why: "`COUNT(*)` đếm cả dòng NULL đó thành 1. `COUNT(cột)` bỏ qua NULL nên phòng không có nhân viên ra 0.",
    },
    {
      t: "**GROUP BY**: cột trong SELECT phải nằm trong GROUP BY, trong aggregate, hoặc phụ thuộc hàm vào khoá chính đã group.",
      why: "Mỗi nhóm chỉ ra một dòng, nên cột không thuộc ba loại đó không có một giá trị duy nhất để in (https://www.postgresql.org/docs/current/queries-table-expressions.html).",
    },
    {
      t: "`row_number` đánh số liên tục; **`rank`** cho đồng hạng rồi nhảy số; **`dense_rank`** đồng hạng không nhảy.",
      why: "Đề \"top 2 mức lương\" khi có đồng lương thì chọn sai hàm là trả sai số dòng. Hỏi lại người phỏng vấn cách xử lý đồng hạng (https://www.postgresql.org/docs/current/functions-window.html).",
    },
    "**`lag` / `lead`** lấy giá trị dòng trước, sau trong partition: so sánh với tháng trước, tính khoảng cách giữa hai sự kiện.",
    {
      t: "**`NOT IN` gặp NULL** trong subquery thì ra NULL, không ra true, nên query trả rỗng. Dùng `NOT EXISTS`.",
      why: "`x NOT IN (1, NULL)` là `x <> 1 AND x <> NULL`; vế sau là NULL nên không bao giờ ra true (https://www.postgresql.org/docs/current/functions-subquery.html).",
    },
    {
      t: "**FULL JOIN** giữ mọi dòng của cả hai bảng; **CROSS JOIN** ghép mọi cặp dòng.",
      why: "CROSS JOIN 1000 dòng với 1000 dòng ra một triệu dòng, nên quên điều kiện join là nổ kết quả (https://www.postgresql.org/docs/current/queries-table-expressions.html).",
    },
    "**`last_value`** với frame mặc định chỉ nhìn tới dòng hiện tại; cần `ROWS BETWEEN UNBOUNDED PRECEDING AND UNBOUNDED FOLLOWING`.",
  ],
  sections: [
    {
      title: "Ví dụ: ba câu hay gặp",
      code: {
        lang: "sql",
        lines: [
          "-- emp(id, name, dept_id, salary), dept(id, name)",
          ["-- 1. Top 2 mức lương mỗi phòng ban", "Đồng lương thì lấy hết, nên dùng dense_rank."],
          "SELECT dept_id, name, salary",
          "FROM (",
          "  SELECT dept_id, name, salary,",
          "         dense_rank() OVER (PARTITION BY dept_id ORDER BY salary DESC) AS rnk",
          "  FROM emp",
          ") AS ranked",
          ["WHERE rnk <= 2;", "Lọc ở tầng ngoài vì WHERE không chứa được window function."],
          "",
          "-- 2. Số nhân viên mỗi phòng, kể cả phòng trống",
          "SELECT d.name, COUNT(e.id) AS n",
          "FROM dept d",
          "LEFT JOIN emp e ON e.dept_id = d.id",
          ["GROUP BY d.id, d.name;", "Phòng trống ra 0."],
          "",
          "-- 3. Phòng có từ 2 nhân viên",
          "SELECT d.name, COUNT(*) AS n",
          "FROM dept d",
          "JOIN emp e ON e.dept_id = d.id",
          "GROUP BY d.id, d.name",
          ["HAVING COUNT(*) >= 2;", "Viết lại aggregate, không dùng alias `n`."],
        ],
      },
    },
  ],
  tips: [
    "Trước khi viết, hỏi: đồng hạng xử lý sao, nhóm rỗng có cần hiện không, NULL có trong dữ liệu không.",
  ],
  cards: [
    ["Vì sao `NOT IN (subquery)` có thể trả rỗng?", "Subquery chứa NULL thì `x <> NULL` ra NULL, cả điều kiện không bao giờ true. Dùng `NOT EXISTS`."],
    ["Vì sao không lọc `rank` ngay ở WHERE?", "WHERE chạy trước SELECT, và window function chỉ được dùng ở SELECT và ORDER BY."],
    ["`rank` khác `dense_rank`?", "Hai người đồng hạng 2: `rank` cho người sau hạng 4, `dense_rank` cho hạng 3."],
  ],
});
