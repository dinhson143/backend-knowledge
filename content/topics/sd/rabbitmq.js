// Ranh giới: loại exchange, binding và message không route được nằm ở pubsub-routing; requeue khi worker dừng
// nằm ở graceful-shutdown-workers; mức priority và starvation nằm ở message-priority. Bài này: đường đi an toàn
// của một message trong RabbitMQ (confirm, quorum queue, prefetch, ack, dead letter).
BK.topic({
  id: "rabbitmq",
  track: "sd",
  section: "sd-core",
  title: "RabbitMQ chuyên sâu",
  goal: "Cấu hình RabbitMQ không mất message bằng quorum queue, publisher confirm, prefetch và DLX",
  needs: ["queue", "pubsub-routing"],
  tldr: {
    t: "RabbitMQ chỉ không mất message khi bật đủ bốn thứ: **publisher confirm**, **quorum queue**, manual ack với **prefetch** có giới hạn, và dead letter exchange (DLX) cho message lỗi.",
    why: "Docs ghi quorum queue không hợp khi ứng dụng không dùng manual ack và publisher confirm, vì khi đó data safety không phải ưu tiên (https://www.rabbitmq.com/docs/quorum-queues). Thiếu một khâu là có chỗ mất: lúc publish, lúc node chết, lúc consumer chết, hoặc lúc message lỗi bị bỏ.",
  },
  story: {
    problem: "Producer publish xong coi như xong, consumer auto-ack; node hay worker chết là message biến mất không dấu vết.",
    idea: "Broker xác nhận từng message với producer, nhân bản queue bằng Raft, consumer ack sau khi xử lý, message lỗi sang DLX.",
    tradeoff: "Confirm và Raft làm tăng latency; ack sau xử lý nghĩa là at-least-once, consumer phải idempotent.",
  },
  diagrams: [
    {
      src: "content/svg/rabbitmq-safe-path.svg",
      caption: "Sáu khúc an toàn của một message qua RabbitMQ: confirm mode, exchange route, quorum queue nhân bản trên 3 node, giao theo prefetch, ack sau xử lý, lỗi thì sang DLX.",
      source: "https://www.rabbitmq.com/docs/quorum-queues",
    },
  ],
  sections: [
    {
      title: "Một message đi qua RabbitMQ an toàn",
      intro: "Sáu khúc từ producer tới lúc message được xoá hoặc chuyển sang DLX. Khúc nào bỏ trống thì mất message ở khúc đó.",
      flow: true,
      points: [
        {
          t: "**Publish ở confirm mode** — producer bật `confirm.select` trên channel và chờ `basic.ack` của broker.",
          why: "Broker đếm message trên channel từ 1 và trả `basic.ack` mang số thứ tự đó. Transaction AMQP cũng chống mất được nhưng làm throughput giảm khoảng 250 lần, nên confirm ra đời thay nó (https://www.rabbitmq.com/docs/confirms).",
        },
        {
          t: "**Exchange route** — message vào exchange, binding chọn queue; không khớp queue nào thì broker vẫn confirm.",
          why: "Message không route được cũng nhận `basic.ack`; publish kèm `mandatory` thì `basic.return` tới trước ack (https://www.rabbitmq.com/docs/confirms). Vì vậy ack không có nghĩa là đã vào queue. Loại exchange xem Pub/Sub & Message Routing.",
        },
        {
          t: "**Quorum queue nhân bản** — leader ghi và chờ đa số member nhận rồi mới gửi confirm.",
          why: "Với quorum queue, confirm chỉ được gửi khi một quorum replica đã nhận và xác nhận với leader (https://www.rabbitmq.com/docs/confirms). Với message persistent vào queue durable thường, ack đến sau khi ghi đĩa theo lô, nên latency confirm có thể tới vài trăm ms.",
        },
        {
          t: "**Giao trong giới hạn prefetch** — broker chỉ đẩy thêm khi số delivery chưa ack nhỏ hơn prefetch count.",
          why: "`basic.qos` đặt số delivery chưa ack tối đa trên channel; đạt mức đó thì broker ngừng giao tới khi có ack. Giá trị `0` là không giới hạn (https://www.rabbitmq.com/docs/confirms).",
        },
        {
          t: "**Consumer ack sau khi xử lý** — `basic.ack` báo xong; channel đóng trước khi ack thì message được requeue.",
          why: "Delivery chưa ack được requeue khi channel hoặc connection đóng, và lần giao lại có cờ `redeliver=true` (https://www.rabbitmq.com/docs/confirms). Auto-ack coi message đã giao ngay khi gửi đi, nên consumer chết giữa chừng là mất; docs gọi chế độ này là unsafe.",
        },
        {
          t: "**Lỗi thì reject hoặc dead-letter** — reject không requeue, quá `delivery-limit` hay hết TTL thì message sang DLX.",
          why: "Bốn sự kiện dead-letter: reject hoặc nack với `requeue=false`, hết per-message TTL, queue vượt length limit, vượt delivery-limit của quorum queue. Queue hết hạn cả queue thì message không được dead-letter (https://www.rabbitmq.com/docs/dlx).",
        },
      ],
    },
    {
      title: "Classic hay quorum queue",
      table: {
        head: ["Tiêu chí", "Classic queue", "Quorum queue"],
        rows: [
          {
            cells: ["Nhân bản", "Không; mirroring đã bị bỏ ở 4.0.", "Raft, mặc định 3 member trên 3 node."],
            why: "Quorum queue là queue durable nhân bản bằng Raft, nên là lựa chọn mặc định khi cần queue HA (https://www.rabbitmq.com/docs/quorum-queues). Ba member chịu được một node hỏng; docs khuyên số member lẻ.",
          },
          {
            cells: ["Non-durable, exclusive", "Có.", "Không; quorum queue luôn durable."],
            why: "Exclusive queue gắn với vòng đời connection, không hợp với queue nhân bản (https://www.rabbitmq.com/docs/quorum-queues). Queue tạm, tạo và xoá liên tục nên dùng classic.",
          },
          {
            cells: ["Poison message", "Không có `delivery-limit`; consumer tự đếm lần thử.", "`delivery-limit` mặc định 20 từ 4.0."],
            why: "Docs liệt kê poison message handling là tính năng riêng của quorum queue. Quá limit thì message bị bỏ, hoặc sang DLX nếu có cấu hình. Đặt `-1` để tắt limit, docs không khuyên làm vậy (https://www.rabbitmq.com/docs/quorum-queues).",
          },
          {
            cells: ["Global QoS prefetch", "Có.", "Không; channel bật global QoS sẽ lỗi."],
            why: "Quorum queue chỉ nhận prefetch theo consumer, mặc định ở nhiều client phổ biến (https://www.rabbitmq.com/docs/quorum-queues).",
          },
          {
            cells: ["Không nên dùng khi", "Cần dữ liệu sống qua node chết.", "Cần latency thấp nhất hoặc backlog trên 5 triệu message."],
            why: "Consensus thêm latency. Backlog rất dài hoặc fan-out lớn thì docs gợi ý stream thay quorum queue (https://www.rabbitmq.com/docs/quorum-queues).",
          },
        ],
      },
    },
    {
      title: "Consumer trả lời broker thế nào",
      table: {
        head: ["Lệnh", "Message đi đâu", "Dùng khi"],
        rows: [
          {
            cells: ["`basic.ack`", "Bị xoá khỏi queue.", "Đã xử lý xong và ghi kết quả."],
            why: "Đặt `multiple=true` để ack mọi delivery tag tới tag đã chỉ định trong một frame (https://www.rabbitmq.com/docs/confirms).",
          },
          {
            cells: ["`basic.reject`, `requeue=true`", "Về lại queue, giao lại sau.", "Lỗi tạm, muốn tính vào delivery-limit."],
            why: "Trên quorum queue, `basic.reject` tăng `delivery-count` nên message lỗi mãi cuối cùng sang DLX (https://www.rabbitmq.com/docs/quorum-queues).",
          },
          {
            cells: ["`basic.nack`, `requeue=true`", "Về lại queue; từ 4.3 không tính vào delivery-limit.", "Trả lại có chủ đích, như khi đang dừng worker."],
            why: "Trước 4.3 nack có requeue vẫn tính vào limit. Từ 4.3 thì không, nên consumer dựa vào limit để dead-letter poison message phải chuyển sang `basic.reject` (https://www.rabbitmq.com/docs/quorum-queues).",
          },
          {
            cells: ["`reject`/`nack`, `requeue=false`", "Sang DLX nếu có, không thì bị bỏ.", "Lỗi chắc chắn, như payload sai schema."],
            why: "`basic.nack` là phần mở rộng của RabbitMQ và nack được nhiều delivery một lúc; `basic.reject` chỉ từng cái (https://www.rabbitmq.com/docs/confirms).",
          },
        ],
      },
    },
    {
      title: "Khi broker quá tải",
      intro: "Khi consumer chậm hơn producer, message dồn lại trong broker. Alarm (cảnh báo tài nguyên) dừng publish trên cả cluster, còn giới hạn độ dài đặt trần cho từng queue.",
      points: [
        {
          t: "**Memory alarm và disk alarm** — RAM vượt ngưỡng hoặc đĩa còn quá ít chỗ thì broker chặn mọi connection đang publish, consumer vẫn nhận message bình thường.",
          why: "Ngưỡng RAM `vm_memory_high_watermark` mặc định là 0,6, tức 60% lượng RAM mà RabbitMQ phát hiện được trên máy (https://www.rabbitmq.com/docs/memory). Ngưỡng đĩa `disk_free_limit` mặc định chỉ 50 MB, và docs khuyên đặt bằng dung lượng RAM của máy cho an toàn hơn (https://www.rabbitmq.com/docs/disk-alarms). Broker chặn bằng cách ngừng đọc từ socket, nên lời gọi publish treo chứ không báo lỗi; các client mới nhận thông báo `connection.blocked` để biết mình đang bị chặn. Alarm áp cho cả cluster: một node vượt ngưỡng thì mọi node chặn publish (https://www.rabbitmq.com/docs/alarms).",
        },
        {
          t: "**Tách connection publish và consume** — dùng chung một connection thì khi alarm bật, phần consume cũng bị treo theo.",
          why: "Alarm chặn theo connection: connection chỉ consume không bị chặn, nhưng với connection vừa publish vừa consume, broker ngừng đọc toàn bộ, nên consumer không gửi được ack để giải phóng bộ nhớ. Docs khuyên dùng connection riêng cho producer và consumer (https://www.rabbitmq.com/docs/alarms).",
        },
        {
          t: "**Giới hạn độ dài queue** — `max-length` (số message) hoặc `max-length-bytes` (số byte) đặt trần cho một queue; chạm trần thì `overflow` quyết định message nào bị bỏ.",
          why: "`drop-head` (mặc định) bỏ hoặc dead-letter message cũ nhất ở đầu queue; `reject-publish` từ chối message mới, producer bật confirm nhận `basic.nack`; `reject-publish-dlx` từ chối và dead-letter message mới. Nên đặt giới hạn bằng policy; nếu cả policy và x-argument lúc khai báo queue cùng đặt thì RabbitMQ dùng giá trị nhỏ hơn (https://www.rabbitmq.com/docs/maxlength). Chọn `reject-publish` khi không được mất message cũ: producer biết để làm chậm lại hoặc báo lỗi, thay vì message cũ biến mất lặng lẽ.",
        },
        {
          t: "**Stream queue để đọc lại** — queue khai báo `x-queue-type: stream` là log nhân bản; consumer đọc mà không xoá message, nên đọc lại được từ một offset.",
          why: "Consumer chọn điểm bắt đầu bằng `x-stream-offset`: `first`, `last`, `next`, một offset cụ thể hoặc một mốc thời gian; message chỉ mất khi hết hạn giữ theo `x-max-age` hoặc `x-max-length-bytes`. Consumer bắt buộc đặt prefetch, vì với stream, ack đóng vai trò credit: broker chỉ gửi tiếp message khi consumer đã ack bớt. Super stream (từ 3.11) gộp nhiều stream thành các partition để mở rộng publish và consume (https://www.rabbitmq.com/docs/streams). Mô hình log và offset này giống Kafka; xem thêm bài Kafka.",
        },
      ],
    },
  ],
  points: [
    {
      t: "**Prefetch 100–300** thường cho throughput tốt; prefetch 1 an toàn nhất nhưng chậm.",
      why: "Prefetch lớn làm tăng số message đã giao mà chưa xử lý, tốn RAM ở consumer (https://www.rabbitmq.com/docs/confirms). Quorum queue giới hạn prefetch tối đa 2.000 để Raft log không phình, và 2.000 cũng không nhanh hơn 300 bao nhiêu (https://www.rabbitmq.com/docs/confirms).",
    },
    {
      t: "**Dead-lettering mặc định là at-most-once** — DLX target không nhận được thì message mất.",
      why: "Message bị xoá khỏi queue nguồn ngay khi publish sang DLX, không có confirm nội bộ (https://www.rabbitmq.com/docs/dlx). Quorum queue có `dead-letter-strategy: at-least-once`, cần thêm `overflow: reject-publish` (mặc định `drop-head`), tốn thêm RAM, CPU và có thể tạo bản trùng (https://www.rabbitmq.com/docs/quorum-queues).",
    },
    {
      t: "**Cấu hình DLX bằng policy**, không hardcode `x-dead-letter-exchange` trong code.",
      why: "Policy đổi được bất cứ lúc nào; x-argument phải deploy lại ứng dụng mới đổi được, và argument thắng policy khi cả hai cùng đặt. DLX chưa tồn tại khi cần thì message bị bỏ lặng lẽ (https://www.rabbitmq.com/docs/dlx).",
    },
    {
      t: "**Header `x-death`** ghi lý do và queue gốc mỗi lần message bị dead-letter.",
      why: "Giá trị là mảng, lần dead-letter gần nhất nằm ở phần tử đầu (https://www.rabbitmq.com/docs/dlx). Dùng nó để đếm số vòng retry hoặc chọn nơi replay message từ DLQ.",
    },
    {
      t: "**Không dựa vào thứ tự confirm** — confirm có thể về khác thứ tự publish.",
      why: "Message persistent vào queue durable và message transient sẵn sàng confirm ở thời điểm khác nhau (https://www.rabbitmq.com/docs/confirms). Producer nên xử lý confirm bất đồng bộ theo sequence number hoặc publish theo lô rồi chờ.",
    },
    {
      t: "**Cluster dưới 3 node không chịu được node hỏng** cho quorum queue.",
      why: "Quorum queue cần đa số member còn sống mới chạy. Cluster 3 node chịu 1 node hỏng, 5 node chịu 2; 4 node cũng chỉ chịu 1 (https://www.rabbitmq.com/docs/quorum-queues).",
    },
  ],
  tips: [
    "Bị hỏi RabbitMQ có mất message không: kể bốn khâu confirm, quorum queue, manual ack, DLX và chỗ mất nếu thiếu từng khâu.",
  ],
  cards: [
    [
      "Producer nhận `basic.ack`. Message chắc chắn đã vào queue chưa?",
      "Chưa chắc: message không route được cũng được ack. Publish kèm `mandatory` để nhận `basic.return`.",
    ],
    [
      "Consumer dùng `basic.nack` requeue cho message lỗi mãi trên RabbitMQ 4.3. Hỏng gì?",
      "Nack không còn tính vào delivery-limit nên message quay vòng mãi; dùng `basic.reject` hoặc `requeue=false`.",
    ],
    [
      "Vì sao không để prefetch là 0?",
      "Không giới hạn số message chưa ack, consumer tích backlog trong RAM và node tốn bộ nhớ.",
    ],
  ],
  related: ["queue"],
});
