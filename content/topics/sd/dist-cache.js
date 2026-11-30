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
    problem: "Cache local mỗi instance một bản: sửa profile qua A, B vẫn trả bản cũ; instance tự warm nên hit rate thấp.",
    idea: "Tách cache thành cụm riêng dùng chung trong RAM, đọc dưới ~1ms, warm một lần cho cả fleet.",
    tradeoff: "Thêm một network hop, một hệ phải vận hành, và invalidation sai thì dữ liệu lệch DB.",
  },
  sections: [
    {
      title: "Ba quyết định của cache chung",
      table: {
        head: ["Khái niệm", "Là gì"],
        rows: [
          {
            cells: ["Write strategy", "Write-Through, Write-Around (kèm invalidation hoặc TTL ngắn) hoặc Write-Back."],
            why: "Through giữ cache luôn mới nhưng ghi chậm. Back ghi nhanh, nhưng cache chết trước flush là mất dữ liệu.",
          },
          {
            cells: ["Invalidation", "Xoá key sau khi ghi DB (cache-aside), hoặc nghe CDC."],
            why: "Cache không tự biết DB đã đổi, nên không ai xoá thì nó trả bản cũ tới khi TTL hết. TTL làm lưới an toàn.",
          },
          {
            cells: ["Eviction", "Bỏ key khi RAM đầy theo LRU, LFU hoặc FIFO."],
            why: "LRU bỏ key lâu chưa dùng, LFU bỏ key ít dùng, FIFO bỏ key vào trước. LFU chống việc scan lớn đẩy bay key hot. FIFO dễ bỏ nhầm key hot vì chỉ xét thứ tự vào.",
          },
        ],
      },
    },
    {
      title: "Redis",
      table: {
        head: ["Khái niệm", "Là gì"],
        rows: [
          {
            cells: ["Mặc định `noeviction`", "Chạm `maxmemory` thì lệnh ghi báo lỗi; làm cache nên chọn `allkeys-lru`."],
            why: "Trên 64-bit mặc định không đặt trần `maxmemory`. LRU, LFU của Redis là xấp xỉ: lấy mẫu vài key ngẫu nhiên rồi bỏ key tệ nhất trong mẫu (https://redis.io/docs/latest/develop/reference/eviction/, https://github.com/redis/redis/blob/unstable/redis.conf).",
          },
          {
            cells: ["Việc khác ngoài cache", "Rate limiter, leaderboard, distributed lock, geo index, pub/sub."],
            why: "Redis chạy lệnh tuần tự trên một thread nên mỗi lệnh atomic. Rate limiter dùng `INCR` + `EXPIRE` (counter + TTL); leaderboard dùng sorted set với `ZADD`/`ZRANGE` O(log n); lock dùng `SET NX`; geo index dùng `GEOSEARCH`.",
          },
        ],
      },
    },
  ],
  cards: [
    [
      "Kể các việc Redis làm được ngoài cache.",
      "Rate limiter, leaderboard (sorted set), distributed lock, geospatial search, pub/sub.",
    ],
  ],
});
