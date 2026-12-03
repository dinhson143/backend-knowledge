BK.topic({
  id: "search",
  track: "sd",
  section: "sd-tech",
  title: "Full-text Search",
  goal: "Thêm tìm kiếm full-text bằng inverted index thay cho `LIKE '%x%'`",
  needs: ["indexing"],
  tldr: {
    t: "Elasticsearch / OpenSearch dùng **inverted index** + tokenization + stemming để full-text search. Không dùng `LIKE '%x%'` trên DB chính.",
    why: "`LIKE '%x%'` không dùng được B-Tree nên thường full scan. `pg_trgm` tăng tốc được nhưng không có stemming hay xếp hạng (https://www.postgresql.org/docs/current/pgtrgm.html).",
  },
  story: {
    problem: "`LIKE '%phone%'` quét 100 triệu dòng mất vài giây, không khớp 'phones', không xếp hạng độ liên quan.",
    idea: "Tách từ và chuẩn hoá lúc ghi, xây index từ sang danh sách document, lúc tìm chỉ tra từ khoá.",
    tradeoff: "Thêm một hệ thống và pipeline đồng bộ; search trễ DB vài giây, không có transaction.",
  },
  sections: [
    {
      title: "Khái niệm cốt lõi",
      table: {
        head: ["Khái niệm", "Là gì"],
        rows: [
          {
            cells: ["Inverted index", "Map mỗi từ sang danh sách document chứa nó."],
            why: "Dạng `{\"word1\": [doc1, doc2], ...}`. B-Tree chỉ tìm theo prefix của cả cột. Query nhiều từ là giao hoặc hợp các posting list đã sắp sẵn.",
          },
          {
            cells: ["Tokenization", "Tách văn bản thành từ riêng để index."],
            why: "'iPhone 15 Pro Max' thành `iphone`, `15`, `pro`, `max`. Query đi qua cùng analyzer nên hai bên khớp.",
          },
          {
            cells: ["Stemming", "Đưa từ về gốc, ví dụ “running”, “runs” thành “run”."],
            why: "Áp dụng cả lúc index lẫn lúc query, nên các biến thể của một từ khớp nhau.",
          },
          {
            cells: ["Fuzzy search", "Khớp gần đúng theo edit distance, chịu lỗi chính tả."],
            why: "'iphnoe' cách 'iphone' 1–2 phép sửa. Term dictionary dạng automaton nên không so với từng term.",
          },
          {
            cells: ["Scaling", "Shard index ra nhiều node; replica nhân năng lực đọc."],
            why: "Query fan-out tới các shard rồi gộp top kết quả. Replica vừa dự phòng vừa nhân năng lực đọc.",
          },
          {
            cells: ["Đồng bộ qua CDC", "Index lấy dữ liệu từ DB chính qua CDC, nên search là eventual consistent."],
            why: "CDC đọc WAL/binlog, tránh dual-write lệch. Cộng refresh interval ~1s của ES, vừa ghi xong chưa tìm thấy ngay.",
          },
        ],
      },
    },
  ],
  points: [
    {
      t: "**Substring trong Postgres** — `pg_trgm` với GIN `gin_trgm_ops` phục vụ `LIKE '%x%'` và `ILIKE` khi chưa cần Elasticsearch.",
      why: "Index tách chuỗi thành trigram nên pattern không cần neo đầu. Pattern quá ngắn không trích được trigram sẽ thoái hoá thành quét cả index (https://www.postgresql.org/docs/current/pgtrgm.html). Index nhiều cột kiểu `(tenant_id, col gin_trgm_ops)` cần extension `btree_gin` cho cột thường.",
    },
    {
      t: "**Chặn kết quả bùng nổ** — từ khoá phổ biến có thể khớp hàng triệu dòng và gây timeout.",
      why: "Đặt `LIMIT` ứng viên cho mỗi nhánh (vài trăm đến 1000) rồi mới xếp hạng; nhánh khớp chính xác tách riêng, lấy trước với `LIMIT 1`. Cần xếp hạng, stemming hay fuzzy thì chuyển sang Elasticsearch.",
    },
  ],
  cards: [
    [
      "Inverted index là gì?",
      "Map mỗi từ tới danh sách document chứa nó, nên full-text search không phải quét toàn bộ.",
    ],
    [
      "Tokenization vs stemming?",
      "Tokenization tách văn bản thành từ; stemming rút từ về gốc để các biến thể khớp nhau.",
    ],
  ],
});
