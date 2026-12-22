BK.topic({
  id: "dynamodb",
  track: "sd",
  section: "sd-deep",
  title: "DynamoDB Deep Dive",
  goal: "Thiết kế bảng DynamoDB: partition key, GSI/LSI, capacity mode, transaction và stream",
  needs: ["nosql-data-modeling", "sharding"],
  tldr: {
    t: "DynamoDB là key-value/document store managed: hash **partition key** để chia dữ liệu, sort key để sắp trong partition. Query ngoài key cần **GSI**. Mỗi partition có trần throughput riêng.",
    why: "Không có query planner hay join; mỗi request chỉ đi tới đúng partition qua key. Đổi lại latency ổn định ở mọi kích thước bảng.",
  },
  diagrams: [
    {
      src: "content/svg/dynamodb-gsi-streams.svg",
      caption: "Ghi vào bảng gốc cập nhật GSI bất đồng bộ và sinh stream record cho consumer.",
      source: "https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/GSI.html",
    },
  ],
  story: {
    problem: "Bảng chạy tốt lúc thử, lên production thì một hot key bị throttle dù tổng capacity còn thừa.",
    idea: "Hiểu partition, index và capacity để chọn key chia tải đều ngay từ đầu.",
    tradeoff: "Query phải biết trước; thêm kiểu query mới thường là thêm GSI hoặc ghi lại dữ liệu.",
  },
  sections: [
    {
      title: "Mô hình dữ liệu và giới hạn",
      table: {
        head: ["Khái niệm", "Là gì", "Giới hạn"],
        rows: [
          {
            cells: ["Item", "Một bản ghi, tập attribute", "Tối đa 400 KB"],
            why: "400 KB tính cả tên attribute, nên tên dài cũng tốn chỗ (https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/Constraints.html).",
          },
          ["Partition key", "Hash ra partition chứa item", "1 đến 2048 byte"],
          ["Sort key", "Sắp item trong cùng partition key", "1 đến 1024 byte"],
          {
            cells: ["Partition", "Đơn vị lưu và throughput", "3.000 RCU, 1.000 WCU mỗi giây"],
            why: "Tổng capacity bảng lớn cũng không cứu được một hot key, vì key đó chỉ nằm trên một partition (https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/bp-partition-key-design.html).",
          },
          {
            cells: ["Query / Scan", "Đọc theo key / đọc cả bảng", "1 MB mỗi lần gọi"],
            why: "Kết quả lớn hơn phải đọc tiếp (pagination) bằng `LastEvaluatedKey`.",
          },
        ],
      },
      points: [
        {
          t: "**RCU**: mỗi giây 1 lần đọc strongly consistent (hoặc 2 eventually consistent) item ≤ 4 KB. **WCU**: 1 lần ghi item ≤ 1 KB.",
          why: "Item 20 KB thì một lần đọc strongly consistent tốn 5 RCU, nên item to ăn capacity nhanh.",
        },
        {
          t: "Đọc mặc định là **eventually consistent**; đặt `ConsistentRead=true` để đọc strongly consistent trên bảng và LSI.",
          why: "Strongly consistent tốn gấp đôi RCU và GSI không hỗ trợ.",
        },
      ],
    },
    {
      title: "GSI hay LSI",
      table: {
        head: ["", "GSI", "LSI"],
        rows: [
          ["Partition key", "Tuỳ chọn, khác bảng gốc", "Giống bảng gốc"],
          ["Tạo lúc nào", "Bất cứ lúc nào", "Chỉ lúc tạo bảng"],
          {
            cells: ["Consistency", "Chỉ eventually consistent", "Chọn được strongly consistent"],
            why: "GSI cập nhật bất đồng bộ, thường dưới một giây nhưng có thể lâu hơn khi có sự cố (https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/GSI.html).",
          },
          {
            cells: ["Capacity", "Riêng của index", "Dùng chung với bảng"],
            why: "GSI thiếu write capacity thì ghi vào bảng gốc cũng bị throttle, nên WCU của GSI nên ≥ của bảng.",
          },
          {
            cells: ["Số lượng mặc định", "20 mỗi bảng", "5 mỗi bảng"],
            why: "Bảng có LSI bị giới hạn 10 GB cho mỗi giá trị partition key, tính cả item trong LSI (https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/LSI.html).",
          },
        ],
      },
      points: [
        {
          t: "**Sparse index** — item không có attribute key của GSI thì không vào GSI. Dùng để index riêng các item “đang chờ”.",
          why: "Chỉ item có attribute đó mới tốn chỗ và WCU của index.",
        },
        {
          t: "**Projection** `KEYS_ONLY`, `INCLUDE`, `ALL`: chiếu càng ít, index càng nhỏ và ghi càng rẻ.",
          why: "Query GSI không đọc được attribute ngoài projection; thiếu thì phải đọc lại bảng gốc.",
        },
      ],
    },
    {
      title: "Query một GSI, điểm cao nhất trước",
      code: {
        lang: "json",
        lines: [
          "{",
          "  \"TableName\": \"GameScores\",",
          ["  \"IndexName\": \"GameTitleIndex\",", "GSI: partition key GameTitle, sort key TopScore."],
          "  \"KeyConditionExpression\": \"GameTitle = :v_title\",",
          "  \"ExpressionAttributeValues\": {",
          "    \":v_title\": {\"S\": \"Meteor Blasters\"}",
          "  },",
          ["  \"ProjectionExpression\": \"UserId, TopScore\",", "Chỉ lấy được attribute có trong projection của GSI."],
          ["  \"ScanIndexForward\": false", "Đọc ngược sort key: điểm cao nhất trước."],
          "}",
        ],
      },
    },
    {
      title: "Hot partition và write sharding",
      points: [
        {
          t: "**Hot partition** — một key vượt trần partition thì bị throttle. Sửa bằng write sharding: thêm suffix `key#0..9`, đọc gom 10 key.",
          why: "Suffix rải hot key ra nhiều partition, đổi lại mỗi lần đọc phải query đủ các suffix rồi gộp.",
        },
      ],
      table: {
        head: ["Partition key", "Vấn đề", "Sửa"],
        rows: [
          ["`date`", "Mọi lần ghi hôm nay vào một partition", "Thêm suffix ngẫu nhiên `date#0..9`"],
          ["`status`", "Vài giá trị, lệch nặng", "Không dùng làm key chính"],
          ["`tenantId` (khách lớn)", "Một tenant chiếm phần lớn tải", "Ghép thêm `userId` hoặc bucket"],
          {
            cells: ["`userId`", "Thường ổn", "Theo dõi user cực nóng"],
            why: "Một item 20 KB thì một partition chỉ chịu khoảng 600 lần đọc strongly consistent mỗi giây trên item đó (https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/bp-partition-key-design.html).",
          },
        ],
      },
    },
    {
      title: "Capacity, transaction, stream",
      points: [
        {
          t: "**On-demand** tính theo request, không cần đoán tải. **Provisioned** đặt RCU/WCU trước, có auto scaling; đổi sang on-demand tối đa 4 lần/24 giờ.",
          why: "Chiều ngược lại, on-demand về provisioned, đổi lúc nào cũng được (https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/switching.capacitymode.html). Cả hai mode vẫn chịu trần mỗi partition, nên chọn mode không thay được chọn key đúng.",
        },
        {
          t: "**Transaction** (`TransactWriteItems`) gom tối đa 100 item khác nhau, tổng 4 MB, trong một region, all-or-nothing.",
          why: "Mỗi item tốn hai lần ghi bên dưới: prepare và commit, kể cả khi bị huỷ (https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/transaction-apis.html).",
        },
        {
          t: "Transaction **idempotent** với `ClientRequestToken`, hiệu lực 10 phút sau khi request xong.",
          why: "Retry vì timeout mà cùng token thì không ghi lần hai; đổi tham số mà giữ token thì bị `IdempotentParameterMismatch`.",
        },
        {
          t: "**DynamoDB Streams** ghi mỗi thay đổi item, giữ 24 giờ, đúng thứ tự trong từng item.",
          why: "Dùng làm CDC cho search index, cache, analytics (https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/Streams.html). Thứ tự chỉ giữ theo item; record của một transaction có thể xen với transaction khác.",
        },
        {
          t: "**Global table chọn mode lúc tạo** — MREC (mặc định) chép bất đồng bộ; MRSC cho đọc strongly consistent ở mọi region.",
          why: "MREC gộp ghi đồng thời bằng last-writer-wins. MRSC chỉ báo ghi thành công khi đã chép sang ít nhất một region khác, nên RPO bằng 0 nhưng ghi chậm hơn. MRSC cần ba region (ba replica, hoặc hai replica cộng một witness), và mode không đổi tại chỗ được (https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/V2globaltables_HowItWorks.html).",
        },
      ],
    },
    {
      title: "Khi nào không chọn DynamoDB",
      points: [
        "**Query ad-hoc, báo cáo, join** — DynamoDB không có join và query planner; đổ sang warehouse qua stream hoặc export.",
        {
          t: "**Item cần lớn hơn 400 KB** — lưu file ở S3, item chỉ giữ metadata và key S3.",
          why: "Item to còn tốn RCU/WCU theo từng 4 KB và 1 KB.",
        },
        {
          t: "**Transaction lớn hoặc qua nhiều region** — tối đa 100 item, ACID chỉ trong region nơi ghi.",
          why: "Global table chép sang region khác sau khi commit, nên region khác có thể thấy transaction dở dang.",
        },
        "**Chưa biết access pattern** — sản phẩm còn đổi nhanh thì SQL linh hoạt hơn.",
      ],
    },
  ],
  tips: [
    "Vẽ DynamoDB thì nói ngay PK, SK và GSI phục vụ query nào, và đọc nào cần `ConsistentRead`.",
  ],
  cards: [
    [
      "GSI nhất quán thế nào với bảng gốc?",
      "Cập nhật bất đồng bộ, chỉ eventually consistent; thường dưới một giây nhưng không bảo đảm.",
    ],
    [
      "Hot partition xử lý ra sao?",
      "Chọn key nhiều giá trị; hot key thì thêm suffix ngẫu nhiên và đọc gom, hoặc cache phía trước.",
    ],
    [
      "Bảng gốc còn dư WCU mà ghi vẫn bị throttle, nghi gì?",
      "Một GSI thiếu write capacity: mỗi lần ghi bảng phải chép sang GSI, GSI không theo kịp thì ghi vào bảng gốc bị throttle theo.",
    ],
  ],
});
