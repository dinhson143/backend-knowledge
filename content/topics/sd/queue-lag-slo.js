BK.topic({
  id: "queue-lag-slo",
  track: "sd",
  section: "sd-core",
  title: "Queue Monitoring & Consumer Lag SLO",
  goal: "Đặt SLO freshness cho consumer, đo tuổi message và alert lag theo xu hướng",
  needs: ["slo-alerting", "queue"],
  tldr: {
    t: "SLI chính của consumer là **freshness** (độ tươi): message được xử lý bao lâu sau khi vào queue. Đo **tuổi message cũ nhất** và độ trễ end-to-end, không chỉ đếm message tồn.",
    why: "SRE workbook đưa ba dạng SLO freshness cho pipeline: X% dữ liệu xử lý trong Y, dữ liệu cũ nhất không quá Y, job xong trong Y (https://sre.google/workbook/data-processing/). Lag 10.000 message có thể là một giây hay một giờ, tuỳ tốc độ xử lý.",
  },
  story: {
    problem: "Alert `lag > 10000` kêu mỗi đợt batch đêm, còn một partition kẹt nhiều giờ với lag 50 thì không ai biết.",
    idea: "Đặt SLO theo thời gian, đo tuổi message và xu hướng lag từng partition, page theo burn rate.",
    tradeoff: "Phải gắn thời điểm tạo vào message và đo ở consumer; đổi lag sang thời gian thường chỉ là ước lượng.",
  },
  diagrams: [
    {
      src: "content/svg/queue-lag-slo-age.svg",
      caption: "SLO cho consumer đo theo tuổi message: producer gắn thời điểm tạo, consumer ghi histogram độ trễ, rule tính tỉ lệ tốt rồi page theo burn rate.",
      source: "https://sre.google/workbook/data-processing/",
    },
  ],
  sections: [
    {
      title: "Ba dạng SLO cho consumer",
      table: {
        head: ["Dạng SLO", "Ví dụ", "Đo bằng"],
        rows: [
          {
            cells: ["X% dữ liệu xử lý trong Y", "99% hành động của user lên scoreboard trong 30 phút.", "Histogram độ trễ từ lúc tạo tới lúc xử lý xong."],
            why: "Ví dụ scoreboard lấy từ SRE workbook (https://sre.google/workbook/data-processing/). Dạng này đếm event tốt trên tổng event, nên ghép thẳng vào burn rate như SLO request.",
          },
          {
            cells: ["Dữ liệu cũ nhất không quá Y", "Message cũ nhất chưa xử lý dưới 5 phút.", "Tuổi message cũ nhất, như `ApproximateAgeOfOldestMessage` của SQS."],
            why: "Dạng này bắt được queue đứng yên ngay cả khi không có event mới để đếm. SQS báo tuổi message cũ nhất chưa xử lý, tính bằng giây (https://docs.aws.amazon.com/AWSSimpleQueueService/latest/SQSDeveloperGuide/sqs-available-cloudwatch-metrics.html).",
          },
          {
            cells: ["Job xong trong Y", "Batch hằng đêm xong trước 6 giờ sáng.", "Thời điểm lần chạy thành công gần nhất."],
            why: "Dạng SLO này lấy từ SRE workbook (https://sre.google/workbook/data-processing/). Chọn nó cho job batch theo lịch là suy luận: consumer chạy liên tục không có mốc \"xong\".",
          },
        ],
      },
      points: [
        {
          t: "**Đo end-to-end, không chỉ từng chặng** — người dùng chỉ thấy tổng độ trễ của mọi chặng.",
          why: "Workbook nói khách hàng chỉ quan tâm SLO của tổng các chặng (https://sre.google/workbook/data-processing/). Mỗi chặng đạt SLO riêng mà cộng lại vẫn có thể vượt mục tiêu end-to-end.",
        },
      ],
    },
    {
      title: "Từ SLO tới alert",
      intro: "Bốn bước nối tiếp, bước sau dùng số đo của bước trước.",
      flow: true,
      points: [
        {
          t: "**Gắn thời điểm tạo** — producer ghi timestamp vào mỗi message.",
          why: "Không có timestamp gốc thì consumer chỉ biết lúc nhận, không biết message đã chờ bao lâu.",
        },
        {
          t: "**Ghi độ trễ ở consumer** — xử lý xong thì ghi histogram của hiệu số giữa bây giờ và timestamp gốc.",
          why: "Histogram gộp được giữa các consumer, nên tính được tỉ lệ message xong dưới ngưỡng cho cả group. Chọn bucket quanh ngưỡng SLO: xem Loại metric và histogram.",
        },
        {
          t: "**Tính tỉ lệ event tốt** — recording rule chia số message xong dưới ngưỡng cho tổng số message.",
          why: "Tử và mẫu gộp riêng rồi mới chia, theo quy tắc recording rule ở Scale Prometheus: remote write và HA.",
        },
        {
          t: "**Page theo burn rate** — dùng cùng cửa sổ dài và ngắn như SLO request.",
          why: "Burn rate hai cửa sổ tránh page vì một đợt batch ngắn mà vẫn bắt được sự cố thật: xem SLO & Alerting thực chiến. Lag theo partition và DLQ để trên dashboard và ticket, giúp tìm nguyên nhân.",
        },
      ],
    },
    {
      title: "Tín hiệu cần có cho một queue",
      table: {
        head: ["Tín hiệu", "Trả lời câu hỏi", "Ví dụ metric"],
        rows: [
          ["Tốc độ vào và ra", "Backlog đang tăng hay đang giảm?", "SQS `NumberOfMessagesSent` và `NumberOfMessagesDeleted`."],
          {
            cells: ["Backlog", "Còn bao nhiêu message chờ xử lý?", "SQS `ApproximateNumberOfMessagesVisible`, Kafka consumer lag."],
            why: "Các metric SQS là xấp xỉ do kiến trúc phân tán, nhưng đủ cho phần lớn quyết định vận hành (https://docs.aws.amazon.com/AWSSimpleQueueService/latest/SQSDeveloperGuide/sqs-available-cloudwatch-metrics.html).",
          },
          ["Tuổi", "Message cũ nhất đã chờ bao lâu?", "SQS `ApproximateAgeOfOldestMessage`."],
          {
            cells: ["In-flight", "Consumer nhận rồi mà chưa xong?", "SQS `ApproximateNumberOfMessagesNotVisible`, RabbitMQ `messages_unacknowledged`."],
            why: "In-flight cao trong khi tốc độ xoá thấp gợi ý consumer kẹt (https://docs.aws.amazon.com/AWSSimpleQueueService/latest/SQSDeveloperGuide/sqs-available-cloudwatch-metrics.html). RabbitMQ tách `messages_ready` và `messages_unacknowledged` (https://www.rabbitmq.com/docs/monitoring).",
          },
          ["DLQ", "Có message hỏng bị đẩy ra không?", "`ApproximateNumberOfMessagesVisible` của chính DLQ."],
          {
            cells: ["Lead (Kafka)", "Consumer có sắp stall hoặc mất dữ liệu?", "`records-lead-min` của consumer."],
            why: "Lead là khoảng cách từ vị trí consumer tới offset đầu log; gần 0 nghĩa là consumer có thể sớm stall hoặc mất dữ liệu (https://cwiki.apache.org/confluence/display/KAFKA/KIP-223+-+Add+per-topic+min+lead+and+per-partition+lead+metrics+to+KafkaConsumer).",
          },
        ],
      },
    },
    {
      title: "Kafka lag: đọc cho đúng",
      points: [
        {
          t: "**`records-lag-max` của client dùng vị trí hiện tại**, không dùng offset đã commit.",
          why: "Docs Kafka ghi rõ điều này cho metric cấp client (https://kafka.apache.org/41/operations/monitoring/). Suy luận từ đó: lag tính theo offset đã commit, như công cụ đọc từ broker, có thể lớn hơn số client báo khi consumer commit thưa.",
        },
        {
          t: "**Xem lag theo partition**, không chỉ tổng lag của group.",
          why: "Tổng lag lớn của các partition khỏe che mất một partition kẹt ở message lỗi. Partition đó chỉ một consumer đọc nên thêm pod không giúp: xem Consumer Autoscaling theo Lag.",
        },
        {
          t: "**Đổi lag sang thời gian** bằng lag chia tốc độ consume: con số ước lượng, không chính xác.",
          why: "Đây là suy luận số học: tốc độ consume đổi theo tải nên kết quả dao động. Đo tuổi thật từ timestamp trong message cho số đúng hơn.",
        },
      ],
    },
    {
      title: "Alert lag theo xu hướng",
      intro: "Burrow chấm từng partition trên một cửa sổ offset đã commit, không dùng ngưỡng số message.",
      table: {
        head: ["Trạng thái", "Điều kiện trong cửa sổ"],
        rows: [
          ["OK", "Có ít nhất một lần lag bằng 0."],
          ["WARNING", "Offset vẫn tiến nhưng lag không giảm giữa mọi cặp lần đo."],
          {
            cells: ["STALLED (group ERROR)", "Offset không tiến trong khi lag vẫn còn."],
            why: "Cửa sổ mặc định 10 offset; commit mỗi 60 giây thì cửa sổ dài khoảng 10 phút (https://github.com/linkedin/Burrow/wiki/Consumer-Lag-Evaluation-Rules).",
          },
          {
            cells: ["STOPPED (group ERROR)", "Consumer ngừng commit, trừ khi đã bắt kịp offset của broker."],
            why: "Burrow chọn cách này để khỏi đặt ngưỡng cố định cho số message được phép chậm (https://github.com/linkedin/Burrow/wiki/Consumer-Lag-Evaluation-Rules).",
          },
        ],
      },
    },
    {
      title: "Bẫy với metric SQS",
      points: [
        {
          t: "**Tuổi bỏ qua poison message** — metric tuổi trông ổn trong khi message hỏng vẫn nằm trong queue.",
          why: "Ở standard queue, message nhận từ ba lần mà chưa xoá bị dời ra sau, và metric báo tuổi của message kế tiếp (https://docs.aws.amazon.com/AWSSimpleQueueService/latest/SQSDeveloperGuide/sqs-available-cloudwatch-metrics.html). Vì vậy cần alert riêng cho DLQ.",
        },
        {
          t: "**DLQ tính lại tuổi** — tuổi message trong DLQ đếm từ lúc bị chuyển, không phải lúc gửi.",
          why: "`NumberOfMessagesSent` cũng không đếm message tự chuyển sang DLQ; theo dõi DLQ bằng `ApproximateNumberOfMessagesVisible` (https://docs.aws.amazon.com/AWSSimpleQueueService/latest/SQSDeveloperGuide/sqs-available-cloudwatch-metrics.html).",
        },
        {
          t: "**FIFO kẹt theo group** — một message lỗi chặn cả message group tới khi bị xoá, hết hạn hoặc sang DLQ.",
          why: "FIFO không đổi thứ tự để giữ ordering, nên tuổi message cũ nhất tăng đều khi một group kẹt (https://docs.aws.amazon.com/AWSSimpleQueueService/latest/SQSDeveloperGuide/sqs-available-cloudwatch-metrics.html).",
        },
        {
          t: "**Alarm trên nhiều data point** — `ApproximateNumberOfMessagesNotVisible` đôi khi báo khác 0 khi queue rỗng.",
          why: "Hiếm khi một server lưu message không sẵn sàng lúc SQS báo metric; lỗi thường tự hết sau vài phút (https://docs.aws.amazon.com/AWSSimpleQueueService/latest/SQSDeveloperGuide/sqs-available-cloudwatch-metrics.html).",
        },
      ],
    },
  ],
  tips: [
    "Bị hỏi monitor queue: nói SLO theo thời gian, tuổi message cũ nhất, lag theo partition và DLQ, không một ngưỡng lag tổng.",
  ],
  cards: [
    [
      "Vì sao alert `lag > 10000` là SLI tồi?",
      "Số message không nói thời gian chờ: cùng lag có thể là một giây hay một giờ, và tổng lag che partition kẹt.",
    ],
    [
      "SQS báo tuổi message cũ nhất 20 giây mà user vẫn kêu thiếu dữ liệu. Kiểm gì?",
      "Kiểm DLQ và poison message: message nhận từ ba lần bị loại khỏi metric tuổi ở standard queue.",
    ],
    [
      "Burrow báo STALLED nghĩa là gì?",
      "Trong cửa sổ, offset đã commit không tiến trong khi lag vẫn còn: consumer kẹt hoặc chết.",
    ],
  ],
});
