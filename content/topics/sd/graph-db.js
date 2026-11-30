BK.topic({
  id: "graph-db",
  track: "sd",
  section: "sd-tech",
  title: "Graph Database",
  goal: "Quyết định khi nào quan hệ nhiều bậc cần graph database thay vì join đệ quy trong SQL",
  needs: ["core-db", "data-modeling"],
  tldr: {
    t: "**Graph database** lưu dữ liệu thành **node**, **relationship** và **property**; quan hệ là dữ liệu hạng nhất. Hợp khi câu hỏi đi theo chuỗi quan hệ nhiều bậc, không biết trước độ sâu.",
    why: "Quan hệ trong SQL chỉ ngầm hiểu qua khoá ngoại và bảng nối, nên mỗi bậc là một join; graph database dò quan hệ trực tiếp.",
  },
  story: {
    problem: "Truy vấn \"người có quan hệ tới người này qua tối đa bốn bước\" thành một chuỗi join khó viết và khó chạy nhanh.",
    idea: "Lưu mối quan hệ cùng node mà nó nối, rồi viết truy vấn bằng mẫu đồ thị.",
    tradeoff: "Ghi chỉ đi qua một writer nên mở rộng ghi khó hơn mở rộng đọc.",
  },
  table: {
    head: ["", "SQL (join, `WITH RECURSIVE`)", "Graph database"],
    rows: [
      {
        cells: ["Quan hệ lưu thế nào", "Khoá ngoại, bảng nối", "Relationship có type, hướng, property"],
        why: "Quan hệ trong database quan hệ chỉ ngầm hiểu qua khoá ngoại và bảng nối; Cypher coi node và relationship đều là phần tử hạng nhất (https://neo4j.com/docs/getting-started/cypher/).",
      },
      {
        cells: ["Truy vấn nhiều bậc", "Join lặp hoặc CTE đệ quy", "Mẫu `MATCH` đồ thị"],
        why: "Neo4j nêu graph database không dùng JOIN vì lưu quan hệ cạnh node (https://neo4j.com/docs/getting-started/get-started-with-neo4j/graph-database/).",
      },
      {
        cells: ["Vòng lặp trong dữ liệu", "Tự chặn bằng `CYCLE`", "Do engine xử lý"],
        why: "Với `WITH RECURSIVE`, `UNION` bỏ trùng chỉ chặn được một số vòng; mệnh đề `CYCLE` theo dõi đường đi để dừng (https://www.postgresql.org/docs/current/queries-with.html).",
      },
    ],
  },
  points: [
    {
      t: "**Property graph**: node có nhãn (label) và property; relationship có hướng, đúng một type và cũng có property.",
      why: "Mô hình giống phác thảo trên bảng trắng, nên gần với cách miêu tả nghiệp vụ.",
    },
    {
      t: "**Cypher** là ngôn ngữ truy vấn khai báo theo mẫu: ngoặc tròn cho node, ngoặc vuông cho relationship, `MATCH` biến mẫu thành truy vấn.",
      why: "Không ghi hướng thì mẫu khớp cả hai chiều, có thể trả cùng một kết quả hai lần và ảnh hưởng hiệu năng.",
    },
    {
      t: "**`WITH RECURSIVE` trong SQL** đủ cho đồ thị nhỏ hoặc vài bậc: phần không đệ quy tạo bảng làm việc, phần đệ quy chạy lặp tới khi không ra dòng mới.",
      why: "Với dữ liệu có vòng phải dùng `CYCLE` hoặc cột đường đi, nếu không truy vấn lặp mãi.",
    },
    {
      t: "**Ghi chỉ đi qua một writer**: trong cụm Neo4j chỉ primary được ghi, và đồng bộ qua Raft tới các primary khác trước khi commit.",
      why: "Thêm primary làm ghi chậm hơn vì phải liên lạc nhiều server; tối đa 11 primary (https://neo4j.com/docs/operations-manual/current/clustering/introduction/).",
    },
    {
      t: "**Secondary chỉ thêm khả năng đọc**: sao chép bất đồng bộ qua log giao dịch, có thể tụt hậu, tối đa 20 secondary mỗi database.",
      why: "Vì vậy scale ngang ghi khó: thêm máy tăng đọc, không tăng ghi.",
    },
  ],
  sections: [
    {
      title: "Ví dụ: cùng một ý, hai ngôn ngữ",
      code: {
        lang: "cypher",
        lines: [
          ["MATCH p = (sally:Person {name: \"Sally\"})-[r:LIKES]->(t:Technology {type: \"Graphs\"})", "Cypher: một mẫu"],
          "RETURN p",
        ],
      },
    },
    {
      title: "Duyệt đồ thị bằng SQL, có chặn vòng",
      code: {
        lang: "sql",
        lines: [
          "WITH RECURSIVE search_graph(id, link, data, depth) AS (",
          "    SELECT g.id, g.link, g.data, 1 FROM graph g",
          "  UNION ALL",
          "    SELECT g.id, g.link, g.data, sg.depth + 1",
          "    FROM graph g, search_graph sg WHERE g.id = sg.link",
          ") CYCLE id SET is_cycle USING path",
          ["SELECT * FROM search_graph;", "is_cycle bật khi id lặp trên đường đi"],
        ],
      },
    },
  ],
  tips: [
    "Gợi ý \"bạn của bạn\" ở một hai bậc thì join có index thường đủ; nêu graph database khi độ sâu không biết trước.",
  ],
  cards: [
    ["Gợi ý \"bạn của bạn\" có cần graph database?", "Một hai bậc thì join có index đủ; nhiều bậc, độ sâu không biết trước thì graph database hợp hơn."],
    ["Graph database scale ngang khó vì sao?", "Ghi chỉ qua một writer; thêm secondary chỉ tăng đọc, thêm primary làm ghi chậm hơn."],
    ["SQL duyệt đồ thị có vòng thế nào?", "`WITH RECURSIVE` kèm `CYCLE` để theo dõi đường đi và dừng khi id lặp."],
  ],
});
