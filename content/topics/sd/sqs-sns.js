// Ranh giới: khái niệm queue, retry, DLQ, backpressure nằm ở queue; point-to-point và pub/sub nằm ở
// pubsub-routing; thứ tự theo key nằm ở message-ordering; so sánh log bền nằm ở kafka-kinesis-pulsar.
// Bài này: tham số và hành vi cụ thể của Amazon SQS và SNS mà thiết kế trên AWS hay chạm tới.
BK.topic({
  id: "sqs-sns",
  track: "sd",
  section: "sd-deep",
  title: "Amazon SQS & SNS chuyên sâu",
  goal: "Cấu hình SQS và SNS đúng: visibility timeout, FIFO, DLQ, fan-out và filter policy",
  needs: ["queue", "pubsub-routing"],
  tldr: {
    t: "**SQS** là queue kéo: consumer nhận, xử lý rồi `DeleteMessage`. **SNS** là pub/sub đẩy tới mọi subscriber. Ghép SNS vào nhiều SQS cho **fan-out** bền: mỗi service một queue riêng.",
    why: "SNS đẩy message ngay, không cần poll; SQS giữ message cho ứng dụng xử lý sau và không cần hai bên cùng sống một lúc (https://docs.aws.amazon.com/sns/latest/dg/sns-sqs-as-subscriber.html). Message trong SQS chỉ mất khi bị xoá hoặc hết retention, mặc định 4 ngày, tối đa 14 ngày (https://docs.aws.amazon.com/AWSSimpleQueueService/latest/SQSDeveloperGuide/quotas-messages.html).",
  },
  story: {
    problem: "Một event đơn hàng cần tới ba service; publish thẳng tới từng service thì một service chết là mất event của nó.",
    idea: "Publish một lần lên SNS topic; mỗi service có SQS queue riêng subscribe topic và tự xử lý theo nhịp của mình.",
    tradeoff: "Standard queue có thể giao trùng và sai thứ tự; FIFO giữ thứ tự nhưng throughput thấp hơn và một message kẹt chặn cả group.",
  },
  diagrams: [
    {
      src: "content/svg/sqs-sns-fanout-lifecycle.svg",
      caption: "SNS gửi một bản vào mỗi SQS queue subscribe; trong queue, message ẩn trong visibility timeout tới khi `DeleteMessage`, quá `maxReceiveCount` thì sang DLQ rồi được redrive; khớp sáu bước vòng đời message.",
      source: "https://docs.aws.amazon.com/sns/latest/dg/sns-sqs-as-subscriber.html",
    },
  ],
  sections: [
    {
      title: "Vòng đời một message SQS",
      flow: true,
      points: [
        {
          t: "**Gửi** — `SendMessage` hoặc `SendMessageBatch`; có thể hẹn trễ tới 15 phút.",
          why: "Message từ 1 byte tới 1 MiB; batch tối đa 10 message. Payload lớn hơn thì Extended Client Library lưu payload ở S3 và gửi tham chiếu, tối đa 2 GB (https://docs.aws.amazon.com/AWSSimpleQueueService/latest/SQSDeveloperGuide/quotas-messages.html).",
        },
        {
          t: "**Nhận bằng long polling** — đặt `WaitTimeSeconds` từ 1 tới 20 giây.",
          why: "Short polling là mặc định: chỉ hỏi một phần server nên có thể trả rỗng dù queue còn message. Long polling hỏi mọi server và chỉ trả rỗng khi hết thời gian chờ, giảm response rỗng và chi phí (https://docs.aws.amazon.com/AWSSimpleQueueService/latest/SQSDeveloperGuide/sqs-short-and-long-polling.html).",
        },
        {
          t: "**Ẩn trong visibility timeout** — message vẫn trong queue nhưng consumer khác không thấy.",
          why: "Mặc định 30 giây, tối đa 12 giờ tính từ lần nhận đầu; gia hạn bằng `ChangeMessageVisibility` không reset mốc 12 giờ. Việc lâu thì chạy heartbeat gia hạn theo nhịp (https://docs.aws.amazon.com/AWSSimpleQueueService/latest/SQSDeveloperGuide/sqs-visibility-timeout.html).",
        },
        {
          t: "**Xử lý xong thì `DeleteMessage`** — đây mới là ack; nhận không xoá thì message sẽ hiện lại.",
          why: "Hết visibility timeout mà chưa xoá, message hiện lại cho consumer bất kỳ, nên consumer chết giữa chừng không làm mất message. Đặt visibility về 0 để trả message ngay khi quyết định không xử lý (https://docs.aws.amazon.com/AWSSimpleQueueService/latest/SQSDeveloperGuide/sqs-visibility-timeout.html).",
        },
        {
          t: "**Quá `maxReceiveCount` thì sang DLQ** — đặt trong redrive policy của queue nguồn.",
          why: "`maxReceiveCount` là số lần message được nhận trước khi chuyển sang DLQ; đặt 1 thì một lần lỗi đã chuyển. DLQ phải cùng account và region với queue nguồn (https://docs.aws.amazon.com/AWSSimpleQueueService/latest/SQSDeveloperGuide/sqs-dead-letter-queues.html).",
        },
        {
          t: "**Sửa lỗi rồi redrive** — chuyển message từ DLQ về queue nguồn để chạy lại.",
          why: "DLQ dùng để soi log, xem nội dung message lỗi, kiểm tra consumer có đủ thời gian không, rồi chuyển message ra bằng DLQ redrive (https://docs.aws.amazon.com/AWSSimpleQueueService/latest/SQSDeveloperGuide/sqs-dead-letter-queues.html). Chạy lại phải idempotent; xem Idempotency.",
        },
      ],
    },
    {
      title: "Standard hay FIFO queue",
      table: {
        head: ["Tiêu chí", "Standard", "FIFO"],
        rows: [
          {
            cells: ["Giao message", "At-least-once; có thể trùng.", "Không tạo bản trùng trong cửa sổ dedup 5 phút."],
            why: "FIFO dedup theo `MessageDeduplicationId`, hoặc bật content-based deduplication để SQS băm SHA-256 phần body (không tính attribute) (https://docs.aws.amazon.com/AWSSimpleQueueService/latest/SQSDeveloperGuide/FIFO-queues-exactly-once-processing.html). Producer retry cùng ID trong 5 phút thì không sinh bản trùng.",
          },
          {
            cells: ["Thứ tự", "Best-effort; có thể lệch.", "Đúng thứ tự trong từng `MessageGroupId`."],
            why: "Message khác group có thể xử lý lệch nhau. Một message của group đang in-flight thì message sau cùng group chưa được trả, tới khi nó bị xoá hoặc hiện lại (https://docs.aws.amazon.com/AWSSimpleQueueService/latest/SQSDeveloperGuide/FIFO-queues-understanding-logic.html).",
          },
          {
            cells: ["Throughput", "Gần như không giới hạn mỗi action.", "300 API call/s mỗi action, 3.000 message/s khi batch 10."],
            why: "High throughput mode của FIFO nâng trần theo region, tới 70.000 TPS không batch ở vài region lớn (https://docs.aws.amazon.com/AWSSimpleQueueService/latest/SQSDeveloperGuide/quotas-messages.html). Muốn song song thì chia nhiều `MessageGroupId`.",
          },
          {
            cells: ["Dùng khi", "Việc nền độc lập, consumer idempotent.", "Lệnh của cùng một thực thể phải theo thứ tự."],
            why: "Docs lấy ví dụ FIFO: cập nhật giá sản phẩm theo đúng thứ tự, tạo tài khoản trước khi đăng ký khoá học (https://docs.aws.amazon.com/AWSSimpleQueueService/latest/SQSDeveloperGuide/sqs-queue-types.html).",
          },
        ],
      },
    },
    {
      title: "SNS: fan-out, lọc và retry",
      table: {
        head: ["Cơ chế", "Hành vi", "Lưu ý"],
        rows: [
          {
            cells: ["Fan-out SNS → SQS", "Mỗi queue subscribe nhận một bản message.", "Message bọc trong JSON có `Type`, `MessageId`, `TopicArn`."],
            why: "SNS gửi một message SQS tới từng queue đã subscribe, gồm subject, message và metadata dạng JSON (https://docs.aws.amazon.com/sns/latest/dg/sns-sqs-as-subscriber.html). Bật raw message delivery thì SNS bỏ metadata và gửi nguyên message (https://docs.aws.amazon.com/sns/latest/dg/sns-large-payload-raw-message-delivery.html).",
          },
          {
            cells: ["Filter policy", "Subscriber chỉ nhận message khớp policy.", "Lọc theo message attribute hoặc theo body JSON."],
            why: "Không có filter policy thì subscriber nhận mọi message của topic. Policy theo body yêu cầu payload là JSON hợp lệ (https://docs.aws.amazon.com/sns/latest/dg/sns-message-filtering.html). Lọc ở SNS giúp consumer không phải nhận rồi bỏ.",
          },
          {
            cells: ["Retry tới SQS, Lambda", "100.015 lần trong 23 ngày.", "Không đổi được policy cho endpoint AWS quản lý."],
            why: "Bốn pha: 3 lần ngay, 2 lần cách 1 giây, 10 lần backoff từ 1 tới 20 giây, rồi 100.000 lần cách 20 giây (https://docs.aws.amazon.com/sns/latest/dg/sns-message-delivery-retries.html).",
          },
          {
            cells: ["Retry tới HTTP/S", "Tự đặt được delivery policy; tổng thời gian retry ≤ 3.600 giây.", "Chỉ 5xx và 429 được retry."],
            why: "Lỗi khác bị coi là lỗi vĩnh viễn. Hết policy thì SNS bỏ message, trừ khi subscription có DLQ (https://docs.aws.amazon.com/sns/latest/dg/sns-message-delivery-retries.html). Vì vậy SNS → SQS bền hơn SNS → HTTP trực tiếp.",
          },
          {
            cells: ["SNS FIFO topic", "Giao tới SQS FIFO hoặc standard queue.", "Không giao tới HTTP, email, SMS, mobile push."],
            why: "Endpoint do khách quản lý không bảo đảm giữ thứ tự nên subscribe chúng vào FIFO topic sẽ lỗi. Muốn tới Lambda thì đi qua SQS queue (https://docs.aws.amazon.com/sns/latest/dg/fifo-message-delivery.html).",
          },
        ],
      },
    },
  ],
  points: [
    {
      t: "**Visibility timeout ngắn hơn thời gian xử lý** thì message hiện lại và bị xử lý hai lần.",
      why: "Docs khuyên đặt bằng thời gian xử lý tối đa thường gặp, chưa chắc thì bắt đầu ngắn rồi gia hạn bằng heartbeat. Ngay cả trong timeout, standard queue vẫn không bảo đảm không giao trùng (https://docs.aws.amazon.com/AWSSimpleQueueService/latest/SQSDeveloperGuide/sqs-visibility-timeout.html).",
    },
    {
      t: "**DLQ của standard queue cần retention dài hơn** queue nguồn.",
      why: "Standard queue giữ enqueue timestamp gốc khi chuyển sang DLQ. Message đã nằm 1 ngày ở queue nguồn, DLQ giữ 4 ngày, thì chỉ còn 3 ngày trong DLQ. FIFO thì reset timestamp khi chuyển (https://docs.aws.amazon.com/AWSSimpleQueueService/latest/SQSDeveloperGuide/sqs-dead-letter-queues.html).",
    },
    {
      t: "**Không gắn DLQ cho FIFO** khi thứ tự tuyệt đối quan trọng.",
      why: "Message lỗi rời group sang DLQ thì các message sau của group chạy tiếp, nên thứ tự bị phá. Docs lấy ví dụ danh sách lệnh dựng video, đổi thứ tự là đổi nghĩa (https://docs.aws.amazon.com/AWSSimpleQueueService/latest/SQSDeveloperGuide/sqs-dead-letter-queues.html).",
    },
    {
      t: "**Standard queue có trần khoảng 120.000 message in-flight**; chạm trần thì không nhận thêm được.",
      why: "In-flight là đã nhận mà chưa xoá. Short polling trả lỗi `OverLimit`; long polling không báo lỗi mà không trả message mới. FIFO thì trần phụ thuộc số group đang hoạt động (https://docs.aws.amazon.com/AWSSimpleQueueService/latest/SQSDeveloperGuide/sqs-visibility-timeout.html).",
    },
    {
      t: "**Lambda đọc SQS nên bật `ReportBatchItemFailures`**, không thì một message lỗi làm cả batch chạy lại.",
      why: "Mặc định batch lỗi thì mọi message hiện lại, kể cả message đã xong. Với FIFO phải dừng ở lỗi đầu và trả cả phần chưa xử lý (https://docs.aws.amazon.com/lambda/latest/dg/services-sqs-errorhandling.html). Cách viết handler xem AWS Lambda & Serverless.",
    },
    {
      t: "**Fair queue**: standard queue có `MessageGroupId` theo tenant thì tenant ồn không đẩy dwell time của tenant khác.",
      why: "SQS thấy một tenant chiếm quá nhiều message in-flight thì ưu tiên trả message của tenant khác. Trên standard queue, `MessageGroupId` chỉ là định danh tenant, không tạo thứ tự (https://docs.aws.amazon.com/AWSSimpleQueueService/latest/SQSDeveloperGuide/sqs-fair-queues.html). Xem Noisy Neighbor & Tenant Quota.",
    },
  ],
  tips: [
    "Vẽ SNS → SQS → worker cho mỗi consumer, kèm DLQ và `maxReceiveCount`; nói rõ standard nên worker phải idempotent.",
    "Bị hỏi cần thứ tự: chọn FIFO với `MessageGroupId` theo thực thể, không phải một group cho cả queue.",
  ],
  cards: [
    [
      "Worker xử lý 2 phút, visibility timeout 30 giây. Chuyện gì xảy ra?",
      "Message hiện lại sau 30 giây và worker khác xử lý trùng. Tăng timeout hoặc gia hạn bằng `ChangeMessageVisibility`.",
    ],
    [
      "Vì sao subscribe SQS vào SNS thay vì để SNS gọi HTTP của service?",
      "SQS giữ message tới khi service xử lý; HTTP chỉ retry trong giới hạn rồi bỏ message nếu không có DLQ.",
    ],
    [
      "FIFO queue chỉ dùng một `MessageGroupId`. Hệ quả?",
      "Toàn queue xử lý tuần tự, không song song được; một message kẹt chặn mọi message sau nó.",
    ],
  ],
  related: ["queue"],
});
