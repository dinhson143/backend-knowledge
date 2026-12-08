BK.topic({
  id: "email-deliverability",
  track: "sd",
  section: "sd-patterns",
  title: "Email Deliverability: SPF, DKIM, DMARC",
  goal: "Gửi email từ backend vào inbox: xác thực domain, xử lý bounce, tách luồng gửi",
  needs: ["notification-system"],
  tldr: {
    t: "Email vào inbox nhờ ba thứ: **domain được xác thực** (SPF, DKIM, DMARC aligned), **danh sách sạch** nhờ suppression bounce và complaint, **reputation** của domain và IP được giữ.",
    why: "Gmail và Yahoo bắt mọi người gửi có SPF hoặc DKIM, giữ spam rate dưới 0,3%; người gửi bulk phải có thêm DMARC và one-click unsubscribe (https://support.google.com/a/answer/81126, https://senders.yahooinc.com/best-practices/). Thiếu một phần thì mail bị đưa vào spam hoặc bị từ chối.",
  },
  story: {
    problem: "Đợt marketing gửi vào danh sách cũ, bounce và complaint tăng, email reset mật khẩu cùng domain cũng rơi vào spam.",
    idea: "Xác thực domain, tự động chặn địa chỉ bounce cứng và complaint, tách transactional khỏi marketing.",
    tradeoff: "Thêm bản ghi DNS, webhook sự kiện và kho suppression phải giữ; tăng volume phải chờ warm-up.",
  },
  diagrams: [
    {
      src: "content/svg/email-deliverability-auth-path.svg",
      caption: "Một email từ `example.com`: app kiểm suppression, ESP ký DKIM, receiver tra SPF, DKIM, DMARC trong DNS rồi quyết định inbox, spam hay từ chối; bounce và complaint quay về suppression.",
      source: "https://www.rfc-editor.org/info/rfc9989",
    },
  ],
  table: {
    head: ["Cơ chế", "Chứng minh gì", "Hay hỏng khi"],
    rows: [
      {
        cells: ["**SPF**: TXT ở domain liệt kê IP được gửi", "IP gửi được phép dùng domain trong MAIL FROM (Return-Path).", "Quá 10 DNS lookup hoặc mail bị forward."],
        why: "SPF kiểm MAIL FROM và HELO, không kiểm header From người dùng thấy (RFC 7208 §2.2–2.4). Các `include`, `a`, `mx`, `ptr`, `exists`, `redirect` tính chung trần 10 cho cả lần đánh giá; vượt thì kết quả là `permerror` (§4.6.4). Mỗi ESP thêm một `include` nên domain dùng nhiều dịch vụ dễ vượt (https://www.rfc-editor.org/rfc/rfc7208.html).",
      },
      {
        cells: ["**DKIM**: chữ ký trên header và body", "Domain `d=` nhận trách nhiệm và nội dung chưa bị sửa.", "Trung gian sửa body hoặc header đã ký."],
        why: "Public key nằm ở TXT `<selector>._domainkey.<domain>`, header From bắt buộc nằm trong `h=` (RFC 6376 §3.6.2.1, §5.4). Mailing list thêm footer hay chuyển 8-bit sang 7-bit làm chữ ký hỏng (§3.4, §5.3). Bản thân DKIM không đòi `d=` khớp From (https://www.rfc-editor.org/rfc/rfc6376.html).",
      },
      {
        cells: ["**DMARC**: TXT ở `_dmarc.<domain>`", "Domain trong From khớp domain của SPF hoặc DKIM đã pass.", "ESP gửi bằng Return-Path và `d=` của chính họ."],
        why: "Chỉ cần một trong hai pass với domain aligned; relaxed (mặc định) chấp nhận cùng organizational domain, strict đòi khớp hẳn (RFC 9989 §3.2.10). Policy `p=` là `none`, `quarantine`, `reject`; `rua` nhận báo cáo aggregate (§4.7). RFC 9989 (5/2026) thay RFC 7489 và 9091, bỏ thẻ `pct` (https://www.rfc-editor.org/info/rfc9989).",
      },
    ],
  },
  sections: [
    {
      title: "Một email đi qua ba lần kiểm",
      flow: true,
      points: [
        {
          t: "**Kiểm suppression** — app bỏ địa chỉ đã hard bounce hoặc complaint ngay trước khi gửi.",
          why: "Gửi lại vào địa chỉ hard bounce làm bounce rate tăng; SES review tài khoản khi bounce rate từ 5% (https://docs.aws.amazon.com/ses/latest/dg/faqs-enforcement.html). List dùng chung cho mọi service gửi mail.",
        },
        {
          t: "**ESP ký và gửi** — DKIM `d=example.com`, MAIL FROM là `bounce.example.com`.",
          why: "Mặc định nhiều ESP ký bằng domain của họ, nên DMARC fail dù SPF và DKIM pass. Custom MAIL FROM và DKIM bằng domain của bạn là điều kiện để aligned.",
        },
        {
          t: "**Receiver kiểm SPF** — IP gửi có nằm trong TXT của domain MAIL FROM không.",
          why: "SPF kiểm MAIL FROM và HELO, không kiểm header From người dùng thấy (https://www.rfc-editor.org/rfc/rfc7208.html). Mail bị forward đổi IP gửi nên SPF fail.",
        },
        {
          t: "**Receiver kiểm DKIM** — lấy public key ở `s2026._domainkey.example.com`, kiểm chữ ký header và body.",
          why: "Chữ ký đúng chứng minh domain `d=` nhận trách nhiệm và nội dung chưa bị sửa (https://www.rfc-editor.org/rfc/rfc6376.html). DKIM sống sót qua forward nếu không ai sửa nội dung.",
        },
        {
          t: "**Receiver áp DMARC** — From phải khớp domain của SPF hoặc DKIM đã pass, rồi áp `p=`.",
          why: "Chỉ cần một trong hai pass với domain aligned; relaxed chấp nhận cùng organizational domain (https://www.rfc-editor.org/info/rfc9989). Không aligned thì receiver làm theo `none`, `quarantine` hoặc `reject`.",
        },
        {
          t: "**Phản hồi quay về** — hard bounce và complaint đưa địa chỉ vào suppression.",
          why: "Mã `5.x.x` là lỗi vĩnh viễn nên gửi lại vô ích (RFC 3463). Complaint nghĩa là người nhận không muốn mail: ngừng mọi mail không bắt buộc tới địa chỉ đó.",
        },
      ],
    },
    {
      title: "Bản ghi DNS và header tối thiểu",
      code: {
        lang: "text",
        lines: [
          ["bounce.example.com.  TXT \"v=spf1 include:_spf.esp.example -all\"", "SPF đặt ở domain MAIL FROM, không nhất thiết là domain From."],
          ["s2026._domainkey.example.com.  TXT \"v=DKIM1; k=rsa; p=MIIB...\"", "Đổi key bằng selector mới, giữ key cũ tới khi hết mail đang bay."],
          ["_dmarc.example.com.  TXT \"v=DMARC1; p=none; rua=mailto:dmarc@example.com\"", "Bắt đầu bằng p=none để thu báo cáo."],
          "",
          ["List-Unsubscribe: <https://example.com/u/OPAQUE_TOKEN>", "Token xác định người nhận và list, khó đoán."],
          ["List-Unsubscribe-Post: List-Unsubscribe=One-Click", "Cả hai header phải nằm trong h= của DKIM."],
        ],
      },
    },
    {
      title: "Bật DMARC mà không chặn mail thật",
      flow: true,
      points: [
        {
          t: "**Kê mọi nguồn gửi** bằng domain của bạn: app, ESP marketing, CRM, helpdesk.",
          why: "Nguồn nào bị quên sẽ fail DMARC khi policy siết lại. Báo cáo aggregate ở bước sau giúp tìm nguồn còn sót.",
        },
        {
          t: "**Cấu hình SPF và DKIM aligned** cho từng nguồn: custom MAIL FROM hoặc DKIM `d=` của bạn.",
          why: "Mặc định nhiều ESP ký bằng domain của họ, nên SPF và DKIM pass mà DMARC vẫn fail vì không aligned. Gmail đòi From khớp domain SPF hoặc DKIM với người gửi bulk (https://support.google.com/a/answer/81126).",
        },
        {
          t: "**Publish `p=none` kèm `rua`** rồi đọc báo cáo aggregate.",
          why: "`p=none` không đổi cách xử lý mail nhưng receiver gửi báo cáo theo IP nguồn và kết quả SPF, DKIM (RFC 9990, https://www.rfc-editor.org/info/rfc9990). Gmail chấp nhận `p=none` cho yêu cầu bulk sender.",
        },
        {
          t: "**Sửa nguồn chưa aligned**, chuyển forward và mailing list sang dựa vào DKIM.",
          why: "Forward đổi IP gửi nên SPF fail, còn DKIM sống sót nếu nội dung không bị sửa. Vì vậy mọi nguồn nên có DKIM aligned, không chỉ SPF.",
        },
        {
          t: "**Nâng dần lên `quarantine` rồi `reject`** khi báo cáo sạch.",
          why: "`reject` bảo receiver từ chối mail không aligned, chặn kẻ giả domain của bạn để phishing. Receiver vẫn có thể lệch khỏi policy, ví dụ với mail qua forward (RFC 9989 §5.3.6).",
        },
      ],
    },
    {
      title: "Phản hồi sau khi gửi",
      table: {
        head: ["Tín hiệu", "Nhận biết", "Backend làm gì"],
        rows: [
          {
            cells: ["**Hard bounce**", "Mã `5.x.x`, ví dụ `5.1.1` mailbox không tồn tại.", "Đưa vào suppression ngay, không gửi lại."],
            why: "Lớp 5 là lỗi vĩnh viễn: gửi lại y nguyên sẽ không thành (RFC 3463 §2). SES review tài khoản khi bounce rate từ 5%, có thể tạm dừng gửi từ 10%, chỉ tính hard bounce (https://docs.aws.amazon.com/ses/latest/dg/faqs-enforcement.html).",
          },
          {
            cells: ["**Soft bounce**", "Mã `4.x.x`, ví dụ `4.2.2` hộp thư đầy.", "Retry có backoff, tự đặt ngưỡng lần fail liên tiếp."],
            why: "Lớp 4 là lỗi tạm: gửi lại sau có thể thành (RFC 3463 §2). Suppression list của SES chỉ tự thêm hard bounce, không thêm soft bounce (https://docs.aws.amazon.com/ses/latest/dg/sending-email-suppression-list.html), nên ngưỡng cho soft bounce kéo dài là chính sách của bạn.",
          },
          {
            cells: ["**Complaint**", "Người nhận bấm Spam, báo về qua feedback loop.", "Ngừng mọi mail không bắt buộc tới địa chỉ đó."],
            why: "AWS khuyên không gửi cả mail xác nhận huỷ (https://docs.aws.amazon.com/ses/latest/dg/faqs-enforcement.html). Gmail không gửi complaint data cho SES, nên spam rate Gmail chỉ xem được ở Postmaster Tools (https://docs.aws.amazon.com/ses/latest/dg/sending-email-suppression-list.html).",
          },
          {
            cells: ["**Unsubscribe**", "POST one-click hoặc link trong body.", "Bỏ khỏi list đó trong 48 giờ."],
            why: "Google khuyên xử lý trong 48 giờ (https://support.google.com/a/answer/14229414), Yahoo đòi trong 2 ngày (https://senders.yahooinc.com/best-practices/).",
          },
        ],
      },
    },
  ],
  points: [
    {
      t: "**Tách transactional khỏi marketing**: địa chỉ From, IP hoặc pool và luồng gửi riêng.",
      why: "Gmail khuyên dùng IP khác nhau cho từng loại khi có nhiều IP, cùng loại mail dùng cùng From, và không trộn quảng cáo vào biên lai (https://support.google.com/a/answer/81126). Complaint của đợt marketing khi đó không kéo email reset mật khẩu xuống.",
    },
    {
      t: "**Bulk sender tính theo primary domain**, đổi subdomain không thoát ngưỡng 5.000 mail mỗi ngày.",
      why: "Mail từ `promotions.example.com` cộng chung với `example.com`. Đã vượt một lần là bulk sender vĩnh viễn (https://support.google.com/a/answer/14229414).",
    },
    {
      t: "**One-click unsubscribe là POST**, endpoint không cần cookie, không redirect.",
      why: "Phần mềm chống spam tự fetch URL trong header, nên huỷ theo GET sẽ huỷ nhầm người không bấm (RFC 8058 §1). Request không mang cookie hay auth, server không được trả redirect (§3.1). Nguồn: https://www.rfc-editor.org/rfc/rfc8058.html. Gmail chỉ đòi one-click cho mail marketing, không cho mail giao dịch như reset mật khẩu (https://support.google.com/a/answer/14229414).",
    },
    {
      t: "**Suppression list dùng chung** cho mọi service gửi mail, kiểm ngay trước khi gửi.",
      why: "Service A ghi nhận bounce mà service B không biết thì B vẫn gửi và đẩy bounce rate lên. SES không tính mail tới địa chỉ trong account-level suppression list vào bounce rate (https://docs.aws.amazon.com/ses/latest/dg/sending-email-suppression-list.html).",
    },
    {
      t: "**IP mới phải warm-up**: tăng volume dần, gửi trước cho người dùng tương tác nhiều.",
      why: "Provider nghi IP chưa có lịch sử nên đưa vào spam hoặc chặn. AWS nói mất khoảng 2 tới 6 tuần tuỳ provider; auto warm-up của SES kéo dài 45 ngày (https://docs.aws.amazon.com/ses/latest/dg/dedicated-ip-warming.html).",
    },
    {
      t: "**Gửi đều, không dồn đột biến**; gặp deferral thì giảm tốc.",
      why: "Gmail khuyên gửi tốc độ ổn định, gặp bounce hoặc deferral thì giảm volume rồi tăng lại chậm; lỗi `4.7.28` thì dừng ít nhất 10 phút (https://support.google.com/a/answer/81126).",
    },
    {
      t: "**Theo dõi spam rate dưới 0,1%**, không để chạm 0,3%.",
      why: "0,3% là trần bắt buộc của Gmail và Yahoo; Google khuyên giữ dưới 0,1% (https://support.google.com/a/answer/81126). SES review tài khoản khi complaint rate từ 0,1% và có thể dừng gửi từ 0,5% (https://docs.aws.amazon.com/ses/latest/dg/faqs-enforcement.html).",
    },
  ],
  tips: [
    "Khi thiết kế notification, nói rõ email OTP đi luồng transactional riêng với marketing và có suppression dùng chung.",
    "Email vào spam thì mở báo cáo DMARC aggregate và Postmaster Tools trước khi sửa nội dung mail.",
  ],
  cards: [
    [
      "SPF và DKIM đều pass, vì sao DMARC vẫn fail?",
      "Cả hai pass cho domain của ESP, không khớp domain trong header From nên không aligned.",
    ],
    [
      "Vì sao one-click unsubscribe dùng POST thay cho GET?",
      "Bộ lọc spam tự fetch URL trong header; GET sẽ huỷ đăng ký người không hề bấm.",
    ],
    [
      "Soft bounce xử lý khác hard bounce thế nào?",
      "Hard bounce (5.x.x) suppress ngay. Soft bounce (4.x.x) retry có backoff, chỉ suppress khi fail kéo dài theo ngưỡng của bạn.",
    ],
  ],
  related: ["queue"],
});
