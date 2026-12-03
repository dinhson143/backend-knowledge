BK.problem({
  id: "notification-service",
  level: 2,
  title: "Notification Service đa kênh",
  summary: "Nhiều team nội bộ dùng chung một dịch vụ gửi push, email, SMS: OTP không trễ vì chiến dịch, không gửi trùng, tôn trọng tuỳ chọn và biết tin nào đã tới.",
  topics: ["notification-system", "queue", "idempotency", "rate-limiting", "outbox-cdc", "multi-tenant-isolation", "capacity-estimation"],
  fr: [
    "Team nội bộ gửi một thông báo cho một người dùng qua push, email hoặc SMS theo template đã đăng ký",
    "Team gửi chiến dịch cho một tập người dùng, dàn đều trong khung giờ cho phép",
    "Người dùng bật tắt từng loại tin theo kênh, đặt giờ yên lặng và huỷ nhận email bằng một cú bấm",
    "Không gửi trùng khi team gọi lại cùng một yêu cầu",
    "Tra trạng thái từng tin theo kênh: queued, sent, delivered, failed, suppressed",
  ],
  nfr: [
    {
      t: "OTP và cảnh báo bảo mật tới trong vài giây, kể cả lúc chiến dịch lớn đang chạy",
      why: "Tin giao dịch hết giá trị sau vài phút, tin quảng cáo trễ 20 phút không ai phàn nàn. Hai loại phải có đường đi và hạn mức nhà cung cấp riêng, không xếp chung một queue.",
    },
    {
      t: "Một team không được làm chậm hay làm hỏng tin của team khác",
      why: "Dịch vụ dùng chung là bài toán multi-tenant: team là tenant. Hạn mức theo team và queue theo mức ưu tiên ngăn noisy neighbor.",
    },
    {
      t: "Giao at-least-once, trùng phải hiếm và vô hại",
      why: "Gửi qua nhà cung cấp ngoài không có transaction chung với DB của mình. Worker chết sau khi gửi mà trước khi ghi trạng thái thì tin sẽ gửi lại, nên dedup phải có ở nhiều tầng.",
    },
    {
      t: "Huỷ nhận có hiệu lực cả với tin đã nằm trong queue",
      why: "Tin chiến dịch có thể nằm trong queue hàng chục phút trước khi tới lượt gửi. Chỉ kiểm tuỳ chọn lúc nhận yêu cầu thì người vừa huỷ vẫn nhận tin.",
    },
  ],
  capacity: "Giả định 50 triệu người dùng, 20 team, 200 triệu tin/ngày (150 triệu push, 45 triệu email, 5 triệu SMS): trung bình 200.000.000 / 86.400 s ≈ 2.300 tin/s. Hạn mức gửi mặc định của FCM là 600.000 tin/phút mỗi project, tức 10.000 tin/s; giữ 2.000 tin/s cho tin giao dịch thì chiến dịch 10 triệu push còn 8.000 tin/s và chạy hết 10.000.000 / 8.000 = 1.250 s ≈ 21 phút. Mỗi tin sinh khoảng 3 sự kiện trạng thái: 600 triệu/ngày ≈ 7.000 lần ghi/s trung bình; bản ghi tin 500 byte × 200 triệu ≈ 100 GB/ngày, giữ 30 ngày ≈ 3 TB. Khoá dedup giữ 24 giờ: 200 triệu khoá × ~100 byte ≈ 20 GB trong Redis.",
  entities: ["Team (hạn mức, kênh được dùng)", "Template (kênh, loại tin, ngôn ngữ)", "Notification (id, team, user, loại, ưu tiên, TTL)", "Delivery (notification × kênh, trạng thái, provider id)", "Preference (user × loại × kênh, giờ yên lặng, múi giờ)", "Suppression (địa chỉ, lý do)"],
  api: [
    "POST /v1/notifications { templateId, userId, data, ttl } + header Idempotency-Key → 202 { notificationId }",
    "POST /v1/campaigns { templateId, segmentId, window } → 202 { campaignId }",
    "GET /v1/notifications/{id} → trạng thái theo từng kênh",
    "PUT /v1/users/{id}/preferences { categories, quietHours, timezone }",
    "POST /v1/callbacks/{provider} (có chữ ký của nhà cung cấp) → 200",
  ],
  hldWhy: [
    "**Notify API** xác thực team, dedup theo `Idempotency-Key` và kiểm hạn mức team rồi trả 202 ngay.",
    "**Queue** tách theo kênh và mức ưu tiên để chiến dịch không chặn OTP và một kênh sập không kéo kênh khác.",
    "**Worker** kiểm lại tuỳ chọn và trần tần suất lúc gửi, rồi gọi nhà cung cấp trong hạn mức đã chia.",
    "**Delivery DB** giữ trạng thái từng tin theo kênh và chỉ cho trạng thái đi tới, không lùi.",
    "**Callback receiver** nhận báo cáo giao từ nhà cung cấp, cập nhật trạng thái và đưa địa chỉ hỏng vào suppression.",
  ],
  hld: {
    id: "hld-notification-service",
    title: "HLD — Notification Service đa kênh",
    h: 400,
    scenario: "Team gọi Notify API, tin vào queue theo kênh và ưu tiên, worker gửi qua nhà cung cấp, callback chốt trạng thái giao.",
    context: "Để ý hai queue: OTP đi đường ưu tiên cao với hạn mức giữ riêng, chiến dịch đi đường thấp. Trạng thái trong Delivery DB chỉ tiến lên.",
    nodes: [
      { id: "team", x: 70, y: 70, label: "Team nội bộ" },
      { id: "api", x: 260, y: 70, label: "Notify API", w: 130 },
      { id: "redis", x: 260, y: 200, label: "Redis", s: "dedup · đếm", w: 130 },
      { id: "pref", x: 260, y: 320, label: "Preference DB", w: 130 },
      { id: "queue", x: 470, y: 70, label: "Queue", s: "kênh × ưu tiên", w: 140 },
      { id: "worker", x: 470, y: 200, label: "Worker", w: 140 },
      { id: "prov", x: 700, y: 200, label: "Nhà cung cấp", s: "FCM · APNs · email · SMS", w: 150 },
      { id: "cb", x: 700, y: 320, label: "Callback receiver", w: 150 },
      { id: "ddb", x: 470, y: 320, label: "Delivery DB", s: "trạng thái", w: 140 },
    ],
    links: [
      ["team", "api"],
      ["api", "redis"],
      ["api", "queue"],
      ["queue", "worker"],
      ["worker", "pref"],
      ["worker", "redis"],
      ["worker", "prov"],
      ["worker", "ddb"],
      ["prov", "cb"],
      ["cb", "ddb"],
    ],
    variants: [
      {
        name: "OTP chen giữa chiến dịch",
        steps: [
          {
            note: "Team marketing tạo chiến dịch 10 triệu push; API **kiểm hạn mức team** rồi đẩy vào queue ưu tiên thấp.",
            msgs: [
              ["team", "api", "POST /campaigns"],
              ["api", "queue", "10M tin · bulk"],
              ["api", "team", "202", "ok"],
            ],
            set: { queue: "bulk 10M" },
            detail: "Fan-out theo lô từ segment nên API không phải giữ 10 triệu request. Hạn mức theo team chặn một team chiếm hết băng thông của dịch vụ dùng chung.",
          },
          {
            note: "Team đăng nhập gửi OTP; API **dedup bằng `SET NX EX`** rồi đẩy vào queue ưu tiên cao.",
            msgs: [
              ["team", "api", "POST OTP · key k1"],
              ["api", "redis", "SET k1 NX EX 86400"],
              ["redis", "api", "OK (lần đầu)", "ok"],
              ["api", "queue", "OTP · high"],
            ],
            set: { queue: "high 1 · bulk 10M" },
            detail: "`SET` với `NX` chỉ ghi khi khoá chưa có và trả null nếu đã có, nên lần gọi lại cùng khoá nhận lại notificationId cũ. Khoá gồm team và `Idempotency-Key` để hai team không đụng nhau.",
          },
          {
            note: "Worker **lấy queue ưu tiên cao trước** và gửi OTP trong phần hạn mức giữ riêng.",
            msgs: [
              ["queue", "worker", "OTP"],
              ["worker", "prov", "send · TTL ngắn"],
              ["prov", "worker", "200 + provider id", "ok"],
              ["worker", "ddb", "SENT", "ok"],
            ],
            set: { ddb: "OTP SENT" },
            good: ["worker"],
            lesson: "Ưu tiên phải có ở cả queue lẫn hạn mức nhà cung cấp, thiếu một thì OTP vẫn trễ.",
            detail: "Hạn mức 10.000 tin/s chia 2.000 cho giao dịch và 8.000 cho chiến dịch. Chỉ tách queue mà dùng chung hạn mức thì OTP vẫn nhận 429 khi chiến dịch đã dùng hết.",
          },
          {
            note: "Với tin chiến dịch, worker **kiểm lại tuỳ chọn và trần tần suất** ngay trước khi gửi.",
            msgs: [
              ["queue", "worker", "tin bulk · user 42"],
              ["worker", "pref", "user 42 còn nhận promo?"],
              ["pref", "worker", "đã huỷ 5 phút trước", "warn"],
              ["worker", "ddb", "SUPPRESSED", "ok"],
            ],
            set: { ddb: "user 42 SUPPRESSED" },
            detail: "Tin này vào queue từ trước lúc người dùng huỷ nhận. Kiểm lúc gửi là chỗ duy nhất bắt được thay đổi đó; preference đọc qua cache TTL ngắn để không đè DB.",
          },
          {
            note: "Nhà cung cấp trả **429**: worker giảm tốc và backoff, không retry ngay.",
            msgs: [
              ["worker", "prov", "send bulk"],
              ["prov", "worker", "429 QUOTA_EXCEEDED", "err"],
              ["worker", "queue", "trả lại · backoff", "warn"],
            ],
            bad: ["prov"],
            lesson: "Hết hạn mức thì chậm lại cả luồng chiến dịch, retry ngay chỉ đốt thêm hạn mức.",
            detail: "FCM trả 429 khi vượt hạn mức phút và hồi lại ở phút sau. Token bucket theo nhà cung cấp và theo lớp ưu tiên giữ tốc độ gửi dưới trần thay vì đụng trần rồi mới lùi.",
          },
        ],
      },
      {
        name: "Worker chết, callback lệch thứ tự",
        steps: [
          {
            note: "Worker ghi **SENDING** trước khi gọi nhà cung cấp, rồi gửi email.",
            msgs: [
              ["worker", "ddb", "SENDING · n7", "ok"],
              ["worker", "prov", "send email n7"],
              ["prov", "worker", "202 · msg-id m1", "ok"],
            ],
            set: { ddb: "n7 SENDING" },
            detail: "Ghi trước là để lần chạy lại biết đã có lần gửi dở. Nhà cung cấp đã nhận tin, nhưng hệ thống của mình chưa biết.",
          },
          {
            note: "Worker **chết trước khi ghi SENT** và trước khi ack message trong queue.",
            msgs: [
              ["worker", "ddb", "SENT · m1", "err"],
            ],
            bad: ["worker"],
            detail: "Queue không nhận ack nên sẽ giao lại message cho worker khác. Đây là lý do không có exactly-once khi gửi ra ngoài.",
          },
          {
            note: "Worker khác nhận lại n7, thấy **SENDING đã cũ** và áp chính sách theo kênh.",
            msgs: [
              ["queue", "worker", "n7 (giao lại)"],
              ["worker", "ddb", "đọc n7: SENDING", "warn"],
              ["worker", "prov", "gửi lại n7"],
            ],
            set: { ddb: "n7 SENT" },
            detail: "Chính sách theo kênh: email và SMS chấp nhận trùng hiếm, hoặc bỏ gửi lại nếu tin đã quá TTL. Push gửi lại kèm cùng `apns-collapse-id` để máy iOS chỉ hiện một tin.",
          },
          {
            note: "Callback **delivered tới trước sent**; DB chỉ nhận trạng thái tiến lên.",
            msgs: [
              ["prov", "cb", "delivered · m1"],
              ["cb", "ddb", "DELIVERED", "ok"],
              ["prov", "cb", "sent · m1 (tới muộn)"],
              ["cb", "ddb", "bỏ: lùi trạng thái", "warn"],
            ],
            set: { ddb: "n7 DELIVERED" },
            lesson: "Callback không có thứ tự; cập nhật trạng thái phải đơn điệu và idempotent.",
            detail: "Twilio nói rõ callback trạng thái có thể tới không đúng thứ tự gửi. `UPDATE … WHERE rank(trạng thái mới) > rank(trạng thái cũ)` biến callback trùng hoặc muộn thành no-op.",
          },
          {
            note: "Hard bounce: địa chỉ vào **suppression**, các lần gửi sau bị chặn ở worker.",
            msgs: [
              ["prov", "cb", "bounce · permanent"],
              ["cb", "ddb", "FAILED + suppression", "ok"],
            ],
            set: { ddb: "n7 FAILED · addr suppressed" },
            detail: "Gửi tiếp vào địa chỉ hỏng làm tăng bounce rate và hại danh tiếng gửi của mọi team dùng chung domain. Token push bị nhà cung cấp báo hết hiệu lực cũng xoá theo cách này.",
          },
        ],
      },
    ],
  },
  deep: [
    {
      q: "Chiến dịch của một team làm OTP của team khác tới trễ?",
      bad: "Một queue FIFO chung cho mọi tin.",
      good: "Tách queue theo kênh và mức ưu tiên.",
      great: "Hàng đợi theo ưu tiên, hạn mức nhà cung cấp giữ riêng cho tin giao dịch, hạn mức theo team ở API.",
      why: {
        bad: "OTP xếp sau 10 triệu tin quảng cáo; ở 10.000 tin/s nó tới sau khoảng 17 phút, khi đã hết hạn. Một team gửi nhầm cũng chặn mọi team còn lại.",
        good: "Worker lấy queue ưu tiên cao trước, nhưng hai lớp vẫn dùng chung hạn mức gửi của nhà cung cấp. FCM mặc định 600.000 tin/phút mỗi project và trả 429 khi vượt, nên chiến dịch dùng hết thì OTP vẫn bị từ chối (https://firebase.google.com/docs/cloud-messaging/throttling-and-quotas).",
        great: "Token bucket theo nhà cung cấp chia sẵn phần cho tin giao dịch, chiến dịch chỉ dùng phần còn lại. API kiểm hạn mức từng team và trả 429 kèm `Retry-After` khi vượt, để team ồn không đẩy tải xuống queue. Team cũng chỉ được gửi loại tin mà template của họ đã đăng ký, nên không tự gắn nhãn OTP cho tin quảng cáo.",
      },
    },
    {
      q: "Làm sao không gửi trùng khi team gọi lại và worker chết giữa chừng?",
      bad: "Kiểm \"đã có chưa\" rồi mới ghi, hai bước tách rời.",
      good: "Dedup ở API bằng khoá idempotency nguyên tử.",
      great: "Dedup ở API, sổ trạng thái theo kênh ở worker, collapse id cho push; chấp nhận at-least-once.",
      why: {
        bad: "Hai request cùng khoá tới song song đều thấy \"chưa có\" và cùng tạo tin. Check-then-act không nguyên tử là race condition kinh điển.",
        good: "`SET key value NX EX 86400` chỉ thành công cho request đầu và tự hết hạn sau cửa sổ dedup (https://redis.io/docs/latest/commands/set/). Cách này chặn trùng do team gọi lại, nhưng không chặn trùng do worker chết sau khi đã gửi.",
        great: "Worker ghi SENDING trước khi gọi, SENT sau khi gọi; lần giao lại thấy SENDING thì biết có thể đã gửi. Push gửi lại cùng `apns-collapse-id` để máy chỉ hiện một tin (https://developer.apple.com/documentation/usernotifications/sending-notification-requests-to-apns). Email và SMS không có transaction chung với mình nên trùng hiếm là cái giá của at-least-once.",
      },
    },
    {
      q: "Tuỳ chọn người dùng và trần tần suất kiểm ở đâu?",
      bad: "Mỗi team tự kiểm tuỳ chọn trước khi gọi dịch vụ.",
      good: "Dịch vụ kiểm tuỳ chọn một lần lúc nhận yêu cầu.",
      great: "Kiểm lại lúc gửi, trần tần suất tính chung mọi team, giờ yên lặng thì hoãn thay vì bỏ, email có one-click unsubscribe.",
      why: {
        bad: "Hai mươi team cài hai mươi cách hiểu khác nhau về \"đã huỷ nhận\", và không team nào thấy tổng số tin một người nhận trong ngày.",
        good: "Tập trung được logic, nhưng tin chiến dịch nằm trong queue hàng chục phút. Người vừa huỷ nhận vẫn nhận tin đã vào queue trước đó.",
        great: "Worker đọc tuỳ chọn qua cache TTL ngắn ngay trước khi gửi, và đếm số tin mỗi người theo cửa sổ trượt trong Redis, tính chung mọi team. Tin rơi vào giờ yên lặng theo múi giờ người nhận được lên lịch lại, trừ tin giao dịch. Với người gửi hơn 5.000 tin/ngày, Gmail bắt email quảng cáo và email đăng ký nhận hỗ trợ one-click unsubscribe theo RFC 8058 (https://support.google.com/a/answer/81126, https://www.rfc-editor.org/rfc/rfc8058).",
      },
    },
    {
      q: "Làm sao biết tin đã tới tay người nhận?",
      bad: "Nhà cung cấp trả 200 thì coi là đã giao.",
      good: "Nhận callback từ nhà cung cấp và ghi trạng thái.",
      great: "Máy trạng thái đơn điệu, callback idempotent, dọn token hỏng và suppression theo bounce.",
      why: {
        bad: "200 chỉ nghĩa là nhà cung cấp đã nhận tin để chuyển đi. Máy tắt, số điện thoại sai hay hộp thư đầy đều xảy ra sau đó.",
        good: "Có dữ liệu giao, nhưng ghi đè thẳng thì callback tới muộn kéo DELIVERED lùi về SENT. Twilio nói callback trạng thái không đảm bảo tới đúng thứ tự (https://www.twilio.com/docs/messaging/guides/track-outbound-message-status).",
        great: "Trạng thái chỉ tiến lên theo thứ hạng, callback trùng là no-op. APNs trả 410 `Unregistered` và FCM trả `UNREGISTERED` khi token hết hiệu lực, nên xoá token đó (https://developer.apple.com/documentation/usernotifications/handling-notification-responses-from-apns, https://firebase.google.com/docs/cloud-messaging/error-codes). Suppression list của SES tự thêm địa chỉ hard bounce hoặc bị khiếu nại; soft bounce không vào, và Gmail không gửi khiếu nại cho SES, nên phải theo dõi spam rate riêng (https://docs.aws.amazon.com/ses/latest/dg/sending-email-suppression-list.html).",
      },
    },
  ],
  sims: ["queue", "idem-retry", "token-bucket", "retry-storm", "outbox"],
  tiers: [
    {
      title: "Gửi được một tin qua ba kênh",
      angle: "Thiết kế tối thiểu đúng cho một team: nhận yêu cầu, đẩy vào queue, gửi, ghi trạng thái.",
      points: [
        {
          t: "API nhận yêu cầu, trả 202 và đẩy vào queue; worker gọi nhà cung cấp.",
          why: "Nhà cung cấp chậm và hay lỗi tạm thời, nên gọi đồng bộ trong request của team làm team chờ theo. Queue tách nhận khỏi gửi. Xem Notification System.",
        },
        {
          t: "Template đăng ký trước, team chỉ gửi `templateId` và dữ liệu.",
          why: "Nội dung dựng ở dịch vụ theo ngôn ngữ và kênh, nên đổi chữ không cần team deploy lại. Template mang luôn loại tin, làm cơ sở cho kiểm tuỳ chọn.",
        },
        "Mỗi tin có bản ghi trạng thái theo kênh để trả lời được câu hỏi tin đã đi tới đâu.",
      ],
    },
    {
      title: "Chiến dịch lớn không chặn OTP",
      angle: "Tải chuyển từ từng tin lẻ sang chiến dịch hàng triệu tin chạy cùng lúc với tin giao dịch.",
      points: [
        {
          t: "Queue tách theo kênh và mức ưu tiên, worker lấy queue ưu tiên cao trước.",
          why: "Một kênh sập không kéo kênh khác, và tin giao dịch không xếp sau tin quảng cáo.",
        },
        {
          t: "Chia hạn mức nhà cung cấp: phần giữ riêng cho tin giao dịch.",
          why: "FCM mặc định 600.000 tin/phút mỗi project, khoảng 10.000 tin/s; chiến dịch 10 triệu push mất khoảng 17 phút dù dùng hết hạn mức. Không giữ phần riêng thì OTP nhận 429 cùng chiến dịch.",
        },
        {
          t: "Chiến dịch fan-out theo lô từ segment, dàn đều trong khung giờ.",
          why: "Đẩy cả 10 triệu tin một lúc làm phình queue và dồn tải vào nhà cung cấp. Lô nhỏ cũng cho phép dừng chiến dịch giữa chừng.",
        },
        {
          t: "Preference đọc qua cache, trạng thái giao ghi theo lô.",
          why: "Khoảng 7.000 sự kiện trạng thái mỗi giây; ghi từng dòng riêng lẻ làm DB thành nút cổ chai trước cả nhà cung cấp.",
        },
      ],
    },
    {
      title: "Worker chết, nhà cung cấp lỗi",
      angle: "Giờ hỏi điều gì xảy ra khi worker, nhà cung cấp hoặc callback hỏng giữa chừng.",
      points: [
        {
          t: "Dedup bằng `Idempotency-Key` ở API, sổ SENDING/SENT ở worker.",
          why: "Hai tầng bắt hai loại trùng khác nhau: team gọi lại, và worker chết sau khi đã gửi. Xem Idempotency.",
        },
        {
          t: "Retry có exponential backoff và jitter, tôn trọng `Retry-After` khi có; quá số lần thì vào DLQ.",
          why: "Retry ngay khi nhà cung cấp trả 429 hay 5xx tạo bão retry; FCM khuyên chờ ít nhất 1 phút khi vượt hạn mức. Tin hết TTL thì bỏ thay vì gửi trễ.",
        },
        {
          t: "Callback cập nhật trạng thái đơn điệu, trùng hay muộn đều vô hại.",
          why: "Callback có thể tới trùng hoặc không đúng thứ tự, nên ghi đè thẳng sẽ làm trạng thái lùi.",
        },
        {
          t: "Email và SMS có nhà cung cấp dự phòng, chuyển khi tỉ lệ lỗi vượt ngưỡng.",
          why: "Một nhà cung cấp sự cố thì OTP qua SMS ngừng hẳn. Chuyển nhà cung cấp phải dùng cùng notificationId để không đếm hai tin.",
        },
      ],
    },
    {
      title: "Ai được gửi gì, cho ai",
      angle: "Từ gửi đúng và bền sang chống lạm dụng, giữ uy tín gửi chung và quan sát được theo team.",
      points: [
        {
          t: "Team xác thực bằng danh tính service, chỉ gửi template và loại tin đã được duyệt.",
          why: "Không kiểm loại tin thì team có thể gắn nhãn giao dịch cho quảng cáo để vượt huỷ nhận và giờ yên lặng.",
        },
        {
          t: "Email có SPF, DKIM, DMARC và one-click unsubscribe; giữ spam rate dưới 0,3%.",
          why: "Gmail yêu cầu những điều này với người gửi hơn 5.000 tin/ngày; one-click unsubscribe áp cho email quảng cáo và email đăng ký nhận. Một team gửi bừa làm hỏng danh tiếng domain của mọi team.",
        },
        {
          t: "Event chỉ mang id, dữ liệu cá nhân lấy lúc dựng nội dung.",
          why: "Queue và log không chứa số điện thoại hay email, nên lộ log không lộ dữ liệu người dùng.",
        },
        {
          t: "Metric theo team và kênh: độ trễ p99, tỉ lệ lỗi, tin bị chặn; có nút dừng chiến dịch.",
          why: "Khi người dùng kêu bị spam, cần biết ngay team nào gửi và dừng được chỉ chiến dịch đó.",
        },
      ],
    },
    {
      title: "Thêm kênh mới, giảm tin thừa",
      angle: "Hệ thống đã chạy ổn; giờ là thêm kênh không sửa lõi và giảm số tin phải trả phí.",
      points: [
        {
          t: "Mỗi kênh là một adapter sau cùng một interface gửi và nhận callback.",
          why: "Thêm kênh chat hay in-app chỉ là adapter mới; dedup, tuỳ chọn và hạn mức dùng lại nguyên.",
        },
        {
          t: "Gộp tin cùng loại thành bản tin tóm tắt theo giờ hoặc ngày.",
          why: "Mười thông báo bình luận gộp thành một giảm tải nhà cung cấp và giảm người dùng tắt hẳn thông báo.",
        },
        {
          t: "Chuỗi dự phòng kênh: push trước, SMS chỉ khi push không tới trong hạn.",
          why: "SMS tính phí theo từng tin nên chỉ dùng khi thật cần. Đổi lại phải chờ hết hạn push trước khi gửi SMS.",
        },
        {
          t: "Tính số tin theo team và giữ lịch sử giao theo tầng nóng, lạnh.",
          why: "Báo số tin cho từng team làm chi phí hiện rõ; 3 TB lịch sử 30 ngày ít khi đọc nên chuyển sang kho rẻ hơn sau vài ngày.",
        },
      ],
    },
  ],
});
