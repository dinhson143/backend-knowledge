BK.topic({
  id: "hot-key-skew",
  track: "sd",
  section: "sd-core",
  title: "Hot Key & Data Skew",
  goal: "Phát hiện key nóng, phân loại đọc nóng hay ghi nóng và chọn cách chữa đúng loại",
  needs: ["sharding", "caching"],
  tldr: {
    t: "**Skew** là tải dồn lệch vào vài key hoặc partition. Thêm node hay rebalance không chữa được một key; phải **đo**, **phân loại** đọc nóng hay ghi nóng, rồi chữa đúng loại.",
    why: "Hash và consistent hashing chia đều số key, không chia đều traffic: một key luôn có đúng một chủ. Partition dời nguyên khối khi rebalance, nên key nóng vẫn nằm trên một node. Đọc nóng chữa bằng bản sao gần người đọc; ghi nóng phải tách key, vì mọi ghi của một key đi qua một leader.",
  },
  story: {
    problem: "Một bài viết viral làm một shard quá tải và throttle, trong khi các shard khác gần như rảnh.",
    idea: "Tìm đúng key nóng, xem nó nóng vì đọc hay vì ghi, rồi rải tải của riêng key đó.",
    tradeoff: "Bản sao đọc làm dữ liệu cũ đi vài giây; tách key ghi bắt mỗi lần đọc phải gộp nhiều key.",
  },
  diagrams: [
    {
      src: "content/svg/hot-key-skew-fixes.svg",
      caption: "Một key nóng làm một shard throttle; đọc nóng chữa bằng local cache trên app, ghi nóng chữa bằng salting key ra nhiều partition.",
      source: "https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/burst-adaptive-capacity.html",
    },
  ],
  table: {
    head: ["Loại skew", "Dấu hiệu", "Cách chữa chính"],
    rows: [
      {
        cells: ["Đọc nóng", "Một key nhận phần lớn lượt đọc, node chủ hết CPU hoặc băng thông.", "Local cache TTL ngắn, client-side caching hoặc chép key ra nhiều bản."],
        why: "Đọc không cần đi qua leader nên nhân bản được: mỗi app instance giữ một bản trong RAM thì node chủ chỉ nhận lượt miss. Redis client-side caching để server gửi invalidation cho client đã đọc key khi key bị ghi (https://redis.io/docs/latest/develop/clients/client-side-caching/).",
      },
      {
        cells: ["Ghi nóng", "Một key vượt trần ghi của một partition dù bảng còn dư capacity.", "Key salting `key#0..N`, gom lượt ghi theo lô, hoặc tính sẵn."],
        why: "DynamoDB throttle khi một partition nhận quá 3.000 lượt đọc hoặc 1.000 lượt ghi mỗi giây (https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/burst-adaptive-capacity.html). Salting rải ghi ra N partition, đổi lại đọc phải gộp N key. Counter là ca hay gặp nhất: xem Counter ở quy mô lớn.",
      },
      {
        cells: ["Key tuần tự", "Key bắt đầu bằng timestamp hay ID tăng dần dồn ghi mới vào một range.", "Đặt trường cardinality cao như user ID lên đầu key."],
        why: "Bigtable sắp hàng theo row key, nên key bắt đầu bằng timestamp đẩy mọi ghi tuần tự vào một node; tài liệu khuyên đặt giá trị cardinality cao như user ID trước timestamp (https://docs.cloud.google.com/bigtable/docs/schema-design). Chọn kiểu ID: xem Distributed ID Generation.",
      },
      {
        cells: ["Big key", "Một value hoặc collection rất lớn làm một node đầy RAM, lệnh chạy lâu.", "Chia value thành nhiều key con, đọc theo trang."],
        why: "Redis chạy lệnh trên một thread, nên một lệnh trên collection lớn chặn mọi client của node đó. `redis-cli --bigkeys` và `--memkeys` quét keyspace bằng `SCAN` để tìm key nhiều phần tử hoặc tốn RAM (https://redis.io/docs/latest/develop/tools/cli/).",
      },
      {
        cells: ["Skew trong batch", "Một task xử lý phần lớn dữ liệu của job, các task khác ngồi chờ.", "AQE skew join, salting hai bước hoặc tách key nóng."],
        why: "Đây là skew của shuffle, không phải của kho online. Chi tiết và ngưỡng mặc định của Spark: xem MapReduce & Spark.",
      },
    ],
  },
  sections: [
    {
      title: "Xử lý một hot key đang cháy",
      flow: true,
      points: [
        {
          t: "**Tìm key** — lấy top key theo lượt truy cập và lượt throttle, không đoán.",
          why: "CloudWatch Contributor Insights cho DynamoDB hiện các key được truy cập nhiều nhất và bị throttle nhiều nhất của bảng hoặc GSI (https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/contributorinsights_HowItWorks.html). `redis-cli --hotkeys` lấy mẫu key nóng, chỉ chạy khi `maxmemory-policy` là một policy LFU (https://redis.io/docs/latest/develop/tools/cli/).",
        },
        {
          t: "**Phân loại** — key nóng vì đọc, vì ghi, vì kích thước hay vì thiết kế key tuần tự.",
          why: "Mỗi loại có cách chữa khác nhau và chữa nhầm loại không giúp: thêm cache không đỡ được ghi nóng, salting key đọc nóng chỉ làm đọc đắt hơn. Contributor Insights đo bằng `ConsumedThroughputUnits` = 3 × đơn vị ghi + đơn vị đọc, nên cần tách riêng tỉ lệ đọc ghi.",
        },
        {
          t: "**Giảm tải ngay** — đọc nóng thì thêm local cache TTL ngắn; ghi nóng thì gom ghi theo lô.",
          why: "Local cache vài giây cắt gần hết lượt đọc tới node chủ mà không cần đổi schema. Gom `+k` mỗi vài giây thay cho k lần ghi giúp ghi nóng tức thì, đổi lại mất phần chưa flush khi process chết. Hot key hết hạn cùng lúc thì thêm single flight: xem Caching.",
        },
        {
          t: "**Sửa thiết kế key** — salting cho ghi nóng, đổi thứ tự trường cho key tuần tự.",
          why: "Đổi key là migration dữ liệu nên làm sau khi đã giảm tải. Salting chỉ áp cho key vượt ngưỡng; chia mọi key thành N làm mọi lần đọc đắt gấp N lần vô ích. Cách chọn N: xem Counter ở quy mô lớn.",
        },
        {
          t: "**Theo dõi lâu dài** — cảnh báo theo lượt throttle của từng key, không chỉ theo tổng bảng.",
          why: "Tổng capacity của bảng có thể còn thừa trong khi một key bị throttle liên tục. Contributor Insights cho phép đặt CloudWatch alarm khi một key vượt ngưỡng `ConsumedThroughputUnits` hoặc `ThrottleCount`.",
        },
      ],
    },
    {
      title: "Hệ thống tự chữa được tới đâu",
      points: [
        {
          t: "**Adaptive capacity của DynamoDB** tự tăng capacity cho partition nóng, trong trần tổng của bảng.",
          why: "Adaptive capacity bật sẵn cho mọi bảng và tăng throughput ngay cho partition nhận nhiều traffic, miễn không vượt capacity tổng của bảng hoặc trần partition (https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/burst-adaptive-capacity.html).",
        },
        {
          t: "**Tách item nóng** ra partition riêng có trần: một item không vượt được 3.000 đọc hoặc 1.000 ghi mỗi giây.",
          why: "DynamoDB có thể rebalance để một partition chỉ chứa một item nóng, nhưng item đó vẫn bị trần partition. Nó không tách item collection khi sort key tăng hoặc giảm đơn điệu, và không tách khi bảng có LSI (https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/burst-adaptive-capacity.html).",
        },
        {
          t: "**Rebalancing không chữa hot key** — nó dời partition nguyên khối, key nóng vẫn ở một node.",
          why: "Rebalancing cân số partition giữa các node, còn một key không chia nhỏ hơn được. Xem Partition Rebalancing & Request Routing.",
        },
      ],
    },
  ],
  tips: [
    "Khi nói shard key, nói luôn key nào sẽ nóng nhất và bạn làm gì với nó.",
    "Trả lời hot key theo ba bước: đo top key, xác định đọc hay ghi, rồi chọn cache hay salting.",
  ],
  cards: [
    [
      "Thêm node vào Redis Cluster có giải được hot key không?",
      "Không. Key hash về một slot nên vẫn chỉ một node phục vụ. Đọc nóng cần local cache, ghi nóng cần tách key.",
    ],
    [
      "Vì sao salting hợp cho ghi nóng mà không hợp cho đọc nóng?",
      "Salting rải ghi ra N key nhưng mỗi lần đọc phải gộp N key. Đọc nóng chữa rẻ hơn bằng bản sao trong cache.",
    ],
    [
      "Row key bắt đầu bằng timestamp gây vấn đề gì?",
      "Mọi ghi mới rơi vào cuối dải key nên dồn vào một node. Đặt trường cardinality cao như user ID lên trước.",
    ],
  ],
});
