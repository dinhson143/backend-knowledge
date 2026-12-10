BK.sim({
  id: "queue",
  title: "Queue: retry, DLQ và backpressure",
  topics: ["queue", "async-backpressure"],
  scenario: "Order đi qua queue tới consumer; xem chuyện gì xảy ra khi message lỗi và khi traffic đột biến.",
  context: "Consumer ACK khi xong, NACK khi lỗi; message lỗi quá số lần cho phép sang **DLQ**. Theo dõi `depth` dưới Queue và số message trong DLQ: variant 1 là message lỗi, variant 2 là traffic vượt sức consumer.",
  nodes: [
    { id: "producer", x: 75, y: 150, label: "Producer" },
    { id: "queue", x: 380, y: 150, label: "Queue", s: "depth 0" },
    { id: "consumer", x: 660, y: 65, label: "Consumer" },
    { id: "dlq", x: 660, y: 225, label: "Dead Letter Queue", w: 150, s: "0 msg" },
  ],
  variants: [
    {
      name: "Retry → DLQ",
      steps: [
        {
          note: "Producer đẩy `order#7` vào queue rồi trả lời user ngay.",
          msgs: [["producer", "queue", "order#7"]],
          set: { queue: "depth 1" },
          detail: "Queue ghi bền message rồi xác nhận, user nhận `202 Accepted` ngay. Từ đây user và consumer **tách rời**: consumer chậm hay sập thì user vẫn đặt hàng được.",
        },
        {
          note: "Consumer xử lý và gặp lỗi do dữ liệu hỏng.",
          msgs: [["queue", "consumer", "order#7"], ["consumer", "queue", "NACK", "err"]],
          bad: ["consumer"],
          detail: "Consumer trả NACK, hoặc với SQS là không xoá message để **visibility timeout** hết hạn (visibility timeout là khoảng thời gian message bị ẩn khỏi các consumer khác sau khi đã được nhận). Message **không mất**: queue giữ lại và giao lại sau.",
        },
        {
          note: "Consumer đặt visibility timeout theo **exponential backoff**: 1s → 2s → 4s.",
          msgs: [
            ["queue", "consumer", "retry 1 · 1s", "warn"],
            ["consumer", "queue", "NACK", "err"],
            ["queue", "consumer", "retry 2 · 2s", "warn"],
            ["consumer", "queue", "NACK", "err"],
            ["queue", "consumer", "retry 3 · 4s", "warn"],
            ["consumer", "queue", "NACK", "err"],
          ],
          detail: "SQS không tự backoff, chỉ giao lại khi visibility timeout (mặc định 30s) hết hạn (https://docs.aws.amazon.com/AWSSimpleQueueService/latest/SQSDeveloperGuide/sqs-visibility-timeout.html). Backoff hợp lỗi tạm thời, nhưng `order#7` hỏng dữ liệu nên retry mãi vô ích: đó là **poison message**, với FIFO còn chặn mọi message phía sau.",
        },
        {
          note: "Quá `maxReceiveCount=4`, queue chuyển message sang **DLQ** để không chặn message sau.",
          msgs: [["queue", "dlq", "order#7 (poison)", "err"]],
          set: { dlq: "1 msg · cần điều tra", queue: "depth 0" },
          detail: "Vượt 4 lần nhận (1 + 3 retry), queue chuyển `order#7` sang DLQ chờ điều tra rồi **redrive**; depth về 0. Cần alert khi DLQ > 0, nếu không đơn hàng âm thầm biến mất.",
        },
        {
          note: "Message tiếp theo xử lý bình thường.",
          msgs: [
            ["producer", "queue", "order#8"],
            ["queue", "consumer", "order#8"],
            ["consumer", "queue", "ACK", "ok"],
          ],
          good: ["consumer"],
          lesson: "Retry với backoff cho lỗi tạm thời, DLQ cô lập poison message, và consumer phải idempotent vì giao at-least-once.",
          detail: "`order#7` đã bị cô lập nên không kẹt luồng chính. Giao **at-least-once**: consumer chết trước khi ACK thì message giao lại, nên consumer phải **idempotent** (lưu `orderId` đã xử lý hoặc UPSERT).",
        },
      ],
    },
    {
      name: "Backpressure",
      steps: [
        {
          note: "Flash sale: producer bắn 50k msg/s, consumer chỉ xử lý 5k msg/s.",
          msgs: [
            {
              par: [["producer", "queue", "burst"], ["producer", "queue", "burst"], ["producer", "queue", "burst"]],
            },
          ],
          set: { queue: "depth 450k ⚠", consumer: "5k msg/s" },
          bad: ["queue"],
          detail: "Queue tăng thêm 45k message mỗi giây, sau 10 giây depth là 450k. Không có queue thì 45k request/giây vượt sức sẽ timeout hoặc làm sập service phía sau.",
        },
        {
          note: "Queue làm **buffer**: user không bị lỗi, chỉ xử lý trễ.",
          msgs: [["queue", "consumer", "5k/s"]],
          detail: "Producer vẫn ghi thành công, consumer vẫn kéo đều 5k/s; cái giá là message cuối chờ khoảng 450k / 5k = 90 giây. Ổn với gửi email, cập nhật kho; không ổn với thứ cần trả lời đồng bộ.",
        },
        {
          note: "Theo dõi queue depth để **autoscale** consumer.",
          msgs: [{ par: [["queue", "consumer", "batch", "ok"], ["queue", "consumer", "batch", "ok"]] }],
          set: { consumer: "×10 instance · 50k msg/s" },
          good: ["consumer"],
          detail: "Scale lên 10 instance (50k msg/s) theo **queue depth** hoặc tuổi message cũ nhất, chính xác hơn CPU. 50k/s chỉ bằng tốc độ producer nên backlog ngừng tăng chứ chưa giảm; autoscale cũng mất vài chục giây tới vài phút và DB phía sau phải chịu tải gấp 10.",
        },
        {
          note: "Nếu vẫn vượt ngưỡng: gateway trước producer đặt trần cho depth và trả **429** để nguồn gửi chậm lại.",
          msgs: [["queue", "producer", "429 (gateway) slow down", "warn"]],
          set: { queue: "depth 20k ✓" },
          lesson: "Queue hấp thụ đợt tải đột biến, còn autoscale và backpressure giữ cho backlog không tăng mãi và hệ thống không sập.",
          detail: "Đó là **backpressure**: đẩy tín hiệu quá tải về nguồn; thực tế 429 do API/gateway trước producer trả dựa trên depth, vì SQS/Kafka không tự từ chối. Producer chậm xuống dưới 50k/s thì backlog 450k xả dần về khoảng 20k, đổi lại một phần user phải thử lại.",
        },
      ],
    },
  ],
});
