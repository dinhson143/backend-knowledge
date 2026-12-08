BK.topic({
  id: "kafka-streams",
  track: "sd",
  section: "sd-deep",
  title: "Kafka Streams & State Store",
  goal: "Chọn KStream hay KTable, giữ state cục bộ và khôi phục state từ changelog topic",
  needs: ["kafka", "streams"],
  tldr: {
    t: "**Kafka Streams** là client library xử lý stream ngay trong app. KStream coi record là sự kiện mới, KTable coi record là cập nhật theo key; state nằm trong **state store** cục bộ.",
    why: "Mỗi task giữ state store cục bộ, và mỗi store có một changelog topic được replicate để ghi mọi cập nhật (https://kafka.apache.org/42/streams/architecture/). Máy chết thì task chuyển sang instance khác và dựng lại store bằng cách đọc lại changelog.",
  },
  story: {
    problem: "Đếm đơn theo khách bằng consumer thường thì phải tự lưu bộ đếm vào DB và tự lo khôi phục khi crash.",
    idea: "Giữ bộ đếm trong state store cạnh code, mọi thay đổi ghi kèm ra changelog topic để dựng lại khi cần.",
    tradeoff: "Khôi phục store lớn mất thời gian, và số partition input chặn trên độ song song.",
  },
  diagrams: [
    {
      src: "content/svg/kafka-streams-state-restore.svg",
      caption: "Instance A chết: task 0_0 sang instance B đang giữ standby, B replay changelog để dựng lại store rồi đọc tiếp p0 từ offset đã commit; khớp bốn bước khôi phục state.",
      source: "https://kafka.apache.org/42/streams/architecture/",
    },
  ],
  sections: [
    {
      title: "Ba cách nhìn một topic",
      table: {
        head: ["Kiểu", "Một record nghĩa là", "Hợp khi"],
        rows: [
          {
            cells: ["KStream", "Một sự kiện mới, không thay record cũ cùng key.", "Click, đơn hàng, giao dịch: mọi sự kiện đều đếm."],
            why: "Record stream luôn hiểu mỗi record là INSERT (https://kafka.apache.org/42/streams/developer-guide/dsl-api/). Hai record (alice, 1) và (alice, 3) cộng lại ra 4.",
          },
          {
            cells: ["KTable", "Giá trị mới nhất của key, thay giá trị cũ.", "Hồ sơ khách, số dư: chỉ cần trạng thái hiện tại."],
            why: "Changelog stream hiểu record là UPSERT, value null là tombstone xoá key (https://kafka.apache.org/42/streams/developer-guide/dsl-api/). Cùng hai record trên, tổng theo KTable là 3. Mỗi instance chỉ giữ phần partition được gán.",
          },
          {
            cells: ["GlobalKTable", "Như KTable nhưng mỗi instance giữ bản đủ mọi partition.", "Bảng tra nhỏ như danh mục, tỉ giá."],
            why: "GlobalKTable nạp dữ liệu từ mọi partition của topic vào từng instance (https://kafka.apache.org/42/streams/developer-guide/dsl-api/). Nhờ vậy join không cần co-partitioning, đổi lại mỗi instance tốn bộ nhớ và đĩa cho cả bảng.",
          },
        ],
      },
    },
    {
      title: "State store và changelog topic",
      points: [
        {
          t: "**Task là đơn vị song song** — số task cố định theo số partition input; instance thừa ngồi chơi.",
          why: "Kafka Streams tạo số task cố định dựa trên partition của input, mỗi task nhận một danh sách partition (https://kafka.apache.org/42/streams/architecture/). Chạy nhiều instance hơn số partition thì instance dư khởi động nhưng không có việc.",
        },
        {
          t: "**State store nằm cạnh task** — RocksDB trên đĩa cục bộ, hoặc store in-memory.",
          why: "Tài liệu khuyên RocksDB cho đa số trường hợp, dữ liệu nằm trên đĩa cục bộ; store in-memory phải vừa heap của instance (https://kafka.apache.org/42/streams/developer-guide/processor-api/). Đọc state là gọi hàm cục bộ, không qua mạng.",
        },
        {
          t: "**Changelog topic là bản sao lưu** — mọi cập nhật store ghi kèm ra topic compacted, bật mặc định.",
          why: "Store key-value dùng `cleanup.policy=compact`; store theo window dùng `delete,compact` (https://kafka.apache.org/42/streams/developer-guide/manage-topics/). Tắt bằng `withLoggingDisabled()` thì mất khả năng khôi phục.",
        },
        {
          t: "**Repartition topic khi đổi key** — `selectKey` rồi `groupBy` hoặc join làm Kafka Streams ghi qua topic trung gian.",
          why: "Aggregation và join cần record cùng key ở cùng task, nên đổi key thì phải chia lại partition (https://kafka.apache.org/42/streams/developer-guide/dsl-api/). Repartition topic dùng `cleanup.policy=delete` với retention `-1` (vô hạn) (https://kafka.apache.org/42/streams/developer-guide/manage-topics/).",
        },
        {
          t: "**Co-partitioning cho join** — hai topic join phải cùng số partition và cùng cách chia key.",
          why: "Hai topic phải cùng số partition, và mọi producer phải dùng cùng partitioning strategy (https://kafka.apache.org/42/streams/developer-guide/dsl-api/). Kafka Streams chỉ kiểm được số partition lúc chạy, còn strategy thì bạn tự đảm bảo; GlobalKTable không cần điều kiện này.",
        },
      ],
    },
    {
      title: "Khôi phục state khi instance chết",
      intro: "Bốn bước từ lúc mất instance tới lúc task chạy lại với state đầy đủ.",
      flow: true,
      points: [
        {
          t: "**Group rebalance** — task của instance chết được gán sang instance còn sống.",
          why: "Kafka Streams tự khởi động lại task trên một instance còn chạy (https://kafka.apache.org/42/streams/architecture/).",
        },
        {
          t: "**Ưu tiên nơi có standby** — instance đang giữ standby replica của task được nhận task trước.",
          why: "`num.standby.replicas` mặc định 0; đặt 1 thì cần ít nhất 2 instance (https://kafka.apache.org/42/streams/developer-guide/config-streams/). Standby đọc changelog liên tục nên gần như không phải đọc lại gì.",
        },
        {
          t: "**Replay changelog** — task đọc changelog topic để dựng lại store trước khi xử lý tiếp.",
          why: "Store được khôi phục bằng cách replay changelog rồi mới tiếp tục xử lý (https://kafka.apache.org/42/streams/architecture/). Store lớn mà không có standby thì bước này kéo dài, lag input tăng suốt thời gian đó.",
        },
        {
          t: "**Đọc tiếp từ offset đã commit** — task xử lý tiếp phần input chưa commit.",
          why: "`commit.interval.ms` mặc định 30000 với at-least-once, 100 với exactly-once (https://kafka.apache.org/42/streams/developer-guide/config-streams/). Với at-least-once, record sau commit cuối được xử lý lại.",
        },
      ],
    },
    {
      title: "Cấu hình cần biết",
      table: {
        head: ["Tham số", "Mặc định", "Ý nghĩa"],
        rows: [
          {
            cells: ["`application.id`", "Không có, bắt buộc", "Tên app, cũng là consumer group và tiền tố topic nội bộ."],
            why: "Phải duy nhất trong cluster và giống nhau ở mọi instance (https://kafka.apache.org/42/streams/developer-guide/config-streams/). Topic nội bộ đặt tên `<application.id>-<operatorName>-<suffix>`, quy ước này không đảm bảo giữ ở bản sau (https://kafka.apache.org/42/streams/developer-guide/manage-topics/).",
          },
          {
            cells: ["`processing.guarantee`", "`at_least_once`", "Đặt `exactly_once_v2` để output và offset commit cùng một transaction."],
            why: "`exactly_once_v2` cần broker từ 2.5; bản exactly-once đầu tiên bị deprecate từ 3.0 (https://kafka.apache.org/42/streams/core-concepts/). Cơ chế transaction xem Kafka Transactions.",
          },
          {
            cells: ["`num.standby.replicas`", "0", "Số bản sao nóng của state cho mỗi task."],
            why: "Tài liệu khuyên đặt 1 để failover gần như tức thì (https://kafka.apache.org/42/streams/developer-guide/config-streams/).",
          },
          {
            cells: ["`num.stream.threads`", "1", "Số thread xử lý trong một instance."],
            why: "Mỗi thread chạy task của mình độc lập, không chia sẻ state giữa thread (https://kafka.apache.org/42/streams/architecture/).",
          },
          {
            cells: ["`state.dir`", "Thư mục tmp của JVM", "Nơi RocksDB lưu store trên đĩa."],
            why: "Mặc định nằm dưới `java.io.tmpdir` (https://kafka.apache.org/42/streams/developer-guide/config-streams/). Container mất đĩa khi restart thì mỗi lần khởi động phải replay changelog từ đầu.",
          },
        ],
      },
    },
  ],
  points: [
    {
      t: "**Interactive Queries** — đọc state store từ ngoài app, nhưng mỗi instance chỉ có một phần state.",
      why: "State cục bộ chỉ là tập con của toàn bộ state, và bạn phải tự thêm lớp RPC để hỏi instance đang giữ key (https://kafka.apache.org/42/streams/developer-guide/interactive-queries/).",
    },
    {
      t: "**Kafka Streams hay Flink** — Kafka Streams khi cả input và output là Kafka; Flink khi cần nhiều nguồn hoặc cluster riêng.",
      why: "Kafka Streams là client library cho app có input và output nằm trong Kafka, không cần processing cluster riêng (https://kafka.apache.org/42/streams/introduction/). App deploy như service thường trên container hay VM. Flink xem Apache Flink Deep Dive.",
    },
  ],
  tips: [
    "Bị hỏi khôi phục state: nói changelog compacted, standby replica và `state.dir` trên volume bền.",
  ],
  cards: [
    [
      "Vì sao sum theo KStream và KTable ra số khác nhau?",
      "KStream cộng mọi record; KTable chỉ giữ giá trị mới nhất mỗi key nên record sau thay record trước.",
    ],
    [
      "Vì sao thêm instance quá số partition không nhanh hơn?",
      "Số task cố định theo partition input; instance dư không nhận task nào.",
    ],
    [
      "Vì sao `groupBy` sau `selectKey` sinh thêm topic?",
      "Đổi key thì record cùng key mới có thể nằm ở partition khác, nên phải ghi qua repartition topic.",
    ],
  ],
});
