BK.topic({
  id: "kafka",
  track: "sd",
  section: "sd-deep",
  title: "Kafka chuyên sâu",
  goal: "Thiết kế topic, partition, consumer group và chọn delivery semantics",
  needs: ["streams", "sharding"],
  tldr: {
    t: "Kafka là **distributed commit log**: producer append vào partition, consumer tự đọc theo offset. Bền, replay được, scale bằng partition. Thứ tự chỉ có **trong một partition**.",
    why: "Broker không xoá message khi đọc, mỗi consumer chỉ giữ một offset. Hai partition trên hai broker không có đồng hồ chung để so thứ tự.",
  },
  story: {
    problem: "Queue thường xoá message sau khi đọc, nên consumer thứ hai hay consumer cần replay sau bug không còn gì để đọc.",
    idea: "Ghi mọi event vào log append-only chia partition; mỗi consumer tự giữ **offset**, muốn replay thì đọc lại từ offset cũ.",
    tradeoff: "Thứ tự chỉ trong partition, khó đổi số partition, tự lo DLQ và idempotency, vận hành nặng hơn SQS.",
  },
  sections: [
    {
      title: "Mô hình tư duy",
      table: {
        head: ["Khái niệm", "Là gì", "Cần nhớ"],
        rows: [
          {
            cells: ["Broker", "Một server Kafka trong cluster", "Mỗi partition có 1 leader"],
            why: "Mọi ghi và đọc của partition đi qua leader. Dồn leader vào một broker thì broker đó thành nút cổ chai.",
          },
          ["Topic", "Kênh logic theo loại event (`orders`)", "Giống tên bảng"],
          {
            cells: ["Partition", "Log append-only, đơn vị song song", "Số partition = số consumer song song tối đa"],
            why: "Mỗi partition chỉ giao cho một consumer trong group, nên 12 partition thì tối đa 12 consumer. Share group (KIP-932, production từ Kafka 4.2) cho nhiều consumer đọc chung một partition nhưng bỏ thứ tự (https://kafka.apache.org/blog/2026/02/17/apache-kafka-4.2.0-release-announcement/).",
          },
          {
            cells: ["Offset", "Vị trí message trong partition", "Consumer tự giữ, nên đọc lại được"],
            why: "Muốn đọc lại thì lùi offset (`--reset-offsets --to-datetime`). Message còn đó tới khi hết retention.",
          },
          {
            cells: ["Producer", "Ghi message (key, value)", "Cùng key, cùng partition: `hash(key) % N`"],
            why: "Partitioner hash key (murmur2) rồi chia lấy dư cho N. Đổi N thì key cũ chạy sang partition khác.",
          },
          {
            cells: ["Consumer group", "Nhóm consumer chia nhau partition", "1 partition 1 consumer; group khác đọc độc lập"],
            why: "Hai consumer cùng group đọc chung partition sẽ giành message và phá thứ tự. Mỗi group có offset riêng.",
          },
          {
            cells: ["Replica / ISR", "ISR = replica đang theo kịp leader", "`acks=all` chờ đủ ISR mới ack"],
            why: "Follower tụt quá `replica.lag.time.max.ms` bị loại khỏi ISR. Leader chết thì replica mới lấy từ ISR, vẫn có message đã ack.",
          },
          {
            cells: ["Controller (KRaft)", "Quản lý metadata, bầu leader", "Production từ 3.3; 4.0 bỏ ZooKeeper"],
            why: "KRaft đưa metadata vào log Raft nội bộ, nên failover nhanh hơn và chịu được hàng triệu partition.",
          },
        ],
      },
    },
    {
      title: "Đường ghi: producer → broker",
      points: [
        {
          t: "**Chọn partition** — có key thì `hash(key) % N`, không key thì sticky. Chọn key là chọn đơn vị thứ tự (orderId, userId).",
          why: "Sticky partitioner lấp đầy một batch cho một partition rồi mới đổi, nên batch to hơn.",
        },
        {
          t: "**Batch + nén** — gom theo `linger.ms`, `batch.size`, nén lz4/zstd.",
          why: "Mỗi request mạng có chi phí cố định, nên 500 message một batch rẻ hơn 500 request. Message JSON giống nhau nén được nhiều.",
        },
        {
          t: "**Leader ghi, follower kéo** — leader append tuần tự qua page cache, follower fetch về giữ bản sao.",
          why: "Kafka mặc định không fsync từng message. Độ bền dựa vào **replication**: một máy mất điện, replica khác vẫn còn dữ liệu.",
        },
        {
          t: "**Idempotent producer** (`enable.idempotence=true`, mặc định từ Kafka 3) — retry không tạo bản trùng trong partition.",
          why: "Broker nhớ sequence cuối của mỗi producer/partition và bỏ batch trùng. Restart producer không có `transactional.id` thì nhận ID mới.",
        },
      ],
      table: {
        head: ["acks", "Ack khi", "Rủi ro"],
        rows: [
          {
            cells: ["0", "Không chờ gì", "Mất khi có lỗi; chỉ hợp metrics"],
            why: "Producer gửi xong là coi như thành công, nên lỗi gì cũng mất mà không biết để retry.",
          },
          {
            cells: ["1", "Leader ghi xong", "Mất nếu leader chết trước follower"],
            why: "Leader ack trước khi follower kịp fetch. Leader chết lúc đó thì leader mới không có message.",
          },
          {
            cells: ["all + min.insync.replicas=2", "Đủ replica in-sync đã ghi", "Bền nhất; chuẩn RF=3"],
            why: "RF=3, min ISR=2 cho mất 1 broker vẫn ghi được. Mất 2 thì broker từ chối ghi (`NotEnoughReplicas`).",
          },
        ],
      },
    },
    {
      title: "Đường đọc: consumer group",
      points: [
        {
          t: "**Poll theo batch** — consumer kéo message và tự chọn lúc commit offset.",
          why: "Commit trước hay sau khi xử lý quyết định delivery semantics.",
        },
        "**Phân partition** — mỗi partition cho đúng 1 consumer trong group; consumer dư partition thì ngồi chơi. Muốn scale phải có đủ partition từ đầu.",
        {
          t: "**Rebalance** — consumer vào, ra, mất heartbeat thì group chia lại partition. Eager dừng cả group; cooperative và KIP-848 (Kafka 4.0) chỉ dời partition cần dời.",
          why: "Coordinator phải đảm bảo không partition nào có hai chủ, nên eager bắt mọi consumer nhả hết rồi nhận lại.",
        },
        {
          t: "**Consumer lag** = offset cuối − offset đã commit. Metric quan trọng nhất để autoscale và cảnh báo.",
          why: "Lag đo trực tiếp số message đang chờ. Lag tăng đều là consumer chậm hơn tốc độ ghi.",
        },
        "**Nhiều group đọc một topic** — fan-out gần như miễn phí, thường phục vụ từ page cache.",
      ],
    },
    {
      title: "Delivery semantics",
      table: {
        head: ["Kiểu", "Cách làm", "Rủi ro"],
        rows: [
          ["At-most-once", "Commit **trước**, xử lý sau", "Crash giữa chừng, mất message"],
          {
            cells: ["At-least-once (phổ biến nhất)", "Xử lý xong **rồi** commit", "Có trùng, consumer phải idempotent"],
            why: "Crash giữa “xử lý xong” và “commit” thì consumer mới đọc lại từ offset cũ. Dùng upsert hoặc dedupe theo event ID.",
          },
          {
            cells: ["Exactly-once", "Idempotent producer + transactions", "Chỉ đúng trong Kafka"],
            why: "Output và offset nằm trong cùng một transaction; consumer `read_committed` không thấy output dở. Ghi ra ngoài Kafka vẫn cần idempotency key.",
          },
        ],
      },
    },
    {
      title: "Lưu trữ: retention & compaction",
      points: [
        {
          t: "**Retention** theo thời gian hoặc dung lượng (ví dụ 7 ngày). Message **không bị xoá khi đọc**, khác hẳn queue.",
          why: "Chỉ dọn segment cũ hơn `retention.ms` hoặc khi vượt `retention.bytes`.",
        },
        {
          t: "**Log compaction** — giữ bản mới nhất cho mỗi key, biến topic thành changelog rebuild được (CDC, config).",
          why: "Cleaner bỏ bản cũ của mỗi key; value null là tombstone xoá key. Dung lượng tỉ lệ với số key, không với số lần cập nhật.",
        },
        {
          t: "**Segment** — log chia thành file segment (mặc định 1GB); xoá và compact theo segment.",
          why: "Segment đang ghi không bị xoá, nên retention thực tế có thể dài hơn cấu hình một chút.",
        },
      ],
    },
    {
      title: "Vì sao Kafka nhanh",
      points: [
        {
          t: "**Ghi và đọc tuần tự** trên đĩa, tận dụng OS page cache.",
          why: "Tuần tự không phải seek. Consumer đọc gần cuối log thường lấy thẳng từ RAM.",
        },
        {
          t: "**Zero-copy** (`sendfile`) đẩy từ page cache ra socket, không qua user space.",
          why: "Broker lưu đúng định dạng gửi qua mạng nên không cần sửa, trừ khi bật TLS.",
        },
        "**Batching + compression** — producer nén, broker giữ nguyên khối, consumer giải nén.",
        "**Partition** — mỗi partition là log độc lập có leader riêng, nên throughput tăng gần tuyến tính theo số partition.",
      ],
    },
    {
      title: "Câu hỏi hay bị hỏi sâu",
      points: [
        {
          t: "**Hot partition** — key lệch dồn vào một partition. Salt key (`adId#0..N`) rồi gộp ở consumer; mất thứ tự theo key gốc.",
          why: "Cùng key luôn vào cùng partition và một consumer.",
        },
        {
          t: "**Số partition** = throughput mục tiêu ÷ throughput mỗi partition, cộng dư. Không giảm được; tăng thì phá thứ tự theo key.",
          why: "Ví dụ 100MB/s ÷ 10MB/s = 10, làm tròn lên. Tăng N thì `hash % N` đổi, key cũ sang partition mới.",
        },
        {
          t: "**Message lớn** — Kafka hợp message ≤ 1MB. File lớn để ở S3, chỉ gửi pointer (claim-check).",
          why: "Giới hạn mặc định ~1MB (`message.max.bytes`); message lớn làm hỏng batch và chậm replication.",
        },
        {
          t: "**Poison message** — consumer Kafka không có DLQ sẵn như SQS (Kafka Connect thì có). Tự làm retry topic + DLQ topic.",
          why: "Consumer xử lý tuần tự theo offset, nên một message lỗi retry tại chỗ sẽ chặn cả partition.",
        },
        "**Consumer chậm** — thêm partition + consumer, hoặc tách việc nặng sang worker pool (tự quản thứ tự và offset).",
      ],
    },
    {
      title: "Kafka hay lựa chọn khác?",
      table: {
        head: ["", "Kafka", "SQS", "RabbitMQ", "Redis Streams"],
        rows: [
          ["Mô hình", "Log bền, replay được", "Queue, xoá khi xử lý xong", "Định tuyến qua exchange", "Log trong RAM"],
          {
            cells: ["Thứ tự", "Trong partition", "FIFO queue (giới hạn TPS)", "Trong queue", "Trong stream"],
            why: "SQS FIFO khoá theo message group và dedupe nên chậm hơn standard; standard không đảm bảo thứ tự.",
          },
          ["Replay", "Có (theo offset)", "Không", "Không", "Có (giới hạn bởi RAM)"],
          ["Chọn khi", "Fan-out, CDC, analytics", "Job queue đơn giản", "Routing phức tạp", "Đã có Redis, dữ liệu ngắn hạn"],
        ],
      },
    },
  ],
  tips: [
    "Luôn nói rõ **partition key** là gì và vì sao (thứ tự theo order, theo user).",
    {
      t: "Vẽ Kafka thì nói luôn cấu hình bền: `acks=all`, RF=3, consumer idempotent, theo dõi lag.",
      why: "Thiếu `min.insync.replicas` thì `acks=all` vẫn ack khi ISR chỉ còn leader.",
    },
  ],
  diagrams: [
    {
      src: "content/svg/kafka-topic-partitions.svg",
      caption: "Producer hash key chọn partition; mỗi group đọc cùng log với offset riêng.",
      source: "https://kafka.apache.org/documentation/#intro_concepts_and_terms",
    },
  ],
  related: ["queue", "realtime", "long-task"],
  cards: [
    [
      "4 partition và 6 consumer cùng group thì sao?",
      "Chỉ 4 consumer nhận partition, 2 rảnh. Share group (Kafka 4.2) bỏ giới hạn này nhưng không giữ thứ tự.",
    ],
    [
      "acks=1 mất dữ liệu khi nào?",
      "Leader ack rồi chết trước khi follower kịp kéo; leader mới không có message đó.",
    ],
    [
      "At-least-once gây ra gì, xử lý thế nào?",
      "Xử lý lại khi crash trước commit. Consumer phải idempotent: dedupe theo message id, upsert.",
    ],
  ],
});
