BK.topic({
  id: "idempotency",
  track: "sd",
  section: "sd-core",
  title: "Idempotency",
  goal: "Cho phép gửi lại request/message mà không xử lý hai lần",
  needs: ["queue"],
  tldr: {
    t: "Mạng chỉ hứa **at-least-once**, nên phải gửi lại. Exactly-once ngoài đời = at-least-once + xử lý idempotent: server lưu kết quả lần đầu theo **idempotency key**.",
    why: "Request mất và response mất đều hiện ra là timeout. Chỉ server biết thao tác đã xảy ra hay chưa.",
  },
  story: {
    problem: "Client gọi `POST /charges` 100.000đ, timeout rồi thử lại; lần đầu đã trừ tiền, lần hai trừ thêm.",
    idea: "Client gắn một key cho mỗi thao tác logic; server ghi key cùng kết quả trong cùng transaction với nghiệp vụ.",
    tradeoff: "Thêm bảng key cho mọi thao tác có side effect, chính sách hết hạn, xử lý hai request cùng key đồng thời.",
  },
  diagrams: [
    {
      src: "content/svg/idempotency-key-flow.svg",
      caption: "Server ghi key K cùng transaction với việc trừ tiền, nên khi response lần đầu mất và client gửi lại, nó nhận đúng response đã lưu mà không trừ lần hai.",
      source: "https://docs.stripe.com/api/idempotent_requests",
    },
  ],
  table: {
    head: ["Thao tác", "Tự nhiên idempotent?", "Gửi lại an toàn khi nào"],
    rows: [
      {
        cells: ["`GET`, `PUT`, `DELETE`", "Có, theo định nghĩa HTTP", "Gửi lại tự động được"],
        why: "RFC 9110 §9.2.2: nhiều request giống nhau có tác động như một (https://www.rfc-editor.org/rfc/rfc9110#section-9.2.2). Đó là hợp đồng; PUT mà gửi email mỗi lần thì vẫn hỏng.",
      },
      {
        cells: ["`POST /charges`, `x = x + 1`, `INSERT` không khoá", "Không", "Chỉ khi có key hoặc khoá duy nhất"],
        why: "Thao tác phụ thuộc trạng thái hiện tại. RFC 9110 nói client không nên tự gửi lại trừ khi biết request chưa được áp dụng.",
      },
      {
        cells: ["`SET balance = 5`, `UPSERT` theo khoá tự nhiên", "Có", "Gửi lại tự động được"],
        why: "Kết quả không phụ thuộc trạng thái trước. Đặt “tổng cửa sổ 10:00 = 42” thay vì cộng dồn là idempotent miễn phí.",
      },
      {
        cells: ["Gọi API bên thứ ba (PSP, email, SMS)", "Tuỳ bên đó", "Chỉ khi bên đó nhận key"],
        why: "Key của bạn không bảo vệ side effect ngoài DB của bạn. Chuyển tiếp key sang PSP (Stripe nhận `Idempotency-Key`), không thì đối soát.",
      },
    ],
  },
  points: [
    {
      t: "**Key do client sinh**, mỗi thao tác logic một key, giữ qua mọi retry. Stripe: UUID v4, tối đa 255 ký tự, không dùng email (https://docs.stripe.com/api/idempotent_requests).",
      why: "Sinh key mới mỗi lần retry thì mỗi lần là một thao tác mới.",
    },
    {
      t: "**Server lưu** key, fingerprint request, trạng thái và response. Stripe lưu kết quả lần đầu, kể cả `500`; lỗi validate thì không lưu.",
      why: "Lần gửi lại phải nhận đúng câu trả lời cũ (id charge) để client đi tiếp. Request bị từ chối ở validate chưa gây side effect.",
    },
    {
      t: "**Ghi key cùng transaction với nghiệp vụ**; unique constraint trên cột key chặn trùng.",
      why: "Ghi riêng thì crash ở giữa để lại tiền đã trừ mà không có key, hoặc key có mà thao tác chưa chạy.",
    },
    {
      t: "**So khớp payload** — cùng key khác tham số thì báo lỗi. Bản nháp IETF (draft -09, chưa là RFC) đề xuất `422` (https://datatracker.ietf.org/doc/draft-ietf-httpapi-idempotency-key-header/).",
      why: "Trả kết quả cũ thì client tưởng thao tác mới đã chạy. Lưu hash body để so.",
    },
    {
      t: "**Cùng key đồng thời** — (a) `INSERT` key trong transaction: request sau chờ, lỗi trùng khoá; (b) commit “đang xử lý” trước: request sau nhận `409`.",
      why: "Check-then-act cho cả hai cùng chạy. PostgreSQL bắt transaction chèn trùng chờ bên giữ key xong (https://www.postgresql.org/docs/current/index-unique-checks.html); cách (b) phải dọn dòng bỏ dở.",
    },
    {
      t: "**Store có TTL** — Stripe API v1 có thể xoá key từ 24 giờ tuổi; gửi lại sau đó là request mới.",
      why: "Không hết hạn thì bảng key phình mãi. Thời hạn phải dài hơn cửa sổ retry dài nhất, kể cả retry từ queue sau nhiều giờ. Dùng cột `expires_at` kèm job dọn, hoặc TTL của DynamoDB, vốn xoá trễ tới vài ngày nên vẫn phải kiểm hạn khi đọc (https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/TTL.html).",
    },
    {
      t: "**Consumer** — dedupe message id bằng `INSERT … ON CONFLICT DO NOTHING` cùng transaction với kết quả. Kafka EOS (`enable.idempotence`, `acks=all`, `read_committed`) chỉ phủ trong Kafka (https://kafka.apache.org/44/configuration/producer-configs/).",
      why: "Crash sau khi ghi Postgres, trước khi commit offset, thì message được đọc lại. Lưu offset cùng chỗ với output (https://kafka.apache.org/44/design/design/#message-delivery-semantics).",
    },
  ],
  sections: [
    {
      title: "Bẫy hay gặp",
      points: [
        {
          t: "Lưu key trong Redis có thể bị evict (LRU).",
          why: "Key bị đẩy ra trước hạn thì retry chạy lại. Đặt key cùng DB với nghiệp vụ.",
        },
        {
          t: "Lưu `5xx` làm kết quả cuối mà không biết đã chạy tới đâu.",
          why: "`500` sau khi gọi PSP mà trả lại `500` thì client tưởng thất bại trong khi tiền đã trừ. Lưu trạng thái từng bước hoặc đối soát.",
        },
        {
          t: "`GET` có side effect, hoặc `PUT` mà mỗi lần tăng counter.",
          why: "Proxy và thư viện HTTP được phép tự gửi lại method idempotent (RFC 9110 §9.2.2), nên hạ tầng sẽ nhân đôi side effect.",
        },
      ],
    },
  ],
  tips: [
    {
      t: "Client timeout rồi gửi lại: nói key client sinh, lưu key và response chung transaction, so payload, hết hạn key.",
      why: "Key do client sinh nên mọi lần gửi lại mang cùng key. Lưu key cùng response trong một transaction để không có lúc đã xử lý mà chưa ghi key. So payload để bắt cùng key khác nội dung, và hai request cùng key đến cùng lúc phải được xử lý đồng thời an toàn.",
    },
    "Đừng hứa exactly-once; nói “at-least-once delivery + idempotent processing = **effectively-once**”.",
  ],
  cards: [
    [
      "Vì sao ghi key và nghiệp vụ cùng transaction?",
      "Ghi riêng, crash giữa chừng để lại tiền đã trừ nhưng thiếu key (retry trừ lần hai), hoặc có key mà thao tác chưa chạy.",
    ],
    [
      "Cùng key nhưng body khác thì sao?",
      "Báo lỗi (bản nháp IETF đề xuất 422). Trả kết quả cũ thì client tưởng thao tác mới đã chạy.",
    ],
    [
      "Kafka có exactly-once, sao consumer ghi Postgres vẫn phải dedupe?",
      "EOS chỉ phủ đọc–xử lý–ghi giữa các topic. Crash sau khi ghi DB, trước khi commit offset thì message được đọc lại.",
    ],
  ],
  related: ["kafka-delivery", "queue", "saga"],
});
