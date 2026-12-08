BK.topic({
  id: "secondary-index-partitioning",
  track: "sd",
  section: "sd-core",
  title: "Partitioning & Secondary Index",
  goal: "Chọn local hay global secondary index khi query theo cột khác shard key",
  needs: ["sharding", "indexing"],
  tldr: {
    t: "Query theo cột ngoài shard key cần secondary index. **Local index** nằm cùng partition với dữ liệu: đọc phải scatter-gather. **Global index** chia theo giá trị cột: đọc một partition, ghi chạm nhiều partition.",
    why: "Hai tên gọi khác là document-partitioned (local) và term-partitioned (global), theo chương 6 sách DDIA (bản 1). Local index chỉ biết document của partition mình, nên query theo cột index không biết partition nào có kết quả. Global index gom mọi document có cùng giá trị về một partition index, nên một lần ghi có thể phải sửa index ở partition khác partition dữ liệu.",
  },
  story: {
    problem: "Bảng `orders` shard theo `user_id`; tìm đơn theo `merchant_id` phải hỏi cả 64 shard.",
    idea: "Thêm index theo `merchant_id`: hoặc mỗi shard tự index phần mình, hoặc một index riêng chia theo `merchant_id`.",
    tradeoff: "Local index dồn chi phí sang đọc; global index dồn sang ghi và thường trễ so với dữ liệu.",
  },
  diagrams: [
    {
      src: "content/svg/secondary-index-partitioning-local-global.svg",
      caption: "Local index buộc đọc scatter-gather qua mọi shard; global index kiểu DynamoDB GSI cho đọc một partition nhưng ghi lan bất đồng bộ.",
      source: "https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/GSI.html",
    },
  ],
  table: {
    head: ["", "Local (document-partitioned)", "Global (term-partitioned)"],
    rows: [
      {
        cells: ["Index chia theo", "Cùng shard key với dữ liệu; mỗi partition index document của mình.", "Giá trị cột được index; mỗi partition index giữ một dải giá trị."],
        why: "DynamoDB LSI dùng đúng partition key của bảng, chỉ đổi sort key (https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/LSI.html). GSI có key riêng, không cần chứa key nào của bảng gốc (https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/GSI.html).",
      },
      {
        cells: ["Đọc theo cột index", "Scatter-gather: hỏi mọi partition rồi gộp kết quả.", "Hỏi đúng partition index giữ giá trị đó."],
        why: "MongoDB: query không có shard key thì `mongos` phải hỏi mọi shard và chờ đủ trả lời (https://www.mongodb.com/docs/manual/core/sharded-cluster-query-router/). Search của Elasticsearch đọc một bản sao của mỗi shard liên quan rồi gộp (https://www.elastic.co/docs/deploy-manage/distributed-architecture/reading-and-writing-documents).",
      },
      {
        cells: ["Ghi một document", "Chạm một partition; index cập nhật tại chỗ.", "Chạm partition dữ liệu và các partition index có giá trị đổi."],
        why: "Đổi giá trị cột index từ A sang B tốn hai lần ghi index: xoá mục A, thêm mục B (https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/GSI.html). Với global index, A và B có thể nằm ở hai partition khác nhau.",
      },
      {
        cells: ["Đọc ngay sau ghi", "Thấy ngay; DynamoDB LSI cho đọc strongly consistent.", "Thường trễ; DynamoDB GSI chỉ eventually consistent."],
        why: "GSI nhận thay đổi bất đồng bộ, thường dưới một giây, lâu hơn khi có sự cố (https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/GSI.html). Spanner cập nhật index ngay khi ghi row; entry index có thể nằm ở split khác row nên ghi có thể cần two-phase commit qua nhiều split (https://docs.cloud.google.com/spanner/docs/secondary-indexes).",
      },
      {
        cells: ["Unique trên cột ngoài shard key", "Chỉ đảm bảo trong từng partition.", "Kiểm được khi index cập nhật đồng bộ."],
        why: "MongoDB chỉ ép unique toàn cụm khi index là shard key hoặc có shard key làm prefix (https://www.mongodb.com/docs/manual/tutorial/maintain-uniqueness-in-sharded-clusters/). Spanner kiểm unique index lúc commit; key của DynamoDB GSI thì không cần unique.",
      },
      {
        cells: ["Ví dụ", "Index trong shard MongoDB, shard Elasticsearch, DynamoDB LSI.", "DynamoDB GSI, global index của Spanner."],
        why: "Cassandra SAI cũng là local: mỗi node ghi index riêng cạnh SSTable của mình, query không có partition key thì coordinator đọc theo từng token range (https://cassandra.apache.org/doc/latest/cassandra/developing/cql/indexing/sai/sai-concepts.html).",
      },
    ],
  },
  sections: [
    {
      title: "Đọc qua local index: scatter-gather",
      intro: "Query `merchant_id = 42 LIMIT 20` trên bảng shard theo `user_id` đi qua bốn bước.",
      flow: true,
      points: [
        {
          t: "**Router không chọn được shard** — query thiếu shard key nên gửi tới mọi shard.",
          why: "Router chỉ ánh xạ được shard key sang shard. MongoDB vẫn có thể broadcast cả khi query có shard key, tuỳ phân bố dữ liệu (https://www.mongodb.com/docs/manual/core/sharded-cluster-query-router/).",
        },
        {
          t: "**Mỗi shard dùng index cục bộ** — tìm trong phần dữ liệu của mình, trả tối đa 20 dòng đầu.",
          why: "Shard nào cũng phải trả đủ 20 dòng vì chưa biết kết quả của shard khác: 64 shard trả tới 1.280 dòng cho một trang 20 dòng. Đây là suy luận từ cách gộp, không phải số của một sản phẩm.",
        },
        {
          t: "**Chờ shard chậm nhất** — latency của query bằng latency của shard trả lời sau cùng.",
          why: "Càng nhiều shard thì càng dễ có một shard đang GC, đang compaction hoặc quá tải. Xem Tail Latency & Hedged Request.",
        },
        {
          t: "**Coordinator gộp và cắt** — sắp lại theo thứ tự yêu cầu, lấy 20 dòng đầu, trả client.",
          why: "Mỗi query tốn tài nguyên trên mọi shard, nên tải đọc theo cột này tăng theo số shard chứ không chia nhỏ được bằng thêm shard.",
        },
      ],
    },
    {
      title: "Ghi qua global index bất đồng bộ",
      intro: "DynamoDB GSI là mẫu: bảng gốc ack trước, index đuổi theo sau.",
      flow: true,
      points: [
        {
          t: "**Ghi bảng gốc** — item ghi vào partition theo partition key của bảng.",
          why: "Write chỉ thành công khi cả bảng lẫn mọi GSI bị ảnh hưởng còn đủ write capacity; GSI thiếu capacity thì ghi bảng gốc bị throttle (https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/GSI.html).",
        },
        {
          t: "**Ack client** — client nhận thành công khi index có thể chưa có item mới.",
          why: "GSI được cập nhật bất đồng bộ theo mô hình eventually consistent, nên ghi không chờ partition index.",
        },
        {
          t: "**Lan sang partition index** — thay đổi tới partition giữ giá trị mới, thường dưới một giây.",
          why: "AWS ghi rõ khi có sự cố hiếm gặp thì độ trễ dài hơn, nên app phải chịu được kết quả cũ (https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/GSI.html).",
        },
        {
          t: "**Query index thấy dữ liệu** — trước lúc này, query có thể thiếu item mới hoặc còn giá trị cũ.",
          why: "GSI không hỗ trợ `ConsistentRead=true`. Cần chắc thì lấy key từ index rồi đọc lại bảng gốc bằng `GetItem` strongly consistent.",
        },
      ],
    },
    {
      title: "Cần nhớ",
      points: [
        {
          t: "**Query chính đi theo shard key** — secondary index chỉ dành cho query phụ.",
          why: "Cả hai loại index đều tốn thêm: local index tốn đọc trên mọi shard, global index tốn ghi và độ trễ. Chọn shard key: xem Sharding & Partitioning.",
        },
        {
          t: "**Scatter-gather chấp nhận được** khi ít shard hoặc query hiếm, như trang admin.",
          why: "Tải của query nhân với số shard, nên query QPS cao theo cột phụ là tín hiệu cần global index hoặc bảng phụ.",
        },
        {
          t: "**LSI của DynamoDB có trần** — tạo cùng lúc tạo bảng, tối đa 5, mỗi giá trị partition key ≤ 10 GB.",
          why: "Trần 10 GB tính cả item ở bảng và mọi LSI cùng partition key, vì cả item collection nằm trong một partition (https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/LSI.html). Dữ liệu một key có thể lớn dần thì AWS khuyên dùng GSI.",
        },
        {
          t: "**Tự làm global index** — bảng phụ khoá theo cột cần tìm, ghi qua outbox hoặc CDC.",
          why: "Database không có global index thì app tự giữ bảng `merchant_id → order_id`. Ghi hai nơi trong hai transaction sẽ lệch khi lỗi giữa chừng, nên đẩy qua log thay đổi. Xem Outbox & CDC.",
        },
      ],
    },
  ],
  tips: [
    "Bị hỏi \"tìm theo cột khác shard key\" thì nói rõ local hay global index, và cái giá là scatter-gather hay index trễ.",
  ],
  cards: [
    ["Local và global secondary index khác nhau ở đâu?", "Local chia cùng dữ liệu nên đọc phải hỏi mọi partition. Global chia theo giá trị cột nên đọc một partition nhưng ghi chạm nhiều partition."],
    ["Vì sao vừa ghi xong mà query GSI chưa thấy?", "GSI cập nhật bất đồng bộ sau khi bảng gốc ack. Đọc lại bảng gốc theo key nếu cần dữ liệu mới nhất."],
    ["Vì sao latency scatter-gather tăng khi thêm shard?", "Query chờ shard chậm nhất; càng nhiều shard thì càng dễ có một shard chậm."],
  ],
});
