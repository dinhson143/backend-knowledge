BK.topic({
  id: "query-understanding",
  track: "sd",
  section: "sd-tech",
  title: "Query Understanding & Analyzer",
  goal: "Sửa và mở rộng query trước khi tìm: synonym, sửa chính tả, analyzer cho tiếng Việt",
  needs: ["search", "elasticsearch"],
  tldr: {
    t: "**Query understanding** biến chữ người gõ thành query khớp được tài liệu: chuẩn hoá, sửa chính tả, mở rộng **synonym** rồi mới tìm. Tiếng Việt cần thêm luật cho **dấu** và từ nhiều âm tiết.",
    why: "Danh sách language analyzer dựng sẵn của Elasticsearch không có tiếng Việt (https://www.elastic.co/docs/reference/text-analysis/analysis-lang-analyzer). Tokenizer `standard` tách theo ranh giới từ của Unicode UAX #29, nên khoảng trắng giữa hai âm tiết cũng là ranh giới (https://www.elastic.co/docs/reference/text-analysis/analysis-standard-tokenizer).",
  },
  story: {
    problem: "User gõ \"iphon\", \"ca phe\", \"laptop\" mà tài liệu ghi \"iPhone\", \"cà phê\", \"máy tính xách tay\" nên kết quả rỗng.",
    idea: "Sửa và mở rộng query trước khi tìm, và phân tích query cùng tài liệu theo những luật khớp nhau.",
    tradeoff: "Mở rộng nhiều thì tìm được nhiều hơn nhưng lẫn kết quả sai; mỗi luật mới phải đo lại.",
  },
  diagrams: [
    {
      src: "content/svg/query-understanding-pipeline.svg",
      caption: "Năm bước của một query trước khi tìm, mỗi bước kèm ví dụ: chuẩn hoá, tách token, sửa chính tả, mở rộng synonym, tìm trên field giữ dấu và field không dấu.",
      source: "https://www.elastic.co/docs/reference/text-analysis/analysis-synonym-graph-tokenfilter",
    },
  ],
  sections: [
    {
      title: "Đường đi của một query",
      intro: "Năm bước từ chữ người gõ tới danh sách kết quả. Mỗi bước nhận đầu ra của bước trước.",
      flow: true,
      points: [
        {
          t: "**Chuẩn hoá** — đưa về chữ thường và một dạng Unicode, để cùng một chữ luôn ra cùng chuỗi byte.",
          why: "Filter `icu_normalizer` của plugin `analysis-icu` mặc định dùng dạng `nfkc_cf`: chuẩn hoá NFKC kèm gập chữ hoa thường (https://www.elastic.co/docs/reference/elasticsearch/plugins/analysis-icu-normalization). Đừng dùng `icu_folding` ở bước này: nó gập mạnh hơn cả `asciifolding` (https://www.elastic.co/docs/reference/elasticsearch/plugins/analysis-icu-folding). Plugin không đi kèm sẵn: phải cài trên mọi node rồi khởi động lại (https://www.elastic.co/docs/reference/elasticsearch/plugins/analysis-icu).",
        },
        {
          t: "**Tách token** — query đi qua cùng analyzer với tài liệu, nên hai bên ra cùng dạng token.",
          why: "Tokenizer, stemming và vì sao hai bên phải cùng luật: xem Full-text Search.",
        },
        {
          t: "**Sửa chính tả** — khớp gần đúng bằng `fuzziness: AUTO`, hoặc gợi ý \"có phải bạn muốn tìm\" bằng phrase suggester.",
          why: "`AUTO` mặc định bằng `AUTO:3,6`: term 0 đến 2 ký tự phải khớp đúng, 3 đến 5 ký tự cho sai 1, dài hơn cho sai 2 (https://www.elastic.co/docs/reference/elasticsearch/rest-apis/common-options). Phrase suggester chọn cả cụm đã sửa theo n-gram language model; `collate` bỏ gợi ý không trả về tài liệu nào (https://www.elastic.co/docs/reference/elasticsearch/rest-apis/search-suggesters).",
        },
        {
          t: "**Mở rộng synonym** — thêm các từ đồng nghĩa vào query bằng `synonym_graph` trong search analyzer.",
          why: "`synonym_graph` chỉ dành cho search analyzer và xử lý đúng synonym nhiều từ như \"laptop, máy tính xách tay\". Luật dạng `a, b` coi các từ là tương đương; dạng `a => b` thay vế trái bằng vế phải (https://www.elastic.co/docs/reference/text-analysis/analysis-synonym-graph-tokenfilter).",
        },
        {
          t: "**Tìm trên nhiều field** — query cả field giữ nguyên văn và field đã nới, để khớp nguyên văn được cộng thêm điểm.",
          why: "Elastic gợi ý index cùng một văn bản hai lần bằng multi-field với hai analyzer, rồi query field chính xác khi cần (https://www.elastic.co/docs/solutions/search/full-text/search-relevance/mixing-exact-search-with-stemming). Đặt mỗi field vào một `should` của `bool` query thì điểm các clause khớp được cộng lại (https://www.elastic.co/docs/reference/query-languages/query-dsl/query-dsl-bool-query), nên tài liệu khớp cả hai field đứng trên.",
        },
      ],
    },
    {
      title: "Ba luật cho tiếng Việt",
      table: {
        head: ["Vấn đề", "Hậu quả nếu bỏ qua", "Cách xử lý trong Elasticsearch"],
        rows: [
          {
            cells: ["Không có analyzer tiếng Việt dựng sẵn", "Phải tự ghép custom analyzer từ tokenizer và filter.", "Field chính: tokenizer `standard` cộng filter `lowercase`."],
            why: "Danh sách analyzer dựng sẵn không có tiếng Việt (https://www.elastic.co/docs/reference/text-analysis/analysis-lang-analyzer). `icu_tokenizer` chỉ dùng từ điển cho tiếng Thái, Lào, Trung, Nhật, Hàn, nên không giúp tách từ tiếng Việt (https://www.elastic.co/docs/reference/elasticsearch/plugins/analysis-icu-tokenizer).",
          },
          {
            cells: ["User gõ không dấu", "\"ca phe\" không khớp \"cà phê\".", "Field phụ có `asciifolding`, field chính giữ dấu."],
            why: "`asciifolding` đổi ký tự ngoài khối Basic Latin sang ASCII gần nhất, như `à` thành `a`; `preserve_original` mặc định `false` (https://www.elastic.co/docs/reference/text-analysis/analysis-asciifolding-tokenfilter). Bỏ dấu làm \"cá\", \"cà\", \"ca\" thành cùng token, nên chỉ dùng ở field phụ để field giữ dấu vẫn xếp kết quả đúng dấu lên trên.",
          },
          {
            cells: ["Một từ gồm nhiều âm tiết", "\"học sinh\" khớp tài liệu chỉ có \"học\" hoặc \"sinh\" rời nhau.", "Thêm `shingle` ghép hai âm tiết kề nhau, hoặc dùng `match_phrase`."],
            why: "`shingle` mặc định ghép 2 token, cách nhau một khoảng trắng, và vẫn giữ token đơn (`output_unigrams: true`) (https://www.elastic.co/docs/reference/text-analysis/analysis-shingle-tokenfilter).",
          },
        ],
      },
    },
  ],
  points: [
    {
      t: "**Synonym ở search time** — đặt synonym ở search analyzer thay vì lúc index, nên đổi luật không phải reindex.",
      why: "Đặt `updateable: true` cho filter trong search analyzer thì luật nạp lại được: file luật cần gọi reload search analyzers API, synonyms API thì tự nạp lại. Một filter nhận tối đa 100 synonym set (https://www.elastic.co/docs/reference/text-analysis/analysis-synonym-graph-tokenfilter).",
    },
    {
      t: "**Fuzzy bỏ qua term có synonym** — hai cơ chế không cộng dồn trên cùng một term.",
      why: "Term có synonym được mở thành synonym query, mà query này không hỗ trợ fuzzy; fuzzy cũng bị bỏ khi analyzer sinh nhiều token ở cùng vị trí (https://www.elastic.co/docs/reference/query-languages/query-dsl/query-dsl-match-query).",
    },
    {
      t: "**Đo trước khi thêm luật** — mỗi synonym hay luật sửa chính tả mới phải chạy lại trên bộ query có đáp án.",
      why: "Luật mở rộng thường tăng recall và giảm precision; chỉ judgment list cho biết tổng thể tốt lên hay không. Xem Search Relevance & Ranking Metrics.",
    },
  ],
  tips: [
    "Được hỏi search tiếng Việt: nói field giữ dấu và field bỏ dấu, shingle cho từ nhiều âm tiết, synonym ở search analyzer.",
  ],
  cards: [
    [
      "Vì sao không chỉ bỏ dấu toàn bộ tài liệu cho đơn giản?",
      "\"cá\", \"cà\", \"ca\" thành cùng token nên mất khả năng xếp đúng dấu lên trên. Giữ field có dấu, thêm field bỏ dấu.",
    ],
    [
      "Vì sao `synonym_graph` đặt ở search analyzer?",
      "Filter này chỉ dành cho search analyzer; đổi luật chỉ cần nạp lại analyzer, không phải reindex toàn bộ tài liệu.",
    ],
    [
      "`fuzziness: AUTO` cho phép sai bao nhiêu ký tự?",
      "Term 0 đến 2 ký tự phải đúng, 3 đến 5 ký tự sai 1, dài hơn sai 2.",
    ],
  ],
});
