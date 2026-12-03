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
            why: "Query fan-out tới các shard rồi gộp top kết quả. Chọn số shard và routing: xem Elasticsearch Deep Dive.",
          },
          {
            cells: ["Đồng bộ qua CDC", "Index lấy dữ liệu từ DB chính qua CDC, nên search là eventual consistent."],
            why: "CDC đọc WAL/binlog nên tránh dual-write lệch. Cộng thêm refresh của ES (mặc định 1 giây), vừa ghi xong chưa tìm thấy ngay.",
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
      t: "**Chặn kết quả bùng nổ** — từ khoá phổ biến khớp hàng triệu dòng; giới hạn số ứng viên rồi mới xếp hạng.",
      why: "Xếp hạng toàn bộ tập khớp tốn thời gian tỉ lệ với số dòng khớp, dễ timeout. Cần xếp hạng relevance, stemming hay fuzzy thì chuyển sang Elasticsearch.",
    },
  ],
  cards: [
    [
      "Vì sao `LIKE '%x%'` chậm mà inverted index nhanh?",
      "B-Tree chỉ tìm theo prefix nên `LIKE '%x%'` quét cả bảng. Inverted index tra thẳng từ khoá ra danh sách document.",
    ],
    [
      "Vừa ghi DB xong, vì sao search chưa thấy?",
      "Index đồng bộ qua CDC rồi refresh định kỳ (mặc định 1 giây), nên search là eventual consistent.",
    ],
    [
      "Khi nào `pg_trgm` đủ, khi nào cần Elasticsearch?",
      "`pg_trgm` đủ cho tìm substring trong vài bảng. Cần xếp hạng relevance, stemming, fuzzy trên tập lớn thì dùng Elasticsearch.",
    ],
  ],
});
