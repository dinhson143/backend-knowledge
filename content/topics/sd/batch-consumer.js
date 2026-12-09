BK.topic({
  id: "batch-consumer",
  track: "sd",
  section: "sd-patterns",
  title: "Batch Consumer & Micro-batching",
  goal: "Gom message thành lô để ghi bulk, chọn cỡ lô và độ trễ, xử lý lỗi một phần trong lô",
  needs: ["queue"],
  tldr: {
    t: "**Batch consumer** gom nhiều message rồi ghi sink một lần (**micro-batching**). Flush khi đủ số, đủ byte hoặc hết thời gian chờ; chỉ **ack sau khi ghi xong**, và tách message lỗi khỏi lô.",
    why: "Mỗi lần ghi có chi phí cố định như round-trip, commit, fsync; gom N message chia chi phí đó cho N. Đổi lại message đầu lô chờ message cuối, và một message hỏng có thể kéo cả lô chạy lại.",
  },
  story: {
    problem: "Consumer ghi từng message một vào DB: mỗi message một transaction, DB nghẽn commit trước khi hết CPU.",
    idea: "Gom vài trăm message trong vài trăm mili giây, ghi một lệnh bulk, rồi mới ack cả lô.",
    tradeoff: "Thêm độ trễ bằng cửa sổ gom, lô lớn retry đắt, và phải tự xử lý lô thành công một phần.",
  },
  diagrams: [
    {
      src: "content/svg/batch-consumer-loop.svg",
      caption: "Một vòng batch consumer: buffer chưa ack, flush khi chạm ngưỡng đầu tiên, ghi một lệnh bulk, tách 2 item lỗi rồi chỉ ack 498 item đã ghi.",
      source: "https://docs.aws.amazon.com/lambda/latest/dg/services-sqs-configure.html",
    },
  ],
  sections: [
    {
      title: "Một vòng của batch consumer",
      flow: true,
      points: [
        {
          t: "**Nhận và giữ trong buffer** — kéo message về, chưa ack.",
          why: "Message chưa ack vẫn thuộc broker: SQS cho hiện lại sau visibility timeout, Kafka đọc lại từ offset đã commit. Consumer chết lúc này thì chỉ bị giao lại, không mất.",
        },
        {
          t: "**Flush khi chạm ngưỡng đầu tiên** — số message, tổng byte, hoặc thời gian chờ tối đa.",
          why: "Lambda đọc SQS gọi hàm khi đủ batch size, hết batch window (0 tới 300 giây) hoặc chạm 6 MB payload (https://docs.aws.amazon.com/lambda/latest/dg/services-sqs-configure.html). Thiếu ngưỡng thời gian thì lúc ít traffic, message nằm chờ mãi.",
        },
        {
          t: "**Ghi bulk một lệnh** — multi-row insert, `COPY`, `BatchWriteItem`, bulk API của search engine.",
          why: "PostgreSQL khuyên một transaction cho nhiều insert, và `COPY` gần như luôn nhanh hơn `INSERT` (https://www.postgresql.org/docs/current/populate.html). Sink thường có trần mỗi lệnh, như `BatchWriteItem` tối đa 25 thao tác và 16 MB.",
        },
        {
          t: "**Tách phần lỗi** — sink trả lỗi từng item thì retry riêng item đó; lỗi cả lô thì chia đôi lô.",
          why: "`BatchWriteItem` trả `UnprocessedItems` để gửi lại, nên retry có exponential backoff (https://docs.aws.amazon.com/amazondynamodb/latest/APIReference/API_BatchWriteItem.html). Bulk của Elasticsearch đặt `errors: true` và trả kết quả từng thao tác (https://www.elastic.co/docs/api/doc/elasticsearch/operation/operation-bulk).",
        },
        {
          t: "**Ack đúng phần đã ghi** — ack message thành công, trả message lỗi về queue hoặc DLQ.",
          why: "Lambda đọc SQS dùng `ReportBatchItemFailures`; xem Amazon SQS & SNS chuyên sâu. Kafka chỉ commit được một offset cho mỗi partition, nên message lỗi ở giữa lô phải sang retry topic hoặc DLQ trước khi commit.",
        },
      ],
    },
    {
      title: "Exactly-once: lưu batch id cùng state",
      intro: "Ack sau khi ghi chỉ cho at-least-once: message có thể được xử lý lại. Muốn mỗi lô có tác dụng đúng một lần, lưu id lô cùng kết quả.",
      points: [
        {
          t: "**Ghi kết quả và batch id trong một transaction**; lần chạy lại thấy id đã có thì bỏ qua.",
          why: "Consumer chết sau khi ghi nhưng trước khi ack thì broker giao lại đúng lô đó, và id đã lưu cho biết lô đã được áp dụng. Chết trước khi commit thì cả kết quả lẫn id đều chưa có, lần sau ghi bình thường. Kafka gọi cách này là lưu offset ngoài Kafka: tắt `enable.auto.commit`, lưu offset cùng kết quả trong một transaction, khởi động lại thì `seek()` tới offset đã lưu (https://kafka.apache.org/44/javadoc/org/apache/kafka/clients/consumer/KafkaConsumer.html).",
        },
        {
          t: "**Lô phát lại phải giống hệt**: cùng id thì cùng tập message, và lô trước xong mới sang lô sau.",
          why: "Id chỉ chứng minh lô đã áp dụng khi nội dung lô không đổi giữa các lần chạy; nguồn như Kafka làm được vì lô được xác định bằng dải offset của từng partition. Lô chạy tuần tự nên chỉ cần lưu id mới nhất, không phải id của mọi message. Spark Structured Streaming đưa `batchId` cho mỗi micro-batch trong `foreachBatch`; mặc định chỉ at-least-once, dùng `batchId` để khử trùng thì được exactly-once (https://spark.apache.org/docs/latest/streaming/apis-on-dataframes-and-datasets.html).",
        },
        {
          t: "**State chia theo key thì lưu batch id cho từng key**, để lô hỏng giữa chừng chỉ cập nhật phần key còn thiếu.",
          why: "Ví dụ đếm số lần xuất hiện của từng từ trên nhiều máy: một máy chết khi mới một phần key được ghi. Lúc phát lại, key đã mang batch id hiện tại được bỏ qua, key còn lại được cộng như thường. Thao tác vốn idempotent, như upsert theo khoá hay gộp danh sách top-k, thì không cần lưu id.",
        },
      ],
    },
    {
      title: "Ba nút chỉnh cỡ lô",
      table: {
        head: ["Nút", "Tăng lên thì", "Bị chặn bởi"],
        rows: [
          {
            cells: ["Số message mỗi lô", "Ít lần ghi hơn, retry một lô đắt hơn", "Trần của sink và thời gian xử lý tối đa"],
            why: "Kafka trả tối đa `max.poll.records` bản ghi mỗi `poll()`, mặc định 500. Giữa hai lần `poll()` không được quá `max.poll.interval.ms`, mặc định 300000 ms, nên lô ghi quá lâu làm consumer bị coi là chết (https://kafka.apache.org/44/configuration/consumer-configs/).",
          },
          {
            cells: ["Thời gian chờ tối đa", "Lô đầy hơn lúc ít traffic, latency cao hơn", "Latency SLO của việc phía sau"],
            why: "Broker Kafka giữ fetch tới `fetch.max.wait.ms` (mặc định 500) khi chưa đủ `fetch.min.bytes` (mặc định 1) (https://kafka.apache.org/44/configuration/consumer-configs/). Phía producer có cặp tương tự là `linger.ms`; xem Scaling Writes.",
          },
          {
            cells: ["Byte mỗi lô", "Chặn lô có message to", "Payload tối đa của sink hoặc của lời gọi"],
            why: "Đếm theo số message thì lô 500 message 1 MB vượt mọi trần. Lambda dừng gom khi chạm 6 MB, kể cả khi chưa đủ batch size (https://docs.aws.amazon.com/lambda/latest/dg/services-sqs-configure.html).",
          },
        ],
      },
    },
    {
      title: "Chia đôi lô để tìm message hỏng",
      intro: "Sink all-or-nothing chỉ báo lô lỗi; chia đôi đệ quy tìm ra message hỏng mà không ghi lẻ từng message.",
      code: {
        lang: "python",
        lines: [
          "calls = []",
          "",
          "def write_bulk(rows):",
          "    calls.append(len(rows))",
          ["    if any(r < 0 for r in rows):", "Sink từ chối cả lô nếu có một dòng hỏng"],
          "        raise ValueError(\"bad row\")",
          "",
          "def flush(batch):",
          "    try:",
          "        write_bulk(batch)",
          "        return []",
          "    except ValueError:",
          "        if len(batch) == 1:",
          ["            return batch", "Còn một message: chính nó hỏng, gửi DLQ"],
          "        mid = len(batch) // 2",
          "        return flush(batch[:mid]) + flush(batch[mid:])",
          "",
          "failed = flush([1, 2, 3, -4, 5, 6, 7, 8])",
          ["print(failed, calls)", "[-4] [8, 4, 2, 2, 1, 1, 4]"],
          "assert failed == [-4]",
          ["assert calls == [8, 4, 2, 2, 1, 1, 4]", "7 lần ghi, phần lành vẫn được ghi"],
        ],
      },
    },
    {
      title: "Bẫy hay gặp",
      points: [
        {
          t: "**Ack trước khi ghi** thì consumer chết giữa chừng làm mất cả lô.",
          why: "Kafka mặc định `enable.auto.commit=true`, commit offset định kỳ ở nền (https://kafka.apache.org/44/configuration/consumer-configs/). Chu kỳ mặc định là `auto.commit.interval.ms` 5000 ms. Auto commit coi bản ghi là đã tiêu thụ ngay khi `poll()` trả về, nên gom lô qua nhiều lần `poll()` thì offset có thể được commit trước khi lô ghi xong (https://kafka.apache.org/44/javadoc/org/apache/kafka/clients/consumer/KafkaConsumer.html).",
        },
        {
          t: "**Ghi lại cả lô sau lỗi** làm trùng phần đã ghi; sink phải idempotent.",
          why: "Lô thành công một phần rồi retry thì message lành bị ghi lần hai. Dùng upsert theo message id hoặc khoá duy nhất; xem Idempotency.",
        },
        {
          t: "**Lô quá lâu so với hạn của broker** làm message bị giao lại khi còn đang ghi.",
          why: "Với Lambda đọc SQS, AWS khuyên visibility timeout bằng 6 lần function timeout cộng `MaximumBatchingWindowInSeconds` (https://docs.aws.amazon.com/lambda/latest/dg/services-sqs-configure.html).",
        },
        {
          t: "**Một message hỏng chặn cả shard** khi consumer có thứ tự retry mãi một lô.",
          why: "Kinesis có `BisectBatchOnFunctionError` chia lô lỗi làm đôi để cô lập bản ghi hỏng, và việc chia không tính vào số lần retry (https://docs.aws.amazon.com/lambda/latest/dg/kinesis-on-failure-destination.html). Với mặc định, bản ghi hỏng có thể chặn shard tới một tuần.",
        },
      ],
    },
  ],
  tips: [
    "Bị hỏi consumer ghi DB chậm: nói gom lô theo số, byte và thời gian, ack sau khi ghi, sink idempotent, tách message hỏng.",
  ],
  cards: [
    [
      "Vì sao batch consumer cần ngưỡng thời gian, không chỉ ngưỡng số message?",
      "Lúc ít traffic lô không bao giờ đầy, message nằm chờ mãi; ngưỡng thời gian chặn độ trễ tối đa.",
    ],
    [
      "Lô 500 message, sink từ chối cả lô vì một dòng hỏng. Làm gì?",
      "Chia đôi lô đệ quy tới khi còn message hỏng, ghi phần lành, gửi message hỏng sang DLQ.",
    ],
    [
      "Kafka consumer gom lô 10 phút rồi mới ghi. Chuyện gì xảy ra?",
      "Vượt `max.poll.interval.ms` mặc định 5 phút; consumer bị coi là chết, partition bị chia lại, lô bị đọc lại.",
    ],
  ],
});
