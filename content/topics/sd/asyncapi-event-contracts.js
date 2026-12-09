BK.topic({
  id: "asyncapi-event-contracts",
  track: "sd",
  section: "sd-core",
  title: "AsyncAPI & Event Contract",
  goal: "Mô tả channel, message, operation của event bằng AsyncAPI và chặn breaking change trong CI",
  needs: ["api-schema-governance", "event-driven-architecture"],
  tldr: {
    t: "**AsyncAPI** là đặc tả mô tả API bất đồng bộ: channel nào, **message** hình dạng gì, ứng dụng `send` hay `receive`. Nó là bản OpenAPI cho event, độc lập giao thức.",
    why: "Tài liệu AsyncAPI là hợp đồng giao tiếp giữa sender và receiver trong hệ event-driven (https://www.asyncapi.com/docs/concepts/asyncapi-document). Đặc tả protocol-agnostic nên dùng được cho Kafka, AMQP, MQTT, WebSocket (https://www.asyncapi.com/docs/reference/specification/v3.0.0). Ví von với OpenAPI là suy luận, không phải câu trích đặc tả.",
  },
  story: {
    problem: "Team mới muốn nghe event đơn hàng nhưng không biết topic nào, payload có field gì, phải đọc code producer.",
    idea: "Producer giữ một file AsyncAPI trong repo; CI kiểm nó, so với bản cũ và sinh tài liệu từ nó.",
    tradeoff: "File phải sửa cùng code, không thì tài liệu nói một đằng, event thật gửi một nẻo.",
  },
  diagrams: [
    {
      src: "content/svg/asyncapi-event-contracts-pipeline.svg",
      caption: "File AsyncAPI nằm cạnh code producer; CI validate, diff với main rồi sinh tài liệu, để consumer biết channel và message mà không cần đọc code.",
      source: "https://www.asyncapi.com/docs/tools/cli/usage",
    },
  ],
  table: {
    head: ["Phần", "Mô tả gì", "Ghi chú"],
    rows: [
      {
        cells: ["`info`", "Tên, phiên bản của API", "Bắt buộc, cùng trường `asyncapi` ghi phiên bản đặc tả"],
        why: "Hai trường bắt buộc ở gốc tài liệu là `asyncapi` và `info` (https://www.asyncapi.com/docs/reference/specification/v3.0.0).",
      },
      ["`servers`", "Broker nào, giao thức gì", "Ví dụ host Kafka với `protocol: kafka`"],
      {
        cells: ["`channels`", "Nơi message đi qua và message được phép", "`address` là tên topic, routing key hoặc path"],
        why: "Mỗi message gửi vào channel phải hợp lệ với đúng một message object trong map `messages` của channel. `address` vắng hoặc `null` nghĩa là chưa biết.",
      },
      {
        cells: ["`operations`", "Ứng dụng gửi hay nhận trên channel nào", "`action` là `send` hoặc `receive`"],
        why: "Đây là các operation ứng dụng phải hiện thực. Operation có thể có `reply` để mô tả request/reply, kèm địa chỉ trả lời lấy từ header như `$message.header#/replyTo`.",
      },
      {
        cells: ["`components`", "Message, schema dùng lại", "Không có tác dụng nếu không được `$ref` tới"],
        why: "Message có `headers`, `payload`, `contentType`, `correlationId`; ví dụ trong đặc tả đặt correlation id ở `$message.header#/correlationId`.",
      },
      {
        cells: ["Bindings", "Chi tiết riêng của từng giao thức", "Chỉ chứa thông tin giao thức"],
        why: "Binding Kafka có `partitions`, `replicas` cho channel, `groupId` cho operation, `key` cho message (https://github.com/asyncapi/bindings/blob/master/kafka/README.md).",
      },
    ],
  },
  sections: [
    {
      title: "Đưa AsyncAPI vào pipeline",
      intro: "Bốn bước nối tiếp từ lúc sửa file tới lúc consumer đọc được tài liệu mới.",
      flow: true,
      points: [
        {
          t: "**Sửa file cùng code** — team producer đổi AsyncAPI trong cùng pull request đổi event.",
          why: "Để file trong repo làm nguồn sự thật thì mọi thay đổi event hiện thành diff, giống cách giữ OpenAPI ở API Schema Governance.",
        },
        {
          t: "**Validate** — `asyncapi validate` chặn tài liệu sai đặc tả.",
          why: "Cờ `--fail-severity` nhận `error`, `warn`, `info`, `hint`, mặc định `error`; chẩn đoán từ mức đó trở lên làm lệnh thoát lỗi (https://www.asyncapi.com/docs/tools/cli/usage).",
        },
        {
          t: "**Diff với bản trên main** — `asyncapi diff OLD NEW` phân loại breaking, non-breaking, unclassified.",
          why: "Cờ `--no-error` tắt báo lỗi khi có breaking change; `--type breaking` chỉ in phần phá vỡ (https://www.asyncapi.com/docs/tools/cli/usage). Đổi event có breaking change thì phải theo cách ở Tương thích schema & dataflow.",
        },
        {
          t: "**Sinh tài liệu, code** — `asyncapi generate fromTemplate` tạo trang HTML hoặc SDK.",
          why: "Generator dùng template để sinh trang tài liệu, Markdown, SDK cho consumer hoặc khung code cho provider (https://www.asyncapi.com/docs/tools/generator). Lệnh CLI nhận tên template như `@asyncapi/html-template` (https://www.asyncapi.com/docs/tools/cli/usage).",
        },
      ],
    },
    {
      title: "AsyncAPI, Schema Registry hay message pact?",
      intro: "Ba công cụ kiểm ba thứ khác nhau; hệ lớn thường dùng cả ba.",
      table: {
        head: ["Công cụ", "Kiểm gì", "Lúc nào"],
        rows: [
          {
            cells: ["AsyncAPI", "Toàn bộ API event: channel, operation, message, server", "Lúc review và trong CI"],
            why: "Nó mô tả cả topic, ai gửi, ai nhận, binding giao thức, không chỉ schema payload.",
          },
          {
            cells: ["Schema Registry", "Schema payload và mức tương thích khi đăng ký", "Lúc producer serialize"],
            why: "Binding Kafka có `schemaIdLocation` để chỉ nơi lưu schema id khi dùng registry, nên hai thứ bổ sung cho nhau. Xem Kafka Connect & Schema Registry.",
          },
          {
            cells: ["Message pact", "Phần event mà từng consumer thật sự dùng", "CI của provider trước deploy"],
            why: "AsyncAPI nói producer hứa gì; pact nói consumer cần gì. Xem Contract Testing.",
          },
        ],
      },
    },
    {
      title: "Điểm cần nhớ",
      points: [
        {
          t: "**Operation theo góc nhìn ứng dụng** — producer ghi `send`, consumer ghi `receive`.",
          why: "Đặc tả dùng `send` khi ứng dụng sẽ gửi message vào channel. Đặc tả không khuyến nghị suy máy móc tài liệu của receiver từ tài liệu của sender hay ngược lại.",
        },
        {
          t: "**Bản 3.0 bỏ `publish`, `subscribe`** của bản 2 và tách operation khỏi channel.",
          why: "Trang migration ghi hai từ đó luôn gây nhầm lẫn, nên thay bằng trường `action`. Key của channel cũng không còn là path; path chuyển sang `address` (https://www.asyncapi.com/docs/migration/migrating-to-v3).",
        },
        {
          t: "**Schema không dựa trên JSON** như Protobuf, XSD phải nhúng inline dạng chuỗi.",
          why: "Multi Format Schema Object của bản 3.0 bắt buộc vậy. Mọi bản hiện thực phải hỗ trợ Schema Object của AsyncAPI và JSON Schema Draft 07; Avro, OpenAPI Schema, RAML, Protobuf chỉ được khuyến nghị (https://www.asyncapi.com/docs/reference/specification/v3.0.0).",
        },
        {
          t: "**`headers` của message chỉ chứa header ứng dụng**, không mô tả header của giao thức.",
          why: "Header giao thức thuộc về bindings. Tách vậy để cùng một message dùng được trên nhiều giao thức.",
        },
        {
          t: "**Ghi `correlationId`** để consumer và tracing nối message với request gốc.",
          why: "Correlation id dùng để truy vết và ghép message. Ghép nhiều service bằng trace: xem Context Propagation.",
        },
      ],
    },
  ],
  tips: [
    "Thiết kế event-driven trong phỏng vấn: nói event có hợp đồng ở đâu, ai sở hữu, CI chặn breaking change ra sao.",
  ],
  cards: [
    [
      "AsyncAPI khác OpenAPI ở đâu?",
      "OpenAPI mô tả request/response HTTP. AsyncAPI mô tả channel, message và việc ứng dụng gửi hay nhận, trên giao thức bất kỳ.",
    ],
    [
      "Producer và consumer cùng một topic ghi `action` thế nào?",
      "Tài liệu của producer ghi `send`, của consumer ghi `receive`; mỗi tài liệu viết theo góc nhìn ứng dụng của nó.",
    ],
    [
      "Có Schema Registry rồi, cần AsyncAPI làm gì?",
      "Registry chỉ giữ schema payload. AsyncAPI còn ghi topic, ai gửi, ai nhận, header, binding và sinh tài liệu.",
    ],
  ],
});
