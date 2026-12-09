BK.topic({
  id: "kafka-transactions",
  track: "sd",
  section: "sd-deep",
  title: "Kafka Transactions",
  goal: "Ghi nhiều partition và commit offset nguyên khối, chặn producer zombie bằng fencing",
  needs: ["kafka", "idempotency"],
  tldr: {
    t: "**Kafka transaction** ghi vào nhiều partition và commit offset của consumer trong một khối: hoặc tất cả, hoặc không. **`transactional.id`** cho phép producer mới chặn producer cũ; consumer cần `read_committed`.",
    why: "Producer gửi record tới nhiều topic và partition nguyên khối (https://kafka.apache.org/42/javadoc/org/apache/kafka/clients/producer/KafkaProducer.html). Offset có thể ghi trong cùng transaction với output, nên vòng consume-transform-produce không xử lý trùng (https://kafka.apache.org/42/design/design/).",
  },
  story: {
    problem: "Consumer ghi output rồi crash trước khi commit offset; instance mới đọc lại và ghi output lần hai.",
    idea: "Gói output và offset vào một transaction; consumer phía sau chỉ đọc phần đã commit.",
    tradeoff: "Thêm độ trễ commit, consumer phía sau bị chặn bởi transaction đang mở, và chỉ đúng trong Kafka.",
  },
  diagrams: [
    {
      src: "content/svg/kafka-transactions-loop.svg",
      caption: "App gói output `ledger-0` và offset của input `payments-0` vào một transaction; transaction coordinator ghi marker vào từng partition khi commit.",
      source: "https://cwiki.apache.org/confluence/display/KAFKA/KIP-98+-+Exactly+Once+Delivery+and+Transactional+Messaging",
    },
  ],
  sections: [
    {
      title: "Vòng consume-transform-produce",
      intro: "Năm bước một producer transactional đi qua cho mỗi batch đọc từ input topic.",
      flow: true,
      points: [
        {
          t: "**`initTransactions()` một lần** — lấy producer ID và epoch, kết thúc transaction dở của bản trước.",
          why: "Lệnh này đảm bảo transaction của instance trước có cùng `transactional.id` đã hoàn tất (https://kafka.apache.org/42/javadoc/org/apache/kafka/clients/producer/KafkaProducer.html). KIP-98 tăng epoch ở bước này để producer zombie cũ bị chặn (https://cwiki.apache.org/confluence/display/KAFKA/KIP-98+-+Exactly+Once+Delivery+and+Transactional+Messaging).",
        },
        {
          t: "**`beginTransaction()`** — mở transaction; mỗi producer chỉ có một transaction mở.",
          why: "Transaction bắt đầu tính giờ khi partition đầu tiên được thêm vào (https://kafka.apache.org/42/configuration/producer-configs/).",
        },
        {
          t: "**Poll, xử lý, `send()` output** — record ghi vào log ngay nhưng chưa hiện với consumer `read_committed`.",
          why: "Record đã nằm trên partition, nhưng consumer `read_committed` chỉ đọc tới last stable offset, tức trước transaction mở đầu tiên (https://kafka.apache.org/42/configuration/consumer-configs/).",
        },
        {
          t: "**`sendOffsetsToTransaction(offsets, groupMetadata)`** — đưa offset input vào cùng transaction.",
          why: "Offset gửi tới group coordinator và được đánh dấu thuộc transaction hiện tại (https://kafka.apache.org/42/javadoc/org/apache/kafka/clients/producer/KafkaProducer.html). Không gọi `commitSync()` của consumer riêng, vì như vậy offset tách khỏi output.",
        },
        {
          t: "**`commitTransaction()` hoặc `abortTransaction()`** — output và offset cùng hiện ra, hoặc cùng bị bỏ.",
          why: "Coordinator ghi PREPARE_COMMIT vào transaction log, ghi marker vào từng partition, rồi ghi COMMITTED (https://cwiki.apache.org/confluence/display/KAFKA/KIP-98+-+Exactly+Once+Delivery+and+Transactional+Messaging). Marker là control message, client xử lý nhưng không trả cho app.",
        },
      ],
    },
    {
      title: "Fencing producer zombie",
      points: [
        {
          t: "**Zombie** — instance cũ bị coi là chết (GC pause, mất mạng) nhưng vẫn chạy và tiếp tục ghi.",
          why: "Trong lúc đó partition đã giao cho instance mới. Không chặn thì hai instance cùng ghi output cho cùng input, phá exactly-once.",
        },
        {
          t: "**Fencing theo epoch** — producer mới cùng `transactional.id` tăng epoch; producer epoch cũ bị từ chối.",
          why: "KIP-98 mô tả việc tăng epoch khi khởi tạo để chặn thế hệ cũ của cùng `transactional.id` (https://cwiki.apache.org/confluence/display/KAFKA/KIP-98+-+Exactly+Once+Delivery+and+Transactional+Messaging). Producer cũ nhận `ProducerFencedException`. Từ Kafka 4.0, khi server bật `transaction.version=2` (KIP-890) và producer client từ 4.0, epoch còn tăng ở mỗi lần commit/abort, không chỉ ở `initTransactions()` (https://kafka.apache.org/42/operations/transaction-protocol/). Đây là fencing token như trong bài Distributed Lock: chỉ coordinator tăng epoch, và trạng thái của nó nằm trong transaction log được replicate (KIP-98).",
        },
        {
          t: "**Fencing theo consumer group** — từ Kafka 2.5, truyền `groupMetadata` để coordinator chặn member cũ.",
          why: "Group metadata gồm group ID, generation ID, member ID; lệch một trường thì client bị chặn ngay (KIP-447, https://cwiki.apache.org/confluence/display/KAFKA/KIP-447%3A+Producer+scalability+for+exactly+once+semantics). Trước đó phải tạo một producer cho mỗi partition input, không scale được.",
        },
        {
          t: "**`ProducerFencedException` là lỗi fatal** — đóng producer và thoát; lỗi `KafkaException` khác thì abort rồi thử lại.",
          why: "Ví dụ trong javadoc xếp `ProducerFencedException`, `OutOfOrderSequenceException` và `AuthorizationException` vào nhóm không phục hồi được, chỉ còn cách đóng producer. Sau lỗi fatal, lời gọi tiếp theo ném `KafkaException` (https://kafka.apache.org/42/javadoc/org/apache/kafka/clients/producer/KafkaProducer.html).",
        },
      ],
    },
    {
      title: "Tham số cần biết",
      table: {
        head: ["Tham số", "Mặc định", "Ý nghĩa"],
        rows: [
          {
            cells: ["`transactional.id` (producer)", "`null`", "Bật transaction; phải duy nhất cho mỗi producer instance."],
            why: "Đặt nó thì `enable.idempotence` được bật kèm; mặc định transaction cần cluster ít nhất ba broker (https://kafka.apache.org/42/configuration/producer-configs/).",
          },
          {
            cells: ["`transaction.timeout.ms` (producer)", "60000", "Transaction mở quá lâu thì coordinator tự abort."],
            why: "Giá trị lớn hơn `transaction.max.timeout.ms` của broker thì request lỗi `InvalidTxnTimeoutException` (https://kafka.apache.org/42/configuration/producer-configs/).",
          },
          {
            cells: ["`transaction.max.timeout.ms` (broker)", "900000", "Trần timeout mà producer được xin."],
            why: "Trần này giữ cho producer không xin timeout quá dài làm consumer phía sau bị kẹt (https://kafka.apache.org/42/configuration/broker-configs/).",
          },
          {
            cells: ["`transactional.id.expiration.ms` (broker)", "604800000", "Id không cập nhật trạng thái trong 7 ngày thì hết hạn."],
            why: "Coordinator đếm thời gian từ lần cập nhật trạng thái cuối, nhưng không cho id hết hạn khi transaction còn đang mở (https://kafka.apache.org/42/configuration/broker-configs/).",
          },
          {
            cells: ["`isolation.level` (consumer)", "`read_uncommitted`", "Đặt `read_committed` để bỏ record của transaction bị abort."],
            why: "Mặc định consumer trả cả record thuộc transaction đã abort (https://kafka.apache.org/42/configuration/consumer-configs/). Quên đặt ở consumer phía sau thì producer transactional vô ích.",
          },
        ],
      },
    },
  ],
  points: [
    {
      t: "**Transaction mở lâu chặn consumer `read_committed`** — consumer không đọc qua last stable offset.",
      why: "LSO dừng ngay trước transaction mở đầu tiên, nên một producer treo giữ mọi record sau nó tới khi timeout abort (https://kafka.apache.org/42/configuration/consumer-configs/). Ở chế độ này `seekToEnd` cũng trả LSO, không trả high watermark.",
    },
    {
      t: "**Chỉ đúng trong Kafka** — ghi DB hay gọi API ngoài không nằm trong transaction Kafka.",
      why: "Exactly-once với hệ thống đích khác cần hệ đó hợp tác, ví dụ lưu offset cùng output (https://kafka.apache.org/42/design/design/). Đích ngoài Kafka vẫn cần idempotency, xem Idempotency.",
    },
    {
      t: "**Kafka Streams bọc sẵn** — `processing.guarantee=exactly_once_v2` dùng đúng cơ chế này, không cần tự gọi API.",
      why: "`exactly_once_v2` cần broker từ 2.5 (https://kafka.apache.org/42/streams/core-concepts/). Xem Kafka Streams & State Store.",
    },
  ],
  tips: [
    "Nói exactly-once trong Kafka thì kể đủ ba mảnh: `transactional.id`, `sendOffsetsToTransaction`, consumer `read_committed`.",
  ],
  cards: [
    [
      "Vì sao bật idempotent producer chưa đủ cho consume-transform-produce?",
      "Idempotence chỉ chống trùng khi retry trong một phiên; offset và output vẫn commit tách rời nên crash vẫn xử lý lại.",
    ],
    [
      "Producer zombie bị chặn bằng gì?",
      "Epoch tăng khi producer mới gọi `initTransactions()` cùng `transactional.id`, và group metadata gửi kèm offset.",
    ],
    [
      "Consumer thấy record của transaction bị abort khi nào?",
      "Khi để mặc định `isolation.level=read_uncommitted`.",
    ],
  ],
});
