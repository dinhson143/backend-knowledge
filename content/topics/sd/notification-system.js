BK.topic({
  id: "notification-system",
  track: "sd",
  section: "sd-patterns",
  title: "Notification System",
  goal: "Thiết kế thông báo đa kênh có ưu tiên, dedup, TTL và tuỳ chọn người dùng",
  needs: ["queue", "idempotency", "rate-limiting"],
  tldr: {
    t: "Tách **yêu cầu gửi** khỏi **gửi thật**: API nhận event, kiểm tuỳ chọn và dedup, rồi queue riêng theo kênh và mức ưu tiên cho worker gọi nhà cung cấp.",
    why: "Nhà cung cấp (APNs, FCM, email, SMS) chậm, có giới hạn tốc độ và có thể trùng hoặc rớt. Queue riêng từng kênh cách ly sự cố; dedup và TTL tránh gửi trùng hay gửi tin đã hết hạn.",
  },
  story: {
    problem: "Đợt khuyến mãi dồn 10 triệu push vào cùng queue, mã OTP chờ sau hàng triệu tin quảng cáo nên tới trễ.",
    idea: "Queue riêng theo kênh và mức ưu tiên, kiểm tuỳ chọn trước khi gửi, dedup theo khoá, mỗi tin có TTL.",
    tradeoff: "Nhiều queue và worker để vận hành; gửi at-least-once nên thi thoảng vẫn trùng.",
  },
  diagrams: [
    {
      src: "content/svg/notification-system-pipeline.svg",
      caption: "Một thông báo đi qua dedup, tuỳ chọn và template, vào queue riêng theo kênh và mức ưu tiên rồi tới worker gọi nhà cung cấp; số trên hình khớp sáu bước đường đi.",
      source: "https://firebase.google.com/docs/cloud-messaging/customize-messages/setting-message-lifespan",
    },
  ],
  table: {
    head: ["Mức", "Ví dụ", "Cách xử lý"],
    rows: [
      {
        cells: ["Giao dịch, khẩn", "OTP, cảnh báo bảo mật", "Queue và worker riêng, TTL ngắn, không gộp."],
        why: "OTP quá vài phút là vô dụng nên TTL ngắn: tin hết hạn bị bỏ chứ không gửi trễ. FCM có `ttl`, APNs có `apns-expiration` cho từng tin; `apns-expiration: 0` thì APNs chỉ thử giao một lần, không lưu.",
      },
      {
        cells: ["Tương tác", "Tin nhắn mới, bình luận", "Gửi ngay, cho phép gộp tin cùng loại."],
        why: "Có thể dùng collapse key: FCM thay tin cũ cùng `collapse_key` còn chờ bằng tin mới, APNs gộp các tin cùng `apns-collapse-id` (tối đa 64 byte) thành một. Người dùng chỉ thấy tin mới nhất (https://developer.apple.com/documentation/usernotifications/sending-notification-requests-to-apns).",
      },
      {
        cells: ["Hàng loạt", "Khuyến mãi, bản tin", "Gửi dàn đều, ưu tiên thấp nhất, tôn trọng khung giờ."],
        why: "Chạy chung hạ tầng với tin khẩn thì phải bị giảm tốc trước. Dàn đều tránh đợt cao điểm làm nhà cung cấp trả `429` và làm trễ tin khẩn.",
      },
    ],
  },
  sections: [
    {
      title: "Đường đi của một thông báo",
      flow: true,
      points: [
        {
          t: "**Nhận event** từ dịch vụ nghiệp vụ, kèm khoá dedup.",
          why: "Khoá thường ghép loại tin, người nhận, đối tượng gốc (ví dụ `order_shipped:user42:order9`). Dịch vụ nghiệp vụ phát event qua outbox để không mất.",
        },
        {
          t: "**Dedup** theo khoá trong cửa sổ thời gian.",
          why: "Producer retry hoặc event trùng sẽ sinh hai tin nếu không dedup. Lưu khoá ở Redis hoặc bảng có unique constraint, đặt TTL bằng cửa sổ dedup.",
        },
        {
          t: "**Kiểm tuỳ chọn**: kênh nào bật, khung giờ yên lặng, đã huỷ nhận chưa.",
          why: "Tin quảng cáo bắt buộc tôn trọng huỷ đăng ký; tin giao dịch thường được gửi dù tắt quảng cáo. Phân loại này do chính sách sản phẩm quyết định.",
        },
        {
          t: "**Dựng nội dung** từ template theo ngôn ngữ và kênh.",
          why: "Dựng ở bước này nên đổi template không cần sửa dịch vụ nghiệp vụ. Dữ liệu cá nhân chỉ lấy lúc dựng, không nằm trong event.",
        },
        {
          t: "**Đẩy vào queue** theo kênh và mức ưu tiên.",
          why: "Mỗi kênh có hạ tầng và giới hạn tốc độ khác nhau nên một kênh sập không kéo kênh khác. Worker ưu tiên cao có tài nguyên riêng.",
        },
        {
          t: "**Worker gọi nhà cung cấp**, ghi trạng thái, retry có backoff.",
          why: "Retry chỉ với lỗi tạm thời, tôn trọng `Retry-After`. Token bị báo hết hiệu lực (FCM HTTP v1 trả `UNREGISTERED`, mã 404) thì xoá khỏi danh sách để khỏi gửi tiếp (https://firebase.google.com/docs/cloud-messaging/error-codes).",
        },
      ],
    },
  ],
  points: [
    {
      t: "**At-least-once** và dedup ở nhiều tầng, không hứa exactly-once.",
      why: "Worker gửi xong nhưng chết trước khi ghi trạng thái thì tin được gửi lại. Gửi qua nhà cung cấp ngoài không có transaction chung với DB của bạn.",
    },
    {
      t: "**Mỗi tin có TTL**, hết hạn thì bỏ.",
      why: "FCM giữ tin cho thiết bị offline tối đa 28 ngày, mặc định bốn tuần; TTL 0 nghĩa là không lưu, gửi một lần. Nguồn: https://firebase.google.com/docs/cloud-messaging/customize-messages/setting-message-lifespan",
    },
    {
      t: "**Giới hạn tốc độ theo người nhận** để không spam.",
      why: "Một sự cố ở producer có thể phát hàng trăm event cho cùng một user. Trần theo user và theo kênh bảo vệ trải nghiệm và danh tiếng gửi email. Xem Rate Limiting.",
    },
    {
      t: "**Priority của nhà cung cấp** chỉ dùng cho tin cần ngay.",
      why: "APNs có `apns-priority` 10 (gửi ngay, mặc định), 5 (theo mức pin của thiết bị) và 1 (không đánh thức máy); Apple yêu cầu tin nền dùng 5. Tin nền không được đảm bảo giao và bị throttle khi quá nhiều; Apple khuyên không quá hai, ba tin mỗi giờ (https://developer.apple.com/documentation/usernotifications/pushing-background-updates-to-your-app).",
    },
    { t: "Lưu trạng thái từng tin để trả lời \"vì sao tôi không nhận được\".", why: "Các trạng thái: queued, sent, delivered, failed. `delivered` chỉ có khi nhà cung cấp báo về." },
  ],
  tips: [
    "Mở đầu bằng tách ba việc: nhận và quyết định có gửi không, xếp hàng, gọi nhà cung cấp.",
  ],
  cards: [
    [
      "Vì sao OTP và tin khuyến mãi không dùng chung queue?",
      "Tin hàng loạt chiếm worker làm OTP trễ. Tách queue, worker và TTL để tin khẩn không xếp sau tin chậm.",
    ],
    [
      "Dedup khác collapse key ở điểm nào?",
      "Dedup bỏ event trùng của cùng một sự kiện ở phía bạn. Collapse key thay tin cũ chưa nhận bằng tin mới ở phía nhà cung cấp.",
    ],
    [
      "Dùng silent push để đồng bộ dữ liệu quan trọng có ổn không?",
      "Không: tin nền là ưu tiên thấp, không được đảm bảo giao và bị throttle. Dữ liệu quan trọng phải để app tự kéo về khi mở.",
    ],
  ],
  related: ["queue"],
});
