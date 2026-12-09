BK.topic({
  id: "sec-webhook-signing",
  track: "cs",
  section: "cs-security",
  title: "Webhook: ký và kiểm ở phía nhận",
  goal: "Kiểm chữ ký webhook đúng, chống replay, dedupe và xoay secret không gián đoạn",
  needs: ["sec-crypto-primitives", "idempotency"],
  tldr: {
    t: "Bên nhận kiểm **HMAC trên raw body kèm timestamp**, so hằng thời gian, dedupe theo event id, rồi trả 2xx nhanh.",
    why: "Không kiểm thì ai biết URL cũng gửi được event giả như \"đã thanh toán\" (https://docs.stripe.com/webhooks). Cơ chế MAC nền ở topic sec-crypto-primitives.",
  },
  story: {
    problem: "Endpoint `/webhook/paid` chỉ kiểm IP nguồn; kẻ tấn công gửi qua một proxy nằm trong dải được phép và đơn bị đánh dấu đã trả.",
    idea: "Chứng minh nguồn bằng chữ ký chung secret, chứng minh độ mới bằng timestamp trong phần được ký, chống trùng bằng event id.",
    tradeoff: "Secret phải xoay định kỳ, cần dung sai đồng hồ, và bên nhận phải lưu event id đã xử lý.",
  },
  diagrams: [
    {
      src: "content/svg/sec-webhook-signing-receiver-checks.svg",
      caption: "Bên nhận đọc raw body, kiểm HMAC với mọi secret đang dùng, kiểm timestamp, dedupe theo event id rồi mới đưa event vào queue.",
      source: "https://docs.stripe.com/webhooks",
    },
  ],
  table: {
    head: ["Việc phải làm ở bên nhận", "Bỏ qua thì"],
    rows: [
      {
        cells: ["Kiểm chữ ký trên raw body, trước khi parse JSON", "Event giả được chấp nhận"],
        why: "Stripe yêu cầu raw body; framework parse rồi serialize lại làm đổi byte và chữ ký sai (https://docs.stripe.com/webhooks). Standard Webhooks cũng đòi kiểm byte-for-byte (https://github.com/standard-webhooks/standard-webhooks/blob/main/spec/standard-webhooks.md).",
      },
      {
        cells: ["Từ chối timestamp lệch quá dung sai (vài phút)", "Replay event cũ"],
        why: "Timestamp nằm trong phần được ký nên kẻ tấn công không sửa được. Thư viện Stripe mặc định dung sai 5 phút và dung sai 0 là tắt kiểm (https://docs.stripe.com/webhooks).",
      },
      {
        cells: ["Lưu event id đã xử lý, bỏ qua trùng", "Xử lý hai lần"],
        why: "Webhook có thể đến trùng hoặc được gửi lại khi không nhận 2xx, nên handler phải idempotent (https://docs.stripe.com/webhooks). Xem topic idempotency.",
      },
      {
        cells: ["Trả 2xx ngay, đẩy việc nặng vào queue", "Timeout, bên gửi retry dồn"],
        why: "Stripe khuyên trả 2xx trước khi chạy logic phức tạp và xử lý bằng hàng đợi để chịu đợt tăng đột biến (https://docs.stripe.com/webhooks).",
      },
    ],
  },
  points: [
    {
      t: "**Ký `id.timestamp.body` bằng HMAC-SHA256**, mỗi endpoint một secret riêng.",
      why: "Standard Webhooks ký `msg_id.timestamp.payload` và gửi qua header `webhook-id`, `webhook-timestamp`, `webhook-signature` (https://github.com/standard-webhooks/standard-webhooks/blob/main/spec/standard-webhooks.md). Stripe ký `timestamp.payload` trong header `Stripe-Signature` (https://docs.stripe.com/webhooks). Đưa id vào phần ký thì không đổi id để né dedupe.",
    },
    {
      t: "**Xoay secret không gián đoạn**: bên gửi ký bằng cả secret cũ và mới trong giai đoạn chuyển, bên nhận chấp nhận nếu một chữ ký khớp.",
      why: "Stripe cho giữ secret cũ tối đa 7 ngày và gửi một chữ ký mỗi secret (https://docs.stripe.com/webhooks). Standard Webhooks đặt các chữ ký cách nhau bằng dấu cách trong một header. Bên nhận phải thử mọi chữ ký vì không biết trước secret nào đang dùng.",
    },
    {
      t: "**So chữ ký bằng hàm hằng thời gian** (`hmac.compare_digest`), chỉ xét scheme biết trước.",
      why: "So bằng `==` có thể dừng ở byte sai đầu tiên, nên thời gian phản hồi lộ dần chữ ký đúng; Standard Webhooks yêu cầu so hằng thời gian vì lý do này. Stripe dặn bỏ qua scheme khác `v1` để tránh downgrade và không tin các entry debug nằm ngoài phần được ký (https://docs.stripe.com/webhooks).",
    },
    {
      t: "**Allowlist IP chỉ là lớp phụ** trên chữ ký.",
      why: "Stripe khuyên dùng cả hai, nhưng chỉ chữ ký mới chứng minh event không bị bên thứ ba gửi hay sửa (https://docs.stripe.com/webhooks). IP chỉ cho biết request đi từ dải mạng nào.",
    },
    "**Route webhook miễn CSRF token** nhưng bắt buộc chữ ký; request không dựa vào cookie nên CSRF không áp dụng.",
    "**Phía gửi** (outbox, retry nhiều ngày, cách ly endpoint chậm, chặn SSRF): xem topic Webhook Delivery.",
  ],
  sections: [
    {
      title: "Chuỗi kiểm một webhook ở bên nhận",
      flow: true,
      points: [
        { t: "**Đọc raw body**", why: "Giữ nguyên byte; middleware parse JSON phải chạy sau bước này (https://docs.stripe.com/webhooks)." },
        { t: "**Tách timestamp và các chữ ký từ header**", why: "Một header có thể chứa nhiều chữ ký khi đang xoay secret (https://docs.stripe.com/webhooks)." },
        { t: "**Tính HMAC và so hằng thời gian**", why: "Chỉ cần một chữ ký khớp với một secret đang hoạt động là đạt." },
        { t: "**Kiểm timestamp trong dung sai**", why: "Làm sau khi chữ ký đúng; timestamp đã được ký nên không giả được." },
        { t: "**Dedupe theo event id, đưa vào queue, trả 2xx**", why: "Insert id bằng ràng buộc unique để hai request đồng thời không cùng xử lý." },
      ],
    },
    {
      title: "Ví dụ: kiểm webhook kiểu `t=...,v1=...` (Python)",
      code: {
        lang: "python",
        lines: [
          "import hashlib, hmac, time",
          "",
          "def verify(raw: bytes, header: str, secrets_: list[bytes], tolerance=300) -> bool:",
          ["    parts = [p.split(\"=\", 1) for p in header.split(\",\") if \"=\" in p]", "Bỏ entry không có dấu bằng."],
          "    ts = next((v for k, v in parts if k == \"t\"), None)",
          ["    sigs = [v for k, v in parts if k == \"v1\"]", "Chỉ xét scheme v1."],
          "    if ts is None or not sigs or not ts.isdigit():",
          "        return False",
          ["    signed = ts.encode() + b\".\" + raw", "Ký trên raw body, không phải JSON đã parse."],
          "    for secret in secrets_:",
          "        expected = hmac.new(secret, signed, hashlib.sha256).hexdigest()",
          ["        if any(hmac.compare_digest(expected.encode(), s.encode()) for s in sigs):", "So hằng thời gian trên bytes (str ngoài ASCII sẽ ném TypeError), thử mọi chữ ký."],
          ["            return abs(time.time() - int(ts)) <= tolerance", "Kiểm độ mới sau khi chữ ký đúng."],
          "    return False",
        ],
      },
    },
  ],
  tips: [
    {
      t: "Nói rõ ba lớp: **ai gửi** (chữ ký), **còn mới không** (timestamp), **đã xử lý chưa** (event id).",
      why: "Chữ ký hợp lệ bị bắt được có thể gửi lại nguyên vẹn. RFC 9421 chống bằng thời điểm tạo, hạn dùng và nonce một lần, tức là lớp riêng ngoài chữ ký (https://www.rfc-editor.org/rfc/rfc9421#section-7.2.2).",
    },
  ],
  cards: [
    ["Vì sao phải kiểm trên raw body?", "Parse rồi serialize lại có thể đổi byte (khoảng trắng, thứ tự key) nên HMAC không khớp."],
    ["Chữ ký hợp lệ vẫn có thể là replay. Chặn thế nào?", "Đưa timestamp vào phần được ký, từ chối khi lệch quá dung sai, dedupe theo event id."],
    ["Đang xoay secret, header có hai chữ ký. Bên nhận làm gì?", "Thử mọi chữ ký với mọi secret đang hoạt động; chỉ cần một cặp khớp là đạt."],
  ],
});
