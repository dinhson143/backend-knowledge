BK.sim({
  id: "n-plus-one",
  title: "GraphQL N+1 và DataLoader",
  topics: ["api-design"],
  scenario: "Client lấy 100 event, mỗi event kèm venue.",
  context: "Resolver con `venue` chạy **một lần cho mỗi phần tử** resolver cha `events` trả về và mặc định không biết các lần gọi anh em (https://graphql.org/learn/execution/). Theo dõi số query dưới Database: nó phải gần cố định, không tăng theo số dòng.",
  h: 260,
  nodes: [
    { id: "client", x: 95, y: 120, label: "Client" },
    { id: "gql", x: 415, y: 120, label: "GraphQL Server" },
    { id: "db", x: 705, y: 120, label: "Database", s: "0 query" },
  ],
  variants: [
    {
      name: "N+1",
      steps: [
        {
          note: "Client gửi query lồng nhau.",
          msgs: [["client", "gql", "events { venue { name } }"]],
          detail: "Với client đây chỉ là **1 round-trip** với query `events { venue { name } }`. Chi phí thật nằm ở cách server biến nó thành lệnh gọi DB.",
        },
        {
          note: "Resolver `events` chạy **1 query**.",
          msgs: [["gql", "db", "SELECT * FROM events"], ["db", "gql", "100 rows", "ok"]],
          set: { db: "1 query" },
          detail: "`SELECT * FROM events` trả 100 rows có cột `venue_id`, nhưng chưa ai lấy venue.",
        },
        {
          note: "Resolver `venue` chạy **riêng cho từng event**, thêm 100 query.",
          msgs: [
            {
              par: [
                ["gql", "db", "venue id=1", "warn"],
                ["gql", "db", "venue id=2", "warn"],
                ["gql", "db", "… id=100", "warn"],
              ],
            },
          ],
          set: { db: "101 query 🔥" },
          bad: ["db"],
          lesson: "N+1 là khi resolver con chạy một query cho mỗi dòng cha, nên N dòng sinh ra 1 + N query và số query tăng theo dữ liệu.",
          detail: "Resolver viết thẳng `SELECT * FROM venues WHERE id = ?` thành **101 query**: ~2ms mỗi query thì tuần tự chậm thêm vài trăm ms, song song thì chiếm 100 connection. Lỗi **im lặng** vì test với 3 event vẫn nhanh, chỉ lộ khi dữ liệu hoặc traffic tăng.",
        },
      ],
    },
    {
      name: "DataLoader",
      steps: [
        {
          note: "Client gửi query lồng nhau.",
          msgs: [["client", "gql", "events { venue { name } }"]],
          detail: "Cùng query; khác biệt nằm ở server, mỗi request có một instance **DataLoader** riêng cho venue.",
        },
        {
          note: "Resolver `events` chạy **1 query**.",
          msgs: [["gql", "db", "SELECT * FROM events"], ["db", "gql", "100 rows", "ok"]],
          set: { db: "1 query" },
          detail: "Phần này không đổi, DataLoader chỉ xử lý tầng con.",
        },
        {
          note: "DataLoader **gom** 100 lời gọi `load(venueId)` trong cùng một tick.",
          set: { gql: "batch: [1..100]" },
          detail: "Mỗi `venueLoader.load(parent.venueId)` trả Promise chưa resolve, key được thêm vào batch đang gom; tới cuối tick (`process.nextTick`) batch chứa `[1..100]` (https://github.com/graphql/dataloader). DataLoader còn **cache theo request** nên hai event cùng venue 5 chỉ gom `load(5)` một lần.",
        },
        {
          note: "Batch function chạy **một** query `IN (...)` cho cả 100 venue, rồi server trả dữ liệu cho client.",
          msgs: [
            ["gql", "db", "WHERE id IN (1..100)"],
            ["db", "gql", "100 venues", "ok"],
            ["gql", "client", "data", "ok"],
          ],
          set: { db: "2 query ✓" },
          good: ["db"],
          lesson: "DataLoader gom lời gọi thành batch và cache kết quả theo request.",
          detail: "**2 query** dù 100 hay 10.000 event, vì batch function chạy một lần `SELECT * FROM venues WHERE id IN (1..100)` và phải trả kết quả **đúng thứ tự, đúng số lượng** như mảng key. Cái giá: thêm một tầng code, cache chỉ sống trong một request, và `IN` quá dài cần chia batch (`maxBatchSize`).",
        },
      ],
    },
  ],
});
