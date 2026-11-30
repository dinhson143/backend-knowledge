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
  points: [
    {
      t: "**Inverted index** — map từ sang danh sách document chứa nó: `{\"word1\": [doc1, doc2], ...}`.",
      why: "B-Tree chỉ tìm theo prefix của cả cột. Query nhiều từ là giao/hợp các posting list đã sắp sẵn.",
    },
    "**Tokenization** — tách văn bản thành từ: 'iPhone 15 Pro Max' thành `iphone`, `15`, `pro`, `max`. Query đi qua cùng analyzer nên hai bên khớp.",
    "**Stemming** — đưa từ về gốc: “running”, “runs” thành “run”, cả lúc index lẫn lúc query.",
    {
      t: "**Fuzzy search** — khớp gần đúng theo edit distance, chịu lỗi chính tả.",
      why: "'iphnoe' cách 'iphone' 1–2 phép sửa. Term dictionary dạng automaton nên không so với từng term.",
    },
    "**Scaling** — shard index ra nhiều node, query fan-out rồi gộp top kết quả; replica vừa dự phòng vừa nhân năng lực đọc.",
    {
      t: "+ Đồng bộ từ DB chính sang index qua **CDC**, nên search là eventual consistent.",
      why: "CDC đọc WAL/binlog, tránh dual-write lệch. Cộng refresh interval ~1s của ES, vừa ghi xong chưa tìm thấy ngay.",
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
