BK.topic({
  id: "kafka",
  track: "sd",
  section: "sd-deep",
  title: "Kafka chuyên sâu",
  goal: "Thiết kế topic, partition, consumer group và chọn delivery semantics",
  needs: ["streams", "sharding"],
  tldr: {
    t: "Kafka là **distributed commit log**: producer append vào cuối partition, consumer tự đọc theo offset. Dữ liệu bền, đọc lại được, scale bằng partition. Kafka chỉ đảm bảo thứ tự **trong một partition**.",
    why: "Producer chỉ append vào cuối file và consumer chỉ giữ một con số offset, nên broker không phải xoá hay đánh dấu từng message, và mỗi consumer group đọc độc lập. Thứ tự chỉ định nghĩa được bên trong một partition, vì hai partition trên hai broker khác nhau không có đồng hồ chung để so thứ tự.",
  },
  story: {
    problem: "Queue thường xoá message sau khi đọc, nên consumer thứ hai hay consumer cần replay sau bug không còn gì để đọc.",
    idea: "Ghi mọi event vào log append-only chia partition; mỗi consumer tự giữ **offset**, muốn replay thì đọc lại từ offset cũ.",
    tradeoff: "Thứ tự chỉ trong partition, khó đổi số partition, tự lo DLQ và idempotency, vận hành nặng hơn SQS.",
  },
  sections: [
    {
      title: "Mô hình tư duy",
      intro: "Tám khái niệm dưới đây là bộ từ vựng của mọi câu trả lời về Kafka. Đọc từ vật lý (broker) tới logic (topic, partition), rồi tới cách đọc và cách giữ bền dữ liệu.",
      as: "flow",
      table: {
        head: ["Khái niệm", "Là gì", "Cần nhớ"],
        rows: [
          {
            cells: [
              "Broker",
              "Một server Kafka; cluster gồm nhiều broker.",
              "Mỗi partition có một leader nằm trên đúng một broker.",
            ],
            why: "Rải đều leader của các partition trên nhiều broker giúp chia tải, vì mọi ghi và đọc của một partition đều đi qua leader. Dồn leader vào một broker thì broker đó thành bottleneck dù cluster có 10 node.",
          },
          {
            cells: [
              "Topic",
              "Kênh logic theo loại event, ví dụ `orders`, `clicks`.",
              "Topic giống tên bảng: chỉ là tên gom các partition cùng loại event.",
            ],
            why: "Consumer subscribe theo topic, còn dữ liệu thật nằm trong các partition bên dưới. Vì vậy mọi quyết định về thứ tự và song song đều là quyết định ở mức partition, không phải mức topic.",
          },
          {
            cells: [
              "Partition",
              "Log append-only có thứ tự, và là đơn vị song song của Kafka.",
              "Số partition là số consumer tối đa xử lý song song trong một consumer group.",
            ],
            why: "Topic có 12 partition thì tối đa 12 consumer cùng làm việc, vì mỗi partition chỉ giao cho đúng một consumer trong group để giữ thứ tự. Consumer thứ 13 không có partition nào để nhận. Share group (\"Kafka Queues\", KIP-932, sẵn sàng production từ Kafka 4.2) cho nhiều consumer cùng đọc một partition và ack từng record, đổi lại record có thể được giao không theo thứ tự, nhất là khi giao lại (https://kafka.apache.org/blog/2026/02/17/apache-kafka-4.2.0-release-announcement/ · KIP-932: https://cwiki.apache.org/confluence/display/KAFKA/KIP-932%3A+Queues+for+Kafka).",
          },
          {
            cells: [
              "Offset",
              "Vị trí của một message trong partition, đánh số 0, 1, 2…",
              "Consumer tự giữ offset của mình, nên đọc lại được.",
            ],
            why: "Broker không ghi nhận \"message này đã xử lý\"; consumer chỉ commit một con số offset. Muốn đọc lại thì lùi offset (`--reset-offsets --to-datetime`), và message vẫn còn đó cho đến khi hết retention.",
          },
          {
            cells: [
              "Producer",
              "Bên ghi message, mỗi message gồm key và value.",
              "Cùng key thì cùng partition, theo công thức `hash(key) % N`.",
            ],
            why: "Cùng key luôn rơi vào cùng partition nên giữ được thứ tự theo key: partitioner tính hash của key (murmur2) rồi chia lấy dư cho số partition. Hệ quả là đổi N thì kết quả phép chia đổi, và key cũ chạy sang partition khác.",
          },
          {
            cells: [
              "Consumer group",
              "Nhóm consumer chia nhau các partition của một topic.",
              "Mỗi partition chỉ có một consumer trong group (consumer group cổ điển); các group khác đọc độc lập.",
            ],
            why: "Kafka gán partition độc quyền cho một consumer trong group, vì hai consumer cùng group đọc chung một partition sẽ giành nhau message và phá thứ tự. Mỗi group có offset riêng, nên analytics và notification đọc cùng topic mà không ảnh hưởng nhau.",
          },
          {
            cells: [
              "Replica / ISR",
              "Replica là bản sao partition trên broker khác; ISR là tập replica đang theo kịp leader.",
              "`acks=all` chờ đủ ISR ghi xong mới ack.",
            ],
            why: "ISR là tập replica chắc chắn có dữ liệu mới nhất, vì follower nào tụt quá `replica.lag.time.max.ms` bị loại khỏi ISR. Khi leader chết, replica được bầu lên lấy từ ISR nên vẫn có mọi message đã ack bằng `acks=all`.",
          },
          {
            cells: [
              "Controller (KRaft)",
              "Thành phần quản lý metadata của cluster và bầu leader cho partition.",
              "KRaft production-ready từ Kafka 3.3; Kafka 4.0 bỏ hẳn ZooKeeper.",
            ],
            why: "KRaft đưa metadata vào một log Raft nội bộ của Kafka, nên failover controller nhanh hơn và cluster chịu được hàng triệu partition. ZooKeeper là hệ thống riêng phải vận hành song song và giới hạn số partition, vì metadata load chậm khi failover.",
          },
        ],
      },
    },
    {
      title: "Đường ghi: producer → broker",
      intro: "Một message đi từ producer tới lúc được ack qua sáu bước. Ba bước đầu (key, batch, idempotence) quyết định thứ tự và throughput; ba bước sau quyết định độ bền.",
      flow: true,
      points: [
        {
          t: "**Chọn partition** — có key thì `hash(key) % N`; không key thì producer dùng sticky partitioner. Chọn key chính là chọn đơn vị được giữ thứ tự, ví dụ orderId hoặc userId.",
          why: "Key quyết định những message nào xếp hàng chung, vì thứ tự chỉ có trong partition: key là `orderId` thì các event của một order luôn đúng thứ tự. Sticky partitioner lấp đầy một batch cho một partition rồi mới đổi sang partition khác, nên batch to hơn thay vì rải từng message.",
        },
        {
          t: "**Gom batch và nén** — producer gom message theo `linger.ms` và `batch.size`, rồi nén bằng lz4 hoặc zstd trước khi gửi, nên throughput cao.",
          why: "Gửi 500 message trong một batch rẻ hơn nhiều so với 500 request, vì mỗi request mạng có chi phí cố định (header, round-trip). Chờ thêm vài ms (`linger.ms`) để batch đầy hơn, và nén cả batch cho tỉ lệ nén cao vì các message JSON giống nhau.",
        },
        {
          t: "**Gửi kèm producer ID và sequence** — với idempotent producer (`enable.idempotence=true`, mặc định từ Kafka 3), mỗi batch mang producer ID và sequence number, nên retry không tạo bản trùng trong partition.",
          why: "Broker nhớ sequence cuối của mỗi producer trên mỗi partition và bỏ qua batch có sequence đã thấy thay vì ghi lần hai. Cơ chế này chỉ chống trùng trong một partition và một phiên producer: restart producer mà không có `transactional.id` thì nhận ID mới.",
        },
        {
          t: "**Leader append vào log** — leader của partition ghi message tuần tự vào cuối log, qua page cache của hệ điều hành.",
          why: "Ghi tuần tự vào cuối file rẻ hơn ghi ngẫu nhiên nhiều bậc, và OS gom ghi qua page cache thay vì fsync từng message. Kafka mặc định không fsync mỗi message, nên độ bền không đến từ đĩa mà từ bước kế tiếp.",
        },
        {
          t: "**Follower kéo về bản sao** — mỗi follower fetch dữ liệu từ leader và giữ một bản sao, nên một máy mất điện không làm mất dữ liệu đã có trên replica khác.",
          why: "Độ bền của Kafka dựa vào **replication**, không dựa vào fsync. Follower nào kéo không kịp trong `replica.lag.time.max.ms` bị loại khỏi ISR, để ISR luôn là tập replica đáng tin.",
        },
        {
          t: "**Ack về producer theo `acks`** — leader trả ack ở thời điểm do `acks` quyết định: không chờ gì, chờ leader ghi, hoặc chờ đủ ISR ghi.",
          why: "`acks` là chỗ đổi latency lấy độ bền: ack càng sớm thì càng nhanh nhưng càng dễ mất message khi leader chết. Bảng ngay dưới cho thấy mỗi mức mất message trong tình huống nào.",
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
            why: "Broker lỗi, mạng rớt hay leader đổi đều làm mất message mà producer không biết để retry, vì producer gửi xong là coi như thành công. Đổi lại latency thấp nhất, hợp metrics mà mất vài điểm không sao.",
          },
          {
            cells: [
              "1",
              "Leader ghi xong vào log của mình.",
              "Mất message nếu leader chết trước khi follower kịp kéo.",
            ],
            why: "Message đã ack vẫn có thể biến mất, vì leader ack ngay khi ghi vào log của mình, trước khi follower fetch. Leader chết đúng lúc đó thì follower được bầu lên không có message, và leader cũ quay lại bị truncate theo leader mới.",
          },
          {
            cells: [
              "all + min.insync.replicas=2",
              "Đủ số replica in-sync đã ghi xong.",
              "Bền nhất; nếu ISR quá ít thì producer bị từ chối ghi. Chuẩn là replication.factor=3.",
            ],
            why: "Một broker chết vẫn còn bản sao có message, vì ack chỉ trả về khi mọi replica trong ISR đã ghi và ISR phải có ít nhất 2 replica. RF=3 với min ISR=2 cho phép mất 1 broker mà vẫn ghi được; mất 2 thì ISR còn 1, nhỏ hơn 2, nên broker từ chối ghi (`NotEnoughReplicas`) để không ack thứ chỉ nằm trên một máy.",
          },
        ],
      },
    },
    {
      title: "Đường đọc: consumer group",
      intro: "Consumer đi qua ba bước, bước 2 và 3 lặp liên tục. Rebalance, lag và nhiều group nằm ở mục ngay sau vì chúng không phải thứ tự bước.",
      flow: true,
      points: [
        {
          t: "**Vào group và nhận partition** — mỗi partition gán cho đúng một consumer trong group (consumer group cổ điển). Consumer nhiều hơn partition thì phần dư ngồi chơi.",
          why: "Số consumer làm việc thực tế bị chặn trên bởi số partition, vì Kafka giữ thứ tự bằng cách cho mỗi partition đúng một người đọc trong group. Muốn scale consumer thì phải có đủ partition từ đầu.",
        },
        {
          t: "**Poll theo batch** — consumer kéo (pull) một batch message về, và tự quyết định khi nào commit offset.",
          why: "Consumer tự điều tốc theo sức xử lý thay vì bị broker đẩy ngập, vì nó là bên kéo. Offset do consumer commit, nên thời điểm commit quyết định delivery semantics ở bước kế.",
        },
        {
          t: "**Xử lý rồi commit offset** — commit trước khi xử lý cho at-most-once, commit sau khi xử lý cho at-least-once.",
          why: "Crash giữa hai việc này là chỗ hai kiểu khác nhau: commit trước thì mất message, commit sau thì xử lý lại. Mục Delivery semantics bên dưới liệt kê đủ ba kiểu.",
        },
      ],
    },
    {
      title: "Vận hành consumer group",
      points: [
        {
          t: "**Rebalance** — khi consumer vào, ra hoặc chết (mất heartbeat), group chia lại partition. Với protocol cũ (eager), xử lý tạm dừng trong lúc đó; cooperative rebalancing và protocol mới KIP-848 (Kafka 4.0) chỉ dời những partition cần dời.",
          why: "Eager rebalance là stop-the-world: mọi consumer nhả hết partition rồi mới nhận lại, vì group coordinator phải đảm bảo không partition nào có hai chủ cùng lúc. Cooperative rebalance chỉ thu hồi các partition thực sự phải chuyển, nên consumer khác vẫn làm việc trong lúc chia lại.",
        },
        {
          t: "**Consumer lag** — là offset cuối của partition trừ offset consumer đã commit. Đây là metric quan trọng nhất để autoscale và cảnh báo.",
          why: "Lag cho biết consumer có theo kịp producer không, điều CPU hay số request không cho biết, vì nó đo trực tiếp số message đang chờ. Lag tăng đều nghĩa là consumer chậm hơn tốc độ ghi, cần thêm consumer hoặc tối ưu xử lý.",
        },
        {
          t: "**Nhiều group cùng đọc một topic** — fan-out gần như miễn phí: analytics, search indexer và notification đọc cùng event.",
          why: "Thêm một group mới chỉ là thêm một người đọc file, broker không phải nhân bản message, vì message không bị xoá khi đọc và mỗi group có offset riêng. Chi phí chủ yếu là băng thông đọc, thường được phục vụ từ page cache.",
        },
      ],
    },
    {
      title: "Delivery semantics",
      intro: "Delivery semantics là lời hứa về số lần một message được xử lý. Nó phụ thuộc vào thứ tự giữa hai việc: commit offset và xử lý message.",
      table: {
        head: ["Kiểu", "Cách làm", "Rủi ro"],
        rows: [
          {
            cells: [
              "At-most-once",
              "Commit offset **trước**, rồi mới xử lý.",
              "Crash giữa chừng thì mất message.",
            ],
            why: "Offset đã commit trước khi xử lý, nên khi consumer crash giữa chừng và khởi động lại, nó đọc tiếp từ sau message đó và message không bao giờ được xử lý.",
          },
          {
            cells: [
              "At-least-once (phổ biến nhất)",
              "Xử lý xong **rồi** mới commit offset.",
              "Crash trước khi commit thì xử lý lại, nên consumer phải idempotent.",
            ],
            why: "Không mất message nhưng có thể trùng: crash giữa \"xử lý xong\" và \"commit\" làm consumer mới đọc lại từ offset cũ và xử lý lần hai. Vì vậy consumer phải idempotent, ví dụ upsert hoặc dedupe theo event ID.",
          },
          {
            cells: [
              "Exactly-once",
              "Idempotent producer cộng transaction (đọc, xử lý, ghi trong Kafka), hoặc at-least-once cộng dedupe ở đích.",
              "Chỉ đúng trong phạm vi Kafka; ghi ra hệ thống ngoài vẫn cần idempotency.",
            ],
            why: "Output và offset hoặc cùng thành công, hoặc cùng bị huỷ, vì transaction ghi output và commit offset trong **cùng một transaction** Kafka; consumer `read_committed` không thấy output dở dang. Nhưng gửi email hay ghi Postgres nằm ngoài transaction đó nên vẫn có thể lặp, và cần idempotency key ở đích.",
          },
        ],
      },
    },
    {
      title: "Lưu trữ: retention và compaction",
      points: [
        {
          t: "**Retention** — giữ theo thời gian hoặc dung lượng, ví dụ 7 ngày. Message **không bị xoá khi đọc**, khác hẳn queue.",
          why: "Trong 7 ngày retention ai cũng replay được, vì dữ liệu chỉ bị dọn khi segment cũ hơn `retention.ms` hoặc topic vượt `retention.bytes`. Consumer chỉ giữ offset và broker không biết ai đã đọc, nên không có sự kiện \"đã đọc\" nào để xoá theo.",
        },
        {
          t: "**Log compaction** — chỉ giữ bản mới nhất cho mỗi key, biến topic thành changelog hoặc state rebuild được (CDC, config).",
          why: "Dung lượng tỉ lệ với số key chứ không với số lần cập nhật, vì cleaner thread đọc các segment cũ, giữ bản ghi mới nhất cho mỗi key và bỏ các bản cũ hơn; value null là tombstone xoá key. Consumer mới đọc từ đầu topic là dựng lại được trạng thái hiện tại.",
        },
        {
          t: "**Segment** — log chia thành các file segment (mặc định 1GB); việc xoá và compact diễn ra theo segment.",
          why: "Kafka xoá nguyên file segment cũ, vì xoá từng message giữa một file lớn rất tốn. Segment đang ghi (active) không bị xoá hay compact, nên retention thực tế có thể dài hơn cấu hình một chút.",
        },
      ],
    },
    {
      title: "Vì sao Kafka nhanh",
      points: [
        {
          t: "**Ghi và đọc tuần tự** — trên đĩa, tận dụng OS page cache.",
          why: "Đĩa (cả HDD) ghi và đọc tuần tự nhanh hơn ngẫu nhiên nhiều bậc, vì không phải seek và OS tự prefetch. Consumer đọc gần cuối log thường lấy thẳng từ page cache trong RAM, không chạm đĩa.",
        },
        {
          t: "**Zero-copy** — `sendfile` đẩy dữ liệu từ page cache ra socket, không copy qua user space.",
          why: "`sendfile` bỏ hai lần copy và context switch: thay vì đường thông thường đĩa, kernel, user space, rồi lại kernel socket buffer, kernel đẩy thẳng từ page cache ra NIC. Làm được vì broker lưu message đúng định dạng gửi qua mạng, không cần sửa, trừ khi bật TLS.",
        },
        {
          t: "**Batching và compression** — ở cả producer lẫn consumer: producer nén, broker giữ nguyên khối, consumer giải nén.",
          why: "Broker không tốn CPU nén lại, vì nó lưu batch nén nguyên khối và gửi nguyên khối cho consumer. Kết quả là ít request hơn và ít byte hơn trên cả mạng lẫn đĩa.",
        },
        {
          t: "**Partition** — cho phép nhiều broker và consumer làm song song, nên throughput tăng gần tuyến tính theo số partition.",
          why: "100 partition rải trên 10 broker là 100 luồng ghi và đọc song song, vì mỗi partition là một log độc lập có leader riêng. Throughput của topic tăng gần tuyến tính theo số partition cho đến khi hết tài nguyên broker.",
        },
      ],
    },
    {
      title: "Câu hỏi hay bị hỏi sâu",
      points: [
        {
          t: "**Hot partition** — key lệch (celebrity, ad cực hot) dồn vào một partition. Salt key thành `adId#0..N` rồi gộp ở consumer; đổi lại mất thứ tự theo key gốc.",
          why: "Một key cực hot đẩy hết traffic lên một partition và một consumer, vì cùng key luôn vào cùng partition. Thêm hậu tố `#0..N` tách key đó ra N partition, nhưng event của nó giờ nằm ở N log khác nhau, nên mất thứ tự chung và phải gộp lại ở consumer.",
        },
        {
          t: "**Chọn số partition** — bằng throughput mục tiêu chia throughput mỗi partition (lấy phía chậm hơn giữa producer và consumer), cộng dư cho tăng trưởng. Không giảm được; tăng thì đổi mapping key và phá thứ tự theo key.",
          why: "Cần đủ partition để số consumer nhân throughput mỗi consumer không nhỏ hơn mục tiêu, ví dụ 100MB/s chia 10MB/s bằng 10, thường làm tròn lên cho dư, vì mỗi partition chỉ một consumer trong group đọc. Giảm partition thì phải gộp log và offset, Kafka không hỗ trợ; tăng thì `hash % N` đổi và key cũ đi sang partition mới.",
        },
        {
          t: "**Message lớn** — Kafka hợp message nhỏ (≤ 1MB). File lớn để ở S3, chỉ gửi pointer.",
          why: "Đẩy file lên S3 rồi gửi URL (claim-check pattern) giữ message nhỏ và rẻ. Lý do là broker mặc định giới hạn khoảng 1MB mỗi message (`message.max.bytes`), và message lớn làm hỏng lợi thế batch, chiếm page cache và làm chậm replication.",
        },
        {
          t: "**Poison message** — consumer Kafka không có DLQ sẵn như SQS (Kafka Connect thì có). Tự làm retry topic cộng DLQ topic.",
          why: "Một message lỗi mãi mà cứ retry tại chỗ sẽ chặn cả partition phía sau, vì consumer xử lý tuần tự theo offset. Consumer group cổ điển không có ack hay nack từng message như SQS (share group từ Kafka 4.2 thì có, nhưng bỏ thứ tự theo partition), nên phải tự đẩy message lỗi sang retry topic có delay rồi DLQ topic, và commit offset để đi tiếp.",
        },
        {
          t: "**Consumer chậm** — thêm partition và consumer, hoặc tách việc nặng sang worker pool (tự quản thứ tự và offset).",
          why: "Đã đủ consumer thì phải thêm partition mới scale được, vì số consumer bị giới hạn bởi số partition. Nếu nút cổ chai là xử lý nặng như gọi API hay render, tách sang worker pool cho phép song song hơn số partition, đổi lại phải tự quản thứ tự và commit offset.",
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
            why: "Kafka giữ message đến hết retention bất kể ai đọc; SQS xoá message khi consumer gọi `DeleteMessage`; RabbitMQ đẩy message qua exchange tới queue theo routing rule rồi xoá khi ack; Redis Streams cũng là log nhưng nằm trong RAM nên giữ được ít dữ liệu hơn.",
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
            why: "Replay cần message còn tồn tại sau khi đã đọc: Kafka giữ theo retention trên đĩa, Redis Streams giữ đến khi `XTRIM` hoặc `MAXLEN` cắt nên bị chặn bởi RAM. SQS và RabbitMQ xoá khi ack, nên đọc xong là hết.",
          },
          {
            cells: [
              "Chọn khi",
              "Event streaming, fan-out nhiều consumer, CDC, analytics.",
              "Job queue đơn giản, không muốn vận hành.",
              "Cần routing phức tạp.",
              "Đã có sẵn Redis, dữ liệu ngắn hạn.",
            ],
            why: "Kafka đáng chi phí vận hành khi cần nhiều consumer đọc cùng event và replay; SQS là managed, có sẵn visibility timeout và DLQ nên hợp job queue; RabbitMQ có exchange (topic, headers, fanout) nên định tuyến linh hoạt; Redis Streams tận dụng Redis có sẵn khi dữ liệu nhỏ, sống ngắn.",
          },
        ],
      },
    },
  ],
  tips: [
    "Luôn nói rõ **partition key** là gì và vì sao (thứ tự theo order, theo user).",
    {
      t: "Vẽ Kafka thì nói luôn cấu hình bền: `acks=all`, RF=3, consumer idempotent, theo dõi lag.",
      why: "Mặc định an toàn chưa đủ: thiếu `min.insync.replicas` thì `acks=all` vẫn ack khi ISR chỉ còn leader. Nêu đủ bộ RF=3, acks=all, consumer idempotent và giám sát lag cho thấy bạn hiểu mất dữ liệu đến từ đâu ở cả hai đầu.",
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
