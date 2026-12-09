BK.topic({
  id: "stream-reprocessing",
  track: "sd",
  section: "sd-deep",
  title: "Replay & Backfill Stream Pipeline",
  goal: "Chạy lại pipeline stream sau bug hoặc đổi logic mà không trùng output, không mất state",
  needs: ["kafka", "apache-flink"],
  tldr: {
    t: "**Reprocessing** (chạy lại) là đọc lại log từ vị trí cũ bằng logic mới. Hoặc tua lại tại chỗ, hoặc chạy **bản mới song song** ra output mới rồi đổi reader.",
    why: "Log còn giữ event sau khi đọc nên tính lại được output từ input gốc (https://learn.microsoft.com/en-us/azure/architecture/databases/guide/big-data-architectures). Điều kiện là event còn trong retention, sink chịu được ghi lặp và side effect không chạy lần hai.",
  },
  story: {
    problem: "Job đếm doanh thu có bug ba ngày; sửa code xong thì số ba ngày đó vẫn sai trong bảng báo cáo.",
    idea: "Tua input về trước lúc lỗi và tính lại, tốt nhất bằng một bản job mới ghi ra bảng riêng.",
    tradeoff: "Tốn gấp đôi tài nguyên lúc chạy song song, cần retention dài và sink idempotent.",
  },
  diagrams: [
    {
      src: "content/svg/stream-reprocessing-parallel-v2.svg",
      caption: "Job v2 với group id mới đọc lại topic từ đầu, tắt side effect, ghi ra `revenue_v2`; so với `revenue_v1` khi bắt kịp rồi mới trỏ view sang.",
      source: "https://www.linkedin.com/blog/engineering/data-streaming-processing/stream-processing-hard-problems-part-1-killing-lambda",
    },
  ],
  sections: [
    {
      title: "Chọn cách chạy lại",
      table: {
        head: ["Cách", "Hợp khi", "Rủi ro chính"],
        rows: [
          {
            cells: ["Tua offset tại chỗ", "Consumer stateless, output upsert theo key", "Output cũ bị ghi đè dần, đang chạy lại thì reader thấy số lẫn"],
            why: "`kafka-consumer-groups.sh --reset-offsets` đặt lại offset của group, ví dụ `--to-datetime` hoặc `--shift-by` (https://kafka.apache.org/44/operations/basic-kafka-operations/). Không có bản output cũ để so hay quay lại.",
          },
          {
            cells: ["Khôi phục savepoint", "Job Flink có state, chỉ sửa logic sau điểm chụp", "Không sửa được kết quả đã ghi trước savepoint"],
            why: "Savepoint là checkpoint kích hoạt tay, giữ state cùng offset của từng source, nên job mới đi tiếp từ đó (https://nightlies.apache.org/flink/flink-docs-stable/docs/concepts/stateful-stream-processing/). Bug đã làm hỏng state thì phải sửa state hoặc tính lại từ đầu.",
          },
          {
            cells: ["Chạy song song rồi đổi", "Đổi logic lớn, cần so kết quả, cần rollback", "Gấp đôi tài nguyên và tải lên sink trong lúc chạy"],
            why: "Kappa architecture tính lại toàn bộ bằng cách replay stream qua cùng một đường xử lý (https://learn.microsoft.com/en-us/azure/architecture/databases/guide/big-data-architectures). Chạy bản mới với group id và bảng output riêng giữ bản cũ phục vụ tới lúc đổi.",
          },
          {
            cells: ["Backfill từ kho lưu trữ", "Event cần đã quá retention của Kafka", "Hai đường code (batch và stream) dễ lệch nhau"],
            why: "Azure mô tả Kappa có bước mirror event sang long-term storage để tính lại khi cần (https://learn.microsoft.com/en-us/azure/architecture/databases/guide/big-data-architectures). `retention.ms` mặc định của topic là 7 ngày (https://kafka.apache.org/44/configuration/topic-configs/).",
          },
        ],
      },
    },
    {
      title: "Chạy bản mới song song rồi đổi",
      intro: "Sáu bước đưa job v2 lên cạnh v1, tính lại từ đầu, rồi chuyển reader sang output mới.",
      flow: true,
      points: [
        {
          t: "**Kiểm input còn đủ** — event cũ nhất cần tính lại phải còn trong retention hoặc kho lưu trữ.",
          why: "Retention xoá theo segment, không theo việc ai đã đọc (https://kafka.apache.org/44/configuration/topic-configs/). Thiếu một đoạn đầu thì v2 ra số khác v1 vì thiếu input, không phải vì logic.",
        },
        {
          t: "**Deploy v2 tách biệt** — group id mới đọc từ đầu, bảng output mới như `revenue_v2`.",
          why: "Group mới chưa có offset nên bắt đầu theo `auto.offset.reset`, mặc định `latest`: quên đặt `earliest` hoặc reset offset thì v2 không tính lại gì (https://kafka.apache.org/44/configuration/consumer-configs/). Output riêng giữ bảng v1 để so và rollback.",
        },
        {
          t: "**Tắt side effect của v2** — không gửi email, webhook, lệnh thanh toán khi đang tính lại.",
          why: "Replay chạy lại mọi event, nên side effect nằm trong job sẽ bắn lần hai cho khách. Tách side effect ra consumer riêng chỉ nghe output đã chốt, hoặc gắn cờ tắt khi replay.",
        },
        {
          t: "**Giới hạn tốc độ v2** — chặn throughput để không đè DB và service đang phục vụ user.",
          why: "LinkedIn cảnh báo reprocessing ghi vào DB đang phục vụ có thể làm tăng latency của site, còn gọi service sống dễ cạn quota. Họ cố ý giới hạn throughput nên bootstrap mất vài giờ (https://www.linkedin.com/blog/engineering/data-streaming-processing/stream-processing-hard-problems-part-1-killing-lambda).",
        },
        {
          t: "**So output khi bắt kịp** — chờ lag của v2 về gần 0, rồi so tổng và mẫu với v1.",
          why: "Khác biệt phải giải thích được bằng bug đã sửa. Khác ở chỗ không liên quan thường do thiếu input hoặc logic theo processing time.",
        },
        {
          t: "**Đổi reader, giữ v1** — trỏ view hoặc alias sang bảng v2, rồi mới tắt v1 và xoá bảng cũ.",
          why: "Đổi bằng alias là một thao tác, quay lại cũng là một thao tác. Xoá v1 ngay thì phát hiện lỗi ở v2 sau đó không còn đường lui.",
        },
      ],
    },
    {
      title: "Tua offset và reset ứng dụng",
      table: {
        head: ["Việc", "Điều phải nhớ"],
        rows: [
          {
            cells: ["`--reset-offsets` của Kafka", "Mọi consumer trong group phải dừng trước khi reset."],
            why: "Tài liệu Kafka yêu cầu consumer instance inactive; lệnh xử lý một group mỗi lần và cần `--all-topics` hoặc `--topic` (https://kafka.apache.org/44/operations/basic-kafka-operations/).",
          },
          {
            cells: ["Chạy thử trước", "Không có `--execute` thì lệnh chỉ in offset mới, không đổi gì."],
            why: "`--dry-run` là mặc định; `--execute` mới áp dụng. `--export` in offset đích của kịch bản reset dưới dạng CSV, không phải offset cũ (https://kafka.apache.org/44/operations/basic-kafka-operations/).",
          },
          {
            cells: ["Kafka Streams reset tool", "Reset offset input và xoá internal topic, nhưng không đụng output topic."],
            why: "Local state phải xoá riêng bằng `KafkaStreams#cleanUp()`, và mọi instance phải dừng trước; consumer phía sau output topic sẽ thấy bản ghi lặp (https://kafka.apache.org/44/streams/developer-guide/app-reset-tool/).",
          },
          {
            cells: ["Job Flink", "Reset offset của group không đổi chỗ job Flink đọc khi khôi phục."],
            why: "Kafka source của Flink không dựa vào offset đã commit để chịu lỗi; offset commit chỉ để theo dõi tiến độ (https://nightlies.apache.org/flink/flink-docs-stable/docs/connectors/datastream/kafka/). Khi khôi phục, source đọc từ offset lưu trong checkpoint hoặc savepoint (https://nightlies.apache.org/flink/flink-docs-stable/docs/concepts/stateful-stream-processing/).",
          },
        ],
      },
    },
    {
      title: "Nâng cấp job Flink có state",
      intro: "Bốn bước đổi code mà giữ state. Chi tiết savepoint và `uid` xem Apache Flink Deep Dive.",
      flow: true,
      points: [
        {
          t: "**Dừng kèm savepoint** — `bin/flink stop --savepointPath <dir> <jobId>` chụp rồi dừng trong một lệnh.",
          why: "Khôi phục từ savepoint chụp khi job vẫn chạy thì phần đã ghi ra hệ ngoài sau điểm chụp sẽ ghi lại lần hai, vì Flink không rollback được hệ ngoài (https://nightlies.apache.org/flink/flink-docs-stable/docs/ops/upgrading/).",
        },
        {
          t: "**Sửa code, giữ `uid`** — kiểu state chỉ đổi theo luật schema evolution của Flink.",
          why: "Flink chỉ hỗ trợ schema evolution cho POJO và Avro: POJO được thêm hoặc xoá field, không đổi kiểu field hay tên class. Kiểu qua Kryo và cấu trúc key thì không đổi được (https://nightlies.apache.org/flink/flink-docs-stable/docs/dev/datastream/fault-tolerance/serialization/schema_evolution/).",
        },
        {
          t: "**Khôi phục từ savepoint** — `bin/flink run -s <savepointPath>`; bỏ operator có state thì thêm `--allowNonRestoredState`.",
          why: "Mặc định restore thất bại nếu state trong savepoint không khớp operator nào. Cờ này bỏ qua state đó; dùng sai khi `uid` tự sinh có thể gắn state vào nhầm operator (https://nightlies.apache.org/flink/flink-docs-stable/docs/ops/state/savepoints/).",
        },
        {
          t: "**Đổi lớn thì viết lại savepoint** — State Processor API đọc, sửa, ghi savepoint như dữ liệu batch.",
          why: "Dùng khi phải đổi kiểu state, max parallelism, `uid`, sửa entry hỏng hoặc khởi tạo state từ dữ liệu lịch sử (https://nightlies.apache.org/flink/flink-docs-stable/docs/libs/state_processor_api/).",
        },
      ],
    },
  ],
  points: [
    {
      t: "**Sink phải idempotent** — upsert theo key hoặc ghi đè theo window; insert thêm dòng thì replay nhân đôi số.",
      why: "Tua offset và khôi phục savepoint đều đọc lại event đã xử lý. LinkedIn coi idempotent là điều kiện để rewind sửa lỗi (https://www.linkedin.com/blog/engineering/data-streaming-processing/stream-processing-hard-problems-part-1-killing-lambda).",
    },
    {
      t: "**Replay cần event time** — window theo processing time cho số khác mỗi lần chạy lại.",
      why: "Replay dồn ba ngày event vào vài giờ, nên window theo đồng hồ máy gom chúng sai chỗ. Window theo timestamp ghi trong event thì gom đúng như lần chạy đầu. Event time, watermark và lateness có ở bài Windowing & Stream Join.",
    },
    {
      t: "**Lookup bảng đang sống** — replay join với giá trị hiện tại nên không lặp lại được kết quả cũ.",
      why: "Event tháng trước join với giá hiện tại thay vì giá tháng trước. Cần đưa thay đổi của bảng đó vào stream (CDC) và join theo thời điểm.",
    },
    {
      t: "**Ghi lại offset trước khi tua** — lưu vị trí hiện tại để quay lại nếu chọn sai mốc.",
      why: "Chạy `--reset-offsets --to-current --dry-run --export` để lưu offset hiện tại ra CSV; muốn quay lại thì reset `--from-file` với file đó (https://kafka.apache.org/44/operations/basic-kafka-operations/).",
    },
    {
      t: "**Một code cho batch và stream** — backfill từ kho lưu trữ nên chạy đúng logic của job stream, không viết lại thành job batch.",
      why: "Dataflow model của Google, hiện thực bởi Apache Beam, coi một lô dữ liệu là stream có điểm kết thúc (bounded) và stream thật là stream không kết thúc (unbounded). Cả hai đi qua cùng transform và cùng window theo timestamp của event; runner dịch pipeline sang Flink, Spark hoặc Dataflow (https://beam.apache.org/documentation/basics/). Flink cũng chạy cùng chương trình DataStream ở chế độ `BATCH` trên input có giới hạn và cho cùng kết quả cuối như chế độ `STREAMING` (https://nightlies.apache.org/flink/flink-docs-stable/docs/dev/datastream/execution_mode/). Nhờ vậy số backfill không lệch số stream vì hai bản code khác nhau.",
    },
  ],
  tips: [
    "Bị hỏi sửa dữ liệu sau bug: nêu chạy v2 song song ra bảng mới, tắt side effect, so rồi đổi alias.",
  ],
  cards: [
    [
      "Reset offset group xong mà job Flink vẫn đọc từ chỗ cũ, vì sao?",
      "Flink khôi phục vị trí đọc từ checkpoint hoặc savepoint; offset commit lên Kafka chỉ để theo dõi.",
    ],
    [
      "Vì sao chạy bản mới song song an toàn hơn tua offset tại chỗ?",
      "Output cũ còn nguyên để so và quay lại; reader chỉ đổi sang bảng mới khi đã kiểm xong.",
    ],
    [
      "Replay làm khách nhận email lần hai. Sửa thế nào?",
      "Tách side effect khỏi job tính toán, hoặc tắt nó khi replay; chỉ gửi từ output đã chốt.",
    ],
  ],
  related: ["kafka-group", "kafka-delivery"],
});
