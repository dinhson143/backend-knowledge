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
      caption: "SNS gửi một bản vào mỗi SQS queue subscribe; trong queue, message ẩn trong visibility timeout tới khi `DeleteMessage`, quá `maxReceiveCount` thì sang DLQ rồi được redrive.",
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
            why: "FIFO dedup theo `MessageDeduplicationId`, hoặc bật content-based deduplication để SQS tính hash SHA-256 của phần body (không tính attribute) (https://docs.aws.amazon.com/AWSSimpleQueueService/latest/SQSDeveloperGuide/FIFO-queues-exactly-once-processing.html). Producer retry cùng ID trong 5 phút thì không sinh bản trùng.",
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
            why: "Lỗi khác bị coi là lỗi vĩnh viễn. Hết policy thì SNS bỏ message, trừ khi subscription có DLQ (https://docs.aws.amazon.com/sns/latest/dg/sns-message-delivery-retries.html). Vì vậy để SNS giao vào SQS bền hơn để SNS gọi HTTP trực tiếp.",
          },
          {
            cells: ["SNS FIFO topic", "Giao tới SQS FIFO hoặc standard queue.", "Không giao tới HTTP, email, SMS, mobile push."],
            why: "Endpoint do khách quản lý không bảo đảm giữ thứ tự nên subscribe chúng vào FIFO topic sẽ lỗi. Muốn tới Lambda thì đi qua SQS queue (https://docs.aws.amazon.com/sns/latest/dg/fifo-message-delivery.html).",
          },
        ],
      },
    },
    {
      title: "EventBridge: bus, rule, archive và Pipes",
      intro: "Amazon EventBridge cũng đẩy event tới nhiều đích như SNS, nhưng định tuyến theo nội dung event. Bảng dưới đây là các khối cần nắm.",
      table: {
        head: ["Khối", "Làm gì", "Lưu ý"],
        rows: [
          {
            cells: ["Event bus", "Nhận event rồi chuyển tới các đích khớp điều kiện.", "Có bus default, bus tự tạo, và bus partner cho SaaS."],
            why: "Bus default tự nhận event của các dịch vụ AWS, ví dụ EC2 đổi trạng thái (https://docs.aws.amazon.com/eventbridge/latest/userguide/eb-event-bus.html). Bus partner nhận event từ SaaS như Stripe, Shopify, Okta qua một partner event source; chỉ account của partner được gửi vào bus đó (https://docs.aws.amazon.com/eventbridge/latest/userguide/eb-saas.html).",
          },
          {
            cells: ["Rule và event pattern", "Rule so event với pattern JSON; khớp thì gửi tới tối đa 5 target.", "Một event có thể khớp nhiều rule."],
            why: "Target là đích nhận event, như Lambda, SQS, Step Functions; giới hạn 5 target mỗi rule không nâng được, mặc định 300 rule mỗi bus (https://docs.aws.amazon.com/eventbridge/latest/userguide/eb-quota.html). Pattern so được `prefix`, `suffix`, `anything-but`, `numeric` theo khoảng, `cidr` cho IP và `$or` giữa nhiều trường (https://docs.aws.amazon.com/eventbridge/latest/userguide/eb-create-pattern-operators.html).",
          },
          {
            cells: ["Archive và replay", "Archive lưu event khớp pattern; replay gửi lại chúng vào đúng bus nguồn.", "Event replay mang trường `replay-name`."],
            why: "Không đặt số ngày lưu thì archive giữ event vô thời hạn. Event có thể vào archive trễ, nên docs khuyên chờ 10 phút rồi mới replay. Replay gửi lại event theo từng khung một phút, tính theo thời gian của event, nên không giữ đúng thứ tự lúc ghi. Consumer phải idempotent, tức nhận trùng một event vẫn cho cùng kết quả (https://docs.aws.amazon.com/eventbridge/latest/userguide/eb-archive.html).",
          },
          {
            cells: ["Gửi sang account khác", "Rule ở account gửi đặt target là bus của account nhận.", "Bus nhận phải cho phép bằng resource policy."],
            why: "Event chỉ đi một chặng: account nhận chuyển tiếp sang account thứ ba thì event không tới. Bus nhận cho phép mọi account thì nên đặt trường `account` trong pattern của mọi rule, để rule không chạy vì event từ account lạ (https://docs.aws.amazon.com/eventbridge/latest/userguide/eb-cross-account.html).",
          },
          {
            cells: ["Schema registry", "Lưu cấu trúc event dạng OpenAPI 3 hoặc JSONSchema Draft4.", "Sinh code binding (lớp kiểu dữ liệu của event) cho producer và consumer."],
            why: "EventBridge có sẵn schema cho mọi event của dịch vụ AWS; schema của event tự tạo thì upload hoặc bật schema discovery để suy ra từ event chạy qua bus (https://docs.aws.amazon.com/eventbridge/latest/userguide/eb-schema.html). Nhờ vậy consumer biết event có những trường nào trước khi viết pattern.",
          },
          {
            cells: ["EventBridge Pipes", "Nối một nguồn tới một đích: nguồn → lọc → enrich → đích.", "Dùng cho tích hợp điểm–điểm, không phải fan-out."],
            why: "Enrich là bước gọi đồng bộ Lambda, Step Functions Express, API Gateway hoặc API destination để bổ sung dữ liệu trước khi giao (https://docs.aws.amazon.com/eventbridge/latest/userguide/pipes-enrichment.html). Docs lấy ví dụ: SQS đơn hàng là nguồn, API destination trả địa chỉ khách, Step Functions là đích. Muốn fan-out thì đặt đích của pipe là một event bus (https://docs.aws.amazon.com/eventbridge/latest/userguide/eb-pipes.html).",
          },
          {
            cells: ["Custom Event Bus (loại mới)", "Mỗi subscriber lọc event và giao tới đúng một target; bus giữ event 1–365 ngày.", "Chia sẻ sang account khác qua AWS RAM thay cho resource policy."],
            why: "Bus kiểu rule và target nay gọi là Custom Event Bus - Classic. Vì bus mới giữ event, subscriber có thể đọc lại từ một mốc trong quá khứ. Bus còn giao theo thứ tự FIFO trong từng event group và loại event trùng (dedup) trong cửa sổ 5 phút (https://docs.aws.amazon.com/eventbridge/latest/userguide/eb-custom-bus-what-is.html). Phần lập lịch bằng EventBridge Scheduler nằm ở bài Job Scheduling & Delayed Jobs.",
          },
        ],
      },
    },
    {
      title: "SNS hay EventBridge",
      intro: "Hai dịch vụ đều fan-out một event tới nhiều đích. Chọn theo số đích, cách lọc, throughput và replay. Số liệu là quota mặc định của bus Classic.",
      table: {
        head: ["Tiêu chí", "SNS standard topic", "EventBridge (bus Classic)"],
        rows: [
          {
            cells: ["Fan-out", "Tới 12.500.000 subscription mỗi topic.", "Mỗi rule tối đa 5 target; nhiều rule cùng khớp một event."],
            why: "Số subscription của SNS lấy ở trang quota SNS (https://docs.aws.amazon.com/general/latest/gr/sns.html); số target mỗi rule ở trang quota EventBridge (https://docs.aws.amazon.com/eventbridge/latest/userguide/eb-quota.html). Cần giao tới hàng nghìn endpoint thì SNS hợp hơn.",
          },
          {
            cells: ["Lọc", "Filter policy theo attribute hoặc body; 200 policy mỗi topic.", "Event pattern trên mọi trường của event, so được cả prefix, khoảng số, dải IP."],
            why: "Giới hạn 200 filter policy mỗi topic nằm ở trang quota SNS (https://docs.aws.amazon.com/general/latest/gr/sns.html). EventBridge thêm wildcard, nhưng chỉ 30 rule có wildcard mỗi bus (https://docs.aws.amazon.com/eventbridge/latest/userguide/eb-quota.html).",
          },
          {
            cells: ["Throughput publish", "30.000 message/s mỗi account ở us-east-1.", "`PutEvents` 10.000 request/s ở us-east-1; region nhỏ chỉ 400."],
            why: "Cả hai là quota mềm, xin nâng được và khác nhau theo region (https://docs.aws.amazon.com/general/latest/gr/sns.html). EventBridge còn giới hạn số lần gọi target, 18.750/s ở us-east-1; vượt thì lần gọi bị trễ chứ không mất (https://docs.aws.amazon.com/eventbridge/latest/userguide/eb-quota.html).",
          },
          {
            cells: ["Retry và DLQ", "Giao tới SQS, Lambda: retry tới 100.015 lần trong 23 ngày; DLQ đặt theo subscription.", "Mặc định retry trong 24 giờ, tối đa 185 lần; DLQ đặt theo từng target."],
            why: "EventBridge retry với exponential backoff và jitter; hết lượt mà không có DLQ thì event bị bỏ (https://docs.aws.amazon.com/eventbridge/latest/userguide/eb-rule-retry-policy.html). Lỗi thiếu quyền hay target không tồn tại thì không retry mà sang thẳng DLQ; DLQ phải là SQS standard (https://docs.aws.amazon.com/eventbridge/latest/userguide/eb-rule-dlq.html).",
          },
          {
            cells: ["Lưu và replay", "Chỉ FIFO topic có archive, giữ tới 365 ngày.", "Archive lọc bằng pattern, replay về bus nguồn."],
            why: "Với SNS, subscriber tự đặt `ReplayPolicy` để nhận lại message trong một khoảng thời gian (https://docs.aws.amazon.com/sns/latest/dg/fifo-message-archiving-replay.html). Với EventBridge, replay chạy lại qua rule của bus nên có thể chỉ định rule nhận (https://docs.aws.amazon.com/eventbridge/latest/userguide/eb-archive.html).",
          },
          {
            cells: ["Chọn khi", "Fan-out rất rộng, SMS, email, mobile push, hoặc FIFO tới SQS.", "Định tuyến theo nội dung, event dịch vụ AWS hoặc SaaS, nhiều account."],
            why: "SNS giao tới người dùng qua SMS, email, push (https://docs.aws.amazon.com/sns/latest/dg/sns-event-destinations.html); EventBridge hợp với việc định tuyến nhiều nguồn tới nhiều đích (https://docs.aws.amazon.com/eventbridge/latest/userguide/eb-event-bus.html). Hai dịch vụ vẫn ghép được với nhau: rule EventBridge đặt target là SNS topic hoặc SQS queue.",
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
