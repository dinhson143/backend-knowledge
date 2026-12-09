// Ranh giới: công bằng giữa tenant (fair queuing, quota) nằm ở tenant-quota-fairness; starvation của thread nằm ở
// conc-livelock-starvation; cấu hình priority của Celery nằm ở py-celery-ops. Bài này: chia lớp ưu tiên cho message
// trên broker và chống lớp thấp bị đói.
BK.topic({
  id: "message-priority",
  track: "sd",
  section: "sd-core",
  title: "Message Priority & Starvation",
  goal: "Cho việc gấp chạy trước trên broker mà việc thường không bị đói",
  needs: ["queue"],
  tldr: {
    t: "**Message priority** (ưu tiên message): việc gấp được giao trước việc thường. Strict priority làm lớp thấp **starvation** (chờ mãi); chống bằng queue riêng, trọng số hoặc **aging**.",
    why: "Azure mô tả hai cách: một queue có priority, hoặc mỗi mức một queue. Một pool đọc queue cao trước thì message thấp có thể bị trễ mãi, không bao giờ được xử lý (https://learn.microsoft.com/en-us/azure/architecture/patterns/priority-queue).",
  },
  story: {
    problem: "Export báo cáo hàng loạt chiếm hết worker, email đặt lại mật khẩu chờ sau hàng chục nghìn job.",
    idea: "Chia việc thành vài lớp ưu tiên, mỗi lớp có queue và phần worker riêng, đo tuổi message từng lớp.",
    tradeoff: "Thêm queue và pool là thêm cấu hình, worker lớp cao có thể ngồi rảnh khi lớp thấp đang dồn.",
  },
  diagrams: [
    {
      src: "content/svg/message-priority-three-ways.svg",
      caption: "Ba cách cho cùng queue high và low: đọc high trước làm low đói, pool riêng không đói nhưng phí worker, trọng số 2:1 cho low một phần nhỏ.",
      source: "https://github.com/sidekiq/sidekiq/wiki/Advanced-Options",
    },
  ],
  table: {
    head: ["Cách", "Lớp thấp có bị đói?", "Giá phải trả"],
    rows: [
      {
        cells: ["Một queue có priority", "Tuỳ broker: quorum queue RabbitMQ từ 4.3 có.", "Khó đoán thứ tự khi có prefetch, requeue."],
        why: "RabbitMQ classic queue chạy vòng qua sub-queue từ cao xuống thấp nên lớp thấp không đói. Quorum queue từ 4.3 là strict priority 32 mức, lớp cao liên tục thì lớp thấp trễ vô hạn (https://www.rabbitmq.com/docs/priority).",
      },
      {
        cells: ["Nhiều queue, một pool đọc queue cao trước", "Có, khi queue cao không bao giờ rỗng.", "Đơn giản, nhưng không hứa gì cho lớp thấp."],
        why: "Sidekiq khai báo queue theo thứ tự không trọng số thì queue sau chỉ được xử lý khi queue trước rỗng (https://github.com/sidekiq/sidekiq/wiki/Advanced-Options).",
      },
      {
        cells: ["Nhiều queue, pool riêng mỗi queue", "Không, mỗi lớp có worker riêng.", "Worker lớp cao rảnh không giúp lớp thấp."],
        why: "Azure khuyên pool riêng khi mỗi mức có yêu cầu hiệu năng độc lập hoặc cần cách ly lỗi giữa các queue; lớp cao được nhiều consumer hơn (https://learn.microsoft.com/en-us/azure/architecture/patterns/priority-queue). Ví dụ OTP tách khỏi tin khuyến mãi: xem Notification System.",
      },
      {
        cells: ["Nhiều queue, đọc theo trọng số", "Không; lớp thấp luôn có phần nhỏ.", "Việc gấp đôi khi vẫn chờ một lượt việc thường."],
        why: "Sidekiq: queue trọng số 2 được kiểm tra gấp đôi queue trọng số 1; cùng trọng số 1 thì mỗi queue có cơ hội ngang nhau (https://github.com/sidekiq/sidekiq/wiki/Advanced-Options). Sidekiq không cho trộn kiểu thứ tự với kiểu trọng số.",
      },
      {
        cells: ["Aging", "Không; message chờ lâu được nâng mức.", "Phải chọn ngưỡng tuổi và chạy job nâng mức."],
        why: "Azure khuyên, nếu được, tăng động priority của message cũ để message ưu tiên thấp cuối cùng được xử lý (https://learn.microsoft.com/en-us/azure/architecture/patterns/priority-queue). Suy ra: các broker trong bài không ghi có aging sẵn, nên app phải publish lại message quá tuổi vào queue cao hơn.",
      },
    ],
  },
  sections: [
    {
      title: "Priority trên từng broker",
      table: {
        head: ["Broker", "Có priority sẵn?", "Cần nhớ"],
        rows: [
          {
            cells: ["RabbitMQ classic queue", "Có, khai báo `x-max-priority`.", "Nên dùng 2–4 mức; message thiếu priority là 0."],
            why: "Mỗi mức là một sub-queue nên nhiều mức tốn CPU và RAM. Priority chỉ đặt được bằng argument lúc khai báo, không bằng policy, vì số mức không đổi được sau đó (https://www.rabbitmq.com/docs/priority).",
          },
          {
            cells: ["RabbitMQ quorum queue", "Có sẵn 32 mức (0–31) từ 4.3.", "Message thiếu priority là 4; strict priority."],
            why: "`x-max-priority` bị bỏ qua với quorum queue. Trước 4.3, quorum queue chỉ có hai nhóm normal và high, giao theo tỉ lệ 2:1 (https://www.rabbitmq.com/docs/priority).",
          },
          {
            cells: ["Amazon SQS", "Không.", "Dùng queue riêng cho từng mức ưu tiên."],
            why: "Trang tính năng SQS ghi: dùng các queue riêng để ưu tiên công việc (https://aws.amazon.com/sqs/features/).",
          },
          {
            cells: ["Celery trên Redis", "Xấp xỉ, gộp mức thành vài queue con.", "Số 0 là ưu tiên nhất, ngược RabbitMQ."],
            why: "Celery mặc định gộp 10 mức priority thành 4 queue con trên Redis, và nói cách này chỉ xấp xỉ so với priority của broker (https://docs.celeryq.dev/en/stable/userguide/routing.html). Cấu hình chi tiết xem Vận hành Celery worker.",
          },
        ],
      },
    },
  ],
  points: [
    {
      t: "**Prefetch làm mất ưu tiên** — message đã giao vào buffer consumer không bị vượt mặt.",
      why: "RabbitMQ: consumer prefetch 10 đã nhận 10 message thấp thì message cao nhất vẫn chờ chúng xử lý xong. Docs khuyên manual ack với prefetch nhỏ để broker còn message mà sắp (https://www.rabbitmq.com/docs/priority).",
    },
    {
      t: "**Priority không ngắt job đang chạy** — job dài đã nhận vẫn giữ worker tới khi xong.",
      why: "Suy ra từ cơ chế: priority chỉ sắp các message còn chờ trong broker, còn worker đã nhận job thì giữ tới khi xong. Muốn việc gấp không chờ job dài thì lớp gấp phải có worker riêng.",
    },
    {
      t: "**Định nghĩa lớp theo SLO**, như \"xử lý trong 10 giây\", rồi cấp đủ worker cho lớp đó.",
      why: "Azure lấy ví dụ high priority là message cần xử lý trong 10 giây, rồi suy ra tài nguyên consumer cần cấp (https://learn.microsoft.com/en-us/azure/architecture/patterns/priority-queue). Không có SLO thì không biết lớp thấp đang đói hay chỉ chậm bình thường.",
    },
    {
      t: "**Đo tuổi message cũ nhất của từng lớp**, không chỉ tổng độ dài queue.",
      why: "Starvation không hiện ở throughput tổng: worker vẫn bận, chỉ lớp thấp không nhúc nhích. Azure khuyên theo dõi tốc độ xử lý riêng của queue cao và queue thấp.",
    },
    {
      t: "**Length limit có thể bỏ message ưu tiên cao** trên RabbitMQ.",
      why: "Queue có `max-length` bỏ message từ đầu queue, mà đầu priority queue là message ưu tiên cao (https://www.rabbitmq.com/docs/priority). Classic priority queue còn chỉ hết TTL khi message tới đầu queue.",
    },
    {
      t: "**Ít mức là đủ** — vài lớp có nghĩa rõ dễ vận hành hơn hàng chục mức.",
      why: "RabbitMQ khuyên số mức một chữ số thấp. Docs cũng gợi ý xét trước vài queue riêng `priority.low`, `priority.medium`, `priority.high`: tránh head-of-line blocking mà vẫn giữ FIFO (https://www.rabbitmq.com/docs/priority).",
    },
    {
      t: "**Aging giống priority boost** — message chờ quá ngưỡng được nâng lên lớp cao, như scheduler OS.",
      why: "Đây là phép so sánh: MLFQ trong OSTEP định kỳ đưa mọi job lên queue cao nhất để job dài không đói (https://pages.cs.wisc.edu/~remzi/OSTEP/cpu-sched-mlfq.pdf). Chu kỳ quá dài thì job vẫn đói, quá ngắn thì job tương tác mất phần. Thread bị đói xem Livelock, Starvation, Fairness.",
    },
  ],
  tips: [
    "Bị hỏi việc gấp lẫn việc hàng loạt: vẽ queue riêng mỗi lớp, worker riêng hoặc trọng số, và tuổi message từng lớp.",
  ],
  cards: [
    [
      "Một pool worker luôn đọc queue cao trước. Rủi ro gì?",
      "Queue cao không bao giờ rỗng thì queue thấp không được xử lý: starvation.",
    ],
    [
      "Đã đặt priority 10 mà message gấp vẫn chờ. Vì sao?",
      "Consumer đã prefetch nhiều message thấp, hoặc worker đang bận job dài; priority không vượt qua hai thứ đó.",
    ],
    [
      "Ưu tiên theo khách hàng trả tiền khác gì công bằng giữa tenant?",
      "Priority chọn lớp việc nào đi trước; fairness chia đều cho các tenant cùng lớp. Xem Noisy Neighbor & Tenant Quota.",
    ],
  ],
  related: ["queue"],
});
