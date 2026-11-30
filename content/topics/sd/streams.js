BK.topic({
  id: "streams",
  track: "sd",
  section: "sd-tech",
  title: "Stream & Event Sourcing",
  goal: "Phân biệt queue với log bền vững và lưu sự kiện thay cho trạng thái",
  needs: ["queue"],
  tldr: {
    t: "+ Stream (Kafka, Kinesis) là **log bền**, nhiều consumer group đọc lại được. **Event Sourcing** lưu chuỗi sự kiện thay vì trạng thái. Nhánh này trống trên Miro.",
    why: "Log không bị xoá khi đọc, offset thuộc từng group. Lưu đủ event thì trạng thái lúc nào cũng tính lại được.",
  },
  story: {
    problem: "Queue xoá message sau khi đọc, nên service thứ hai không có event, consumer lỗi không xử lý lại được hôm qua.",
    idea: "Ghi event vào log append-only giữ theo retention; mỗi group chỉ nhớ offset của mình, tua lại được.",
    tradeoff: "Tốn storage, thứ tự chỉ trong partition; Event Sourcing làm query trạng thái khó hơn và phải hỗ trợ schema cũ mãi.",
  },
  sections: [
    {
      title: "Stream so với queue",
      table: {
        head: ["Khái niệm", "Là gì"],
        rows: [
          {
            cells: ["Khác queue", "Message không bị xoá khi đọc, nên nhiều group đọc độc lập và replay được."],
            why: "Mỗi consumer group giữ offset riêng; đặt offset về 0 là replay.",
          },
          {
            cells: ["Consumer group cổ điển", "Số consumer chạy song song tối đa bằng số partition."],
            why: "Consumer group cổ điển buộc số consumer theo số partition.",
          },
          {
            cells: ["Share group (Kafka 4.2)", "Cho số consumer vượt số partition, nhưng record có thể sai thứ tự."],
            why: "Share group bỏ giới hạn của consumer group cổ điển và đổi lại mất thứ tự (https://cwiki.apache.org/confluence/display/KAFKA/KIP-932%3A+Queues+for+Kafka, https://kafka.apache.org/blog/2026/02/17/apache-kafka-4.2.0-release-announcement/).",
          },
          {
            cells: ["Log compaction", "Giữ bản mới nhất của mỗi key thay vì xoá theo thời gian."],
            why: "Topic thành changelog dựng lại được trạng thái. Kafka luôn giữ ít nhất giá trị cuối của mỗi key trong một partition (https://kafka.apache.org/44/design/design/#log-compaction).",
          },
        ],
      },
    },
    {
      title: "Dùng và xử lý",
      table: {
        head: ["Khái niệm", "Là gì"],
        rows: [
          {
            cells: ["Dùng khi", "Xử lý realtime (analytics, fraud), fan-out một event cho nhiều service, cần replay."],
            why: "`OrderPlaced` publish một lần, inventory, email, analytics mỗi cái là một group. Replay hữu ích khi fix bug hoặc dựng service mới.",
          },
          {
            cells: ["Event Sourcing", "Trạng thái là kết quả fold các event (`Deposited`, `Withdrawn`)."],
            why: "`Deposited(+100)`, `Withdrawn(-30)` cho 70 và biết vì sao: có audit đầy đủ, rebuild được. 1 triệu event thì fold mỗi lần quá chậm, nên cần snapshot và chỉ fold phần sau snapshot.",
          },
          {
            cells: ["Stream processing", "Flink, Kafka Streams, Spark Structured Streaming xử lý window và aggregation."],
            why: "\"Bao nhiêu click trong 5 phút qua\" cần window và state giữa các event. Engine lo window, state, checkpoint.",
          },
        ],
      },
    },
  ],
  diagrams: [
    {
      src: "content/svg/streams-event-sourcing.svg",
      caption: "Dựng trạng thái từ snapshot và event sau nó, append event mới; projection cập nhật read model.",
      source: "https://learn.microsoft.com/en-us/azure/architecture/patterns/event-sourcing",
    },
  ],
  cards: [
    [
      "Queue khác Stream (Kafka) chỗ nào?",
      "Queue xoá message khi xử lý xong, một nhóm consumer. Stream giữ theo retention, nhiều group, replay theo offset.",
    ],
  ],
});
