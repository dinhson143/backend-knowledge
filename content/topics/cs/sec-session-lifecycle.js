BK.topic({
  id: "sec-session-lifecycle",
  track: "cs",
  section: "cs-security",
  title: "Vòng đời session: timeout và thu hồi",
  goal: "Đặt idle và absolute timeout, thu hồi session ở server khi logout hay reset mật khẩu",
  needs: ["auth", "net-cors-cookies"],
  tldr: {
    t: "Session hết hạn và bị thu hồi **ở server**: idle timeout, absolute timeout, xoá khi logout, thu hồi phiên khác khi reset mật khẩu. Hạn của cookie chỉ là lớp phụ.",
    why: "NIST cấm dựa vào hạn của cookie để áp timeout (https://pages.nist.gov/800-63-4/sp800-63b/session/). OWASP: timeout đặt ở client thì kẻ tấn công sửa được để kéo dài phiên (https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html).",
  },
  story: {
    problem: "Bấm logout chỉ xoá cookie ở trình duyệt; ai đã chép session id vẫn dùng được đến khi phiên tự hết hạn.",
    idea: "Server giữ bản ghi phiên và là nơi duy nhất quyết định phiên còn hiệu lực hay không.",
    tradeoff: "Mỗi request phải tra kho session, và thu hồi theo user cần thêm index từ user sang các phiên.",
  },
  diagrams: [
    {
      src: "content/svg/sec-session-lifecycle-timeline.svg",
      caption: "Trong một ngày, server cấp id mới khi đăng nhập và đổi mật khẩu, hỏi lại MFA trước khi chuyển tiền, và xoá phiên ở server khi logout.",
      source: "https://pages.nist.gov/800-63-4/sp800-63b/session/",
    },
  ],
  sections: [
    {
      title: "Vòng đời một session",
      flow: true,
      points: [
        {
          t: "**Tạo khi đăng nhập** — cấp id mới, lưu `user_id`, giờ tạo và giờ hoạt động cuối. Đừng giữ id cấp trước lúc đăng nhập.",
          why: "Giữ id cũ là session fixation; xem Authentication & Authorization. NIST đòi session secret ít nhất 64 bit, sinh bằng bộ sinh ngẫu nhiên được duyệt (https://pages.nist.gov/800-63-4/sp800-63b/session/).",
        },
        {
          t: "**Mỗi request** — kiểm idle và absolute timeout ở server, rồi cập nhật giờ hoạt động cuối.",
          why: "NIST: hết một trong hai timeout thì phiên phải bị kết thúc; hoạt động chỉ đặt lại inactivity timeout (https://pages.nist.gov/800-63-4/sp800-63b/session/).",
        },
        {
          t: "**Đổi quyền** — cấp id mới khi đổi mật khẩu, đổi role hay vào chế độ admin, không chỉ lúc đăng nhập.",
          why: "OWASP: id phải được tạo lại sau mọi lần đổi mức quyền, kể cả đổi mật khẩu hay chuyển từ user thường sang admin (https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html).",
        },
        {
          t: "**Hành động nhạy cảm** — hỏi lại mật khẩu hoặc MFA trước khi làm, đừng tin phiên đã mở từ sáng.",
          why: "OWASP liệt kê đổi mật khẩu, đổi email, đăng nhập từ IP hay thiết bị lạ và luồng khôi phục tài khoản là sự kiện cần xác thực lại (https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html).",
        },
        {
          t: "**Kết thúc** — xoá phiên ở server, cùng refresh token đi kèm, khi logout, hết hạn hoặc bị thu hồi.",
          why: "OWASP: logout phải vô hiệu phiên ít nhất ở server, và mọi session id của cùng phiên đăng nhập bị thu hồi cùng lúc (https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html). Chỉ xoá cookie hay access token thì refresh token vẫn đổi được token mới.",
        },
      ],
    },
    {
      title: "Ba loại timeout",
      table: {
        head: ["Timeout", "Đo từ", "Ngưỡng tham khảo"],
        rows: [
          {
            cells: ["Idle (inactivity)", "Request cuối cùng của user", "NIST AAL2: không quá 1 giờ; AAL3: 15 phút"],
            why: "AAL (Authentication Assurance Level) là mức tin cậy xác thực của NIST: AAL2 cần hai yếu tố, AAL3 cần thêm authenticator mật mã chống phishing với khoá không xuất được. OWASP gợi ý 2–5 phút cho app giá trị cao và 15–30 phút cho app rủi ro thấp (https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html). Ngưỡng NIST ở trang AAL (https://pages.nist.gov/800-63-4/sp800-63b/aal/).",
          },
          {
            cells: ["Absolute (overall)", "Lúc đăng nhập, bất kể hoạt động", "NIST AAL2: không quá 24 giờ; AAL3: 12 giờ"],
            why: "Thiếu absolute timeout thì phiên trộm được giữ sống mãi chỉ bằng cách gửi request đều đặn. OWASP lấy ví dụ 4–8 giờ cho người làm văn phòng; AAL1 của NIST là 30 ngày.",
          },
          {
            cells: ["Renewal", "Định kỳ giữa phiên", "Không có ngưỡng chuẩn"],
            why: "Server cấp id mới giữa phiên, id cũ còn nhận trong khoảng ngắn để request đang bay không lỗi; OWASP không ghi khoảng đó dài bao lâu.",
          },
        ],
      },
    },
    {
      title: "Đăng xuất khi có SSO (OpenID Connect)",
      intro: "Với SSO, user có phiên ở app và phiên ở IdP (Identity Provider, nơi đăng nhập một lần cho nhiều app). Đăng xuất phải cắt cả hai.",
      flow: true,
      points: [
        {
          t: "**App xoá phiên của mình** — xoá phiên và refresh token ở server của app; phiên ở IdP vẫn còn.",
          why: "Nếu dừng ở bước này, phiên ở IdP vẫn còn. Lần đăng nhập sau IdP cấp token ngay mà không hỏi mật khẩu, nên user tưởng đăng xuất không có tác dụng. Spec RP-Initiated Logout để app tự quyết có xoá phiên cục bộ trước khi chuyển hướng hay không. Nên xoá, vì user có thể không đồng ý đăng xuất ở IdP và khi đó app không nhận được thông báo nào (https://openid.net/specs/openid-connect-rpinitiated-1_0.html).",
        },
        {
          t: "**Chuyển user tới IdP** — redirect tới `end_session_endpoint` kèm `id_token_hint` và `post_logout_redirect_uri` đã đăng ký trước.",
          why: "`end_session_endpoint` lấy từ discovery metadata của IdP. `post_logout_redirect_uri` phải khớp chính xác một URI đã đăng ký; không khớp thì IdP không redirect về app. Thiếu `id_token_hint`, hoặc token đó không thuộc phiên hiện tại, thì IdP bắt buộc hỏi user có muốn đăng xuất không. Lý do: request đăng xuất không kèm `id_token_hint` hợp lệ ai cũng tạo được, nên có thể bị lợi dụng để đăng xuất user ngoài ý muốn (spec gọi là từ chối dịch vụ) (https://openid.net/specs/openid-connect-rpinitiated-1_0.html).",
        },
        {
          t: "**IdP báo các app khác** — Back-Channel Logout: server IdP gửi POST một `logout_token` (một JWT) thẳng tới `backchannel_logout_uri` của từng app, không qua trình duyệt.",
          why: "Logout token bắt buộc có `iss`, `aud`, `iat`, `exp`, `jti`, `events` (chứa key `http://schemas.openid.net/event/backchannel-logout`), cùng `sid` hoặc `sub`. Token cấm có `nonce`, để token này không thể bị dùng giả làm ID token trong phản hồi đăng nhập (https://openid.net/specs/openid-connect-backchannel-1_0.html). Cách thay thế là Front-Channel Logout: IdP mở URL logout của từng app trong iframe. Cách này dễ hỏng âm thầm khi trình duyệt chặn nội dung bên thứ ba, vì iframe không đọc được cookie phiên của app. Spec ghi Back-Channel chưa thấy bị ảnh hưởng (https://openid.net/specs/openid-connect-frontchannel-1_0.html). SAML có cơ chế tương tự là Single Logout, xem SAML và SSO doanh nghiệp.",
        },
        {
          t: "**App kiểm tra token, xoá phiên** — kiểm tra như ID token, xoá mọi phiên khớp `sid` (hoặc `iss` + `sub`), trả 200.",
          why: "Chữ ký và các claim được kiểm tra như với ID token. Thành công thì trả 200 kèm `Cache-Control: no-store`; token sai ở bất kỳ bước kiểm tra nào thì trả 400 (https://openid.net/specs/openid-connect-backchannel-1_0.html). `sid` là session id do IdP cấp và nằm trong ID token. App phải lưu nó cạnh phiên cục bộ ngay lúc đăng nhập, giống index từ `user_id` sang session id; không lưu thì lúc nhận logout token app không biết phải xoá phiên nào.",
        },
      ],
    },
    {
      title: "Thu hồi và bẫy hay gặp",
      points: [
        {
          t: "**Reset mật khẩu xong thì thu hồi các phiên khác** hoặc hỏi user, và không tự đăng nhập.",
          why: "OWASP Forgot Password: hỏi user hoặc tự vô hiệu mọi phiên đang có, bắt đăng nhập lại qua luồng thường, gửi email báo đã đổi mật khẩu (https://cheatsheetseries.owasp.org/cheatsheets/Forgot_Password_Cheat_Sheet.html). Kẻ đã chiếm phiên vẫn ở lại nếu bỏ bước này.",
        },
        {
          t: "**Giữ index `user_id` sang các session id** để chạy được \"đăng xuất mọi thiết bị\".",
          why: "Đây là cách làm thực tế, OWASP và NIST không quy định. Kho session tra theo session id; không có index thì thu hồi theo user phải quét toàn kho. Index cần hết hạn theo absolute timeout dài nhất để không phình mãi.",
        },
        {
          t: "**Sliding expiration phải có trần**: gia hạn theo hoạt động chỉ đặt lại idle timeout, không đặt lại absolute.",
          why: "NIST: hoạt động đặt lại inactivity timeout; chỉ xác thực lại mới đặt lại cả hai (https://pages.nist.gov/800-63-4/sp800-63b/session/). Gia hạn cả absolute theo hoạt động là phiên không bao giờ hết.",
        },
        {
          t: "**Lưu thời điểm và cách xác thực** trong phiên, để quyết định khi nào cần step-up.",
          why: "NIST: phiên không được coi ở mức cao hơn lần xác thực tạo ra nó (https://pages.nist.gov/800-63-4/sp800-63b/session/). OIDC có claim `auth_time` và tham số `max_age` cho việc này (https://openid.net/specs/openid-connect-core-1_0.html). Xem SAML và SSO doanh nghiệp.",
        },
        {
          t: "**Back-Channel không thay được timeout ngắn**: logout token bị bắt được có thể bị phát lại, còn khi endpoint của app sập thì IdP không gửi lại mãi.",
          why: "Spec cho app tuỳ chọn kiểm tra `jti` để từ chối token trùng với token vừa nhận, và khuyên đặt `exp` không quá hai phút. IdP chỉ nên gửi lại khi nghi lần trước hỏng vì lỗi tạm thời, và phải giãn thời gian giữa các lần (https://openid.net/specs/openid-connect-backchannel-1_0.html). Chỉ cần lỡ một lần báo, phiên ở app sẽ sống tới idle hoặc absolute timeout, nên hai ngưỡng đó vẫn là lớp chặn cuối.",
        },
        {
          t: "**Cho user xem và đăng xuất từng phiên đang mở**, báo khi có đăng nhập mới.",
          why: "OWASP coi số phiên đồng thời là quyết định thiết kế, và khuyên hiện danh sách phiên, cảnh báo khi đăng nhập đồng thời, cho đóng từ xa (https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html).",
        },
      ],
    },
  ],
  tips: [
    "Hỏi \"logout làm gì\": xoá phiên ở server, thu hồi refresh token đi kèm; xoá cookie chỉ là dọn phía trình duyệt.",
  ],
  cards: [
    ["Idle timeout và absolute timeout khác nhau thế nào?", "Idle đếm từ request cuối và được hoạt động đặt lại. Absolute đếm từ lúc đăng nhập, chỉ xác thực lại mới đặt lại."],
    ["Reset mật khẩu xong cần làm gì với session?", "Thu hồi hoặc hỏi user thu hồi các phiên đang có, bắt đăng nhập lại, gửi email báo."],
    ["Vì sao không dựa vào hạn của cookie?", "Client sửa được hạn cookie và vẫn gửi lại id. Timeout phải kiểm ở server trên bản ghi phiên."],
  ],
});
