BK.topic({
  id: "inbox-pattern",
  track: "sd",
  section: "sd-patterns",
  title: "Inbox Pattern & Consumer Dedup",
  goal: "Bỏ message trùng ở phía consumer bằng bảng inbox ghi cùng transaction với nghiệp vụ",
  needs: ["outbox-cdc", "idempotency"],
  tldr: {
    t: "**Inbox** là bảng phía consumer ghi `(consumer, message_id)` **cùng transaction** với thay đổi nghiệp vụ. Message giao lại chèn trùng khoá nên bị bỏ qua. Outbox lo phía gửi, inbox lo phía nhận.",
    why: "Broker và relay outbox đều giao at-least-once, nên consumer chắc chắn gặp bản trùng. Chèn id thất bại nghĩa là message đã xử lý, handler rollback và bỏ qua (https://microservices.io/patterns/communication-style/idempotent-consumer.html).",
  },
  story: {
    problem: "Consumer cộng tiền xong thì crash trước khi ack; broker giao lại và tài khoản được cộng hai lần.",
    idea: "Ghi id message vào bảng inbox cùng transaction với việc cộng tiền; lần giao lại chèn trùng nên bị bỏ qua.",
    tradeoff: "Thêm một bảng phải dọn theo hạn, và side effect ngoài database vẫn không được bảo vệ.",
  },
  diagrams: [
    {
      src: "content/svg/inbox-pattern-transaction.svg",
      caption: "Consumer ghi id `msg-77` vào inbox, cộng tiền và ghi outbox trong một transaction rồi mới ack; bản giao lại chèn trùng khoá nên bị bỏ qua, khớp bốn bước xử lý một message.",
      source: "https://microservices.io/patterns/communication-style/idempotent-consumer.html",
    },
  ],
  sections: [
    {
      title: "Inbox khác các cách chống trùng khác",
      table: {
        head: ["Cơ chế", "Chặn trùng ở đâu", "Không chặn được"],
        rows: [
          {
            cells: ["Idempotency key của API", "Server nhận request HTTP từ client.", "Message mà broker giao lại cho consumer."],
            why: "Key do client sinh cho mỗi thao tác logic và lưu cùng response. Xem Idempotency.",
          },
          {
            cells: ["Dedup của broker", "Lúc gửi vào queue, trong một cửa sổ thời gian.", "Lần giao lại khi consumer chưa xoá hoặc ack."],
            why: "SQS FIFO bỏ bản gửi lại trong 5 phút (https://docs.aws.amazon.com/AWSSimpleQueueService/latest/SQSDeveloperGuide/FIFO-queues-exactly-once-processing.html); Service Bus mặc định 10 phút, từ 20 giây tới 7 ngày (https://learn.microsoft.com/en-us/azure/service-bus-messaging/duplicate-detection). Message SQS chưa xoá trước visibility timeout sẽ hiện lại cho consumer khác (https://docs.aws.amazon.com/AWSSimpleQueueService/latest/SQSDeveloperGuide/sqs-visibility-timeout.html).",
          },
          {
            cells: ["Inbox", "Consumer, cùng transaction với dữ liệu nghiệp vụ.", "Side effect ngoài database như email, gọi PSP."],
            why: "NServiceBus nói đảm bảo của nó không áp cho thao tác không tham gia transaction, ví dụ gửi email (https://docs.particular.net/nservicebus/outbox/).",
          },
        ],
      },
    },
    {
      title: "Xử lý một message",
      intro: "Bốn bước trong consumer. Ack đi sau commit, nên crash ở bất kỳ đâu cũng chỉ gây giao lại.",
      flow: true,
      points: [
        {
          t: "**Mở transaction** — trên database chứa dữ liệu nghiệp vụ của consumer.",
          why: "Inbox nằm ở database khác thì hai lần ghi không chung transaction, quay lại đúng bài toán dual write. NServiceBus cũng khuyên để dữ liệu outbox cùng database với dữ liệu nghiệp vụ (https://docs.particular.net/nservicebus/outbox/).",
        },
        {
          t: "**Chèn id vào inbox** — không chèn được vì trùng khoá thì rollback, ack, bỏ qua.",
          why: "Khoá chính `(subscriberId, messageID)` theo microservices.io nên mỗi consumer giữ dấu riêng cho cùng một message (https://microservices.io/patterns/communication-style/idempotent-consumer.html).",
        },
        {
          t: "**Chạy handler** — sửa dữ liệu nghiệp vụ và ghi message đi ra vào outbox, cùng transaction.",
          why: "NServiceBus chạy handler, lưu message đi ra vào outbox storage và commit trong một transaction gồm cả dữ liệu nghiệp vụ (https://docs.particular.net/nservicebus/outbox/).",
        },
        {
          t: "**Commit rồi mới ack** — crash giữa commit và ack chỉ gây giao lại, inbox chặn bản đó.",
          why: "Ack trước commit thì crash làm mất message: broker đã xoá, database chưa có gì. NServiceBus chỉ ack sau khi gửi xong message đi ra ở pha hai.",
        },
      ],
    },
    {
      title: "Code tối thiểu",
      intro: "Python với SQLite; `with db` commit khi khối chạy xong và rollback khi có exception.",
      code: {
        lang: "python",
        lines: [
          "import sqlite3",
          "",
          "db = sqlite3.connect(\":memory:\")",
          "db.executescript(\"\"\"",
          "CREATE TABLE inbox (",
          "  consumer   TEXT NOT NULL,",
          "  message_id TEXT NOT NULL,",
          ["  PRIMARY KEY (consumer, message_id)", "Mỗi consumer một dấu riêng cho cùng message."],
          ");",
          "CREATE TABLE balance (account TEXT PRIMARY KEY, amount INTEGER NOT NULL);",
          "INSERT INTO balance VALUES ('acc-1', 0);",
          "\"\"\")",
          "",
          "def handle(message_id):",
          ["    with db:", "Một transaction cho cả inbox và nghiệp vụ."],
          "        cur = db.execute(",
          "            \"INSERT INTO inbox VALUES ('billing', ?) ON CONFLICT DO NOTHING\",",
          "            (message_id,),",
          "        )",
          ["        if cur.rowcount == 0:", "Không chèn được: đã xử lý trước đó."],
          ["            return False", "Trùng: không làm gì, caller vẫn ack."],
          "        db.execute(\"UPDATE balance SET amount = amount + 100 WHERE account = 'acc-1'\")",
          "        return True",
          "",
          ["print(handle(\"evt-7\"), handle(\"evt-7\"))", "True False: lần hai bị bỏ qua."],
          ["print(db.execute(\"SELECT amount FROM balance\").fetchone())", "(100,): chỉ cộng một lần."],
        ],
      },
    },
    {
      title: "Hai nghĩa của \"inbox\"",
      table: {
        head: ["Kiểu", "Làm gì", "Hợp khi"],
        rows: [
          {
            cells: ["Bảng dedup", "Ghi id cùng transaction với nghiệp vụ, commit rồi mới ack.", "Handler ngắn, dữ liệu nghiệp vụ cùng database."],
            why: "Đây là idempotent consumer của microservices.io và phần dedup trong outbox của NServiceBus.",
          },
          {
            cells: ["Lưu trước, xử lý sau", "Ghi nguyên message vào bảng, ack ngay, worker xử lý từ bảng.", "Muốn ack nhanh và tự quản retry, dead letter trong database."],
            why: "Wolverine lưu message vào durable storage ngay khi nhận và theo dõi tới khi xử lý xong, hết hạn hoặc vào dead letter. Node chết thì node khác nhận lại message đó (https://wolverinefx.net/guide/durability/).",
          },
        ],
      },
    },
  ],
  points: [
    {
      t: "**Id ổn định từ phía gửi** — mọi lần gửi lại phải mang cùng message id.",
      why: "Bên gửi sinh id mới mỗi lần thì không phát hiện được trùng (https://docs.particular.net/nservicebus/outbox/). Service Bus gợi ý id gắn ngữ cảnh nghiệp vụ, như `12345.2017/payment`, để dựng lại được sau lỗi.",
    },
    {
      t: "**Khoá theo consumer** — cùng message tới hai consumer là hai dòng inbox riêng.",
      why: "Chỉ khoá theo message id thì consumer thứ hai tưởng message đã xử lý. Wolverine có chế độ `IdAndDestination` cho trường hợp nhiều handler trong một modular monolith (https://wolverinefx.net/guide/durability/).",
    },
    {
      t: "**Giữ lâu hơn mọi retry** — inbox phải còn id khi bản retry muộn nhất tới, kể cả retry tay từ DLQ.",
      why: "NServiceBus yêu cầu thời gian giữ dài hơn mọi đường retry, và khuyên endpoint tải cao dọn thường hơn để mỗi lần xoá ít dòng (https://docs.particular.net/nservicebus/outbox/).",
    },
    {
      t: "**Hai bản giao cùng lúc** — bên chèn sau chờ bên trước commit rồi mới biết trùng.",
      why: "PostgreSQL bắt transaction chèn khoá trùng chờ transaction chưa commit kia kết thúc (https://www.postgresql.org/docs/current/index-unique-checks.html). Nếu bên trước rollback, bên sau chèn được và xử lý bình thường.",
    },
    {
      t: "**Side effect ngoài database** — email, gọi PSP cần idempotency key riêng hoặc đi qua outbox.",
      why: "Transaction chỉ bao database. Gọi PSP trong handler rồi rollback vẫn để lại tiền đã trừ; chuyển tiếp message id làm idempotency key cho PSP thì lần sau PSP tự bỏ.",
    },
    {
      t: "**Ghi đã idempotent thì bỏ bảng** — upsert theo khoá tự nhiên, hoặc lưu message id vào entity.",
      why: "microservices.io nêu cách thay thế là lưu message id ngay trong entity nghiệp vụ mà consumer tạo hoặc sửa.",
    },
  ],
  tips: [
    "Vẽ outbox ở phía gửi thì vẽ luôn inbox ở phía nhận: relay at-least-once nên consumer chắc chắn gặp bản trùng.",
  ],
  cards: [
    [
      "Đã bật dedup của SQS FIFO, consumer còn cần inbox không?",
      "Cần. Dedup chỉ bỏ bản gửi trùng trong 5 phút; consumer crash trước khi xoá message thì vẫn nhận lại.",
    ],
    [
      "Ghi id vào Redis rồi mới cập nhật Postgres thì sai ở đâu?",
      "Hai lần ghi không chung transaction: crash giữa chừng thì id đã ghi mà nghiệp vụ chưa chạy, message bị bỏ mất.",
    ],
    [
      "Inbox dọn sau 1 giờ, retry từ DLQ sau 2 ngày. Chuyện gì xảy ra?",
      "Id đã bị xoá nên bản retry được xử lý lần hai. Inbox phải giữ lâu hơn cửa sổ retry dài nhất.",
    ],
  ],
  related: ["kafka-delivery", "outbox"],
});
