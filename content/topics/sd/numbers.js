BK.topic({
  id: "numbers",
  track: "sd",
  section: "sd-core",
  title: "Numbers to Know",
  goal: "Ước lượng tải để biết khi nào cần cache, shard hay thêm máy",
  needs: ["delivery"],
  tldr: {
    t: "Thuộc vài con số **bậc độ lớn**: throughput một node, latency RAM, SSD và mạng, số giây trong ngày. Từ đó ước lượng nhanh có cần cache, shard hay thêm máy.",
    why: "Chia tải ước lượng cho năng lực một node là ra số máy cần, trước khi bàn thêm thành phần nào.",
  },
  story: {
    problem: "Không có con số trong đầu thì thấy \"1 triệu user\" là vội shard, thêm Kafka, thêm cache.",
    idea: "Thuộc vài con số bậc độ lớn rồi chia tải cho năng lực một node là biết cần bao nhiêu máy.",
    tradeoff: "Con số chỉ đúng bậc độ lớn, dùng để quyết định thô, không thay benchmark thật.",
  },
  table: {
    head: ["Thành phần", "Con số tham khảo"],
    rows: [
      {
        cells: ["Redis (1 node)", "~100k+ ops/s, < 1ms, RAM hàng trăm GB"],
        why: "Dữ liệu trong RAM, một thread chính không tốn lock. Latency chủ yếu là round-trip mạng (https://redis.io/docs/latest/operate/oss_and_stack/management/optimization/benchmarks/).",
      },
      {
        cells: ["PostgreSQL / MySQL (1 node tốt)", "~10k–50k TPS đơn giản, vài TB"],
        why: "Mỗi transaction phải fsync WAL (https://www.postgresql.org/docs/current/wal-intro.html), giữ lock, cập nhật index. Working set vượt RAM thì throughput giảm.",
      },
      {
        cells: ["Kafka (1 broker)", "~hàng trăm MB/s; scale theo broker, partition"],
        why: "Append tuần tự, page cache, zero-copy và batching nên gần bằng băng thông disk/mạng (https://kafka.apache.org/41/design/design/).",
      },
      {
        cells: ["App server", "~vài nghìn đến chục nghìn concurrent request"],
        why: "Phần lớn thời gian request là chờ I/O. Giới hạn thật là RAM mỗi kết nối và CPU.",
      },
      {
        cells: ["Đọc RAM / SSD / mạng cùng DC", "~100ns / ~100µs / ~0.5ms"],
        why: "Gọi Redis chậm hơn đọc RAM local ~5,000 lần. Gọi mạng tuần tự 100 lần đã mất 50ms.",
      },
      {
        cells: ["1 ngày", "~86,400 giây ≈ 10⁵, 1M req/ngày ≈ 12 req/s"],
        why: "10⁶ / 86,400 ≈ 11.6. Nhân thêm 2–10 lần cho giờ cao điểm.",
      },
    ],
  },
  points: [
    {
      t: "Đừng shard khi một Postgres còn chịu được; phần cứng hiện đại mạnh hơn trực giác nhiều.",
      why: "Shard sớm là trả ngay chi phí cross-shard query và vận hành. Read replica và cache thường đủ trước.",
    },
  ],
  cards: [
    [
      "100M request/ngày đã cần shard Postgres chưa?",
      "Thường chưa: trung bình ≈ 1,200 req/s, cao điểm gấp 2–10 lần, vẫn trong tầm một node tốt kèm read replica và cache.",
    ],
  ],
});
