BK.topic({
  id: "tech-cheatsheet",
  track: "sd",
  section: "sd-deep",
  title: "Bảng chọn công nghệ",
  goal: "Trả lời “vì sao dùng X mà không dùng Y” cho từng công nghệ phổ biến",
  needs: ["redis", "kafka", "search"],
  tldr: {
    t: "Mỗi công nghệ trả lời được ba câu: dùng cho việc gì, vì sao không dùng cái khác, **giới hạn** ở đâu.",
    why: "Ba câu đó buộc nói ra cơ chế, và cơ chế cho thấy hiểu bản chất chứ không thuộc tên.",
  },
  story: {
    problem: "Hỏi \"sao chọn Cassandra?\" mà đáp \"vì scale tốt\" thì không chứng minh được hiểu biết.",
    idea: "Gắn mỗi công nghệ với cơ chế lõi (LSM-tree, inverted index, append-only log), từ đó suy ra use case và giới hạn.",
    tradeoff: "Mỗi công nghệ thêm là thêm chi phí vận hành và đồng bộ; hệ nhỏ dùng quá nhiều là over-engineering.",
  },
  table: {
    head: ["Công nghệ", "Dùng khi", "Điểm cần nói được"],
    rows: [
      {
        cells: ["PostgreSQL", "Mặc định cho dữ liệu quan hệ, ACID", "B-Tree/GIN, replica, partitioning, JSONB, PostGIS"],
        why: "Row + B-Tree + MVCC + WAL nên vừa query linh hoạt vừa ACID. Có `SELECT FOR UPDATE`, JSONB, PostGIS nên hiếm khi phải đổi sớm.",
      },
      {
        cells: ["DynamoDB", "Key-value/document scale lớn, managed", "Partition + sort key, GSI, hot partition"],
        why: "Hash theo partition key nên latency ổn định mọi quy mô. Query khác key phải có GSI; có conditional write và Streams.",
      },
      {
        cells: ["Cassandra", "Ghi cực nhiều, dữ liệu theo thời gian", "LSM-tree, clustering key, QUORUM, không JOIN"],
        why: "LSM-tree ghi tuần tự, không update tại chỗ. Clustering key sắp theo thời gian, nên \"50 tin mới nhất của chat X\" là một lần đọc tuần tự.",
      },
      {
        cells: ["Redis", "Cache, counter, lock, leaderboard, geo", "Lệnh chạy single-thread, sorted set, TTL, RDB/AOF, slot"],
        why: "Dữ liệu trong RAM và lệnh chạy trên một thread nên sub-ms và mỗi lệnh atomic. Giới hạn là dung lượng RAM và persistence yếu hơn DB.",
      },
      {
        cells: ["Elasticsearch", "Full-text search, faceted search", "Inverted index, analyzer, shard, đồng bộ qua CDC"],
        why: "Doc values cho đếm aggregation theo facet. Không phải nguồn sự thật nên trễ DB vài giây.",
      },
      {
        cells: ["Kafka", "Event stream bền, nhiều consumer group", "Partition, offset, thứ tự trong partition, replay"],
        why: "Append-only log ghi tuần tự, không xoá khi đọc. Mỗi group giữ offset riêng.",
      },
      {
        cells: ["Flink", "Stream processing có state", "Window, watermark, checkpoint, exactly-once cho state"],
        why: "Crash thì khôi phục state từ checkpoint. End-to-end exactly-once cần sink transactional.",
      },
      {
        cells: ["ZooKeeper", "Leader election, config, service discovery", "ZAB, ephemeral node, watch"],
        why: "Ephemeral node biến mất khi session chết, nên phát hiện node chết (https://zookeeper.apache.org/doc/r3.9.3/zookeeperProgrammers.html). Kafka đã thay bằng KRaft, Kubernetes dùng etcd (Raft) (https://kubernetes.io/docs/concepts/overview/components/).",
      },
      {
        cells: ["Temporal", "Workflow nhiều bước bền (saga, retry dài)", "Durable execution, activity retry, timer dài"],
        why: "Ghi mọi bước vào event history, worker crash thì replay tới chỗ dừng (https://docs.temporal.io/workflow-execution). \"Chờ 7 ngày rồi nhắc\" không cần cron.",
      },
      {
        cells: ["API Gateway", "Cửa vào duy nhất cho client", "Routing, auth, rate limit, không business logic"],
        why: "Gateway nằm trên đường đi mọi request; nhồi nghiệp vụ vào thì thành monolith ẩn, khó scale.",
      },
      {
        cells: ["Proximity Search", "Tìm điểm gần (tài xế, nhà hàng)", "Geohash, Quadtree, Redis GEO, PostGIS"],
        why: "Vị trí tài xế đổi vài giây một lần, nên phải đánh đổi độ chính xác với tốc độ cập nhật.",
      },
      {
        cells: ["Vector Database", "Semantic search, RAG, recommendation", "Embedding, ANN (HNSW, IVF), cosine; pgvector"],
        why: "So với mọi vector quá chậm, nên ANN chỉ duyệt một phần, đổi chút recall lấy tốc độ. Xem Vector Search & ANN.",
      },
      {
        cells: ["Time-series DB", "Metrics, monitoring, IoT", "Append, downsampling, retention; InfluxDB, Prometheus"],
        why: "Chunk thời gian + delta encoding nén mạnh. Downsampling (1s → 1 phút) giữ storage không tăng mãi; có cả TimescaleDB.",
      },
      {
        cells: ["Change Data Capture", "Đồng bộ DB sang search, cache, warehouse", "Debezium đọc WAL/binlog, đẩy Kafka"],
        why: "Mọi thay đổi đã commit nằm trong log theo thứ tự, nên bắt đủ thay đổi mà app không phải ghi hai nơi.",
      },
      {
        cells: ["Blob + CDN", "File lớn, media", "Presigned URL, multipart, edge cache, signed URL"],
        why: "Multipart cho resume được; signed URL ở CDN giới hạn ai tải nội dung private và trong bao lâu.",
      },
    ],
  },
  points: [
    {
      t: "**Dual-write problem** — ghi DB rồi ghi Kafka/ES trong code có thể lệch khi một bên lỗi; giải bằng CDC hoặc **transactional outbox**.",
      why: "DB commit xong mà crash trước khi publish thì event mất. Chi tiết ở Outbox & CDC.",
    },
    {
      t: "**Chọn DB bắt đầu từ PostgreSQL** — chỉ sang DynamoDB/Cassandra khi nêu được lý do: write throughput, truy cập theo key, scale ngang.",
      why: "Đổi sớm là mất JOIN và transaction mà chưa có tải nào cần đổi. Muốn nói \"PostgreSQL không chịu nổi\" thì ước lượng QPS ghi trước (xem Numbers to Know). Chọn bản managed hay tự cài trên VM là một quyết định riêng. Xem Managed Service hay tự vận hành.",
    },
  ],
  cards: [
    [
      "Kafka khác Redis Pub/Sub thế nào?",
      "Kafka lưu theo retention, nhiều group, replay theo offset (https://kafka.apache.org/41/getting-started/introduction/). Redis Pub/Sub không ai subscribe thì mất (https://redis.io/docs/latest/develop/pubsub/).",
    ],
    [
      "Cassandra hợp với loại dữ liệu nào?",
      "Ghi rất nhiều, truy vấn theo partition key, sắp theo clustering key: chat, log, time-series. Không JOIN.",
    ],
    [
      "Flink watermark để làm gì?",
      "Đánh dấu tiến độ thời gian sự kiện để đóng window đúng lúc dù event đến trễ.",
    ],
  ],
});
