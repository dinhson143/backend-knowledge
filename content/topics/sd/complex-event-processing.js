BK.topic({
  id: "complex-event-processing",
  track: "sd",
  section: "sd-deep",
  title: "CEP & tìm kiếm trên luồng",
  goal: "Phát hiện mẫu sự kiện trên luồng và khớp sự kiện mới với query đã lưu",
  needs: ["stream-windowing", "apache-flink"],
  tldr: {
    t: "**CEP** (complex event processing) lưu sẵn mẫu chuỗi sự kiện và báo khi luồng khớp đủ chuỗi. **Tìm kiếm trên luồng** lưu sẵn query; mỗi document mới được khớp ngược với các query đó.",
    why: "Database thường lưu dữ liệu lâu dài, còn query tới rồi bị quên. Hai kỹ thuật này đảo vai: query hoặc pattern được giữ lâu dài, dữ liệu chảy qua chúng. Flink CEP làm việc này cho chuỗi nhiều event (https://nightlies.apache.org/flink/flink-docs-stable/docs/libs/cep/), percolator của Elasticsearch làm cho từng document (https://www.elastic.co/guide/en/elasticsearch/reference/current/query-dsl-percolate-query.html).",
  },
  story: {
    problem: "Ba lần đăng nhập sai rồi một giao dịch lớn trong năm phút báo hiệu gian lận; đếm theo window không thấy thứ tự.",
    idea: "Viết mẫu sự kiện giống regex, engine theo dõi từng user và phát cảnh báo khi chuỗi khớp đủ.",
    tradeoff: "Mỗi khớp dở là state; mẫu lỏng hoặc không giới hạn thời gian làm state và số kết quả phình to.",
  },
  diagrams: [
    {
      src: "content/svg/complex-event-processing-match.svg",
      caption: "Flink CEP giữ khớp dở theo user, bỏ khớp quá năm phút và cảnh báo khi đủ chuỗi; percolator lọc query ứng viên rồi kiểm từng query với tin mới.",
      source: "https://nightlies.apache.org/flink/flink-docs-stable/docs/libs/cep/",
    },
  ],
  table: {
    head: ["Cách xử lý", "Hỏi gì trên luồng", "Ví dụ"],
    rows: [
      {
        cells: ["CEP", "Có chuỗi event theo đúng thứ tự trong khoảng thời gian không?", "Ba lần đăng nhập sai rồi giao dịch lớn trong năm phút."],
        why: "Pattern mô tả thứ tự và điều kiện của từng bước, nên engine phải nhớ phần đã khớp của mỗi key. Đây là điểm khác stream analytics: kết quả là một sự kiện mới chứa các event đã khớp, không phải một con số.",
      },
      {
        cells: ["Tìm kiếm trên luồng", "Event mới này khớp với query đã lưu nào?", "Báo cho người dùng khi có căn nhà mới đúng tiêu chí tìm."],
        why: "Mỗi event được xét riêng, không cần nhớ event trước. Khó khăn nằm ở số query: hàng triệu tiêu chí đã lưu thì không thể kiểm từng cái cho mỗi document.",
      },
      {
        cells: ["Stream analytics", "Mỗi khoảng thời gian có bao nhiêu event, trung bình bao nhiêu?", "Số request mỗi phút, p99 latency trong năm phút."],
        why: "Phép đếm và cộng trên window không quan tâm event nào tới trước, nên dùng window thường rẻ hơn CEP. Cách chọn window và xử lý event muộn xem bài Windowing & Stream Join.",
      },
    ],
  },
  sections: [
    {
      title: "Một pattern chạy trong Flink CEP",
      intro: "Sáu bước, từ lúc khai báo pattern tới lúc phát cảnh báo. Watermark và checkpoint xem bài Apache Flink Deep Dive.",
      flow: true,
      points: [
        {
          t: "**Khai báo pattern** — mỗi bước có tên, điều kiện `where` và cách nối với bước trước.",
          why: "`next()` đòi event khớp phải đứng liền sau; `followedBy()` cho phép event không liên quan xen giữa; `followedByAny()` sinh thêm một khớp cho mỗi ứng viên. Quantifier như `times(3)`, `oneOrMore()` cho một bước lặp nhiều lần (https://nightlies.apache.org/flink/flink-docs-stable/docs/libs/cep/).",
        },
        {
          t: "**`keyBy` trước pattern** — mỗi user có bộ khớp riêng và job chạy song song.",
          why: "Áp pattern lên stream không theo key thì operator chạy với parallelism 1 (https://nightlies.apache.org/flink/flink-docs-stable/docs/libs/cep/). Key cũng quyết định phạm vi: ba lần sai phải của cùng một user mới tính là một chuỗi.",
        },
        {
          t: "**Đệm theo event time** — event được xếp theo timestamp và chỉ xử lý khi watermark tới.",
          why: "Thứ tự là cốt lõi của pattern, nên Flink đệm event và sắp lại trước khi khớp. Event có timestamp nhỏ hơn watermark đã thấy bị coi là muộn và không được xử lý; `sideOutputLateData()` gom chúng lại thay vì mất (https://nightlies.apache.org/flink/flink-docs-stable/docs/libs/cep/).",
        },
        {
          t: "**Mở và đẩy khớp dở** — event thoả bước đầu mở một khớp dở; event sau đẩy nó sang bước kế.",
          why: "Engine chạy như một máy trạng thái: mỗi khớp dở (partial match) đứng ở một bước và chờ event thoả điều kiện bước kế. Bài báo SASE mô hình hoá việc này bằng automaton kèm bộ đệm lưu event đã khớp (https://people.cs.umass.edu/~yanlei/publications/sase-sigmod08.pdf). Cùng lúc có thể có nhiều khớp dở cho một key.",
        },
        {
          t: "**Quá `within` thì bỏ** — khớp dở chưa xong sau khoảng thời gian giới hạn bị xoá khỏi state.",
          why: "Một chuỗi chỉ có một giới hạn thời gian; khai báo nhiều thì Flink dùng giá trị nhỏ nhất. Cài `TimedOutPartialMatchHandler` để nhận khớp dở hết hạn qua side output, ví dụ đơn đã đặt mà chưa thanh toán (https://nightlies.apache.org/flink/flink-docs-stable/docs/libs/cep/).",
        },
        {
          t: "**Đủ chuỗi thì phát** — `processMatch` nhận các event đã khớp theo tên bước và phát cảnh báo.",
          why: "Kết quả là `Map<String, List<IN>>`, event của mỗi bước được sắp theo timestamp. After-match skip strategy quyết định khớp chồng nhau: `NO_SKIP` phát mọi khớp có thể, `SKIP_PAST_LAST_EVENT` bỏ các khớp dở bắt đầu trong khoảng của khớp vừa phát (https://nightlies.apache.org/flink/flink-docs-stable/docs/libs/cep/).",
        },
      ],
    },
    {
      title: "Viết bằng SQL: MATCH_RECOGNIZE",
      intro: "Cùng pattern viết bằng Flink SQL. Mệnh đề này dùng thư viện CEP bên dưới và chỉ hỗ trợ một phần chuẩn SQL.",
      code: {
        lang: "sql",
        lines: [
          "SELECT *",
          "FROM user_events",
          "  MATCH_RECOGNIZE (",
          ["    PARTITION BY user_id", "mỗi user khớp riêng, chạy song song"],
          ["    ORDER BY event_time", "phải là time attribute tăng dần"],
          "    MEASURES",
          "      LAST(F.event_time) AS last_fail,",
          "      P.amount AS amount",
          ["    ONE ROW PER MATCH", "chế độ output duy nhất được hỗ trợ"],
          "    AFTER MATCH SKIP PAST LAST ROW",
          ["    PATTERN (F{3} P) WITHIN INTERVAL '5' MINUTE", "WITHIN là mở rộng riêng của Flink"],
          "    DEFINE",
          "      F AS F.kind = 'LOGIN_FAIL',",
          "      P AS P.kind = 'PAYMENT' AND P.amount > 1000",
          "  ) AS T",
        ],
      },
      points: [
        {
          t: "**Luôn có `PARTITION BY`** — thiếu nó thì toàn bộ query chạy trên một operator không song song.",
          why: "Không chia nhóm thì Flink phải giữ thứ tự toàn cục, nên dịch mệnh đề thành operator không song song (https://nightlies.apache.org/flink/flink-docs-stable/docs/sql/reference/queries/match_recognize/).",
        },
        {
          t: "**Giới hạn state bằng `WITHIN`** — MATCH_RECOGNIZE bỏ qua cấu hình state retention time.",
          why: "Tài liệu Flink khuyên dùng `WITHIN` để chặn state lớn mãi. Quantifier tham lam không có cận trên và nhận mọi dòng cũng làm state tăng không giới hạn; dùng quantifier reluctant hoặc điều kiện phủ định ở biến kế tiếp (https://nightlies.apache.org/flink/flink-docs-stable/docs/sql/reference/queries/match_recognize/).",
        },
      ],
    },
    {
      title: "Tìm kiếm trên luồng bằng percolator",
      intro: "Năm bước từ lúc lưu tiêu chí tìm của người dùng tới lúc gửi thông báo cho một tin mới.",
      flow: true,
      points: [
        {
          t: "**Lưu query vào field percolator** — mỗi tiêu chí tìm là một document chứa query.",
          why: "Field kiểu `percolator` parse query thành Lucene query và lưu dạng nhị phân; các term của query cũng được trích ra và đánh index (https://www.elastic.co/guide/en/elasticsearch/reference/current/query-dsl-percolate-query.html). Nhờ phần term này mà bước lọc ứng viên sau đó chạy được.",
        },
        {
          t: "**Gửi document mới vào percolate query** — tin mới đi kèm request, không cần index trước.",
          why: "Truyền một document qua `document`, nhiều document qua `documents`, hoặc chỉ tới document có sẵn bằng `index` và `id`. Gửi nhiều document một lần giúp query chỉ cần parse và khớp một lần (https://www.elastic.co/guide/en/elasticsearch/reference/current/query-dsl-percolate-query.html).",
        },
        {
          t: "**Lọc query ứng viên** — term của document chọn ra các query có thể khớp.",
          why: "Elasticsearch đưa document vào một index tạm trong bộ nhớ rồi dùng term của nó để tìm query đã lưu. Đây chính là ý đánh index cả query lẫn document, để không phải thử mọi query với mỗi document.",
        },
        {
          t: "**Kiểm từng ứng viên** — mỗi query ứng viên chạy thật trên index tạm để xác nhận khớp.",
          why: "Bước lọc chỉ dựa vào term nên có thể chọn dư. Query không trích được term, như `wildcard` hay `geo_shape`, được đánh dấu `extraction_result` là `failed` và có thể không được lọc trước (https://www.elastic.co/guide/en/elasticsearch/reference/current/query-dsl-percolate-query.html).",
        },
        {
          t: "**Gửi thông báo** — ứng dụng đọc các query khớp và báo cho người sở hữu từng query.",
          why: "Percolate chỉ trả về query nào khớp; `_percolator_document_slot` cho biết document nào trong lô khớp. Việc gửi email hay push là của ứng dụng, Elasticsearch không làm phần này.",
        },
      ],
    },
  ],
  points: [
    {
      t: "**Pattern nào cũng cần `within`** — không có `within` thì khớp dở có thể nằm trong state mãi.",
      why: "Bước đầu thoả rất thường xuyên, ví dụ một lần đăng nhập sai, nên mỗi user tích luỹ khớp dở không bao giờ xong. Giới hạn thời gian vừa đúng nghiệp vụ vừa là cách chính để dọn state.",
    },
    {
      t: "**Mẫu vắng event cần `within`** — chuỗi không được kết thúc bằng `notFollowedBy` nếu thiếu giới hạn.",
      why: "Không có mốc thời gian thì engine không bao giờ biết chắc event kia sẽ không tới (https://nightlies.apache.org/flink/flink-docs-stable/docs/libs/cep/). Với \"đặt hàng mà chưa thanh toán sau 15 phút\", dùng `within` cùng timeout handler để phát cảnh báo khi hết giờ.",
    },
    {
      t: "**Nối lỏng sinh nhiều khớp** — `followedByAny` kèm `NO_SKIP` có thể phát rất nhiều kết quả cho một chuỗi.",
      why: "Tài liệu Flink cho ví dụ: pattern `a b` trên chuỗi `a c b1 b2` với `followedByAny` phát cả {a b1} lẫn {a b2}, còn `followedBy` chỉ phát {a b1}. Skip strategy `NO_SKIP` thì phát mọi khớp có thể, kể cả các khớp chồng nhau (https://nightlies.apache.org/flink/flink-docs-stable/docs/libs/cep/). Suy ra: mỗi event ứng viên thêm vào lại cộng thêm khớp, nên chuỗi dài hay có nhiều bước nối lỏng thì số kết quả tăng rất nhanh. Chọn `followedBy` hoặc skip strategy chặt hơn khi chỉ cần một cảnh báo cho mỗi lần xảy ra.",
    },
    {
      t: "**Percolator nên có index riêng** — query và document dùng field khác nhau và cần cấu hình shard khác nhau.",
      why: "Elasticsearch khuyên tách index khi dùng nặng. Đặt percolate trong filter context để bỏ chấm điểm, vì chấm điểm buộc deserialize mọi query khớp; percolate cũng không bao giờ được query cache lưu (https://www.elastic.co/guide/en/elasticsearch/reference/current/query-dsl-percolate-query.html).",
    },
    {
      t: "**Không cần CEP** — luật chỉ xét một event thì dùng filter; đếm trong khoảng thời gian thì dùng window.",
      why: "Đây là nhận định rút từ cách CEP hoạt động ở trên: CEP phải đệm event chờ watermark để sắp thứ tự và giữ state cho từng khớp dở. Luật không cần thứ tự thì không nên trả cái giá đó. Ví dụ minh hoạ: \"giao dịch trên 1.000\" chỉ là filter không state; \"quá 5 lần sai trong 5 phút\" là phép đếm trên window, đơn giản và dễ hiểu hơn viết thành pattern.",
    },
  ],
  tips: [
    "Bài phát hiện gian lận hay cảnh báo: nói rõ key, thứ tự các bước, giới hạn thời gian, và xử lý event muộn.",
  ],
  cards: [
    [
      "CEP khác database thường ở điểm nào?",
      "Database lưu dữ liệu, query tới rồi đi. CEP lưu pattern lâu dài và cho event chảy qua nó.",
    ],
    [
      "Vì sao Flink CEP đệm event tới khi có watermark?",
      "Pattern phụ thuộc thứ tự, nên phải sắp event theo timestamp trước khi khớp; event cũ hơn watermark bị coi là muộn.",
    ],
    [
      "Hàng triệu tiêu chí tìm đã lưu, làm sao khớp mỗi tin mới nhanh?",
      "Đánh index cả query: dùng term của tin mới lọc ra query ứng viên, rồi chỉ kiểm thật các ứng viên đó.",
    ],
  ],
});
