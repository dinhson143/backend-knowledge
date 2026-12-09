BK.topic({
  id: "kafka-connect-schema-registry",
  track: "sd",
  section: "sd-tech",
  title: "Kafka Connect & Schema Registry",
  goal: "Chép dữ liệu vào ra Kafka bằng connector và chặn schema không tương thích bằng registry",
  needs: ["kafka", "outbox-cdc"],
  tldr: {
    t: "**Kafka Connect** chạy connector chép dữ liệu giữa Kafka và hệ ngoài bằng cấu hình. **Schema Registry** lưu schema theo subject và từ chối bản không tương thích; message chỉ mang **schema ID**.",
    why: "Connect lo phân task, lưu offset và tiếp quản khi worker chết (https://kafka.apache.org/44/kafka-connect/user-guide/). Mỗi message mở đầu bằng một byte 0 và 4 byte schema ID, rồi mới tới dữ liệu (https://docs.confluent.io/platform/current/schema-registry/fundamentals/serdes-develop/index.html).",
  },
  story: {
    problem: "Mỗi team tự viết consumer đổ Kafka sang S3, Elasticsearch; producer đổi một field là consumer vỡ lúc nửa đêm.",
    idea: "Connector cấu hình bằng JSON lo việc chép, registry chặn schema phá tương thích ngay lúc đăng ký.",
    tradeoff: "Thêm một cluster Connect và một registry phải vận hành, và mọi client phụ thuộc registry để đọc schema.",
  },
  diagrams: [
    {
      src: "content/svg/kafka-connect-schema-registry-flow.svg",
      caption: "Debezium task chép thay đổi từ Postgres vào Kafka qua SMT và AvroConverter; converter hai đầu dùng Schema Registry để kiểm tương thích và giải mã theo schema ID, khớp bốn bước của mục Schema Registry.",
      source: "https://kafka.apache.org/44/kafka-connect/user-guide/",
    },
  ],
  sections: [
    {
      title: "Thành phần của Kafka Connect",
      table: {
        head: ["Thành phần", "Là gì"],
        rows: [
          {
            cells: ["Worker", "Process chạy connector; nhiều worker cùng `group.id` thành một cluster."],
            why: "`group.id` không được trùng consumer group nào. Standalone mode chạy một process và không có fault tolerance (https://kafka.apache.org/44/kafka-connect/user-guide/).",
          },
          {
            cells: ["Connector và task", "Connector chia việc thành tối đa `tasks.max` task chạy song song."],
            why: "`tasks.max` mặc định 1; connector có thể tạo ít task hơn nếu không chia được tới mức đó (https://kafka.apache.org/44/configuration/kafka-connect-configs/).",
          },
          {
            cells: ["Converter", "Đổi record của Connect thành byte trong Kafka: JSON, Avro, Protobuf."],
            why: "`key.converter` và `value.converter` độc lập với connector, nên connector nào cũng dùng được định dạng nào; connector được ghi đè cấu hình worker.",
          },
          {
            cells: ["Transform (SMT)", "Sửa từng record khi đi qua, như đổi tên field hay chọn topic."],
            why: "Các transform trong `transforms` chạy theo thứ tự khai báo; `predicates` giới hạn transform cho record khớp điều kiện, `negate` đảo điều kiện (https://kafka.apache.org/44/kafka-connect/user-guide/).",
          },
          {
            cells: ["Ba topic nội bộ", "Lưu config, offset và status để worker khác tiếp quản task."],
            why: "Topic config nên có một partition, topic offset nhiều partition; cả ba replicated và compacted. Tài liệu khuyên tạo tay trước khi chạy cluster.",
          },
        ],
      },
    },
    {
      title: "Lỗi trong connector",
      intro: "Mặc định connector dừng ngay ở lỗi đầu tiên. Bốn tham số đổi hành vi đó.",
      table: {
        head: ["Tham số", "Mặc định", "Đổi thành"],
        rows: [
          {
            cells: ["`errors.tolerance`", "`none`: lỗi đầu tiên làm task dừng.", "`all`: bỏ qua record lỗi và đi tiếp."],
            why: "Ở sink connector, `all` nên đi kèm DLQ để không mất record âm thầm (https://kafka.apache.org/44/configuration/kafka-connect-configs/).",
          },
          {
            cells: ["`errors.retry.timeout`", "`0`: không retry.", "Số ms tối đa để thử lại, `-1` là mãi mãi."],
          },
          {
            cells: ["`errors.deadletterqueue.topic.name`", "Rỗng: không ghi DLQ.", "Tên topic nhận record lỗi, chỉ cho sink connector."],
            why: "DLQ nhận record lỗi ở sink connector, converter hoặc transform. `errors.deadletterqueue.context.headers.enable=true` thêm header bắt đầu bằng `__connect.errors` mô tả lỗi.",
          },
          {
            cells: ["`errors.log.enable`", "`false`: không ghi lỗi.", "`true`: ghi lỗi kèm topic, partition, offset vào log."],
            why: "Bật thêm ghi nội dung message có thể làm lộ dữ liệu nhạy cảm vào log (https://kafka.apache.org/44/kafka-connect/user-guide/).",
          },
        ],
      },
    },
    {
      title: "Một message đi qua Schema Registry",
      intro: "Bốn bước từ producer tới consumer. Registry chặn ở bước hai, trước khi message nào được ghi.",
      flow: true,
      points: [
        {
          t: "**Producer tìm schema** — serializer tra schema của subject, mặc định tự đăng ký nếu chưa có.",
          why: "Subject mặc định theo `TopicNameStrategy` là `<topic>-key` và `<topic>-value`; serializer và converter của Connect tự đăng ký schema theo mặc định (https://docs.confluent.io/platform/current/schema-registry/fundamentals/serdes-develop/index.html).",
        },
        {
          t: "**Registry kiểm tương thích** — so schema mới với bản cũ theo mức của subject; không hợp thì từ chối.",
          why: "Mức mặc định là BACKWARD và chỉ so với bản mới nhất (https://docs.confluent.io/platform/current/schema-registry/fundamentals/schema-evolution.html).",
        },
        {
          t: "**Message mang schema ID** — byte đầu là 0, bốn byte kế là schema ID, sau đó là dữ liệu.",
          why: "Schema ID ghi big-endian; với Protobuf còn một danh sách message index chen giữa ID và dữ liệu. Message không chứa schema nên nhỏ gọn.",
        },
        {
          t: "**Consumer giải mã** — đọc schema ID, lấy schema của writer từ registry rồi deserialize.",
          why: "Avro cần schema của writer để đối chiếu với schema của reader. Xem Tương thích schema & dataflow.",
        },
      ],
    },
    {
      title: "Chọn mức tương thích",
      table: {
        head: ["Mức", "Cho phép", "Nâng cấp bên nào trước"],
        rows: [
          {
            cells: ["BACKWARD (mặc định)", "Xoá field, thêm field tuỳ chọn.", "Consumer trước, rồi producer."],
            why: "Confluent chọn mặc định này để consumer tua lại từ đầu topic vẫn đọc được message cũ (https://docs.confluent.io/platform/current/schema-registry/fundamentals/schema-evolution.html).",
          },
          {
            cells: ["FORWARD", "Thêm field, xoá field tuỳ chọn.", "Producer trước, rồi consumer."],
            why: "FORWARD không đảm bảo consumer mới đọc được message cũ còn trong topic.",
          },
          {
            cells: ["FULL", "Chỉ thêm hoặc xoá field tuỳ chọn.", "Bên nào trước cũng được."],
          },
          {
            cells: ["Bản `_TRANSITIVE`", "Như mức gốc nhưng so với mọi bản cũ.", "Như mức gốc."],
            why: "Mức không transitive chỉ so với bản mới nhất, nên v3 có thể hợp v2 mà không đọc được v1. Topic giữ lâu và hay replay thì cần transitive.",
          },
          {
            cells: ["NONE", "Mọi thay đổi, không kiểm.", "Không đảm bảo gì, nâng cấp thận trọng."],
          },
        ],
      },
    },
  ],
  points: [
    {
      t: "**Debezium là source connector** — CDC chạy trên Kafka Connect, cùng cơ chế task, offset, converter.",
      why: "Debezium đọc log thay đổi của database rồi ghi vào Kafka như mọi source connector khác. Replication slot và Outbox Event Router xem Outbox & CDC.",
    },
    {
      t: "**Exactly-once source** — bật `exactly.once.source.support=enabled`, chỉ có ở distributed mode.",
      why: "Mặc định `disabled`. Worker ghi record và offset nguồn trong một transaction, và chặn task thế hệ cũ trước khi chạy task mới. Cluster đang chạy phải qua `preparing` trước (https://kafka.apache.org/44/configuration/kafka-connect-configs/).",
    },
    {
      t: "**Exactly-once ở sink tuỳ connector** — framework không làm thay được nếu connector không hỗ trợ.",
      why: "Tài liệu nói exactly-once phụ thuộc nhiều vào loại connector; sink hỗ trợ thì consumer phải đọc `read_committed` (https://kafka.apache.org/44/kafka-connect/user-guide/). Không hỗ trợ thì đích nên ghi upsert theo khoá.",
    },
    {
      t: "**Đặt lại offset qua REST** — dừng connector bằng `PUT /connectors/{name}/stop`, rồi sửa offset.",
      why: "`DELETE` hoặc `PATCH /connectors/{name}/offsets` chỉ chạy khi connector tồn tại và đang ở trạng thái stopped (KIP-875, https://kafka.apache.org/44/kafka-connect/user-guide/).",
    },
    {
      t: "**CI giữ quyền đăng ký schema** — tắt `auto.register.schemas`, bật `use.latest.version` ở producer.",
      why: "`use.latest.version` chỉ có hiệu lực khi tắt tự đăng ký: serializer dùng bản mới nhất của subject thay vì suy schema từ object (https://docs.confluent.io/platform/current/schema-registry/fundamentals/serdes-develop/index.html). Nhờ đó deploy producer không lặng lẽ đăng ký schema mới.",
    },
    {
      t: "**Nhiều loại event trong một topic** — dùng `RecordNameStrategy` hoặc `TopicRecordNameStrategy`.",
      why: "`TopicNameStrategy` gom mọi value của topic vào một subject, nên loại event mới bị kiểm như bản kế của loại cũ. Hai strategy kia đặt subject theo tên record.",
    },
  ],
  tips: [
    "Bị hỏi đổ Kafka sang S3 hay search index: nói sink connector, DLQ cho record lỗi, và registry chặn schema phá vỡ.",
  ],
  cards: [
    [
      "Vì sao Schema Registry mặc định BACKWARD?",
      "Để consumer tua lại từ đầu topic vẫn đọc được message cũ. FORWARD không đảm bảo điều đó.",
    ],
    [
      "Vì sao một record hỏng làm sink connector dừng hẳn?",
      "Mặc định `errors.tolerance=none` nên lỗi đầu tiên làm task dừng. Đặt `all` kèm DLQ topic để bỏ qua và giữ lại record lỗi.",
    ],
    [
      "Vì sao message dùng Schema Registry không mang theo schema?",
      "Message chỉ có byte 0 và schema ID 4 byte nên nhỏ; consumer lấy schema từ registry theo ID.",
    ],
  ],
});
