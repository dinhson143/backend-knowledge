// Phần traffic HTTP/gRPC khi tắt pod nằm ở Graceful shutdown: drain traffic. Cấu hình Celery chi tiết ở Celery & Background Tasks.
BK.topic({
  id: "graceful-shutdown-workers",
  track: "sd",
  section: "sd-core",
  title: "Graceful shutdown: worker & consumer",
  goal: "Dừng worker, consumer không mất việc: ngừng lấy, trả việc, commit, flush, đóng pool",
  needs: ["graceful-shutdown-drain", "queue"],
  tldr: {
    t: "Worker dừng gọn theo thứ tự: **ngừng lấy việc mới**, làm xong hoặc trả lại việc, commit, flush, rồi mới đóng pool. Việc bị cắt sẽ được giao lại, nên handler phải **idempotent**.",
    why: "Message chưa ack được broker giao lại: RabbitMQ khi kết nối đóng (https://www.rabbitmq.com/docs/confirms), SQS khi hết visibility timeout (https://docs.aws.amazon.com/AWSSimpleQueueService/latest/SQSDeveloperGuide/sqs-visibility-timeout.html). Thứ tự sai thì mất việc (ack trước khi xong) hoặc làm trùng (xong mà chưa commit).",
  },
  story: {
    problem: "Mỗi lần deploy, vài task gửi email chạy hai lần và vài job mất hẳn, không log lỗi nào.",
    idea: "Worker có quy trình dừng riêng: ngừng poll, làm xong việc trong hạn, trả lại phần dư, commit, flush rồi thoát.",
    tradeoff: "Việc dài cần grace dài hoặc phải chia nhỏ; rebalance và giao lại vẫn sinh trùng nên idempotency là bắt buộc.",
  },
  sections: [
    {
      title: "Thứ tự dừng một worker",
      intro: "Sáu bước sau khi nhận `SIGTERM`. Mỗi bước dùng tài nguyên mà bước sau sẽ đóng, nên đảo thứ tự là mất hoặc trùng việc.",
      flow: true,
      points: [
        {
          t: "**Ngừng lấy việc mới** — thoát vòng poll; Kafka gọi `wakeup()` từ thread khác để cắt `poll()` đang chờ.",
          why: "`wakeup()` là hàm duy nhất của `KafkaConsumer` an toàn khi gọi từ thread khác; thread đang chặn nhận `WakeupException`. Javadoc khuyên tránh `Thread.interrupt` vì có thể phá việc đóng gọn (https://kafka.apache.org/39/javadoc/org/apache/kafka/clients/consumer/KafkaConsumer.html).",
        },
        {
          t: "**Làm xong việc đang chạy** — có deadline, ngắn hơn grace trừ thời gian các bước sau.",
          why: "Celery warm shutdown chờ mọi task đang chạy xong và không có hạn riêng (https://docs.celeryq.dev/en/stable/userguide/workers.html). Task dài hơn grace sẽ bị `SIGKILL` cắt giữa chừng.",
        },
        {
          t: "**Trả lại việc chưa làm** — message đã nhận mà chưa bắt đầu: SQS đặt visibility về 0; RabbitMQ nack hoặc đóng channel để requeue.",
          why: "`ChangeMessageVisibility` với `VisibilityTimeout=0` làm message hiện lại ngay cho consumer khác (https://docs.aws.amazon.com/AWSSimpleQueueService/latest/SQSDeveloperGuide/sqs-visibility-timeout.html). Không trả thì message prefetch nằm chờ hết timeout. RabbitMQ requeue delivery chưa ack khi channel đóng (https://www.rabbitmq.com/docs/confirms).",
        },
        {
          t: "**Ack hoặc commit việc đã xong** — Kafka commit offset của record đã xử lý trước khi rời group.",
          why: "`close()` tự commit khi bật auto-commit, chờ tối đa 30 giây rồi rời group (https://kafka.apache.org/39/javadoc/org/apache/kafka/clients/consumer/KafkaConsumer.html). Commit tay thì gọi `commitSync` trước `close`, và trong `onPartitionsRevoked` khi rebalance lấy mất partition.",
        },
        {
          t: "**Flush producer và telemetry** — `KafkaProducer.close()`, OpenTelemetry `Shutdown` đẩy nốt buffer trước khi thoát.",
          why: "`close(Duration.ZERO)` làm hỏng ngay record chưa gửi (https://kafka.apache.org/39/javadoc/org/apache/kafka/clients/producer/KafkaProducer.html). `Shutdown` của span processor phải gồm cả `ForceFlush` (https://opentelemetry.io/docs/specs/otel/trace/sdk/); bỏ bước này thì mất span cuối, đúng đoạn cần để điều tra.",
        },
        {
          t: "**Đóng pool cuối cùng** — DB pool, Redis client, HTTP client đóng sau khi không còn việc nào dùng chúng.",
          why: "Đây là suy luận từ phụ thuộc: việc đang drain và lệnh commit có thể còn cần DB. Đóng pool trước thì việc dở lỗi kết nối, bị coi là thất bại và retry, sinh trùng.",
        },
      ],
    },
    {
      title: "Mỗi hệ thống dừng thế nào",
      table: {
        head: ["Hệ thống", "Khi nhận SIGTERM", "Việc bị SIGKILL cắt thì"],
        rows: [
          {
            cells: ["Celery", "Warm shutdown: ngừng nhận, chờ task đang chạy xong, không có hạn.", "Mất nếu không bật `acks_late`; có thì giao lại."],
            why: "Docs ghi `KILL` làm mất task đang chạy, trừ khi task có `acks_late` (https://docs.celeryq.dev/en/stable/userguide/workers.html). Cấu hình `acks_late`, `task_reject_on_worker_lost`: xem Celery & Background Tasks.",
          },
          {
            cells: ["Kafka consumer", "Tự cài: `wakeup()`, xử lý nốt, commit, `close()`.", "Record sau offset đã commit được xử lý lại."],
            why: "Offset đã commit là vị trí consumer kế tiếp bắt đầu đọc khi nhận partition, nên mọi record sau đó chạy lại (https://kafka.apache.org/39/javadoc/org/apache/kafka/clients/consumer/KafkaConsumer.html).",
          },
          {
            cells: ["SQS", "Tự cài: ngừng `ReceiveMessage`, xoá message đã xong, trả visibility 0 cho phần dư.", "Message hiện lại khi hết visibility timeout (mặc định 30 giây)."],
            why: "Visibility timeout tối đa 12 giờ tính từ lần nhận đầu (https://docs.aws.amazon.com/AWSSimpleQueueService/latest/SQSDeveloperGuide/sqs-visibility-timeout.html).",
          },
          {
            cells: ["RabbitMQ", "Huỷ consumer, ack việc xong, đóng channel.", "Delivery chưa ack được requeue với cờ `redeliver`."],
            why: "Broker requeue khi channel hoặc kết nối TCP mất, kể cả process chết (https://www.rabbitmq.com/docs/confirms). Cờ `redeliver=true` báo message có thể đã được xử lý một phần.",
          },
        ],
      },
    },
    {
      title: "Bẫy hay gặp",
      points: [
        {
          t: "**Celery trên Redis bị SIGKILL**: task `acks_late` chỉ chạy lại sau `visibility_timeout`, mặc định 1 giờ.",
          why: "Visibility timeout là thời gian chờ worker ack trước khi giao lại (https://docs.celeryq.dev/en/stable/getting-started/backends-and-brokers/redis.html). Ví dụ soft shutdown trong docs cho thấy worker dừng có kiểm soát thì log \"Restoring N unacknowledged message(s)\"; sau hard shutdown docs cảnh báo không chắc trả được (https://docs.celeryq.dev/en/stable/userguide/workers.html).",
        },
        {
          t: "**Celery 5.5 có soft shutdown**: `worker_soft_shutdown_timeout` cho task chạy thêm có hạn rồi huỷ và trả message.",
          why: "Soft shutdown tắt mặc định và chỉ chạy ngay trước cold shutdown; `REMAP_SIGTERM=SIGQUIT` biến `SIGTERM` thành cold shutdown (https://docs.celeryq.dev/en/stable/userguide/workers.html). Ghép hai thứ thì `SIGTERM` có hạn chờ; đây là suy luận từ docs, nên thử trên staging.",
        },
        {
          t: "**Auto-commit rồi close giữa batch** làm mất record: offset commit vượt record chưa xử lý.",
          why: "Javadoc yêu cầu xử lý hết record của mỗi `poll()` trước lần `poll()` sau hoặc trước khi `close` (https://kafka.apache.org/39/javadoc/org/apache/kafka/clients/consumer/KafkaConsumer.html). Cờ dừng chỉ nên kiểm giữa hai batch, không giữa batch.",
        },
        {
          t: "**Static membership không rebalance khi dừng**: partition đứng yên tới hết `session.timeout.ms` (mặc định 45 giây).",
          why: "Consumer có `group.instance.id` không gửi LeaveGroup khi tắt (https://cwiki.apache.org/confluence/display/KAFKA/KIP-345%3A+Introduce+static+membership+protocol+to+reduce+consumer+rebalances). Restart nhanh thì lấy lại partition cũ, không rebalance; scale down thì lag tăng tới khi hết timeout (https://kafka.apache.org/39/configuration/consumer-configs/).",
        },
        {
          t: "**Việc dài hơn grace**: tăng `terminationGracePeriodSeconds` riêng cho pod worker, hoặc chia việc và lưu checkpoint.",
          why: "Grace là giới hạn cứng cho cả quá trình dừng (https://kubernetes.io/docs/concepts/workloads/pods/pod-termination/). Pod worker không nhận traffic nên grace dài chỉ làm rollout chậm; việc nhiều giờ thì nên chạy như workflow bền, xem Durable Execution.",
        },
      ],
    },
  ],
  tips: [
    {
      t: "Nói thứ tự dừng worker bằng một câu: ngừng lấy, làm xong hoặc trả lại, commit, flush, đóng pool, thoát.",
      why: "Người phỏng vấn thường hỏi tiếp \"chết giữa chừng thì sao\"; câu trả lời là at-least-once cộng idempotency, không phải shutdown hoàn hảo.",
    },
  ],
  cards: [
    ["Worker Celery bị `SIGKILL` khi deploy, task mất hẳn. Vì sao?", "Mặc định ack trước khi chạy. Bật `acks_late` thì task được giao lại; với Redis phải chờ hết `visibility_timeout`."],
    ["Consumer Kafka có `group.instance.id` dừng hẳn. Partition của nó ra sao?", "Không có LeaveGroup nên không rebalance ngay; partition chờ tới hết `session.timeout.ms` mới chia cho consumer khác."],
    ["Vì sao đóng DB pool là bước cuối khi dừng worker?", "Việc đang drain và lệnh commit còn cần kết nối; đóng sớm làm chúng lỗi, bị retry và sinh trùng."],
  ],
  related: ["kafka-group"],
});
