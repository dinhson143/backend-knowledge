BK.topic({
  id: "webhook-delivery",
  track: "sd",
  section: "sd-patterns",
  title: "Webhook Delivery",
  goal: "Thiết kế gửi webhook tin cậy: ký, retry, dedup phía nhận, cách ly endpoint chậm",
  needs: ["idempotency", "resilience", "outbox-cdc"],
  tldr: {
    t: "**Webhook** là server của bạn POST event tới URL của khách. Giao **at-least-once**: ký bằng HMAC, retry nhiều ngày, id event không đổi để bên nhận dedup.",
    why: "Endpoint của khách nằm ngoài tầm kiểm soát: chậm, chết, bị giả mạo. Stripe và Standard Webhooks cùng chọn ký + retry + id ổn định (https://docs.stripe.com/webhooks, https://github.com/standard-webhooks/standard-webhooks/blob/main/spec/standard-webhooks.md).",
  },
  story: {
    problem: "Khách khai báo endpoint, endpoint chết 2 giờ: event mất, hoặc một endpoint chậm làm kẹt cả hàng đợi gửi của mọi khách.",
    idea: "Ghi event bền trước, giao qua queue riêng từng endpoint, ký mỗi lần, retry có backoff, bên nhận dedup theo id.",
    tradeoff: "Phải vận hành lịch retry, quản lý secret và cho khách xem, gửi lại event; thứ tự không được đảm bảo.",
  },
  table: {
    head: ["Phản hồi của endpoint", "Bên gửi làm gì"],
    rows: [
      {
        cells: ["`2xx`", "Thành công, dừng retry."],
        why: "Standard Webhooks coi mọi 200–299 là thành công. Stripe cũng yêu cầu bên nhận trả `2xx` trước khi chạy logic nặng (https://docs.stripe.com/webhooks).",
      },
      {
        cells: ["`3xx`", "Coi là thất bại, không theo redirect."],
        why: "Stripe cũng coi redirect là lỗi và bảo khách đổi sang URL đích. Theo redirect còn mở đường cho SSRF khi redirect sang địa chỉ nội bộ.",
      },
      {
        cells: ["`410 Gone`", "Vô hiệu hoá endpoint, ngừng gửi."],
        why: "Đây là cách bên nhận chủ động xin dừng. Spec Standard Webhooks quy định hành vi này.",
      },
      {
        cells: ["`429`, `502`, `504`", "Giảm tốc độ gửi, tôn trọng `Retry-After`."],
        why: "Các mã này báo bên nhận đang quá tải; retry dồn dập làm nó chết hẳn. Spec khuyên throttle thay vì retry đúng lịch.",
      },
      {
        cells: ["Timeout hoặc `4xx`/`5xx` khác", "Thất bại, lên lịch retry."],
        why: "Spec gợi ý timeout khoảng 15–30 giây. Timeout không cho biết bên nhận đã xử lý chưa, nên lần gửi lại có thể trùng.",
      },
    ],
  },
  sections: [
    {
      title: "Một lần giao event",
      flow: true,
      points: [
        {
          t: "**Ghi event** bền cùng transaction nghiệp vụ.",
          why: "Dùng outbox để không mất event khi process chết giữa chừng (xem Outbox & CDC). Event có `id` cố định từ lúc này.",
        },
        {
          t: "**Xếp hàng** vào queue theo từng endpoint.",
          why: "Một endpoint chậm chỉ làm đầy queue của chính nó, không chặn khách khác. Đây là bulkhead áp cho hàng đợi gửi.",
        },
        {
          t: "**Ký rồi POST** với header id, timestamp, signature.",
          why: "Mỗi lần retry ký lại với timestamp mới (Stripe làm vậy), còn id event giữ nguyên. Nhờ vậy bên nhận dedup được mà vẫn chặn được replay.",
        },
        {
          t: "**Nhận phản hồi**: `2xx` là xong, mã khác thì xử lý theo loại lỗi.",
          why: "Lưu từng lần thử: mã trạng thái, thời gian, thân phản hồi cắt ngắn. Khách cần xem log này để tự gỡ lỗi.",
        },
        {
          t: "**Retry theo backoff** có jitter trong nhiều ngày, hết hạn thì ghi nhận thất bại.",
          why: "Stripe thử tới 3 ngày với exponential backoff ở live mode. Spec ví dụ lịch kéo dài khoảng 75 giờ. Hết lịch thì cho khách bấm gửi lại thủ công (Stripe cho tới 30 ngày qua CLI).",
        },
      ],
    },
  ],
  points: [
    {
      t: "**Ký bằng HMAC-SHA256** trên `timestamp.body`, secret riêng từng endpoint.",
      why: "Stripe ký chuỗi `t.payload` bằng secret `whsec_`, bên nhận so sánh constant-time và từ chối timestamp lệch quá 5 phút (mặc định thư viện). Phải ký trên raw body; parse lại JSON làm sai chữ ký.",
    },
    {
      t: "**Bên nhận dedup theo event id**, không theo timestamp.",
      why: "Stripe nói rõ có thể giao trùng và không đảm bảo thứ tự; `created` chỉ chính xác tới giây nên không dùng để sắp xếp. Cần lệch thứ tự thì gọi API lấy trạng thái mới nhất.",
    },
    {
      t: "**Bên nhận trả `2xx` ngay**, đẩy xử lý nặng vào queue nội bộ.",
      why: "Làm đồng bộ thì đợt cao điểm (ví dụ đầu tháng gia hạn hàng loạt) làm quá tải endpoint, bên gửi thấy timeout và retry thêm tải. Stripe khuyên xử lý bất đồng bộ.",
    },
    {
      t: "**Xoay secret** bằng cách ký song song hai secret trong thời gian chuyển.",
      why: "Header chứa nhiều chữ ký; bên nhận chấp nhận nếu một chữ ký đúng. Stripe cho giữ secret cũ tới 7 ngày để khách kịp cập nhật code.",
    },
    {
      t: "**Endpoint lỗi kéo dài thì vô hiệu hoá** và báo khách qua kênh khác.",
      why: "Gửi mãi vào endpoint chết tốn tài nguyên bên gửi. Spec khuyên báo bằng kênh khác (email) rồi cân nhắc disable.",
    },
    {
      t: "**Chặn SSRF** khi khách khai báo URL: chỉ HTTPS, từ chối IP nội bộ, kiểm sau khi phân giải DNS.",
      why: "URL do khách nhập làm server của bạn gọi tới địa chỉ tuỳ ý, kể cả metadata cloud hay dịch vụ nội bộ. OWASP SSRF Prevention Cheat Sheet mô tả allowlist và kiểm IP sau khi resolve (https://cheatsheetseries.owasp.org/cheatsheets/Server_Side_Request_Forgery_Prevention_Cheat_Sheet.html).",
    },
    "Khi khách không mở được cổng vào (sau firewall, trình duyệt), webhook không dùng được: cho thêm API poll hoặc `GET /events` để bù.",
  ],
  tips: [
    "Nhắc tới cả hai phía: bên gửi lo ký, retry, cách ly; bên nhận lo verify, dedup, trả `2xx` nhanh.",
    {
      t: "Nói rõ at-least-once, không nói exactly-once.",
      why: "Timeout làm bên gửi không biết event đã tới hay chưa, nên chỉ có thể gửi lại. Exactly-once thực tế là at-least-once cộng dedup ở bên nhận.",
    },
  ],
  cards: [
    [
      "Vì sao id event giữ nguyên qua các lần retry còn chữ ký thì đổi?",
      "Id để bên nhận dedup. Chữ ký gồm timestamp mới nên mỗi lần gửi có cửa sổ replay riêng, ngắn.",
    ],
    [
      "Một khách có endpoint chậm. Làm sao khách khác không bị chậm theo?",
      "Queue và worker riêng từng endpoint (bulkhead), giới hạn tốc độ và số lần thử mỗi endpoint.",
    ],
    [
      "Tại sao verify chữ ký cần raw body?",
      "Chữ ký tính trên đúng chuỗi byte đã gửi. Framework parse rồi serialize lại có thể đổi khoảng trắng hay thứ tự khoá, chữ ký sai.",
    ],
  ],
  related: ["queue"],
});
