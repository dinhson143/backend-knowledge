BK.topic({
  id: "redis",
  track: "sd",
  section: "sd-deep",
  title: "Redis chuyên sâu",
  goal: "Dùng Redis cho cache, counter, lock, leaderboard và biết giới hạn của nó",
  needs: ["dist-cache", "consistent-hashing"],
  tldr: {
    t: "Redis là **in-memory data structure server**: một thread chạy lệnh nên mỗi lệnh atomic, < 1ms, ~100k+ ops/s mỗi node. Dữ liệu trong RAM, replication **bất đồng bộ**.",
    why: "Một thread nên `INCR` không bao giờ race. Primary ack client trước khi gửi sang replica, nên failover có thể mất write vừa ack.",
  },
  story: {
    problem: "Truy cập lặp lại (session, đếm view, top 10) làm DB quá tải; cache từng server không share được counter hay lock.",
    idea: "Server dùng chung giữ dữ liệu trong RAM, có sẵn cấu trúc dữ liệu, chạy lệnh tuần tự nên nhanh và atomic.",
    tradeoff: "RAM đắt, persistence và replication bất đồng bộ nên có thể mất dữ liệu; một lệnh chậm chặn mọi client.",
  },
  sections: [
    {
      title: "Cấu trúc dữ liệu → bài toán",
      table: {
        head: ["Kiểu", "Lệnh chính", "Dùng cho"],
        rows: [
          ["String", "`GET` `SET` `INCR` `SET NX PX`", "Cache, counter, lock, idempotency key"],
          {
            cells: ["Hash", "`HSET` `HGET` `HINCRBY`", "Object đổi từng field (session, profile)"],
            why: "Sửa một field mà không đọc-sửa-ghi cả JSON, nên tránh race. Hash nhỏ mã hoá listpack, tốn ít RAM hơn key rời.",
          },
          {
            cells: ["List", "`LPUSH` `BRPOP` `LRANGE`", "Queue đơn giản, N id gần nhất"],
            why: "Push/pop hai đầu O(1), `BRPOP` chặn chờ nên worker không polling. `LPUSH` + `LTRIM 0 99` giữ 100 phần tử mới nhất.",
          },
          ["Set", "`SADD` `SISMEMBER` `SINTER`", "Tập duy nhất, bạn chung, đã thấy"],
          {
            cells: ["Sorted Set", "`ZADD` `ZINCRBY` `ZRANGE … REV` `ZRANGE … BYSCORE`", "Leaderboard, top K, sliding window, lịch hẹn"],
            why: "Skiplist + hash table: cập nhật O(log N), lấy top K O(log N + K). Score là timestamp thì thành sliding window.",
          },
          {
            cells: ["Bitmap / HyperLogLog", "`SETBIT` `BITCOUNT`, `PFADD` `PFCOUNT`", "DAU, unique visitor, bộ nhớ rất nhỏ"],
            why: "Bitmap 1 bit mỗi user: 100 triệu user ~12MB một ngày. HyperLogLog tối đa 12KB, sai số ~0.81%.",
          },
          {
            cells: ["Geo", "`GEOADD` `GEOSEARCH`", "Tài xế gần nhất, cửa hàng gần"],
            why: "Geohash 52 bit làm score của sorted set, nên điểm gần có score gần, chỉ quét vài khoảng.",
          },
          {
            cells: ["Stream", "`XADD` `XREADGROUP` `XACK`", "Log nhẹ có consumer group"],
            why: "Kafka thu nhỏ: có pending list (đã giao chưa `XACK`) để giao lại.",
          },
          {
            cells: ["Pub/Sub", "`PUBLISH` `SUBSCRIBE`", "Fan-out realtime, **không lưu**"],
            why: "Chỉ chuyển tới connection đang subscribe lúc `PUBLISH`, offline là mất.",
          },
        ],
      },
    },
    {
      title: "Vì sao nhanh và atomic",
      points: [
        {
          t: "**In-memory** — không chạm đĩa trên đường request.",
          why: "RAM ~100ns, SSD ~100µs. Nhưng lợi lớn hơn là dữ liệu nằm sẵn dưới dạng cấu trúc trong RAM, không phải qua buffer pool, latch và page của đĩa như DB truyền thống (bài Storage Engine: B-Tree, LSM, WAL). RDB/AOF chạy nền, không nằm trên đường trả lời.",
        },
        {
          t: "**Một thread thực thi lệnh** — không cần lock, mỗi lệnh atomic.",
          why: "Chỉ main thread sửa dữ liệu. I/O threads (từ 6.0) chỉ đọc socket, parse request và ghi response.",
        },
        {
          t: "**Nhiều bước atomic** — `MULTI/EXEC` không rollback, không đọc giữa chừng được; **Lua script** (`EVAL`) chạy trọn trên server trong một round-trip.",
          why: "Lệnh trong `MULTI` chỉ chạy lúc `EXEC`, nên không dùng kết quả lệnh trước được. \"Đọc-so sánh-ghi\" thì dùng Lua hoặc Redis Functions (7.0).",
        },
        {
          t: "**Pipelining** — gửi nhiều lệnh một lần, 100 lệnh tốn ~1 RTT thay vì ~100.",
          why: "Không atomic: lệnh client khác vẫn xen vào được.",
        },
        {
          t: "**Hệ quả** — một lệnh chậm chặn mọi client: dùng `SCAN` thay `KEYS *`, `UNLINK` cho big key, không `LRANGE 0 -1` trên list triệu phần tử.",
          why: "`KEYS *` quét mọi key nên trên keyspace lớn có thể chặn hàng giây. `UNLINK` giải phóng bộ nhớ ở thread nền.",
        },
      ],
    },
    {
      title: "Pattern hay dùng trong phỏng vấn",
      table: {
        head: ["Pattern", "Cách làm", "Lưu ý"],
        rows: [
          {
            cells: ["Cache-aside", "`GET` → miss → DB → `SET key val EX 300`", "TTL + jitter; xoá key khi ghi"],
            why: "Jitter ±10% tránh nhiều key hết hạn cùng lúc. Xoá thay vì set để hai lần ghi không đặt giá trị cũ vào cache.",
          },
          {
            cells: ["Distributed lock", "`SET lock <rand> NX PX 30000`; Lua nhả", "Failover, GC pause: chỉ hợp lock tránh làm trùng việc"],
            why: "Lua so value ngẫu nhiên rồi mới `DEL`, không xoá nhầm lock người khác. GC pause quá 30s hay failover thì hai client cùng giữ lock. Value ngẫu nhiên không tăng dần nên không làm fencing token được (https://martin.kleppmann.com/2016/02/08/how-to-do-distributed-locking.html). Xem Distributed Lock.",
          },
          {
            cells: ["Rate limiter", "`INCR`+`EXPIRE`, ZSET, token bucket bằng Lua", "Lua để atomic giữa gateway"],
            why: "Token bucket đọc, tính nạp rồi trừ; làm ở client thì hai gateway cùng thấy còn token.",
          },
          {
            cells: ["Leaderboard", "`ZINCRBY board 10 user`; `ZRANGE board 0 9 REV WITHSCORES`", "O(log N) mỗi lần cập nhật"],
            why: "Skiplist giữ thứ tự sẵn, không phải sort lại như `ORDER BY score LIMIT 10`.",
          },
          {
            cells: ["Session store", "`HSET session:{id} …` + `EXPIRE`", "Mất session thường chấp nhận được"],
            why: "Mất session chỉ buộc đăng nhập lại, không mất dữ liệu nghiệp vụ.",
          },
          {
            cells: ["Pub/Sub fan-out", "Server giữ WebSocket `SUBSCRIBE user:{id}`", "Không bền, kết hợp inbox DB"],
            why: "Ghi inbox vào DB trước rồi publish, để user offline lấy lại khi kết nối.",
          },
          {
            cells: ["Idempotency key", "`SET idem:{key} result NX EX 86400`", "Request lặp trả kết quả cũ"],
            why: "`NX` chỉ cho request đầu tạo key. TTL 24h đủ bao các lần retry thực tế.",
          },
        ],
      },
    },
    {
      title: "TTL & eviction",
      points: [
        {
          t: "**TTL** — `EXPIRE key 60`. Xoá theo lazy (khi truy cập) + active (lấy mẫu định kỳ), nên RAM có thể chưa giải phóng ngay.",
          why: "Active lấy mẫu ~10 lần/s vì quét mọi key sẽ chặn thread chính.",
        },
      ],
      table: {
        head: ["maxmemory-policy", "Hành vi khi đầy RAM", "Hợp với"],
        rows: [
          {
            cells: ["noeviction (mặc định)", "Báo lỗi khi ghi", "Redis là nơi lưu chính"],
            why: "Lỗi ghi (`OOM`) lộ ra ngay, còn mất key thì im lặng. Đây là giá trị mặc định trong `redis.conf`, và trên 64-bit `maxmemory` mặc định là 0 (không giới hạn), nên dùng làm cache phải tự đặt cả hai (https://github.com/redis/redis/blob/unstable/redis.conf, https://redis.io/docs/latest/develop/reference/eviction/).",
          },
          {
            cells: ["allkeys-lru", "Đuổi key lâu nhất chưa dùng", "Cache chung, phổ biến nhất"],
            why: "Docs gọi đây là lựa chọn mặc định tốt khi một phần nhỏ key được đọc nhiều hơn hẳn. LRU xấp xỉ: lấy mẫu `maxmemory-samples` (mặc định 5) rồi đuổi key cũ nhất trong mẫu.",
          },
          {
            cells: ["allkeys-lfu", "Đuổi key ít dùng nhất", "Có tập key hot ổn định"],
            why: "Một đợt quét nhiều key mới không đẩy được key hot ra như LRU.",
          },
          ["volatile-lru / volatile-ttl", "Chỉ đuổi key TTL; hết thì báo lỗi", "Trộn cache và dữ liệu cần giữ"],
        ],
      },
    },
    {
      title: "Persistence",
      table: {
        head: ["Cách", "Hoạt động", "Đánh đổi"],
        rows: [
          {
            cells: ["RDB", "Snapshot định kỳ (fork process)", "Restart nhanh; mất từ snapshot cuối"],
            why: "`fork()` với copy-on-write nên không chặn process chính, nhưng tốn thêm RAM khi ghi nhiều.",
          },
          {
            cells: ["AOF", "Log mọi lệnh, `fsync everysec`", "Mất khoảng 1s ghi khi sự cố; cần rewrite"],
            why: "100 lần `INCR` là 100 dòng, nên phải rewrite định kỳ (https://redis.io/docs/latest/operate/oss_and_stack/management/persistence/).",
          },
          {
            cells: ["RDB + AOF", "Kết hợp", "Khuyến nghị khi cần bền"],
            why: "Từ Redis 7, AOF rewrite tạo base file dạng RDB cộng file incremental.",
          },
          {
            cells: ["Không bật", "Cache thuần", "Restart = cache lạnh"],
            why: "Restart là mọi request miss và đổ vào DB.",
          },
        ],
      },
    },
    {
      title: "High availability & scale",
      points: [
        {
          t: "**Replication** — primary sang replica **bất đồng bộ**: đọc replica có thể thấy giá trị cũ, failover có thể mất write đã ack.",
          why: "Primary ack client trước khi gửi sang replica. `WAIT` giảm rủi ro nhưng không biến Redis thành strong consistency, nên tính tới khi dùng Redis làm lock hoặc nơi lưu chính.",
        },
        {
          t: "**Sentinel** — giám sát và tự failover cho primary/replica không shard.",
          why: "Đủ quorum đồng ý primary chết thì promote replica. Không chia dữ liệu, nên dataset phải vừa một máy.",
        },
        {
          t: "**Redis Cluster** — 16,384 hash slot, `slot = CRC16(key) mod 16384`; sai node thì nhận `MOVED`.",
          why: "Thêm node chỉ chuyển một số slot, không tính lại mọi key.",
        },
        {
          t: "**Hash tag** — lệnh nhiều key chỉ chạy khi cùng slot: `{user42}:cart`, `{user42}:profile`.",
          why: "Chỉ phần trong `{}` được hash, nên hai key chắc chắn cùng node.",
        },
      ],
    },
    {
      title: "Câu hỏi hay bị hỏi sâu",
      points: [
        {
          t: "**Hot key** — một key làm một shard quá tải; xử lý bằng salting `key#0..N` và local cache ở app.",
          why: "Một key chỉ nằm trên một node, nên thêm node không giúp.",
        },
        {
          t: "**Big key** — hash/list hàng triệu phần tử làm lệnh chậm, migrate khó; chia thành `followers:{id}:{bucket}`.",
          why: "`HGETALL`, `DEL` trên big key chặn main thread hàng trăm ms.",
        },
        {
          t: "**Cache hay nguồn sự thật?** — mặc định coi Redis là cache: chỉ giữ dữ liệu nóng có TTL, dữ liệu lạnh để ở DB.",
          why: "Dataset phải vừa RAM. Làm nơi lưu chính chỉ khi chấp nhận mất ít dữ liệu, hoặc bật AOF `everysec` kèm replica để giảm cửa sổ mất dữ liệu.",
        },
      ],
    },
    {
      title: "Redis hay lựa chọn khác?",
      points: [
        {
          t: "**License & Valkey** — Redis đổi license từ 7.4; **Valkey** tách từ mã BSD, do Linux Foundation bảo trợ.",
          why: "Redis ≤ 7.2 là BSD; 7.4 sang RSALv2/SSPLv1; 8.0 thêm AGPLv3 (https://redis.io/legal/licenses/, https://valkey.io/). Đây là câu hỏi license, không phải thiết kế; nói \"Redis (hoặc Valkey)\" là đủ.",
        },
      ],
      table: {
        head: ["", "Redis", "Memcached", "Kafka"],
        rows: [
          ["Dữ liệu", "Nhiều cấu trúc", "Chỉ key–value string", "Log message"],
          ["Bền", "RDB/AOF tuỳ chọn", "Không", "Bền trên đĩa, có replica"],
          {
            cells: ["Scale", "Cluster theo slot", "Client-side sharding, multi-thread", "Partition"],
            why: "Memcached không có cluster, client tự hash key, nhưng mỗi node dùng nhiều thread.",
          },
          ["Chọn khi", "Cache, lock, rank, geo, rate limit", "Cache thuần, tận dụng nhiều core", "Event bền, replay, nhiều consumer"],
        ],
      },
    },
  ],
  tips: [
    "Đưa Redis vào thiết kế thì nói rõ: **key**, cấu trúc, TTL, và **mất dữ liệu** thì sao.",
  ],
  diagrams: [
    {
      src: "content/svg/redis-cluster-slots.svg",
      caption: "Client tự tính slot của key và đi thẳng tới đúng master, nhầm thì nhận `MOVED`.",
      source: "https://redis.io/docs/latest/operate/oss_and_stack/reference/cluster-spec/",
    },
  ],
  related: ["cache-aside", "stampede", "redlock", "token-bucket"],
  cards: [
    [
      "Đọc-tính-ghi nhiều bước atomic trong Redis?",
      "Lua script (EVAL) chạy trọn trên server. MULTI/EXEC không rollback, không đọc giữa chừng được.",
    ],
    [
      "Leaderboard top 10 bằng Redis?",
      "ZINCRBY để cập nhật, ZRANGE board 0 9 REV WITHSCORES lấy top 10; `ZREVRANGE` deprecated từ 6.2 (https://redis.io/docs/latest/commands/zrevrange/).",
    ],
    [
      "Lock Redis cho thao tác quan trọng cần thêm gì?",
      "Fencing token tăng dần từ lock service có consensus (ZooKeeper, etcd); storage từ chối token cũ. Value ngẫu nhiên của lock Redis không làm token được.",
    ],
  ],
});
