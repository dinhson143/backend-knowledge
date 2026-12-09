BK.topic({
  id: "security-incident-response",
  track: "sd",
  section: "sd-core",
  title: "Security Incident Response",
  goal: "Giữ bằng chứng, cô lập, thu hồi credential bị lộ và thông báo đúng hạn khi bị xâm nhập",
  needs: ["incident-response", "secrets-management"],
  tldr: {
    t: "Sự cố bảo mật có **kẻ tấn công còn hoạt động**. Thứ tự: giữ bằng chứng, **cô lập**, **thu hồi credential** cả phiên đã cấp, xoá điểm bám, khôi phục sạch, thông báo.",
    why: "NIST SP 800-61 Rev. 3 (tháng 4/2025) thay vòng bốn pha cũ bằng sáu function của CSF 2.0; Detect, Respond, Recover là phần phản ứng (https://nvlpubs.nist.gov/nistpubs/SpecialPublications/NIST.SP.800-61r3.pdf). Sửa nhanh kiểu sự cố availability, như restart hay restore, xoá luôn dấu vết cần để biết kẻ tấn công đã vào đâu. Vai trò chỉ huy và postmortem dùng chung với sự cố thường. Xem Incident Response & Postmortem.",
  },
  story: {
    problem: "Access key lộ trên repo công khai; đội lo xoá commit trước, kẻ tấn công đã kịp lấy phiên tạm và tạo thêm user.",
    idea: "Làm theo thứ tự cố định: giữ bằng chứng, cô lập, thu hồi mọi credential và phiên, xoá điểm bám, rồi khôi phục.",
    tradeoff: "Giữ bằng chứng và tìm hết phạm vi làm chậm khôi phục; cô lập rộng tay làm gián đoạn cả user hợp lệ.",
  },
  diagrams: [
    {
      src: "content/svg/security-incident-response-order.svg",
      caption: "Bảy bước xử lý sự cố bảo mật theo thứ tự cố định, từ ước phạm vi và giữ bằng chứng tới khôi phục từ nguồn sạch và báo cáo.",
      source: "https://nvlpubs.nist.gov/nistpubs/SpecialPublications/NIST.SP.800-61r3.pdf",
    },
  ],
  sections: [
    {
      title: "Từ phát hiện tới đóng sự cố",
      flow: true,
      points: [
        {
          t: "**Ước phạm vi** — tìm dấu hiệu xâm nhập trên host bị nhắm và cả host khác có thể bị lan tới.",
          why: "NIST RS.AN-08 coi ước độ lớn sự cố là một trong những việc khó nhất. Nó khuyên tìm indicator of compromise (IoC, dấu hiệu bị xâm nhập) và cơ chế bám trụ trên mọi mục tiêu tiềm năng (https://nvlpubs.nist.gov/nistpubs/SpecialPublications/NIST.SP.800-61r3.pdf). Sửa một host mà bỏ sót host khác thì kẻ tấn công quay lại qua chỗ còn lại.",
        },
        {
          t: "**Giữ bằng chứng** theo độ bay hơi: memory, process, kết nối mạng trước, disk sau.",
          why: "RFC 3227 xếp thứ tự thu: register và cache, bảng route và process và memory, file system tạm, disk, log từ xa, cấu hình vật lý và topology mạng, archive. Nó khuyên không tắt máy trước khi thu xong và không tin chương trình trên máy bị xâm nhập (https://www.rfc-editor.org/rfc/rfc3227). NIST RS.AN-07 yêu cầu giữ toàn vẹn và nguồn gốc dữ liệu thu được.",
        },
        {
          t: "**Cô lập** host hoặc container: cắt mạng, rút khỏi traffic, nhưng chưa xoá.",
          why: "NIST RS.MI-01 định nghĩa containment là ngăn sự cố lan rộng, ví dụ chuyển máy sang mạng cách ly hay dừng container nhiễm (https://nvlpubs.nist.gov/nistpubs/SpecialPublications/NIST.SP.800-61r3.pdf). Dừng container làm mất memory của nó, nên cần thu memory trước nếu phải biết process đã chạy gì.",
        },
        {
          t: "**Thu hồi credential** bị lộ: đổi secret và vô hiệu cả phiên tạm đã cấp từ nó.",
          why: "Temporary credentials của AWS dùng được tới khi hết hạn, từ 900 giây tới 36 giờ; muốn chặn phải đổi quyền của user hoặc role (https://docs.aws.amazon.com/IAM/latest/UserGuide/id_credentials_temp_control-access_disable-perms.html). Chỉ đổi mật khẩu hay key thì phiên đang mở vẫn gọi API được.",
        },
        {
          t: "**Xoá điểm bám** — gỡ malware, khoá account bị chiếm, vá mọi lỗ hổng bị khai thác.",
          why: "NIST RS.MI-02 gọi đây là eradication: loại cơ chế bám trụ và đường vào, sau khi đã xác định mọi host và service bị ảnh hưởng (https://nvlpubs.nist.gov/nistpubs/SpecialPublications/NIST.SP.800-61r3.pdf). Thiếu bước này thì khôi phục xong lại bị vào qua cùng lỗ.",
        },
        {
          t: "**Khôi phục từ nguồn sạch**: image hoặc backup đã kiểm IoC, rồi theo dõi sát.",
          why: "NIST RC.RP-03 yêu cầu kiểm IoC và toàn vẹn của backup trước khi restore; RC.RP-05 yêu cầu sửa nguyên nhân gốc trước khi đưa lại production. Với kẻ tấn công rất tinh vi, có thể phải thay cả phần cứng của mọi hệ thống bị xâm nhập (https://nvlpubs.nist.gov/nistpubs/SpecialPublications/NIST.SP.800-61r3.pdf).",
        },
        {
          t: "**Thông báo và chốt sự cố**: báo cơ quan quản lý, người bị ảnh hưởng theo luật, viết after-action report.",
          why: "NIST RS.CO-02 yêu cầu thông báo theo luật của ngành, nơi đặt hệ thống và nơi khách hàng ở. GDPR Điều 33 buộc báo cơ quan giám sát không chậm trễ, nếu được thì trong 72 giờ từ lúc biết vi phạm dữ liệu cá nhân (https://eur-lex.europa.eu/legal-content/EN/TXT/HTML/?uri=CELEX:32016R0679). Xem Privacy Engineering & GDPR.",
        },
      ],
    },
    {
      title: "Mô hình cũ và CSF 2.0",
      intro: "Nhiều tài liệu vẫn dùng bốn pha của Rev. 2; Rev. 3 ánh xạ chúng sang các function của CSF 2.0.",
      table: {
        head: ["Pha trong Rev. 2", "Function CSF 2.0 tương ứng"],
        rows: [
          ["Preparation", "Govern, Identify, Protect"],
          ["Detection & Analysis", "Detect, cộng Improvement của Identify"],
          ["Containment, Eradication & Recovery", "Respond, Recover, cộng Improvement của Identify"],
          {
            cells: ["Post-Incident Activity", "Improvement (ID.IM) của Identify"],
            why: "Rev. 3 bỏ vòng tròn vì sự cố nay thường kéo dài hàng tuần và bài học nên chia sẻ ngay khi thấy, không đợi khôi phục xong (Bảng 1, https://nvlpubs.nist.gov/nistpubs/SpecialPublications/NIST.SP.800-61r3.pdf).",
          },
        ],
      },
    },
    {
      title: "Thu hồi theo loại credential",
      table: {
        head: ["Credential", "Thu hồi thế nào", "Bẫy"],
        rows: [
          {
            cells: ["Role AWS bị lộ phiên", "Revoke active sessions: IAM gắn policy `AWSRevokeOlderSessions`", "User assume lại role sau đó vẫn được"],
            why: "Policy deny mọi phiên assume trước thời điểm revoke cộng khoảng 30 giây; phiên mới sau đó không bị chặn, nên phải khoá luôn đường assume nếu kẻ tấn công còn quyền đó (https://docs.aws.amazon.com/IAM/latest/UserGuide/id_roles_use_revoke-sessions.html).",
          },
          {
            cells: ["Access key của IAM user", "Tắt key, rồi deny theo `aws:userid` hoặc `aws:TokenIssueTime`", "Chỉ tắt key mà không đổi quyền"],
            why: "Deny theo `aws:userid` của user chặn cả phiên tạo bằng `GetSessionToken`. `aws:TokenIssueTime` chỉ có trong request ký bằng credential tạm, nên không chặn key dài hạn (https://docs.aws.amazon.com/IAM/latest/UserGuide/id_credentials_temp_control-access_disable-perms.html).",
          },
          {
            cells: ["Secret commit lên git", "Thu hồi ở nhà cung cấp trước, viết lại lịch sử sau nếu cần", "Xoá commit không làm secret hết hiệu lực"],
            why: "GitHub khuyên xoay credential ngay khi có cảnh báo, và gọi viết lại lịch sử là tốn công, thường không cần nếu đã thu hồi (https://docs.github.com/en/code-security/secret-scanning/introduction/about-secret-scanning).",
          },
          {
            cells: ["Khoá ký token", "Gỡ khoá khỏi JWKS và ép đăng nhập lại", "Token ký bằng khoá cũ còn hạn vẫn được verifier chấp nhận"],
            why: "Verifier tin mọi khoá còn trong bản JWKS nó đã cache, nên phải gỡ khoá rồi chờ cache làm mới. Xem Signing Key Rotation & JWKS.",
          },
        ],
      },
    },
    {
      title: "Bẫy khi phản ứng",
      points: [
        {
          t: "**Restart hoặc restore ngay** xoá memory và file tạm, mất dấu kẻ tấn công đã làm gì.",
          why: "RFC 3227 cảnh báo kẻ tấn công có thể sửa script khởi động hay tắt máy để xoá bằng chứng (https://www.rfc-editor.org/rfc/rfc3227). Không biết đường vào thì không biết phải vá gì.",
        },
        {
          t: "**Theo dõi kẻ tấn công trong sandbox** để lấy thêm bằng chứng thì phải được pháp chế duyệt trước.",
          why: "NIST nói cách này hoãn containment, và kẻ tấn công có thể leo quyền hay chiếm thêm hệ thống trong lúc chờ (https://nvlpubs.nist.gov/nistpubs/SpecialPublications/NIST.SP.800-61r3.pdf).",
        },
        {
          t: "**Restore từ backup chưa kiểm** có thể đưa backdoor quay lại production.",
          why: "Backup chụp sau thời điểm bị xâm nhập chứa luôn điểm bám. NIST RC.RP-03 yêu cầu kiểm IoC trên tài sản dùng để khôi phục trước khi dùng (https://nvlpubs.nist.gov/nistpubs/SpecialPublications/NIST.SP.800-61r3.pdf).",
        },
      ],
    },
    {
      title: "Chặn mọi phiên tạm cấp trước một thời điểm",
      intro: "Policy mẫu trong tài liệu IAM; gắn vào role hoặc user, đổi thời điểm thành lúc phát hiện lộ.",
      code: {
        lang: "json",
        lines: [
          "{",
          "  \"Version\": \"2012-10-17\",",
          "  \"Statement\": {",
          "    \"Effect\": \"Deny\",",
          "    \"Action\": \"*\",",
          "    \"Resource\": \"*\",",
          "    \"Condition\": {",
          ["      \"DateLessThan\": {\"aws:TokenIssueTime\": \"2014-05-07T23:47:00Z\"}", "phiên cấp trước mốc này bị deny"],
          "    }",
          "  }",
          "}",
        ],
      },
    },
  ],
  tips: [
    {
      t: "Hỏi \"key bị lộ thì làm gì\": thu hồi cả phiên đã cấp, tra audit log xem key gọi gì, rồi dọn git.",
      why: "Câu \"đổi key\" bỏ sót hai phần người phỏng vấn chờ: phiên tạm chỉ bị chặn khi đổi quyền của user hoặc role, và phạm vi thiệt hại chỉ biết qua audit log như CloudTrail.",
    },
  ],
  cards: [
    [
      "Vì sao không restart ngay máy nghi bị xâm nhập?",
      "Restart xoá memory, process và file tạm: mất bằng chứng về đường vào. RFC 3227 khuyên thu bằng chứng xong mới tắt máy.",
    ],
    [
      "Đã tắt access key AWS bị lộ, vì sao vẫn phải đổi quyền?",
      "Temporary credentials đã cấp dùng được tới khi hết hạn; AWS yêu cầu đổi quyền của user hoặc role, như deny theo `aws:userid`, để chặn chúng.",
    ],
    [
      "GDPR cho bao lâu để báo cơ quan giám sát về vi phạm dữ liệu cá nhân?",
      "Không chậm trễ, nếu được thì trong 72 giờ từ lúc biết; trễ hơn phải kèm lý do.",
    ],
  ],
});
