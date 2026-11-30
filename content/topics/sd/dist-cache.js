BK.topic({
  id: "dist-cache",
  track: "sd",
  section: "sd-tech",
  title: "Distributed Cache",
  goal: "Dùng một lớp cache chung cho nhiều instance mà không lệch dữ liệu",
  needs: ["caching"],
  tldr: {
    t: "Redis/Memcached làm cache **dùng chung** giữa các instance. Vẫn phải chọn write strategy, invalidation, eviction (xem Caching).",
    why: "Mọi instance thấy cùng một bản nên hết lệch giữa các cache local. Nhưng nó vẫn là bản sao của DB.",
  },
  story: {
    problem: "Cache local mỗi instance một bản: sửa profile qua A, B vẫn trả bản cũ; mỗi instance tự warm nên hit rate thấp.",
    idea: "Tách cache thành cụm riêng dùng chung trong RAM, đọc dưới ~1ms, warm một lần cho cả fleet.",
    tradeoff: "Thêm một network hop, một hệ phải vận hành, và invalidation sai thì dữ liệu lệch DB.",
  },
  points: [
    {
      t: "**Write strategy** — Write-Through, Write-Around (kèm invalidation / TTL ngắn), Write-Back.",
      why: "Through: cache luôn mới, ghi chậm. Around: phải xoá key hoặc TTL ngắn. Back: ghi nhanh, cache chết trước flush là mất dữ liệu.",
    },
    {
      t: "**Invalidation** — xoá key sau khi ghi DB (cache-aside), TTL làm lưới an toàn, hoặc nghe CDC.",
      why: "Cache không tự biết DB đã đổi, nên không ai xoá thì nó trả bản cũ tới khi TTL hết.",
    },
    "**Eviction** — LRU bỏ key lâu chưa dùng, LFU bỏ key ít dùng (chống scan lớn đẩy bay key hot), FIFO đơn giản nhưng có thể bỏ key hot.",
    {
      t: "+ Redis mặc định `maxmemory-policy noeviction`: đầy bộ nhớ thì lệnh ghi báo lỗi, không tự xoá key. Làm cache thì đặt `allkeys-lru` hoặc `allkeys-lfu`.",
      why: "LRU, LFU của Redis là xấp xỉ: lấy mẫu vài key ngẫu nhiên rồi bỏ key tệ nhất trong mẫu, nhờ vậy tốn ít bộ nhớ (https://redis.io/docs/latest/develop/reference/eviction/, https://github.com/redis/redis/blob/unstable/redis.conf).",
    },
    {
      t: "+ Redis còn làm: rate limiter (counter + TTL), leaderboard (sorted set), distributed lock, geo index (`GEOSEARCH`), pub/sub.",
      why: "Redis chạy lệnh tuần tự trên một thread nên mỗi lệnh atomic. `INCR` + `EXPIRE`, `ZADD`/`ZRANGE` O(log n), `SET NX` cho lock.",
    },
  ],
  cards: [
    [
      "Kể các việc Redis làm được ngoài cache.",
      "Rate limiter, leaderboard (sorted set), distributed lock, geospatial search, pub/sub.",
    ],
  ],
});
