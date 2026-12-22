BK.topic({
  id: "graph-db",
  track: "sd",
  section: "sd-tech",
  title: "Graph Database",
  goal: "Quyết định khi nào quan hệ nhiều bậc cần graph database thay vì join đệ quy trong SQL",
  needs: ["core-db"],
  tldr: {
    t: "**Graph database** lưu thành node, relationship, property; quan hệ là dữ liệu hạng nhất. Hợp khi truy vấn đi theo chuỗi quan hệ nhiều bậc, chưa biết độ sâu.",
    why: "Trong SQL mỗi bậc quan hệ là một join qua khoá ngoại hoặc bảng nối; graph database dò quan hệ trực tiếp từ node sang node.",
  },
  story: {
    problem: "Truy vấn \"người liên quan qua tối đa bốn bước\" thành chuỗi join khó viết và khó chạy nhanh.",
    idea: "Lưu mối quan hệ cùng node mà nó nối, rồi viết truy vấn bằng mẫu đồ thị.",
    tradeoff: "Ghi chỉ đi qua một writer nên mở rộng ghi khó hơn mở rộng đọc.",
  },
  diagrams: [
    {
      src: "content/svg/graph-db-model-cluster.svg",
      caption: "Property graph với truy vấn Cypher nhiều bậc, và cụm Neo4j: một leader nhận ghi, commit khi đa số primary xác nhận, secondary chỉ thêm khả năng đọc.",
      source: "https://neo4j.com/docs/operations-manual/current/clustering/introduction/",
    },
  ],
  table: {
    head: ["", "SQL (join, `WITH RECURSIVE`)", "Graph database"],
    rows: [
      {
        cells: ["Quan hệ lưu thế nào", "Khoá ngoại, bảng nối", "Relationship có type, hướng, property"],
        why: "Cypher coi node và relationship đều là phần tử hạng nhất (https://neo4j.com/docs/getting-started/cypher/).",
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
      t: "**GQL** là chuẩn ISO cho truy vấn property graph, ra năm 2024, ngang hàng với SQL; Cypher là nguồn đầu vào chính.",
      why: "Chuẩn mang số ISO/IEC 39075:2024, công bố ngày 12/4/2024 (https://webstore.iec.ch/en/publication/94107). Neo4j nêu GQL giống SQL ở kiểu dữ liệu và nhiều từ khoá, thêm cú pháp mẫu đồ thị, và Cypher bám sát chuẩn này (https://neo4j.com/blog/cypher-and-gql/gql-international-standard/). Học Cypher vì vậy không bị khoá vào một vendor.",
    },
    {
      t: "**`WITH RECURSIVE` trong SQL** đủ cho đồ thị nhỏ hoặc vài bậc.",
      why: "Phần không đệ quy tạo bảng làm việc, phần đệ quy chạy lặp tới khi không ra dòng mới (https://www.postgresql.org/docs/current/queries-with.html). Dữ liệu có vòng thì phải chặn bằng `CYCLE`, nếu không truy vấn lặp mãi.",
    },
  ],
  sections: [
    {
      title: "Một lệnh ghi trong cụm Neo4j",
      flow: true,
      points: [
        {
          t: "**Lệnh ghi tới leader** — mỗi database có đúng một primary được bầu làm leader nhận ghi.",
          why: "Một writer giữ thứ tự ghi đơn giản, nhưng cũng là trần của throughput ghi (https://neo4j.com/docs/operations-manual/current/clustering/introduction/).",
        },
        {
          t: "**Leader gửi giao dịch** tới các primary còn lại.",
          why: "Thêm primary làm ghi chậm hơn vì leader phải liên lạc với nhiều server hơn; tối đa 11 primary (https://neo4j.com/docs/operations-manual/current/clustering/introduction/).",
        },
        {
          t: "**Đa số primary xác nhận** thì giao dịch được commit.",
          why: "Chịu được F primary hỏng cần M = 2F + 1 primary; mất đa số thì không commit được lệnh ghi nào (https://neo4j.com/docs/operations-manual/current/clustering/introduction/).",
        },
        {
          t: "**Secondary kéo log giao dịch** bất đồng bộ và phục vụ đọc.",
          why: "Secondary không tham gia commit nên có thể tụt hậu; tối đa 20 secondary mỗi database. Thêm secondary tăng đọc, không tăng ghi.",
        },
      ],
    },
    {
      title: "Ví dụ Cypher: một mẫu là một truy vấn",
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
  cards: [
    ["Gợi ý \"bạn của bạn\" có cần graph database?", "Một hai bậc thì join có index đủ; nhiều bậc, độ sâu không biết trước thì graph database hợp hơn."],
    ["Graph database scale ngang khó vì sao?", "Ghi chỉ qua một writer; thêm secondary chỉ tăng đọc, thêm primary làm ghi chậm hơn."],
    ["SQL duyệt đồ thị có vòng thế nào?", "`WITH RECURSIVE` kèm `CYCLE` để theo dõi đường đi và dừng khi id lặp."],
  ],
});
