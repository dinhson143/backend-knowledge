BK.topic({
  id: "search",
  track: "sd",
  section: "sd-tech",
  title: "Full-text Search",
  goal: "Thêm tìm kiếm full-text bằng inverted index thay cho `LIKE '%x%'`",
  needs: ["indexing"],
  tldr: {
    t: "Chọn theo nhu cầu: `LIKE 'x%'` cho prefix, **`pg_trgm`** cho substring, **full-text của Postgres** cho từ khoá có xếp hạng, **engine riêng** khi relevance là tính năng chính.",
    why: "Postgres docs nêu ba thiếu sót của `LIKE`: không hiểu biến thể của từ, không xếp hạng, không có index nên quét mọi document (https://www.postgresql.org/docs/current/textsearch-intro.html). Mỗi bậc sau giải thêm một thiếu sót và tốn thêm chi phí vận hành.",
  },
  story: {
    problem: "`LIKE '%phone%'` quét cả bảng, không khớp 'phones', không biết kết quả nào liên quan hơn.",
    idea: "Bắt đầu bằng giải pháp rẻ nhất trong DB đang có, chỉ thêm engine riêng khi nhu cầu vượt quá.",
    tradeoff: "Engine riêng mạnh nhất nhưng thêm một hệ, một pipeline đồng bộ và độ trễ dữ liệu.",
  },
  sections: [
    {
      title: "Inverted index: từ ra document",
      intro: "Lúc ghi dựng bảng tra từ sang document; lúc tìm tra thẳng từ khoá thay vì đọc văn bản.",
      flow: true,
      points: [
        {
          t: "**Phân tích văn bản** — tách thành token rồi chuẩn hoá: chữ thường, đưa từ về gốc (stemming).",
          why: "Analyzer là bộ luật của cả quá trình, ví dụ 'Quick' thành 'quick', 'foxes' thành 'fox' (https://www.elastic.co/docs/manage-data/data-store/text-analysis). 'iPhone 15 Pro Max' thành `iphone`, `15`, `pro`, `max`.",
        },
        {
          t: "**Dựng posting list** — mỗi từ trỏ tới danh sách document chứa nó.",
          why: "GIN của Postgres là inverted index: mỗi lexeme một mục, kèm danh sách dòng khớp đã nén (https://www.postgresql.org/docs/current/textsearch-indexes.html). B-Tree chỉ tìm theo đầu giá trị nên không làm được việc này.",
        },
        {
          t: "**Phân tích query như lúc ghi** — query đi qua cùng analyzer, nên 'phones' khớp document chứa 'phone'.",
          why: "Hai bên khác luật thì không khớp: ví dụ của Postgres, `tsvector` chưa chuẩn hoá giữ 'rats' nên không khớp query 'rat' (https://www.postgresql.org/docs/current/textsearch-intro.html).",
        },
        {
          t: "**Kết hợp posting list** — AND lấy giao, OR lấy hợp các danh sách của từ trong query.",
          why: "Chỉ đọc danh sách của vài từ trong query, không đọc document khác. Postgres có thêm `<->` để khớp cụm từ theo vị trí.",
        },
        {
          t: "**Xếp hạng tập khớp** — tính điểm relevance rồi trả top K; giới hạn số ứng viên trước khi xếp.",
          why: "Từ phổ biến khớp hàng triệu document, và xếp hạng phải đọc từng document khớp. Postgres docs nói chi phí này gần như không tránh được (https://www.postgresql.org/docs/current/textsearch-controls.html). Xem Search Relevance & Ranking Metrics để đo thứ hạng tốt tới đâu.",
        },
      ],
    },
    {
      title: "Xếp hạng BM25",
      intro: "BM25 là cách tính điểm mặc định của Elasticsearch, thuộc họ TF/IDF.",
      table: {
        head: ["Thành phần", "Ý nghĩa"],
        rows: [
          {
            cells: ["IDF", "Từ hiếm trong cả tập nặng điểm hơn từ phổ biến."],
            why: "Khớp 'neutrino' nói nhiều về độ liên quan hơn khớp 'the'. Nguồn: https://www.elastic.co/docs/reference/elasticsearch/index-settings/similarity",
          },
          {
            cells: ["TF bão hoà (`k1`, mặc định 1,2)", "Từ lặp lại nhiều lần thì điểm tăng chậm dần."],
            why: "`k1` quyết định điểm ngừng tăng nhanh tới đâu, nên nhồi một từ khoá trăm lần không đẩy được document lên đầu.",
          },
          {
            cells: ["Chuẩn hoá độ dài (`b`, mặc định 0,75)", "Field ngắn khớp được điểm cao hơn field dài."],
            why: "`b` quyết định độ dài document ảnh hưởng mạnh tới đâu. Khớp trong tiêu đề năm từ đáng tin hơn khớp trong bài năm nghìn từ.",
          },
        ],
      },
    },
    {
      title: "Chọn giải pháp tìm kiếm",
      table: {
        head: ["Giải pháp", "Làm được", "Giới hạn", "Chọn khi"],
        rows: [
          {
            cells: ["`LIKE 'abc%'` + B-Tree", "Tìm theo đầu chuỗi bằng index.", "`LIKE '%abc'` không dùng được B-Tree.", "Autocomplete theo tên, mã."],
            why: "Postgres chỉ dùng B-Tree cho `LIKE` khi pattern là hằng và neo ở đầu chuỗi. Locale khác C cần operator class riêng (https://www.postgresql.org/docs/current/indexes-types.html).",
          },
          {
            cells: ["`pg_trgm` + GIN", "Tìm substring, `ILIKE`, độ giống chuỗi.", "Không đưa từ về gốc, không xếp hạng theo từ.", "Tìm substring trên vài bảng."],
            why: "Index tách chuỗi thành trigram nên pattern không cần neo đầu. Pattern quá ngắn không trích được trigram sẽ quét cả index (https://www.postgresql.org/docs/current/pgtrgm.html). Index kiểu `(tenant_id, col gin_trgm_ops)` cần extension `btree_gin`.",
          },
          {
            cells: ["Full-text Postgres (`tsvector` + GIN)", "Tách từ, chuẩn hoá, xếp hạng bằng `ts_rank`.", "Xếp hạng chậm khi khớp quá nhiều dòng.", "Tìm từ khoá trong DB đang có."],
            why: "Cột `tsvector` dạng stored generated column tự cập nhật theo cột nguồn (https://www.postgresql.org/docs/current/textsearch-tables.html). `ts_rank` phải đọc `tsvector` của từng dòng khớp, có thể chậm vì I/O (https://www.postgresql.org/docs/current/textsearch-controls.html).",
          },
          {
            cells: ["Engine riêng (Elasticsearch, OpenSearch)", "BM25, fuzzy, facet, scale ngang bằng shard.", "Thêm một hệ và pipeline đồng bộ; search trễ DB.", "Relevance là tính năng chính, tập lớn."],
            why: "Shard, refresh, mapping và cách đồng bộ: xem Elasticsearch Deep Dive. Một query chạy trên nhiều shard thế nào: xem Distributed Search: query & fetch.",
          },
        ],
      },
    },
  ],
  points: [
    {
      t: "**Index là bản sao phụ** — DB giữ dữ liệu gốc; index ở engine riêng đồng bộ từ DB nên search trễ vài giây.",
      why: "App ghi cả hai nơi thì một lần ghi lỗi là lệch mãi. Full-text trong Postgres nằm cùng bảng nên không có độ trễ này. Chọn CDC hay outbox, refresh, version: xem Elasticsearch Deep Dive.",
    },
    {
      t: "**Fuzzy search** — khớp gần đúng theo edit distance để chịu lỗi chính tả.",
      why: "Edit distance Levenshtein đếm phép thay, xoá, chèn một ký tự hoặc đổi chỗ hai ký tự kề nhau. Elasticsearch mở rộng tối đa 50 term mặc định (`max_expansions`) để giữ query nhanh (https://www.elastic.co/docs/reference/query-languages/query-dsl/query-dsl-fuzzy-query). Sửa chính tả, synonym và tìm không dấu: xem Query Understanding & Analyzer.",
    },
  ],
  cards: [
    [
      "Vì sao `LIKE '%x%'` chậm mà inverted index nhanh?",
      "B-Tree chỉ dùng được cho pattern neo đầu nên `LIKE '%x%'` quét cả bảng. Inverted index tra thẳng từ khoá ra danh sách document.",
    ],
    [
      "Khi nào `pg_trgm`, full-text Postgres, hay Elasticsearch?",
      "Substring: `pg_trgm`. Từ khoá có xếp hạng trong DB đang có: `tsvector` + GIN. Relevance, fuzzy, tập lớn: Elasticsearch.",
    ],
    [
      "BM25 xử lý một từ lặp trăm lần trong document thế nào?",
      "TF bão hoà theo `k1`: điểm tăng chậm dần, nên lặp từ khoá không đẩy document lên đầu.",
    ],
  ],
});
