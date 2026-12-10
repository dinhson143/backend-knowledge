BK.problem({
  id: "distributed-queue",
  level: 3,
  title: "Distributed Message Queue",
  summary: "Thiết kế một hệ như Kafka: producer ghi vào log chia partition có replication, nhiều consumer group đọc độc lập theo offset, giữ thứ tự theo key, không mất message đã ack và giữ dữ liệu lâu để replay.",
  topics: ["kafka", "queue", "message-ordering", "replication", "consensus", "kafka-transactions", "idempotency", "kafka-consumer-autoscaling"],
  fr: [
    "Producer ghi message (key, value) vào một topic và nhận ack khi message đã bền",
    "Consumer đọc message theo thứ tự ghi của từng key",
    "Nhiều consumer trong một group chia nhau xử lý; nhiều group đọc cùng topic độc lập",
    "Consumer crash rồi khởi động lại đọc tiếp từ chỗ đã xử lý",
    "Giữ message theo thời gian cấu hình để replay từ một offset hay một thời điểm cũ",
  ],
  nfr: [
    {
      t: "Message đã ack không mất khi một broker chết.",
      why: "Producer coi ack là lời hứa, nên mất message sau ack là lỗi im lặng mà producer không retry được. Độ bền đến từ replication sang broker khác, không chỉ từ đĩa của một máy.",
    },
    {
      t: "Ghi và đọc mở rộng ngang tới hàng triệu message mỗi giây.",
      why: "Partition là đơn vị song song: thêm partition và broker thì thêm luồng ghi, thêm consumer thì thêm luồng đọc. Không có điểm nào mọi message phải đi qua.",
    },
    {
      t: "Thứ tự theo key, giao **at-least-once** mặc định.",
      why: "Thứ tự toàn cục buộc mọi message qua một log duy nhất nên chặn scale. Exactly-once chỉ đạt khi cả đọc lẫn ghi đều nằm trong queue (transaction); ghi ra hệ ngoài vẫn cần consumer idempotent.",
    },
    {
      t: "Độ trễ từ lúc ghi tới lúc consumer nhận cỡ vài chục ms khi consumer theo kịp.",
      why: "Consumer đọc gần cuối log thường lấy từ page cache. Con số là mục tiêu thiết kế giả định, không phải đảm bảo của sản phẩm nào.",
    },
  ],
  capacity: "Giả định 1 triệu message/s, mỗi message 1 KB: ghi vào ≈ 1 GB/s, ≈ 86 TB/ngày. Replication factor 3 nên đĩa nhận ≈ 3 GB/s; giữ 7 ngày cần ≈ 605 TB × 3 ≈ 1,8 PB trên đĩa broker. Ba consumer group đọc hết thì băng thông ra ≈ 3 GB/s. Giả định một partition chịu 10 MB/s thì cần ≥ 100 partition, làm tròn lên ~300 để dư cho tăng trưởng và key lệch. Giữ 1 ngày ở đĩa broker (≈ 260 TB với RF 3) và phần còn lại ở remote storage giảm đĩa broker khoảng 7 lần.",
  entities: [
    "Topic (name, partitions, replication_factor, retention)",
    "Partition (topic, id, leader, replicas, isr, leader_epoch)",
    "Record (offset, key, value, timestamp, producer_id, sequence)",
    "CommittedOffset (group, topic, partition, offset)",
  ],
  api: [
    "produce(topic, key, value, acks=all) → (partition, offset)",
    "subscribe(group, topics) rồi poll(timeout) → batch record",
    "commit(group, {partition: offset})",
    "seek(partition, offset | timestamp) để replay",
    "createTopic(name, partitions, replicationFactor, configs)",
  ],
  hldWhy: [
    "**Broker** giữ log append-only của các partition; mỗi partition có một leader nhận ghi và follower kéo bản sao.",
    "**Controller** giữ metadata của cluster và bầu leader mới từ ISR khi leader chết.",
    "**Producer** hash key để chọn partition rồi gửi batch tới leader, chờ ack theo `acks`.",
    "**Consumer group** chia partition cho các consumer, mỗi partition một consumer, rồi commit offset về **coordinator**.",
    "**Remote storage** giữ segment cũ để đĩa broker chỉ chứa phần mới và replay dài hạn vẫn đọc được.",
  ],
  hld: {
    id: "hld-distributed-queue",
    title: "HLD — Distributed Message Queue",
    h: 440,
    scenario: "Producer ghi vào leader của partition, follower kéo bản sao, consumer đọc phần đã commit và lưu offset ở coordinator.",
    context: "Mỗi partition là một log có leader trên một broker và follower trên broker khác. Để ý dòng trạng thái: message chỉ tới consumer sau khi mọi replica trong ISR đã có nó.",
    nodes: [
      { id: "prod", x: 80, y: 190, label: "Producer" },
      { id: "ctrl", x: 400, y: 60, label: "Controller", s: "metadata, bầu leader", w: 170 },
      { id: "coord", x: 715, y: 60, label: "Coordinator", s: "offset của group", w: 150 },
      { id: "b1", x: 400, y: 190, label: "Broker 1", s: "leader P0", w: 150 },
      { id: "cons", x: 715, y: 190, label: "Consumer group", w: 150 },
      { id: "b2", x: 220, y: 310, label: "Broker 2", s: "follower P0", w: 150 },
      { id: "b3", x: 580, y: 310, label: "Broker 3", s: "follower P0", w: 150 },
      { id: "remote", x: 400, y: 400, label: "Remote storage", s: "segment cũ", w: 160 },
    ],
    links: [
      ["prod", "b1"],
      ["prod", "b2"],
      ["ctrl", "b1"],
      ["ctrl", "b2"],
      ["b1", "b2"],
      ["b1", "b3"],
      ["b2", "b3"],
      ["b1", "cons"],
      ["b2", "cons"],
      ["cons", "coord"],
      ["b1", "remote"],
    ],
    variants: [
      {
        name: "Ghi bền rồi đọc theo offset",
        steps: [
          {
            note: "Producer hash `order-42` vào P0 và gửi batch tới **leader** kèm producer ID và sequence.",
            msgs: [["prod", "b1", "batch key=order-42, seq=7"]],
            set: { b1: "log tới offset 100" },
            detail: "Cùng key luôn vào cùng partition nên các sự kiện của một đơn hàng giữ thứ tự. Sequence cho broker nhận ra batch gửi lại khi producer retry.",
          },
          {
            note: "Hai follower **kéo** bản ghi mới; ISR đủ ba replica.",
            msgs: [
              { par: [["b2", "b1", "fetch từ offset 100"], ["b3", "b1", "fetch từ offset 100"]] },
              { par: [["b1", "b2", "offset 100", "ok"], ["b1", "b3", "offset 100", "ok"]] },
            ],
            set: { b2: "có offset 100", b3: "có offset 100", b1: "commit tới 100, ISR 1,2,3" },
            detail: "Ghi chỉ được coi là commit khi mọi replica trong ISR đã nhận. Follower tụt quá `replica.lag.time.max.ms` bị loại khỏi ISR để không giữ chân cả partition.",
          },
          {
            note: "Leader trả **ack** cho producer vì `acks=all` đã đủ ISR.",
            msgs: [["b1", "prod", "ack offset 100", "ok"]],
            lesson: "Ack với `acks=all` nghĩa là mọi replica in-sync đã có message, nên mất một broker không mất nó.",
            detail: "`min.insync.replicas=2` buộc ISR còn ít nhất hai replica mới nhận ghi. Thiếu cấu hình đó, ISR co còn mỗi leader thì `acks=all` vẫn ack.",
          },
          {
            note: "Consumer poll từ offset đã commit, xử lý, rồi **commit offset** về coordinator.",
            msgs: [
              ["cons", "b1", "poll P0 từ offset 100"],
              ["b1", "cons", "record 100", "ok"],
              ["cons", "coord", "commit P0 = 101", "ok"],
            ],
            set: { coord: "group billing: P0 = 101", cons: "đã xử lý 100" },
            good: ["cons"],
            detail: "Offset là một con số cho mỗi partition, lưu trong một topic nội bộ có replication. Commit sau khi xử lý cho at-least-once: crash giữa hai việc thì đọc lại record 100.",
          },
        ],
      },
      {
        name: "Leader chết, bầu leader từ ISR",
        steps: [
          {
            note: "Broker 1 **chết** sau khi đã ack offset 100; producer gửi batch kế tiếp bị lỗi.",
            msgs: [["prod", "b1", "batch seq=8", "err"]],
            set: { b1: "down" },
            bad: ["b1"],
            cut: [["b1", "b2"], ["b1", "b3"], ["b1", "cons"]],
            detail: "Offset 100 đã nằm trên cả ba replica nên không mất. Batch seq=8 có thể đã tới follower hoặc chưa, producer không biết.",
          },
          {
            note: "Controller bầu **Broker 2** làm leader vì nó nằm trong ISR.",
            msgs: [
              ["ctrl", "b2", "bạn là leader P0, epoch 6", "ok"],
            ],
            set: { b2: "leader P0, epoch 6", b3: "follower của Broker 2" },
            good: ["b2"],
            detail: "Chỉ replica trong ISR được bầu, nên leader mới có mọi message đã commit. Bầu replica ngoài ISR trả lại availability nhưng có thể mất message đã ack, nên mặc định bị tắt.",
          },
          {
            note: "Producer gửi lại seq=8 tới leader mới; broker **bỏ bản trùng** nếu đã có.",
            msgs: [
              ["prod", "b2", "batch seq=8 (retry)"],
              ["b3", "b2", "fetch từ offset 101"],
              ["b2", "b3", "offset 101", "ok"],
              ["b2", "prod", "ack offset 101", "ok"],
            ],
            set: { b2: "commit tới 101, ISR 2,3", b3: "có offset 101" },
            detail: "Broker dedupe theo producer ID và sequence; producer ID và sequence nằm ngay trong batch ghi vào log nên được replicate sang follower (https://cwiki.apache.org/confluence/display/KAFKA/KIP-98+-+Exactly+Once+Delivery+and+Transactional+Messaging). Leader mới vì vậy cũng suy ra được sequence kế tiếp và nhận ra batch đã ghi.",
          },
          {
            note: "Consumer nối lại leader mới và đọc tiếp từ **offset đã commit**.",
            msgs: [
              ["cons", "coord", "offset P0?"],
              ["coord", "cons", "101"],
              ["cons", "b2", "poll P0 từ 101"],
              ["b2", "cons", "record 101", "ok"],
            ],
            set: { cons: "đã xử lý 101" },
            lesson: "Offset nằm ngoài broker chết, nên consumer đổi leader mà không mất chỗ đang đọc.",
            detail: "Consumer chết thay vì broker thì group chia lại partition, và consumer nhận partition đọc từ offset đã commit cuối. Record xử lý mà chưa commit sẽ được xử lý lại.",
          },
        ],
      },
      {
        name: "Segment cũ chuyển lên remote storage",
        steps: [
          {
            note: "Segment đầy thì **đóng lại**; leader tải segment đã đóng lên remote storage.",
            msgs: [["b1", "remote", "upload segment 0–999.999", "ok"]],
            set: { remote: "segment 0–999.999", b1: "segment đang ghi từ 1.000.000" },
            detail: "Theo KIP-405, leader tải segment đã roll lên remote, follower chỉ theo dõi segment trên remote; segment đang ghi thì không (https://cwiki.apache.org/confluence/display/KAFKA/KIP-405%3A+Kafka+Tiered+Storage). Segment mặc định tối đa 1 GiB (`log.segment.bytes`).",
          },
          {
            note: "Quá `local.retention.ms`, broker **xoá bản local**; remote giữ tới hết `retention.ms`.",
            msgs: [["b1", "remote", "segment đã upload?"], ["remote", "b1", "có, xoá bản local", "warn"]],
            set: { b1: "chỉ giữ 1 ngày gần nhất" },
            detail: "Segment local chỉ bị xoá sau khi đã có trên remote. Đĩa broker giờ tỉ lệ với retention local, không với retention tổng.",
          },
          {
            note: "Group mới **replay** từ offset 0; broker lấy dữ liệu cũ từ remote storage.",
            msgs: [
              ["cons", "b1", "poll P0 từ offset 0"],
              ["b1", "remote", "đọc segment 0–999.999"],
              ["remote", "b1", "dữ liệu", "ok"],
              ["b1", "cons", "record 0…", "ok"],
            ],
            set: { cons: "replay từ 0" },
            lesson: "Remote storage cho giữ lâu để replay mà không phải thêm broker chỉ để chứa đĩa.",
            detail: "Đọc dữ liệu cũ chậm hơn page cache nhưng hiếm, thường là backfill hoặc khôi phục. Consumer vẫn fetch qua broker như thường, broker tự đọc từ remote tier.",
          },
        ],
      },
    ],
  },
  deep: [
    {
      q: "Broker chết, làm sao không mất message đã ack?",
      bad: "Một broker, fsync từng message; hoặc `acks=1` cho nhanh.",
      good: "Replication factor 3, `acks=all`, follower kéo dữ liệu từ leader.",
      great: "Thêm `min.insync.replicas=2`, bầu leader chỉ từ ISR, tắt unclean leader election.",
      why: {
        bad: "Fsync không cứu được khi cả máy hay đĩa hỏng. Với `acks=1`, leader ack rồi chết trước khi follower kéo thì leader mới không có message đó. Xem Kafka chuyên sâu.",
        good: "`acks=all` chờ mọi replica in-sync có message. Nhưng `min.insync.replicas` mặc định là 1, nên khi ISR co còn mỗi leader thì `acks=all` vẫn ack thứ chỉ nằm trên một máy (https://kafka.apache.org/44/configuration/broker-configs/).",
        great: "Ghi commit khi mọi replica ISR đã nhận, nên f+1 replica chịu được f lỗi, ít hơn 2f+1 của quorum đa số (https://kafka.apache.org/44/design/design/). Follower tụt quá `replica.lag.time.max.ms`, mặc định 30 giây, bị loại khỏi ISR. `unclean.leader.election.enable` mặc định false: thà partition tạm không ghi được còn hơn mất message đã commit.",
      },
    },
    {
      q: "Nhiều consumer chia việc thế nào, crash thì đọc tiếp từ đâu?",
      bad: "Broker đánh dấu đã đọc cho từng message, hoặc consumer lưu offset trên đĩa local.",
      good: "Consumer group chia partition; commit offset sau khi xử lý vào topic nội bộ có replication.",
      great: "Consumer idempotent, scale theo lag trong giới hạn số partition, share group khi cần queue thật.",
      why: {
        bad: "Trạng thái từng message buộc broker ghi thêm cho mỗi lần đọc, và mỗi group thêm vào lại nhân lượng ghi đó. Offset trên đĩa local mất theo máy, consumer thay thế không biết đọc tiếp từ đâu.",
        good: "Vị trí của consumer trong mỗi partition chỉ là một số nguyên, lưu như message trong topic nội bộ (https://kafka.apache.org/44/design/design/). Topic offset mặc định có replication factor 3, và offset đã commit bị xoá 7 ngày sau khi group mất hết consumer hoặc thôi subscribe topic (`offsets.retention.minutes=10080`, https://kafka.apache.org/44/configuration/broker-configs/).",
        great: "At-least-once nghĩa là sau rebalance consumer mới có thể xử lý lại record chưa commit, nên consumer idempotent mới chịu được bản trùng; scale theo lag thì bị chặn ở số partition, nên phải tính sẵn partition. Share group (production-ready từ Kafka 4.2) cho nhiều consumer cùng xử lý một partition với ack riêng từng record (https://kafka.apache.org/blog/2026/02/17/apache-kafka-4.2.0-release-announcement/). Xem Consumer Autoscaling theo Lag.",
      },
    },
    {
      q: "Giữ thứ tự và chống trùng tới mức nào?",
      bad: "Hứa thứ tự toàn cục và exactly-once cho mọi consumer.",
      good: "Thứ tự theo key trong một partition, at-least-once và consumer idempotent.",
      great: "Idempotent producer giữ thứ tự khi retry; transaction cho đọc-xử lý-ghi trong hệ; dedupe ở đích ngoài.",
      why: {
        bad: "Thứ tự toàn cục nghĩa là một partition, một leader, một consumer, nên throughput dừng ở một máy. Exactly-once không kéo dài tới email hay database bên ngoài.",
        good: "Mỗi partition là một dãy có thứ tự toàn phần, nên chọn key là chọn đơn vị giữ thứ tự (https://kafka.apache.org/44/design/design/). Xem Message Ordering.",
        great: "Idempotence bật mặc định, cần `acks=all` và `max.in.flight.requests.per.connection` ≤ 5, khi đó retry sau lỗi mạng hay đổi leader không tạo bản trùng và không đảo thứ tự (https://kafka.apache.org/44/configuration/producer-configs/). Transaction ghi output và offset cùng lúc, nên luồng đọc-xử lý-ghi trong Kafka không trùng cũng không mất; ra hệ ngoài thì đích phải tự dedupe. Xem Kafka Transactions.",
      },
    },
    {
      q: "Giữ 30 ngày để replay mà đĩa broker không phình?",
      bad: "Giữ mọi thứ trên đĩa broker, thêm broker khi đầy.",
      good: "Retention theo thời gian hoặc dung lượng, compaction cho topic dạng trạng thái.",
      great: "Tiered storage: retention local ngắn, retention tổng dài ở remote storage.",
      why: {
        bad: "7 ngày với RF 3 đã cần cỡ 1,8 PB, nên broker được thêm chỉ để chứa đĩa còn CPU nằm không. Thay một broker phải copy lại mọi dữ liệu nó giữ từ replica khác.",
        good: "Mặc định giữ 168 giờ (`log.retention.hours`) và xoá theo segment tối đa 1 GiB (https://kafka.apache.org/44/configuration/broker-configs/), nhưng giữ 30 ngày thì cả 86 TB × 30 × 3 ≈ 7,8 PB vẫn nằm trên đĩa broker. Compaction giữ bản mới nhất mỗi key nên không giúp topic event cần giữ mọi bản ghi. Xem Kafka chuyên sâu.",
        great: "Đĩa broker chỉ giữ 1 ngày (≈ 260 TB với RF 3), phần còn lại nằm ở remote storage. Tiered storage production-ready từ Kafka 3.9 (https://kafka.apache.org/blog/2024/11/06/apache-kafka-3.9.0-release-announcement/); `local.retention.ms` quy định phần ở đĩa broker, `retention.ms` là tổng thời gian giữ, và chưa hỗ trợ compacted topic (https://kafka.apache.org/44/operations/tiered-storage/). Theo KIP-405, lưu trữ scale tách khỏi CPU và RAM, và khôi phục broker phải copy ít dữ liệu hơn (https://cwiki.apache.org/confluence/display/KAFKA/KIP-405%3A+Kafka+Tiered+Storage).",
      },
    },
  ],
  sims: ["kafka-acks", "kafka-group", "kafka-delivery", "queue"],
  tiers: [
    {
      title: "Một broker, log append-only theo topic",
      angle: "Mô hình tối thiểu đúng ngữ nghĩa: ghi nối đuôi, đọc theo offset, chưa lo tải và lỗi.",
      points: [
        {
          t: "Mỗi topic là log append-only; mỗi record có offset tăng dần.",
          why: "Ghi nối đuôi là ghi tuần tự nên rẻ trên đĩa. Offset cho consumer biết chính xác mình đang ở đâu mà broker không cần nhớ từng message.",
        },
        {
          t: "Consumer **pull** theo batch và tự commit offset.",
          why: "Consumer kéo theo sức của mình nên không bị broker đẩy ngập. Message không bị xoá khi đọc, nên nhiều group đọc cùng log được.",
        },
        "Retention theo thời gian dọn segment cũ thay vì xoá từng message khi đọc.",
      ],
    },
    {
      title: "Chia partition ra nhiều broker",
      angle: "Một log trên một máy không chịu nổi 1 GB/s, nên chia nhỏ và rải ra.",
      points: [
        {
          t: "Topic chia partition, rải leader đều trên các broker.",
          why: "Mỗi partition là một log độc lập có leader riêng, nên throughput tăng theo số partition tới khi hết tài nguyên broker. Leader dồn vào một broker thì broker đó thành bottleneck.",
        },
        {
          t: "Producer chọn partition bằng `hash(key)`, gom batch và nén.",
          why: "Cùng key cùng partition để giữ thứ tự theo key. Batch và nén cắt số request và số byte trên cả mạng lẫn đĩa.",
        },
        {
          t: "Số partition tính từ throughput mục tiêu chia throughput mỗi partition, có dư.",
          why: "Số consumer làm việc trong một group không vượt số partition. Tăng partition sau này đổi mapping key, nên chọn dư ngay từ đầu.",
        },
        {
          t: "Hot key được salt thành `key#0..N` khi một partition quá tải.",
          why: "Salt rải tải ra nhiều partition, đổi lại mất thứ tự theo key gốc và consumer phải gộp lại. Xem Kafka chuyên sâu.",
        },
      ],
    },
    {
      title: "Broker chết không mất message",
      angle: "Giờ hỏi message đi đâu khi leader, follower hay consumer chết giữa chừng.",
      points: [
        {
          t: "Replication factor 3, `acks=all`, `min.insync.replicas=2`.",
          why: "Mất một broker vẫn ghi được và không mất message đã ack. Mất hai thì broker từ chối ghi thay vì ack thứ chỉ nằm trên một máy.",
        },
        {
          t: "Controller bầu leader mới chỉ từ ISR; unclean election tắt.",
          why: "Replica trong ISR (tập replica in-sync, theo kịp leader) có mọi message đã commit. Bầu replica ngoài ISR là đổi mất dữ liệu lấy availability (https://kafka.apache.org/44/design/design/). Xem Consensus & Leader Election.",
        },
        {
          t: "Idempotent producer chặn bản trùng khi retry sau lỗi mạng.",
          why: "Producer không biết batch bị lỗi đã ghi hay chưa nên phải gửi lại. Producer ID và sequence cho broker bỏ batch đã thấy.",
        },
        {
          t: "Offset của group lưu trong topic nội bộ có replication.",
          why: "Consumer hay broker chết đều không mất chỗ đang đọc. Topic này mặc định có replication factor 3 (https://kafka.apache.org/44/configuration/broker-configs/).",
        },
      ],
    },
    {
      title: "Nhiều tenant, nhìn thấy sự cố",
      angle: "Từ \"đúng và bền\" sang \"công bằng, an toàn và vận hành được\".",
      points: [
        {
          t: "Quota theo user và client-id cho băng thông và thời gian xử lý request.",
          why: "Broker không trả lỗi mà tính độ trễ cần thiết rồi làm chậm client vượt quota (https://kafka.apache.org/44/design/design/). Một tenant gửi dồn không làm nghẽn tenant khác.",
        },
        {
          t: "Metric chính: partition thiếu replica, partition dưới min ISR, consumer lag.",
          why: "`UnderReplicatedPartitions` và `UnderMinIsrPartitionCount` bình thường bằng 0 (https://kafka.apache.org/44/operations/monitoring/). Lag tăng đều nghĩa là consumer chậm hơn tốc độ ghi.",
        },
        {
          t: "Message lớn để ở object storage, queue chỉ chở tham chiếu.",
          why: "Broker mặc định giới hạn batch khoảng 1 MB (`message.max.bytes`, https://kafka.apache.org/44/configuration/broker-configs/). Message lớn làm hỏng lợi thế batch và làm chậm replication.",
        },
      ],
    },
    {
      title: "Giữ lâu rẻ hơn, đổi kiến trúc an toàn",
      angle: "Hệ đã chạy lâu: chi phí theo dung lượng giữ lại tăng, và có thêm kiểu tiêu thụ mới.",
      points: [
        {
          t: "Tiered storage: đĩa broker giữ phần mới, remote storage giữ phần cũ.",
          why: "Đĩa broker tỉ lệ với retention local thay vì retention tổng, nên giữ lâu không buộc thêm broker. Chưa dùng được cho compacted topic (https://kafka.apache.org/44/operations/tiered-storage/).",
        },
        {
          t: "Metadata cluster chạy trên KRaft thay cho ZooKeeper.",
          why: "Từ Kafka 4.0 cluster luôn chạy không có ZooKeeper (https://kafka.apache.org/blog/2025/03/18/apache-kafka-4.0.0-release-announcement/). Metadata nằm ngay trong các controller của Kafka nên bớt một hệ thống phải vận hành song song.",
        },
        {
          t: "Job queue cần ack từng message dùng share group thay vì tạo topic riêng.",
          why: "Share group bỏ giới hạn một consumer mỗi partition. Vì nhiều consumer xử lý xen kẽ cùng một partition, thứ tự theo partition không còn giữ được, nên chỉ chọn nó khi các việc độc lập với nhau. Xem Kafka chuyên sâu.",
        },
      ],
    },
  ],
});
