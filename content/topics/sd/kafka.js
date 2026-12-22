BK.topic({
  id: "kafka",
  track: "sd",
  section: "sd-deep",
  title: "Kafka chuyên sâu",
  goal: "Thiết kế topic, partition, consumer group và chọn delivery semantics",
  needs: ["streams", "sharding"],
  tldr: {
    t: "Kafka là **distributed commit log**: producer append vào partition, consumer tự đọc theo offset. Dữ liệu bền, đọc lại được. Thứ tự chỉ đảm bảo **trong một partition**.",
    why: "Broker không xoá hay đánh dấu từng message vì consumer chỉ giữ offset, nên mỗi consumer group đọc độc lập. Hai partition là hai log riêng, không có thứ tự chung.",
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
            cells: [
              "Broker",
              "Một server Kafka; cluster gồm nhiều broker.",
              "Mỗi partition có một leader nằm trên đúng một broker.",
            ],
            why: "Mặc định mọi ghi và đọc của một partition đi qua leader, nên leader dồn vào một broker thì broker đó thành bottleneck.",
          },
          {
            cells: [
              "Topic",
              "Kênh logic theo loại event, ví dụ `orders`, `clicks`.",
              "Topic chỉ là tên gom các partition cùng loại event.",
            ],
            why: "Dữ liệu thật nằm trong các partition, nên thứ tự và song song đều quyết định ở mức partition.",
          },
          {
            cells: [
              "Partition",
              "Log append-only có thứ tự, là đơn vị song song của Kafka.",
              "Số partition chặn trên số consumer đọc song song trong một group.",
            ],
            why: "Mỗi partition chỉ giao cho một consumer trong group để giữ thứ tự, nên 12 partition thì consumer thứ 13 ngồi chơi. Share group (KIP-932, production-ready từ Kafka 4.2) cho nhiều consumer đọc chung partition và ack từng record, đổi lại mất thứ tự (https://kafka.apache.org/blog/2026/02/17/apache-kafka-4.2.0-release-announcement/).",
          },
          {
            cells: [
              "Offset",
              "Vị trí của một message trong partition, đánh số 0, 1, 2…",
              "Consumer tự giữ offset của mình, nên đọc lại được.",
            ],
            why: "Broker không ghi nhận \"message này đã xử lý\"; consumer chỉ commit một con số offset. Muốn đọc lại thì lùi offset (`--reset-offsets --to-datetime`), miễn message còn trong retention.",
          },
          {
            cells: [
              "Producer",
              "Bên ghi message, mỗi message gồm key và value.",
              "Cùng key thì cùng partition, theo công thức `hash(key) % N`.",
            ],
            why: "Partitioner mặc định hash key bằng murmur2 rồi chia lấy dư cho N. Hệ quả khi đổi N: xem mục câu hỏi sâu \"Đổi số partition\".",
          },
          {
            cells: [
              "Consumer group",
              "Nhóm consumer chia nhau các partition của một topic.",
              "Mỗi group giữ offset riêng, nên các group đọc độc lập.",
            ],
          },
          {
            cells: [
              "Replica / ISR",
              "Replica là bản sao trên broker khác; ISR là tập replica theo kịp leader.",
              "`acks=all` chờ đủ ISR ghi xong mới ack.",
            ],
            why: "ISR là tập replica chắc chắn có dữ liệu mới nhất, vì follower nào tụt quá `replica.lag.time.max.ms` bị loại khỏi ISR. Khi leader chết, replica được bầu lên lấy từ ISR nên vẫn có mọi message đã ack bằng `acks=all`.",
          },
          {
            cells: [
              "Controller (KRaft)",
              "Quản lý metadata của cluster và bầu leader cho partition.",
              "KRaft production-ready từ Kafka 3.3; Kafka 4.0 bỏ hẳn ZooKeeper.",
            ],
            why: "KRaft giữ metadata trong một log Raft nội bộ thay cho ZooKeeper, nên bớt một hệ thống phải vận hành song song.",
          },
        ],
      },
    },
    {
      title: "Đường ghi: producer → broker",
      intro: "Một message đi qua sáu bước từ producer tới lúc được ack.",
      flow: true,
      points: [
        {
          t: "**Chọn partition** — có key thì `hash(key) % N`; không key thì sticky partitioner.",
          why: "Chọn key là chọn đơn vị giữ thứ tự, ví dụ orderId. Sticky partitioner lấp đầy batch cho một partition rồi mới đổi, nên batch to hơn.",
        },
        {
          t: "**Gom batch và nén** — producer gom message thành batch rồi nén trước khi gửi.",
          why: "Producer gom theo `linger.ms` và `batch.size`, rồi nén bằng lz4 hoặc zstd. Một request chở 500 message rẻ hơn 500 request, và JSON giống nhau nên nén cả batch được tỉ lệ cao.",
        },
        {
          t: "**Gửi kèm producer ID và sequence** — idempotent producer nhờ đó không tạo bản trùng khi retry.",
          why: "Bật bằng `enable.idempotence=true` (mặc định từ Kafka 3): mỗi batch mang producer ID và sequence number. Broker nhớ sequence cuối của mỗi producer trên mỗi partition và bỏ qua batch có sequence đã thấy thay vì ghi lần hai. Cơ chế chỉ chống trùng trong một partition và một phiên producer: restart mà không có `transactional.id` thì nhận ID mới.",
        },
        {
          t: "**Leader append vào log** — leader ghi message tuần tự vào cuối log qua page cache.",
          why: "Kafka mặc định không fsync từng message mà để OS flush từ page cache, nên độ bền đến từ replication ở bước kế.",
        },
        {
          t: "**Follower kéo về bản sao** — mỗi follower fetch dữ liệu từ leader và giữ một bản sao.",
          why: "Follower kéo message từ leader như một consumer thường, nên leader không phải đẩy tới từng follower (https://kafka.apache.org/44/design/design/).",
        },
        {
          t: "**Ack về producer theo `acks`** — leader trả ack: không chờ, chờ leader ghi, hoặc chờ đủ ISR ghi.",
          why: "Ack càng sớm càng nhanh nhưng càng dễ mất message khi leader chết.",
        },
      ],
      table: {
        head: ["acks", "Ack khi", "Rủi ro"],
        rows: [
          {
            cells: [
              "0",
              "Producer không chờ phản hồi nào.",
              "Mất message khi có lỗi bất kỳ, nên chỉ hợp metrics không quan trọng.",
            ],
            why: "Producer gửi xong là coi như thành công, nên broker lỗi hay leader đổi thì mất message mà không biết để retry.",
          },
          {
            cells: [
              "1",
              "Leader ghi xong vào log của mình.",
              "Mất message nếu leader chết trước khi follower kịp kéo.",
            ],
            why: "Leader ack trước khi follower fetch. Leader chết lúc đó thì leader mới không có message, và leader cũ quay lại bị truncate theo leader mới.",
          },
          {
            cells: [
              "all + min.insync.replicas=2",
              "Đủ số replica in-sync đã ghi xong.",
              "Bền nhất; ISR quá ít thì producer bị từ chối ghi.",
            ],
            why: "RF=3 với min ISR=2 cho phép mất 1 broker mà vẫn ghi. Mất 2 thì ISR còn 1, broker trả `NotEnoughReplicas` thay vì ack message chỉ nằm trên một máy. Producer hiện mặc định `acks=all`, và idempotent producer bắt buộc giá trị này (https://kafka.apache.org/44/configuration/producer-configs/).",
          },
        ],
      },
    },
    {
      title: "Đường đọc: consumer group",
      intro: "Consumer đi qua ba bước; hai bước sau lặp liên tục.",
      flow: true,
      points: [
        {
          t: "**Vào group nhận partition** — consumer gia nhập group và nhận các partition được gán.",
        },
        {
          t: "**Poll theo batch** — consumer kéo (pull) một batch message về và tự quyết định khi nào commit offset.",
          why: "Consumer là bên kéo nên tự điều tốc theo sức xử lý, không bị broker đẩy ngập.",
        },
        {
          t: "**Xử lý rồi commit offset** — commit trước khi xử lý cho at-most-once, sau khi xử lý cho at-least-once.",
        },
      ],
    },
    {
      title: "Vận hành consumer group",
      points: [
        {
          t: "**Rebalance** — khi consumer vào, ra hoặc chết, group chia lại partition.",
          why: "Protocol eager là stop-the-world: mọi consumer nhả hết partition rồi mới nhận lại. Cooperative rebalancing và protocol mới KIP-848 (Kafka 4.0) chỉ thu hồi partition phải chuyển, consumer khác vẫn chạy.",
        },
        {
          t: "**Consumer lag** — offset cuối của partition trừ offset consumer đã commit.",
          why: "Lag đo trực tiếp số message đang chờ, điều CPU hay số request không cho biết. Lag tăng đều nghĩa là consumer chậm hơn tốc độ ghi. Scale số consumer theo lag xem Consumer Autoscaling theo Lag.",
        },
        {
          t: "**Nhiều group cùng đọc một topic** — analytics, search indexer và notification đọc cùng event.",
          why: "Thêm group không nhân bản message trên đĩa; chi phí chủ yếu là băng thông đọc, thường phục vụ từ page cache.",
        },
      ],
    },
    {
      title: "Delivery semantics",
      intro: "Delivery semantics là lời hứa về số lần xử lý một message, tuỳ thứ tự giữa commit offset và xử lý.",
      table: {
        head: ["Kiểu", "Cách làm", "Rủi ro"],
        rows: [
          {
            cells: [
              "At-most-once",
              "Commit offset **trước**, rồi mới xử lý.",
              "Crash giữa chừng thì mất message.",
            ],
            why: "Consumer khởi động lại đọc tiếp từ sau message đó, nên message không bao giờ được xử lý.",
          },
          {
            cells: [
              "At-least-once (phổ biến nhất)",
              "Xử lý xong **rồi** mới commit offset.",
              "Crash trước khi commit thì xử lý lại, nên consumer phải idempotent.",
            ],
            why: "Crash giữa \"xử lý xong\" và \"commit\" làm consumer mới đọc lại từ offset cũ. Dedupe bằng upsert hoặc event ID.",
          },
          {
            cells: [
              "Exactly-once",
              "Idempotent producer + transaction (đọc, xử lý, ghi trong Kafka), hoặc at-least-once + dedupe.",
              "Chỉ đúng trong phạm vi Kafka; ghi ra hệ thống ngoài vẫn cần idempotency.",
            ],
            why: "Transaction ghi output và commit offset cùng nhau; consumer `read_committed` không thấy output dở dang. Ghi Postgres hay gửi email nằm ngoài transaction đó nên vẫn cần idempotency ở đích (xem Idempotency).",
          },
        ],
      },
    },
    {
      title: "Lưu trữ: retention và compaction",
      points: [
        {
          t: "**Retention** — giữ message theo thời gian hoặc dung lượng, và không xoá khi đọc.",
          why: "Segment chỉ bị dọn khi cũ hơn `retention.ms` hoặc partition vượt `retention.bytes`; broker không biết ai đã đọc nên không xoá theo lần đọc.",
        },
        {
          t: "**Log compaction** — chỉ giữ bản mới nhất cho mỗi key, biến topic thành changelog.",
          why: "Cleaner giữ bản ghi mới nhất của mỗi key, nên dung lượng tỉ lệ với số key chứ không với số lần cập nhật. Value null là tombstone xoá key; consumer mới đọc từ đầu là dựng lại trạng thái hiện tại.",
        },
        {
          t: "**Segment** — log chia thành các file segment; việc xoá và compact diễn ra theo segment.",
          why: "Segment mặc định 1GB. Kafka xoá nguyên file segment cũ, vì xoá từng message giữa một file lớn rất tốn. Segment đang ghi (active) không bị xoá hay compact, nên retention thực tế có thể dài hơn cấu hình một chút.",
        },
        {
          t: "**Tiered storage** — segment đã đóng được đẩy sang kho ngoài như S3, đĩa broker chỉ giữ phần đuôi log.",
          why: "Consumer thường đọc ở cuối log từ page cache; dữ liệu cũ chỉ đọc khi backfill hay phục hồi, nên để ở kho rẻ hơn mà retention vẫn dài. Tính năng tắt mặc định (`remote.log.storage.system.enable`) và chưa hỗ trợ topic compacted (https://kafka.apache.org/44/operations/tiered-storage/).",
        },
      ],
    },
    {
      title: "Vì sao Kafka nhanh",
      points: [
        {
          t: "**Ghi và đọc tuần tự** — broker ghi và đọc tuần tự trên đĩa, tận dụng OS page cache.",
          why: "Không phải seek và OS tự prefetch. Consumer đọc gần cuối log thường lấy thẳng từ page cache, không chạm đĩa.",
        },
        {
          t: "**Zero-copy** — `sendfile` đẩy dữ liệu từ page cache ra socket, không copy qua user space.",
          why: "Kernel đẩy thẳng từ page cache ra NIC, bỏ hai lần copy qua user space. Làm được vì broker lưu message đúng định dạng gửi qua mạng; bật TLS thì mất lợi thế này.",
        },
        {
          t: "**Batching và compression** — producer nén, broker giữ nguyên khối, consumer giải nén.",
          why: "Broker không tốn CPU nén lại, vì nó lưu batch nén nguyên khối và gửi nguyên khối cho consumer. Kết quả là ít request hơn và ít byte hơn trên cả mạng lẫn đĩa.",
        },
        {
          t: "**Partition** — cho phép nhiều broker và consumer làm song song.",
          why: "100 partition rải trên 10 broker là 100 luồng ghi và đọc song song, vì mỗi partition là một log độc lập có leader riêng. Throughput của topic tăng gần tuyến tính theo số partition cho đến khi hết tài nguyên broker.",
        },
      ],
    },
    {
      title: "Câu hỏi hay bị hỏi sâu",
      points: [
        {
          t: "**Hot partition** — key lệch dồn vào một partition; salt key thành `adId#0..N` rồi gộp ở consumer.",
          why: "Cùng key luôn vào cùng partition và một consumer. Hậu tố `#0..N` rải key ra N partition, đổi lại mất thứ tự theo key gốc.",
        },
        {
          t: "**Chọn số partition** — throughput mục tiêu chia throughput mỗi partition, cộng dư cho tăng trưởng.",
          why: "Lấy throughput mỗi partition theo phía chậm hơn giữa producer và consumer. Ví dụ 100MB/s chia 10MB/s bằng 10, rồi làm tròn lên và để dư cho tăng trưởng, vì sau này không giảm được số partition.",
        },
        {
          t: "**Đổi số partition** — không giảm được; tăng thì mapping key đổi và phá thứ tự theo key.",
          why: "Giảm partition thì phải gộp log và offset, Kafka không hỗ trợ. Tăng thì `hash % N` đổi và key cũ đi sang partition mới.",
        },
        {
          t: "**Message lớn** — Kafka hợp message nhỏ; file lớn để ở S3, chỉ gửi pointer.",
          why: "Broker mặc định giới hạn khoảng 1MB mỗi message (`message.max.bytes`). Message lớn làm hỏng lợi thế batch, chiếm page cache và làm chậm replication.",
        },
        {
          t: "**Poison message** — consumer Kafka thường không có DLQ sẵn; tự làm retry topic cộng DLQ topic.",
          why: "Message lỗi mà retry tại chỗ thì chặn cả partition phía sau, vì consumer xử lý tuần tự theo offset. Nên đẩy nó sang retry topic có delay rồi DLQ topic, và commit offset để đi tiếp. Kafka Connect có sẵn DLQ; Kafka Streams từ bản 4.2 có config `errors.deadletterqueue.topic.name` để chuyển record lỗi sang DLQ topic (https://kafka.apache.org/42/streams/upgrade-guide/).",
        },
        {
          t: "**Consumer chậm** — thêm partition và consumer, hoặc tách việc nặng sang worker pool.",
          why: "Thêm consumer chỉ giúp khi còn partition chưa có ai đọc, vì mỗi partition chỉ giao cho một consumer trong group. Nút cổ chai là xử lý nặng như gọi API hay render thì worker pool cho song song hơn số partition. Đổi lại phải tự giữ thứ tự theo key và tự commit offset đúng chỗ.",
        },
      ],
    },
    {
      title: "Kafka hay lựa chọn khác?",
      table: {
        head: ["", "Kafka", "SQS", "RabbitMQ", "Redis Streams"],
        rows: [
          {
            cells: [
              "Mô hình",
              "Log bền, replay được.",
              "Queue, xoá khi xử lý xong.",
              "Broker định tuyến qua exchange.",
              "Log nằm trong RAM.",
            ],
            why: "Redis Streams cũng là log nhưng nằm trong RAM nên giữ được ít dữ liệu hơn. Lưu, giao và replay của năm broker: xem bảng \"Chọn broker nào\" trong Message Queue.",
          },
          {
            cells: [
              "Thứ tự",
              "Trong một partition.",
              "FIFO queue có giới hạn TPS.",
              "Trong một queue.",
              "Trong một stream.",
            ],
            why: "Mỗi hệ thống chỉ giữ thứ tự trong đơn vị một người đọc tuần tự: partition, queue hay stream. SQS FIFO bị giới hạn throughput hơn standard queue (standard không đảm bảo thứ tự), vì nó đạt thứ tự bằng cách khoá theo message group và dedupe.",
          },
          {
            cells: [
              "Replay",
              "Có, theo offset.",
              "Không.",
              "Không.",
              "Có, giới hạn bởi RAM.",
            ],
            why: "Redis Streams giữ đến khi `XTRIM` hoặc `MAXLEN` cắt nên bị chặn bởi RAM. SQS và RabbitMQ xoá khi ack, nên đọc xong là hết.",
          },
          {
            cells: [
              "Chọn khi",
              "Event streaming, fan-out nhiều consumer, CDC, analytics.",
              "Job queue đơn giản, không muốn vận hành.",
              "Cần routing phức tạp.",
              "Đã có sẵn Redis, dữ liệu ngắn hạn.",
            ],
            why: "Kafka đáng chi phí vận hành khi cần nhiều consumer đọc cùng event và replay. SQS có sẵn visibility timeout và DLQ nên hợp job queue; RabbitMQ có exchange topic, headers, fanout nên định tuyến linh hoạt.",
          },
        ],
      },
    },
  ],
  tips: [
    "Luôn nói rõ **partition key** là gì và vì sao (thứ tự theo order, theo user).",
    {
      t: "Vẽ Kafka thì nói luôn cấu hình bền: `acks=all`, RF=3, consumer idempotent, theo dõi lag.",
      why: "`min.insync.replicas` mặc định là 1, nên thiếu nó thì `acks=all` vẫn ack khi ISR chỉ còn leader.",
    },
  ],
  diagrams: [
    {
      src: "content/svg/kafka-topic-partitions.svg",
      caption: "Producer hash key chọn partition; mỗi group đọc cùng log với offset riêng.",
      source: "https://kafka.apache.org/44/getting-started/introduction/",
    },
    {
      src: "content/svg/kafka-write-path.svg",
      caption: "Sáu bước của đường ghi: số trên hình khớp các node của mục \"Đường ghi: producer → broker\".",
      source: "https://kafka.apache.org/44/design/design/",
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
