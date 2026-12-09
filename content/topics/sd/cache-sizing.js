BK.topic({
  id: "cache-sizing",
  track: "sd",
  section: "sd-core",
  title: "Định cỡ cache: working set & hit ratio",
  goal: "Tính dung lượng cache từ working set và số query còn xuống DB theo hit ratio",
  needs: ["caching", "dist-cache", "capacity-estimation"],
  tldr: {
    t: "Cỡ cache tính từ **working set**: tập key được đọc trong một cửa sổ thời gian. Tải xuống DB bằng QPS đọc nhân **miss ratio**, nên hit 90% lên 99% giảm tải DB 10 lần.",
    why: "Miss ratio bằng 1 trừ hit ratio. 10.000 QPS đọc với hit ratio 90% để 1.000 QPS xuống DB, với 99% chỉ còn 100 QPS; đây là phép tính, không phải số đo. Redis tính hit ratio từ `keyspace_hits` và `keyspace_misses` trong `INFO stats` (https://redis.io/docs/latest/develop/reference/eviction/).",
  },
  story: {
    problem: "Chọn cỡ cache theo cảm tính: nhỏ quá thì DB vẫn quá tải, lớn quá thì trả RAM cho key không ai đọc.",
    idea: "Đo working set và đường cong hit ratio theo dung lượng, rồi chọn điểm mà tải còn xuống DB vừa sức DB.",
    tradeoff: "Đường cong mỗi workload một dạng và có thể có bậc, nên phải đo trên traffic thật thay vì ngoại suy.",
  },
  diagrams: [
    {
      src: "content/svg/cache-sizing-steps.svg",
      caption: "Năm bước định cỡ cache, và QPS còn xuống DB theo hit ratio với 50.000 QPS đọc: DB chịu 2.000 QPS thì cần hit ratio từ 96%.",
      source: "https://redis.io/docs/latest/develop/reference/eviction/",
    },
  ],
  sections: [
    {
      title: "Năm bước định cỡ",
      intro: "Mỗi bước dùng kết quả bước trước: từ dữ liệu được đọc tới số node cần chạy.",
      flow: true,
      points: [
        {
          t: "**Ước lượng working set** — đếm số key được đọc trong cửa sổ, ví dụ 24 giờ, nhân kích thước trung bình mỗi key.",
          why: "Working set khác toàn bộ dữ liệu: bảng 1 TB mà chỉ một phần nhỏ bản ghi được đọc trong ngày thì cache chỉ cần chứa phần đó. Kích thước mỗi key đo bằng `MEMORY USAGE`, con số gồm cả overhead quản lý: chuỗi rỗng đã tốn 56 byte trên Redis 7.2 64-bit (https://redis.io/docs/latest/commands/memory-usage/).",
        },
        {
          t: "**Chọn hit ratio từ sức DB** — miss ratio tối đa bằng QPS đọc DB chịu được chia QPS đọc của hệ.",
          why: "DB chịu 2.000 QPS đọc, hệ nhận 50.000 QPS đọc thì miss ratio phải ≤ 4%, tức hit ratio ≥ 96%. Tính ở tải đỉnh, vì miss giờ cao điểm mới làm DB sập. Phép tính giả định miss rải đều; key nóng hết hạn cùng lúc tạo đợt dồn, xem Caching.",
        },
        {
          t: "**Đọc miss ratio curve** — tìm dung lượng nhỏ nhất đạt hit ratio mục tiêu trên đường cong đo được.",
          why: "Miss ratio curve vẽ tỉ lệ miss theo dung lượng cache: miss giảm khi cache lớn lên, mỗi workload một dạng (https://www.usenix.org/conference/fast15/technical-sessions/presentation/waldspurger). Đường cong dựng từ trace truy cập thật; SHARDS lấy mẫu dưới 1% mà sai số miss ratio trung bình dưới 0,01.",
        },
        {
          t: "**Chừa RAM ngoài dữ liệu** — để chỗ cho replication buffer, fragmentation và fork khi snapshot.",
          why: "Buffer replication và AOF không tính vào `maxmemory`, nên Redis khuyên đặt `maxmemory` chừa lại một ít RAM (https://redis.io/docs/latest/develop/reference/eviction/). ElastiCache mặc định `reserved-memory-percent` 25% và khuyên không giảm; fork khi bgsave hay full sync có thể làm bộ nhớ tăng gấp đôi (https://docs.aws.amazon.com/AmazonElastiCache/latest/dg/redis-memory-management.html).",
        },
        {
          t: "**Chia ra shard rồi thêm replica** — số shard bằng working set chia `maxmemory` một node; replica không tăng số key giữ được.",
          why: "Replica chứa cùng dữ liệu với primary nên chỉ tăng sức đọc và chịu lỗi, và nhân tổng RAM phải trả. Mỗi shard còn phải gánh phần QPS của nó: key nóng dồn vào một shard thì thêm shard không giúp, xem Caching.",
        },
      ],
    },
    {
      title: "Hit ratio và tải còn xuống DB",
      intro: "Ví dụ với 50.000 QPS đọc. Mỗi bậc 9 thêm vào chia tải DB cho 10.",
      table: {
        head: ["Hit ratio", "Miss ratio", "QPS xuống DB"],
        rows: [
          ["80%", "20%", "10.000"],
          ["90%", "10%", "5.000"],
          ["95%", "5%", "2.500"],
          {
            cells: ["99%", "1%", "500"],
            why: "Từ 95% lên 99% chỉ thêm 4 điểm hit ratio nhưng tải DB giảm 5 lần, vì tải tỉ lệ với miss ratio chứ không với hit ratio.",
          },
          ["99,9%", "0,1%", "50"],
        ],
      },
    },
    {
      title: "Đo khi đang chạy",
      table: {
        head: ["Tín hiệu", "Nghĩa là", "Làm gì"],
        rows: [
          {
            cells: ["Hit ratio thấp hơn dự tính", "Cache đang đuổi nhầm key hoặc key hết hạn quá sớm.", "Xem `evicted_keys` và `expired_keys` trước khi thêm RAM."],
            why: "Redis lấy ví dụ: tập key nóng nhận khoảng 75% truy cập thì hit ratio nên quanh 75%. Thấp hơn mà `evicted_keys` cao thì policy đuổi sai key; `expired_keys` cao thì TTL quá ngắn (https://redis.io/docs/latest/develop/reference/eviction/).",
          },
          {
            cells: ["`Evictions` tăng đều", "Cache đầy và đang đuổi key còn được đọc lại.", "Tăng dung lượng hoặc thử policy LFU."],
            why: "Metric `Evictions` của ElastiCache lấy từ `evicted_keys`; `CacheHitRate` dưới khoảng 80% nghĩa là nhiều key bị đuổi, hết hạn hoặc không tồn tại (https://docs.aws.amazon.com/AmazonElastiCache/latest/dg/CacheMetrics.Redis.html).",
          },
          {
            cells: ["Miss cao dù RAM còn trống", "Miss đến từ key không tồn tại, không phải thiếu chỗ.", "Thêm RAM không giúp; cache kết quả rỗng."],
            why: "`EXISTS` báo key vắng mặt cũng tính là keyspace miss (https://redis.io/docs/latest/develop/reference/eviction/). Cache penetration và Bloom filter: xem Caching.",
          },
        ],
      },
    },
    {
      title: "Bẫy hay gặp",
      points: [
        {
          t: "**Định cỡ theo cả DB** — cache bằng cỡ DB là trả RAM cho phần không ai đọc.",
          why: "Truy cập thường lệch: Redis dựa vào nguyên lý Pareto, một phần nhỏ key nhận phần lớn truy cập, để khuyên `allkeys-lru` khi chưa có lý do chọn policy khác (https://redis.io/docs/latest/develop/reference/eviction/).",
        },
        {
          t: "**Ngoại suy tuyến tính** — gấp đôi RAM không gấp đôi hit ratio.",
          why: "Đường cong có đoạn gần phẳng và có chỗ tụt đột ngột. Cliffhanger gọi chỗ đó là performance cliff: đổi nhỏ dung lượng làm hit rate đổi lớn (https://www.usenix.org/conference/nsdi16/technical-sessions/presentation/cidon).",
        },
        {
          t: "**Quên lúc cache nguội** — hit ratio tính ở trạng thái ổn định; sau deploy hay thay node, DB nhận gần hết lượt đọc.",
          why: "Cache mới rỗng nên mọi lần đọc đầu đều miss, tới khi working set được nạp lại. Phải định cỡ DB cho đợt đó hoặc nạp trước, xem Cache warming & refresh-ahead.",
        },
        {
          t: "**Chỉ nhìn hit ratio chung** — tách theo loại key hoặc endpoint.",
          why: "Suy luận: hit ratio chung là trung bình có trọng số, nên loại key đọc nhiều mà hit cao che được một endpoint hit thấp đang dồn query vào DB.",
        },
      ],
    },
  ],
  tips: [
    "Nói theo thứ tự: working set bao nhiêu GB, hit ratio mục tiêu, QPS còn xuống DB, số node sau khi chừa RAM.",
    "Hỏi có đáng thêm RAM không thì trả lời bằng miss ratio: 99% lên 99,9% giảm tải DB 10 lần.",
  ],
  cards: [
    [
      "Vì sao tăng hit ratio từ 99% lên 99,9% vẫn đáng giá?",
      "Tải xuống DB tỉ lệ với miss ratio: 1% xuống 0,1% là giảm 10 lần query vào DB.",
    ],
    [
      "Vì sao không đặt `maxmemory` bằng toàn bộ RAM?",
      "Replication buffer, fragmentation và fork khi snapshot cần RAM ngoài dữ liệu; ElastiCache mặc định chừa 25%.",
    ],
    [
      "Vì sao thêm RAM không chữa hit ratio thấp khi RAM còn trống?",
      "Miss không do eviction mà do key không tồn tại hoặc TTL ngắn. Xem `expired_keys`, cache kết quả rỗng.",
    ],
  ],
});
