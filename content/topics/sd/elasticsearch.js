BK.topic({
  id: "elasticsearch",
  track: "sd",
  section: "sd-deep",
  title: "Elasticsearch Deep Dive",
  goal: "Chọn số shard, hiểu refresh và mapping, đồng bộ Elasticsearch với database chính",
  needs: ["search", "outbox-cdc"],
  tldr: {
    t: "Elasticsearch chia index thành **shard** (mỗi shard là một index Lucene), chép thành replica. Document mới tìm được sau **refresh** (~1 giây). ES là index phụ, đồng bộ từ DB.",
    why: "Refresh mở segment mới cho search mà không commit đắt xuống đĩa. ES không có transaction nhiều document, nên dữ liệu gốc phải nằm ở DB.",
  },
  diagrams: [
    {
      src: "content/svg/elasticsearch-refresh-and-sync.svg",
      caption: "Buffer, refresh, segment, commit trong một shard; luồng DB qua CDC, Kafka tới Elasticsearch.",
      source: "https://www.elastic.co/docs/manage-data/data-store/near-real-time-search",
    },
  ],
  story: {
    problem: "App ghi DB rồi ghi ES; một lần ghi ES lỗi là kết quả search lệch mãi mà không ai biết.",
    idea: "DB là nguồn gốc; thay đổi đi qua CDC hoặc outbox vào ES, kèm version để bản cũ không đè bản mới.",
    tradeoff: "Search trễ vài giây so với DB, thêm pipeline phải giám sát và cách dựng lại index từ đầu.",
  },
  sections: [
    {
      title: "Shard, replica, đường ghi và đọc",
      points: [
        {
          t: "**Routing**: `shard_num = hash(_routing) % num_primary_shards`, `_routing` mặc định là `_id`.",
          why: "Đổi số primary shard là đổi kết quả phép chia lấy dư, nên không đổi tại chỗ được. Index tạo trước 9.4 dùng công thức cũ có thêm `number_of_routing_shards` (https://www.elastic.co/docs/reference/elasticsearch/mapping-reference/mapping-routing-field).",
        },
        {
          t: "**Ghi** vào primary shard, primary chuyển sang mọi replica trong in-sync set, đủ cả mới ack client.",
          why: "Primary chết thì replica in-sync lên thay, vẫn có mọi document đã ack (https://www.elastic.co/docs/deploy-manage/distributed-architecture/reading-and-writing-documents).",
        },
        {
          t: "**Đọc** từ bất kỳ bản nào, primary hay replica; thêm replica là thêm sức đọc.",
          why: "Search fan-out tới một bản của mỗi shard rồi gộp kết quả, nên các shard chạy song song.",
        },
      ],
    },
    {
      title: "Refresh: vì sao ghi xong chưa tìm thấy",
      points: [
        {
          t: "**Refresh** ghi buffer thành segment mới mở cho search; mặc định mỗi giây, chỉ với index có search trong 30 giây gần nhất.",
          why: "Shard không ai search thì bỏ qua refresh nền; search chạm shard đó sẽ kích refresh cho riêng shard đó (https://www.elastic.co/docs/reference/elasticsearch/index-settings/index-modules) (https://www.elastic.co/docs/manage-data/data-store/near-real-time-search).",
        },
        {
          t: "Refresh nhẹ, **commit** (flush xuống đĩa) mới đắt. Vì vậy ES là **near real-time**, không phải realtime.",
          why: "Segment mới nằm ở filesystem cache nên đọc được trước khi xuống đĩa.",
        },
        {
          t: "Cần thấy ngay (test, màn hình vừa tạo xong) thì ghi với `?refresh=wait_for`, không dùng `refresh=true`.",
          why: "`wait_for` chờ lần refresh kế tiếp; `true` ép refresh ngay, tạo segment tí hon phải merge sau (https://www.elastic.co/docs/reference/elasticsearch/rest-apis/refresh-parameter).",
        },
        {
          t: "**Nạp lô lớn**: tăng `refresh_interval` hoặc tắt (`-1`) trong lúc nạp, xong thì bật lại.",
          why: "Mỗi lần refresh tạo một segment nhỏ để dữ liệu mới tìm thấy được. Ít refresh thì ít segment nhỏ phải merge nên nạp nhanh hơn, đổi lại dữ liệu mới chưa tìm thấy cho tới khi bật lại (https://www.elastic.co/docs/deploy-manage/production-guidance/optimize-performance/indexing-speed).",
        },
      ],
    },
    {
      title: "Mapping và relevance",
      points: [
        {
          t: "**Explicit mapping** cho production; dynamic mapping tự đoán kiểu. Field đã map thì gần như không đổi được, phải reindex.",
          why: "Kiểu field quyết định cách index đã dựng; đổi kiểu là dựng lại index đó (https://www.elastic.co/docs/manage-data/data-store/mapping).",
        },
        {
          t: "Một chuỗi thường map hai lần: `text` để full-text search, `keyword` để sort, filter chính xác, aggregation.",
          why: "`text` bị tách từ nên không sort được theo cả chuỗi.",
        },
        {
          t: "**Mapping explosion** — quá nhiều field (JSON tuỳ ý của user) gây hết bộ nhớ; đặt giới hạn số field.",
          why: "Mỗi field có cấu trúc riêng trong mapping và index của mọi shard.",
        },
        {
          t: "**Relevance** mặc định là **BM25**, dạng TF/IDF có chuẩn hoá độ dài.",
          why: "Từ hiếm trong cả index nặng điểm hơn từ phổ biến; field ngắn khớp được điểm cao hơn field dài (https://www.elastic.co/docs/reference/elasticsearch/index-settings/similarity). Ý nghĩa hai tham số `k1`, `b`: xem Full-text Search.",
        },
      ],
    },
    {
      title: "Chọn số shard",
      table: {
        head: ["Quy tắc", "Giá trị", "Vì sao"],
        rows: [
          {
            cells: ["Kích thước shard", "10–50 GB", "Shard to làm search và recovery chậm"],
            why: "Theo hướng dẫn chọn kích thước shard trong docs (https://www.elastic.co/docs/deploy-manage/production-guidance/optimize-performance/size-shards).",
          },
          ["Document mỗi shard", "Dưới 200 triệu", "Giới hạn cứng Lucene khoảng 2,1 tỷ"],
          {
            cells: ["Quá nhiều shard nhỏ", "Tránh", "Mỗi shard tốn memory, CPU, thread"],
            why: "Mỗi search chạy một thread cho mỗi shard, nên nhiều shard nhỏ làm cạn thread pool search.",
          },
          ["Dữ liệu theo thời gian", "Data stream + rollover", "Index mới khi shard đạt kích thước"],
          ["Sai số shard", "Split API hoặc reindex", "Số primary không đổi tại chỗ"],
        ],
      },
    },
    {
      title: "Đồng bộ DB với ES",
      table: {
        head: ["Cách", "Vấn đề", "Dùng khi"],
        rows: [
          ["Dual write trong app", "Lệch khi một bên lỗi", "Không nên"],
          {
            cells: ["Outbox / CDC → Kafka → ES", "Trễ vài giây", "Mặc định nên chọn"],
            why: "Thay đổi lấy từ transaction đã commit của DB nên không mất; consumer retry được.",
          },
          ["Batch reindex định kỳ", "Trễ theo chu kỳ", "Dựng lại, sửa lệch"],
        ],
      },
      points: [
        {
          t: "Ghi với `version_type=external` dùng version từ DB: ES chỉ nhận khi version mới lớn hơn bản đang lưu.",
          why: "Event đến lệch thứ tự hay bị retry thì bản cũ không đè được bản mới (https://www.elastic.co/docs/api/doc/elasticsearch/operation/operation-index).",
        },
        "Đổi mapping: tạo index mới, reindex, chuyển alias sang index mới. App luôn đọc ghi qua alias.",
      ],
    },
  ],
  tips: [
    {
      t: "Vẽ ES thì vẽ luôn đường đồng bộ từ DB (CDC hoặc outbox) và nói search trễ vài giây.",
      why: "Độ trễ là thời gian đi qua pipeline cộng refresh khoảng 1 giây, không chỉ riêng refresh.",
    },
    "Bị hỏi dùng ES làm DB chính thì trả lời không: không transaction nhiều document, đổi mapping phải reindex.",
  ],
  cards: [
    [
      "Document mới ghi chưa tìm thấy ngay vì sao?",
      "Phải chờ refresh (mặc định khoảng 1 giây) mở segment mới cho search.",
    ],
    [
      "Đồng bộ DB → ES thế nào?",
      "Outbox hoặc CDC qua Kafka, consumer ghi ES với external version để bản cũ không đè bản mới.",
    ],
    [
      "Chọn số shard ra sao?",
      "Mỗi shard 10–50 GB, dưới 200 triệu document; dữ liệu theo thời gian dùng rollover thay vì đoán trước.",
    ],
  ],
});
