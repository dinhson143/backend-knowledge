BK.topic({
  id: "cache-eviction-policies",
  track: "sd",
  section: "sd-core",
  title: "Cache Eviction: LRU, LFU, TinyLFU",
  goal: "Chọn eviction policy theo access pattern và giữ key nóng khi có scan một lần",
  needs: ["caching", "cache-sizing"],
  tldr: {
    t: "**Eviction** chọn key bỏ khi cache đầy. LRU thua scan; LFU cần **decay**; TinyLFU thêm **admission**: key mới chỉ vào khi dùng nhiều hơn key sắp bị đuổi.",
    why: "LRU coi mọi lượt truy cập mới là quan trọng, nên một lần quét qua dữ liệu lạ đẩy hết key nóng ra. LFU đếm tần suất, nhưng không giảm dần thì key từng nóng bám mãi. Admission chặn key chỉ xuất hiện một lần ngay ở cửa, trước khi nó chiếm chỗ (https://arxiv.org/abs/1512.00727).",
  },
  story: {
    problem: "Job báo cáo đêm đọc qua hàng triệu key một lần, sáng ra hit ratio tụt vì key nóng đã bị LRU đuổi.",
    idea: "Bỏ key theo tần suất có giảm dần, và không cho key mới vào nếu nó chưa chứng tỏ được dùng nhiều.",
    tradeoff: "Phải giữ thêm bộ đếm tần suất, và key mới thật sự nóng mất vài lượt mới được giữ lại.",
  },
  diagrams: [
    {
      src: "content/svg/cache-eviction-policies-wtinylfu.svg",
      caption: "Một key đi qua W-TinyLFU: sketch đếm tần suất, key mới vào window LRU nhỏ, ứng viên đấu victim của main theo tần suất; số trên hình theo sáu bước của flow.",
      source: "https://github.com/ben-manes/caffeine/wiki/Design",
    },
  ],
  table: {
    head: ["Policy", "Giữ lại", "Hỏng khi", "Gặp ở"],
    rows: [
      {
        cells: ["LRU", "Key được dùng gần đây nhất.", "Scan một lần đẩy key nóng ra.", "Redis `allkeys-lru`, lựa chọn khởi đầu khi chưa rõ pattern."],
        why: "Redis không chạy LRU chính xác mà lấy mẫu vài key rồi bỏ key lâu chưa dùng nhất, mặc định `maxmemory-samples 5`; tăng lên 10 gần LRU thật hơn, đổi lại tốn CPU (https://redis.io/docs/latest/develop/reference/eviction/).",
      },
      {
        cells: ["LFU", "Key được dùng nhiều nhất, có giảm dần theo thời gian.", "Thiếu decay thì key từng nóng chiếm chỗ mãi.", "Redis `allkeys-lfu`, từ Redis 4.0."],
        why: "Redis ước lượng tần suất bằng Morris counter vài bit mỗi key, cộng chu kỳ decay để giảm counter khi key thôi được dùng (https://redis.io/docs/latest/develop/reference/eviction/). Nhờ decay, LFU theo kịp khi access pattern đổi.",
      },
      {
        cells: ["Midpoint insertion", "Trang được đọc lại sau một khoảng chờ.", "Đặt sai khoảng chờ thì key nóng thật cũng già nhanh.", "InnoDB buffer pool."],
        why: "InnoDB chia LRU list thành phần new và old, mặc định old chiếm 3/8; trang mới đọc vào chèn ở đầu phần old, chưa vào phần new ngay (https://dev.mysql.com/doc/refman/8.4/en/innodb-buffer-pool.html).",
      },
      {
        cells: ["W-TinyLFU", "Key có tần suất lịch sử cao hơn key sắp bị đuổi.", "Tốn sketch khoảng 8 byte mỗi entry.", "Caffeine (Java)."],
        why: "Caffeine đặt một LRU nhỏ làm admission window trước vùng main là Segmented LRU; key rời window chỉ được nhận nếu TinyLFU cho qua (https://github.com/ben-manes/caffeine/wiki/Efficiency). Bộ đếm là CountMinSketch 4 bit, cần 8 byte mỗi entry để chính xác (https://github.com/ben-manes/caffeine/wiki/Design).",
      },
      {
        cells: ["Random", "Không ưu tiên key nào.", "Có tập key nóng rõ rệt.", "Redis `allkeys-random`."],
        why: "Redis khuyên `allkeys-random` khi mọi key được truy cập gần như đều nhau, ví dụ app đọc dữ liệu theo vòng lặp (https://redis.io/docs/latest/develop/reference/eviction/).",
      },
    ],
  },
  sections: [
    {
      title: "Một key mới đi qua W-TinyLFU",
      flow: true,
      points: [
        {
          t: "**Đếm tần suất** — mỗi lượt truy cập tăng counter của key trong frequency sketch.",
          why: "Sketch ước lượng tần suất theo xác suất, dựa trên lý thuyết Bloom filter nên rất gọn (https://arxiv.org/abs/1512.00727). Counter tối đa 15 vì chỉ có 4 bit (https://github.com/ben-manes/caffeine/blob/master/caffeine/src/main/java/com/github/benmanes/caffeine/cache/FrequencySketch.java).",
        },
        {
          t: "**Vào admission window** — key mới luôn vào window LRU nhỏ trước, chưa phải qua admission.",
          why: "Window giữ hit ratio cao khi key có burst ngắn theo thời gian gần, những key mà bộ lọc tần suất sẽ từ chối nếu xét ngay (https://github.com/ben-manes/caffeine/wiki/Efficiency).",
        },
        {
          t: "**So với victim** — window đầy thì ứng viên rời window đấu với victim của vùng main; key tần suất cao hơn ở lại.",
          why: "TinyLFU so victim của window với victim của main và giữ entry có lượt dùng lịch sử cao hơn (https://github.com/ben-manes/caffeine/wiki/Design). Suy luận: key của một lần scan có tần suất thấp nên thường thua và bị bỏ, không đẩy key nóng ra.",
        },
        {
          t: "**Nhận ngẫu nhiên một ít** — khoảng 1% ứng viên bị từ chối có tần suất vừa vẫn được nhận.",
          why: "Kẻ tấn công có thể dùng va chạm hash để đẩy tần suất ước lượng của victim lên, khiến mọi ứng viên mới đều thua. Nhận ngẫu nhiên một ít ứng viên bị từ chối phá kiểu tấn công đó (https://github.com/ben-manes/caffeine/wiki/Design).",
        },
        {
          t: "**Giảm dần định kỳ** — sau một cửa sổ mẫu, mọi counter bị chia đôi.",
          why: "Chia đôi làm tần suất phản ánh gần đây, nên key từng nóng tuần trước không thắng mãi. Caffeine đặt cửa sổ mẫu theo kích thước tối đa của cache (https://github.com/ben-manes/caffeine/blob/master/caffeine/src/main/java/com/github/benmanes/caffeine/cache/FrequencySketch.java).",
        },
        {
          t: "**Tự chỉnh tỉ lệ** — hill climbing đổi kích thước window và main theo hit ratio đo được.",
          why: "Workload thiên về recency cần window lớn, workload thiên về frequency cần main lớn. Caffeine lấy mẫu hit ratio, chỉnh rồi lặp lại tới khi tìm được cân bằng (https://github.com/ben-manes/caffeine/wiki/Design).",
        },
      ],
    },
    {
      title: "Scan resistance trong database",
      points: [
        {
          t: "**InnoDB** chỉ đưa trang lên phần new khi nó được đọc lại sau `innodb_old_blocks_time`, mặc định 1000 ms.",
          why: "Table scan đọc một trang vài lần liên tiếp rồi bỏ, nên khoảng chờ chặn trang của scan leo lên phần new. Bảng lớn hơn buffer pool thì `innodb_old_blocks_pct=5` giới hạn dữ liệu đọc một lần ở 5% buffer pool (https://dev.mysql.com/doc/refman/8.4/en/innodb-performance-midpoint_insertion.html).",
        },
        {
          t: "**PostgreSQL** cho query đọc nhiều trang một lần dùng ring buffer nhỏ, không chiếm cả shared buffers.",
          why: "Bulk read xin ring ít nhất 256 KB, bulk write xin ring 16 MB, và mọi ring bị chặn ở 1/8 `shared_buffers`; VACUUM có ring riêng chỉnh bằng `vacuum_buffer_usage_limit` (https://github.com/postgres/postgres/blob/master/src/backend/storage/buffer/README).",
        },
        {
          t: "**Cache ứng dụng** — job quét hay backfill đọc thẳng từ DB, không ghi kết quả vào cache chung.",
          why: "Suy luận từ hai cơ chế trên: dữ liệu chỉ đọc một lần không đáng chiếm chỗ của key nóng. Trang eviction của Redis không mô tả bước admission nào, nên cách chắc nhất là không nạp chúng vào cache.",
        },
      ],
    },
    {
      title: "Chỉnh LFU của Redis",
      table: {
        head: ["Tham số", "Mặc định", "Tác dụng"],
        rows: [
          {
            cells: ["`lfu-log-factor`", "10", "Số lượt truy cập cần để counter 0–255 bão hoà."],
            why: "Với factor 10, 100 lượt cho counter 10, 1.000 lượt cho 18, 100 nghìn lượt cho 142, 1 triệu lượt cho 255. Factor nhỏ phân biệt tốt key ít dùng, factor lớn phân biệt tốt key rất nóng (https://redis.io/docs/latest/develop/reference/eviction/).",
          },
          {
            cells: ["`lfu-decay-time`", "1 phút", "Chu kỳ giảm counter của key không được dùng; 0 là không bao giờ giảm."],
            why: "Counter bị giảm khi key được lấy mẫu và đã cũ hơn chu kỳ này, nên key thôi nóng dần trở thành ứng viên bị đuổi (https://redis.io/docs/latest/develop/reference/eviction/).",
          },
          {
            cells: ["`maxmemory-samples`", "5", "Số key lấy mẫu mỗi lần chọn key bỏ, cho cả LRU lẫn LFU."],
            why: "LFU chọn ứng viên bằng cùng cách lấy mẫu như LRU. Mẫu 10 chọn đúng hơn nhưng tốn CPU hơn (https://redis.io/docs/latest/develop/reference/eviction/).",
          },
        ],
      },
    },
  ],
  tips: [
    "Đổi policy dựa trên số đo: so `keyspace_hits`, `keyspace_misses` và `evicted_keys` trong `INFO stats` trước và sau.",
    "Được hỏi cache bị scan làm bẩn thì kể ba cách: admission, midpoint insertion và không nạp dữ liệu quét vào cache.",
  ],
  cards: [
    [
      "Vì sao một lần full scan làm hit ratio của LRU tụt?",
      "Mỗi key của scan thành key vừa dùng nhất, nên chúng đẩy key nóng ra dù không bao giờ được đọc lại.",
    ],
    [
      "LFU không có decay hỏng thế nào?",
      "Key từng rất nóng giữ counter cao mãi, chiếm chỗ của key đang nóng bây giờ.",
    ],
    [
      "Admission của TinyLFU khác eviction ở đâu?",
      "Eviction chọn key nào ra; admission quyết định key mới có được vào không, bằng cách so tần suất với key sắp bị đuổi.",
    ],
  ],
});
