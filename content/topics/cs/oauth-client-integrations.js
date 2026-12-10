BK.topic({
  id: "oauth-client-integrations",
  track: "cs",
  section: "cs-security",
  title: "OAuth client: tích hợp API bên thứ ba",
  goal: "Giữ refresh token của bên thứ ba an toàn, refresh không đua và xử lý kết nối chết",
  needs: ["auth", "api-key-lifecycle", "sec-webhook-signing"],
  tldr: {
    t: "Backend gọi API bên thứ ba thay mặt user thì mỗi **kết nối** có vòng đời: refresh token **mã hoá trong vault**, refresh dưới lock, `invalid_grant` thì báo user kết nối lại.",
    why: "Bài Authentication & Authorization nói về phía server cấp token; bài này nhìn từ phía client giữ hàng nghìn refresh token của người khác. Refresh token là credential sống lâu: Google bảo lưu nó trong \"secure long-term storage\" và dùng tiếp khi còn hiệu lực (https://developers.google.com/identity/protocols/oauth2). Token có thể chết bất cứ lúc nào vì lý do nằm ngoài hệ thống của bạn.",
  },
  story: {
    problem: "Hai worker cùng refresh một token; provider thu hồi cả chuỗi token và lịch của user ngừng đồng bộ mà không ai hay.",
    idea: "Mỗi kết nối là một bản ghi có trạng thái; refresh qua lock, ghi bằng compare-and-set, báo user khi cần cấp quyền lại.",
    tradeoff: "Phải vận hành thêm một kho credential mã hoá, một lock theo kết nối và một luồng thông báo kết nối lại.",
  },
  diagrams: [
    {
      src: "content/svg/oauth-client-integrations.svg",
      caption: "Backend lấy refresh token qua authorization code và PKCE, mã hoá vào token vault, refresh dưới lock rồi ghi bằng compare-and-set, và chuyển kết nối sang needs_reauth khi gặp invalid_grant.",
      source: "https://www.rfc-editor.org/rfc/rfc9700",
    },
  ],
  sections: [
    {
      title: "Vòng đời một kết nối",
      intro: "Bảy bước từ lúc user bấm \"Kết nối\" tới lúc phải cấp quyền lại. Ba bước đầu là OAuth chuẩn; bốn bước sau backend tự vận hành.",
      flow: true,
      points: [
        {
          t: "**Chuyển user tới /authorize** — gửi `state` ngẫu nhiên, `code_challenge` của PKCE và chỉ những scope cần ngay lúc đó.",
          why: "RFC 9700 §2.3 yêu cầu quyền của access token giới hạn ở mức tối thiểu (https://www.rfc-editor.org/rfc/rfc9700). Cần thêm quyền sau này thì xin thêm: Google gọi là incremental authorization, gửi `include_granted_scopes=true` để token mới phủ cả scope đã cấp trước (https://developers.google.com/identity/protocols/oauth2/web-server#incrementalAuth). Muốn có refresh token phải xin rõ: Google dùng `access_type=offline`, Microsoft dùng scope `offline_access` (https://learn.microsoft.com/en-us/entra/identity-platform/scopes-oidc).",
        },
        {
          t: "**Nhận callback và so `state`** — `state` trả về phải khớp giá trị đã gắn vào session của chính trình duyệt đó.",
          why: "RFC 9700 §2.1 bắt client chống CSRF: dùng PKCE nếu server hỗ trợ, nếu không thì token một lần trong `state` (https://www.rfc-editor.org/rfc/rfc9700). RFC 6749 §10.12 đòi giá trị này gắn với trạng thái đã xác thực của user-agent, ví dụ session cookie (https://www.rfc-editor.org/rfc/rfc6749). Thiếu bước này, kẻ tấn công gắn tài khoản Google của họ vào tài khoản của nạn nhân.",
        },
        {
          t: "**Đổi code lấy token** — backend gửi code, `code_verifier` và client secret tới /token, nhận access token và refresh token.",
          why: "Với confidential client như backend, RFC 9700 §2.1.1 khuyến nghị (RECOMMENDED) PKCE; public client thì bắt buộc (https://www.rfc-editor.org/rfc/rfc9700). Cơ chế PKCE: xem Authentication & Authorization. Google chỉ trả `refresh_token` ở lần cấp quyền đầu; muốn lấy lại phải gửi `prompt=consent` (https://developers.google.com/identity/protocols/oauth2/web-server).",
        },
        {
          t: "**Mã hoá, lưu vào token vault** — refresh token được mã hoá theo field, lưu theo tenant, user và provider, kèm trạng thái và version.",
          why: "Envelope encryption: một DEK mã hoá dữ liệu, KEK trong KMS bọc DEK và không bao giờ rời KMS, DB chỉ giữ DEK đã bọc (https://docs.cloud.google.com/kms/docs/envelope-encryption). Cách làm chi tiết: xem Field-Level Encryption & Tokenization. Tách vault khỏi DB nghiệp vụ để bản dump hay log của DB nghiệp vụ không chứa token.",
        },
        {
          t: "**Refresh dưới lock, ghi bằng compare-and-set** — mỗi kết nối chỉ một worker refresh tại một thời điểm, và chỉ ghi token mới nếu version chưa đổi.",
          why: "RFC 6749 §6: khi server cấp refresh token mới, client MUST bỏ token cũ và thay bằng token mới (https://www.rfc-editor.org/rfc/rfc6749). Hai worker cùng refresh thì một bên cầm token đã bị thay; hậu quả tuỳ provider (xem mục \"Race condition khi refresh\" bên dưới). Lock theo kết nối: xem Distributed Lock.",
        },
        {
          t: "**Gọi API bằng access token** — access token cũ hết hạn thì quay lại bước refresh, không xin user cấp quyền lại.",
          why: "Refresh chủ động khi access token sắp hết hạn tránh được một vòng request thất bại, nhưng vẫn phải đi qua lock của bước trước. Mỗi kết nối gọi API như một client riêng, nên đếm và giới hạn tần suất theo từng kết nối: xem Outbound Throttling cho API Ngoài.",
        },
        {
          t: "**Gặp `invalid_grant` thì dừng retry** — chuyển kết nối sang `needs_reauth` và báo user kết nối lại.",
          why: "RFC 6749 §5.2: `invalid_grant` nghĩa là grant hoặc refresh token không hợp lệ, hết hạn hay đã bị thu hồi (https://www.rfc-editor.org/rfc/rfc6749). Google khuyên xác thực lại user và xin đồng ý để có token mới (https://developers.google.com/identity/protocols/oauth2/web-server). Retry mãi chỉ đốt quota và che lỗi; trạng thái `needs_reauth` cho UI biết phải hiện nút \"Kết nối lại\".",
        },
      ],
    },
    {
      title: "Vì sao kết nối chết lặng lẽ",
      intro: "Refresh token hết hiệu lực vì những sự kiện xảy ra ở phía provider hay phía user. Backend chỉ biết khi lần refresh tiếp theo nhận `invalid_grant`.",
      table: {
        head: ["Nguyên nhân", "Điều cần làm"],
        rows: [
          {
            cells: ["User thu hồi quyền của app trong trang tài khoản của provider.", "Đánh dấu `needs_reauth`, xoá token, chờ user kết nối lại."],
            why: "Google liệt kê đây là một lý do khiến refresh token ngừng hoạt động (https://developers.google.com/identity/protocols/oauth2). Đăng ký sự kiện thu hồi để biết sớm thay vì đợi lần refresh sau.",
          },
          {
            cells: ["Refresh token không được dùng trong thời gian dài.", "Refresh định kỳ những kết nối còn cần, kể cả khi ít hoạt động."],
            why: "Google vô hiệu hoá refresh token không được dùng trong sáu tháng (https://developers.google.com/identity/protocols/oauth2). RFC 9700 cũng nói refresh token SHOULD hết hạn khi client không hoạt động một thời gian (https://www.rfc-editor.org/rfc/rfc9700).",
          },
          {
            cells: ["User đổi mật khẩu.", "Coi là chuyện bình thường, báo user kết nối lại."],
            why: "Google thu hồi khi user đổi mật khẩu và token có scope Gmail (https://developers.google.com/identity/protocols/oauth2). Microsoft chỉ thu hồi token của public client đăng nhập bằng mật khẩu khi user đổi mật khẩu; token cấp cho confidential client như backend vẫn sống (https://learn.microsoft.com/en-us/entra/identity-platform/refresh-tokens). Hành vi khác nhau theo provider, nên xử lý theo `invalid_grant` chứ không đoán trước.",
          },
          {
            cells: ["Mỗi lần kết nối lại sinh thêm refresh token mới.", "Dùng lại token đang có; chỉ xin token mới khi token cũ đã chết."],
            why: "Google giới hạn 100 refresh token mỗi tài khoản Google cho mỗi OAuth client ID; vượt mức thì token cũ nhất bị vô hiệu hoá mà không báo trước (https://developers.google.com/identity/protocols/oauth2). Kết nối cũ của cùng user chết theo mà không có lỗi nào lúc cấp.",
          },
          {
            cells: ["App còn ở trạng thái thử nghiệm của provider.", "Publish app trước khi cho user thật dùng."],
            why: "Project Google có user type External và trạng thái Testing nhận refresh token hết hạn sau 7 ngày, trừ khi chỉ xin scope tên, email và profile (https://developers.google.com/identity/protocols/oauth2).",
          },
        ],
      },
    },
    {
      title: "Race condition khi refresh: hai worker, một refresh token",
      intro: "Nhiều provider xoay vòng refresh token: mỗi lần refresh trả token mới. Hậu quả khi hai worker refresh đồng thời khác nhau theo provider.",
      points: [
        {
          t: "**Slack thiết kế refresh token chỉ dùng một lần**, nên app phải lưu token mới nhất và bỏ token đã dùng.",
          why: "Khi bật token rotation, access token của Slack hết hạn sau 12 giờ, mỗi lần refresh trả refresh token mới, và rotation không tắt được sau khi bật (https://docs.slack.dev/authentication/using-token-rotation).",
        },
        {
          t: "**Server theo RFC 9700 có thể thu hồi cả token đang hợp lệ** khi thấy token cũ bị dùng lại.",
          why: "Server không biết bên nào là kẻ tấn công, nên thu hồi refresh token đang hoạt động và buộc client hợp lệ xin cấp quyền lại (RFC 9700 §4.14.2, https://www.rfc-editor.org/rfc/rfc9700). Một race condition trong code của bạn, nhìn từ phía server, giống hệt token bị đánh cắp.",
        },
        {
          t: "**Microsoft không thu hồi token cũ khi refresh**, nhưng yêu cầu xoá token cũ và lưu token mới.",
          why: "Refresh token của Microsoft tự thay bằng token mới sau mỗi lần dùng; tài liệu khuyên xoá token cũ một cách an toàn sau khi có token mới (https://learn.microsoft.com/en-us/entra/identity-platform/refresh-tokens). Đua ở đây không làm chết kết nối ngay, nhưng vẫn có thể ghi đè token mới bằng token cũ.",
        },
        {
          t: "**Sửa bằng lock theo kết nối cộng compare-and-set theo version**, không chỉ bằng retry.",
          why: "Lock bảo đảm chỉ một worker gọi /token; compare-and-set bảo đảm worker nào giữ lock quá hạn cũng không ghi đè được token mới hơn. Worker không lấy được lock thì đợi rồi đọc lại token từ vault thay vì tự refresh.",
        },
      ],
    },
    {
      title: "Ví dụ: ghi token mới bằng compare-and-set (SQL)",
      code: {
        lang: "sql",
        lines: [
          ["UPDATE oauth_connection", "một dòng cho mỗi (tenant, user, provider)"],
          "SET refresh_token_enc = :new_refresh_enc,",
          "    access_token_enc  = :new_access_enc,",
          "    access_expires_at = :expires_at,",
          "    version           = version + 1",
          "WHERE id = :connection_id",
          ["  AND version = :version_read", "version đọc được trước khi gọi /token"],
          ["  AND status = 'active';", "0 dòng: worker khác đã ghi, đọc lại"],
        ],
      },
    },
    {
      title: "Ngắt kết nối và tín hiệu thu hồi",
      points: [
        {
          t: "**User bấm \"Ngắt kết nối\" thì gọi revocation endpoint trước**, rồi mới xoá token khỏi vault.",
          why: "RFC 7009 nhận tham số `token` và `token_type_hint` tuỳ chọn; server SHOULD vô hiệu luôn các access token cấp từ cùng grant khi thu hồi refresh token (https://www.rfc-editor.org/rfc/rfc7009). Chỉ xoá ở phía bạn thì quyền vẫn còn ở provider và user vẫn thấy app trong danh sách đã cấp.",
        },
        {
          t: "**Revocation endpoint trả 200 cả khi token đã không hợp lệ**, nên gọi lại nhiều lần vẫn an toàn.",
          why: "RFC 7009 §2.2 quy định server trả HTTP 200 cho token không hợp lệ (https://www.rfc-editor.org/rfc/rfc7009). Google thu hồi qua `https://oauth2.googleapis.com/revoke`, và thu hồi bỏ mọi scope đã cấp cho cả project (https://developers.google.com/identity/protocols/oauth2/web-server).",
        },
        {
          t: "**Nghe sự kiện thu hồi từ provider** để xoá token sớm, thay vì đợi lần refresh sau nhận `invalid_grant`.",
          why: "Cross-Account Protection của Google POST security event token đã ký tới endpoint của bạn; với sự kiện `token-revoked`, Google yêu cầu xoá refresh token tương ứng (https://developers.google.com/identity/protocols/risc). Kiểm chữ ký và bỏ sự kiện trùng theo `jti`, cùng nguyên tắc như bài Webhook: ký và kiểm ở phía nhận.",
        },
      ],
    },
    {
      title: "Token của user hay token của app cài đặt",
      intro: "Không phải tích hợp nào cũng cần refresh token của một user. GitHub cho chọn giữa ba loại credential.",
      table: {
        head: ["Loại", "Đại diện cho ai", "Hạn và rủi ro"],
        rows: [
          {
            cells: ["OAuth app, token của user", "Một user cụ thể.", "Chỉ làm được những gì user đó làm được."],
            why: "GitHub nói OAuth app chỉ hành động thay mặt user (https://docs.github.com/en/apps/creating-github-apps/about-creating-github-apps/deciding-when-to-build-a-github-app).",
          },
          {
            cells: ["GitHub App, installation access token", "Bản cài đặt của app trên tổ chức hay tài khoản.", "Hết hạn sau 1 giờ; thu hẹp được repo và quyền."],
            why: "Backend ký JWT bằng private key của app với RS256, `exp` không quá 10 phút (https://docs.github.com/en/apps/creating-github-apps/authenticating-with-a-github-app/generating-a-json-web-token-jwt-for-a-github-app), rồi POST `/app/installations/INSTALLATION_ID/access_tokens`; tham số `repositories` và `permissions` thu hẹp token (https://docs.github.com/en/apps/creating-github-apps/authenticating-with-a-github-app/generating-an-installation-access-token-for-a-github-app). App vẫn được cài khi người cài rời tổ chức (https://docs.github.com/en/apps/creating-github-apps/about-creating-github-apps/deciding-when-to-build-a-github-app).",
          },
          {
            cells: ["Personal access token (PAT)", "Người tạo ra token.", "Tự động hoá hỏng khi người tạo mất quyền truy cập."],
            why: "GitHub cảnh báo automation dùng PAT có thể hỏng khi user không còn quyền truy cập tài nguyên cần thiết (https://docs.github.com/en/apps/creating-github-apps/about-creating-github-apps/deciding-when-to-build-a-github-app).",
          },
        ],
      },
    },
  ],
  tips: [
    {
      t: "Thiết kế tích hợp lịch hay CRM: nêu token vault mã hoá, lock khi refresh, trạng thái `needs_reauth` và revocation lúc ngắt kết nối.",
      why: "Người phỏng vấn hay hỏi tiếp \"token hết hạn giữa đêm thì sao\" và \"hai job cùng chạy thì sao\"; các ý này trả lời thẳng hai câu đó.",
    },
  ],
  cards: [
    ["Vì sao hai worker refresh đồng thời có thể làm chết kết nối?", "Provider xoay vòng token; bên dùng token cũ bị từ chối, và server theo RFC 9700 có thể thu hồi cả token đang hợp lệ."],
    ["Nhận `invalid_grant` khi refresh thì làm gì?", "Ngừng retry, chuyển kết nối sang `needs_reauth`, báo user kết nối lại."],
    ["Vì sao GitHub App an toàn hơn PAT cho tích hợp tổ chức?", "Installation token hết hạn sau 1 giờ, thu hẹp được repo và quyền, và không phụ thuộc một user."],
  ],
});
