BK.topic({
  id: "streams",
  track: "sd",
  section: "sd-tech",
  title: "Stream & Event Sourcing",
  goal: "Phân biệt queue với log bền vững và lưu sự kiện thay cho trạng thái",
  needs: ["queue"],
  tldr: {
    t: "Stream (Kafka, Kinesis) là **log bền**, nhiều consumer group đọc lại được. **Event Sourcing** lưu chuỗi sự kiện thay vì trạng thái.",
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
            cells: ["Đọc không xoá", "Message không bị xoá khi đọc, nên nhiều group đọc độc lập và replay được."],
            why: "Mỗi consumer group giữ offset riêng; đặt offset về đầu là replay. Giới hạn song song theo partition và share group (Kafka 4.2): xem Kafka chuyên sâu. Consumer group của Redis Streams theo dõi từng message: xem Redis Streams Consumer Group.",
          },
          {
            cells: ["Log compaction", "Giữ bản mới nhất của mỗi key thay vì xoá theo thời gian."],
            why: "Topic thành changelog dựng lại được trạng thái, vì Kafka luôn giữ ít nhất giá trị cuối của mỗi key trong một partition (https://kafka.apache.org/44/design/design/#log-compaction).",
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
            cells: ["Khi nào dùng stream", "Xử lý realtime (analytics, fraud), fan-out một event cho nhiều service, cần replay."],
            why: "`OrderPlaced` publish một lần, inventory, email, analytics mỗi cái là một group. Replay hữu ích khi fix bug hoặc dựng service mới.",
          },
          {
            cells: ["Event Sourcing", "Trạng thái là kết quả fold các event (`Deposited`, `Withdrawn`)."],
            why: "`Deposited(+100)`, `Withdrawn(-30)` cho 70 và biết vì sao: có audit đầy đủ, rebuild được. 1 triệu event thì fold mỗi lần quá chậm, nên cần snapshot và chỉ fold phần sau snapshot. Xem Event Sourcing chuyên sâu.",
          },
          {
            cells: ["Ghi đồng thời", "Append kèm version đã đọc; stream đổi từ lúc đọc thì event store từ chối."],
            why: "Hai handler cùng thấy còn 5 ghế sẽ cùng nhận đặt chỗ nếu không có optimistic concurrency. Bị từ chối thì nạp lại, kiểm luật, thử lại (https://learn.microsoft.com/en-us/azure/architecture/patterns/event-sourcing).",
          },
          {
            cells: ["Kafka không phải event store", "Kafka thiếu đọc stream theo từng entity và optimistic concurrency."],
            why: "Kafka hợp làm lớp phân phối event tới projection và consumer ngoài, còn event store giữ stream theo entity id (https://learn.microsoft.com/en-us/azure/architecture/patterns/event-sourcing).",
          },
          {
            cells: ["Stream processing", "Flink, Kafka Streams, Spark Structured Streaming xử lý window và aggregation."],
            why: "\"Bao nhiêu click trong 5 phút qua\" cần window và state giữa các event. Engine lo window, state, checkpoint.",
          },
          {
            cells: ["Micro-batch so với từng record", "Spark gom record thành batch nhỏ; Flink, Kafka Streams xử lý từng record khi đến."],
            why: "Spark Structured Streaming mặc định chạy micro-batch: mỗi lần lấy các record mới về rồi chạy chúng như một job batch nhỏ. Cách này cho latency thấp nhất khoảng 100 ms và đạt exactly-once nhờ checkpoint cùng write-ahead log (https://spark.apache.org/docs/latest/streaming/index.html). Flink và Kafka Streams xử lý từng record ngay khi đến nên latency chỉ cỡ mili giây. Flink đạt exactly-once nhờ định kỳ chụp snapshot của state (https://nightlies.apache.org/flink/flink-docs-stable/docs/concepts/stateful-stream-processing/), còn Kafka Streams mặc định `processing.guarantee` là `at_least_once`; muốn exactly-once phải đặt thành `exactly_once_v2` (https://kafka.apache.org/44/streams/core-concepts/). Chi tiết xem Apache Flink Deep Dive và Kafka Streams & State Store.",
          },
          {
            cells: ["Chế độ low-latency của Spark", "Continuous Processing và Real-time Mode đưa latency xuống dưới mức 100 ms của micro-batch."],
            why: "Continuous Processing (vẫn là tính năng thử nghiệm) đạt latency khoảng 1 ms, nhưng chỉ bảo đảm at-least-once. Nó chỉ hỗ trợ các phép kiểu map như chọn cột, lọc dòng, không có aggregation hay join. Real-time Mode (từ Spark 4.1) giữ exactly-once như micro-batch và cho latency cỡ mili giây. Mỗi partition đầu vào có một task chạy lâu dài, xử lý record ngay khi đến. Vì vậy thời lượng truyền vào trigger chủ yếu là chu kỳ checkpoint, không phải latency mục tiêu (https://spark.apache.org/docs/latest/streaming/real-time-mode.html).",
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
    [
      "Dùng Kafka làm event store cho event sourcing được không?",
      "Không nên. Kafka thiếu đọc stream theo entity và optimistic concurrency; dùng nó để phân phối event tới projection.",
    ],
    [
      "Micro-batch (Spark) khác xử lý từng record (Flink, Kafka Streams) thế nào?",
      "Micro-batch gom record thành batch nhỏ nên latency khó xuống dưới khoảng 100 ms. Xử lý từng record cho latency cỡ mili giây. Cả hai đều có thể đạt exactly-once.",
    ],
  ],
});
