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
      as: "flow",
      table: {
        head: ["Giai đoạn", "Server làm gì", "Bẫy hay gặp"],
        rows: [
          {
            cells: ["Tạo khi đăng nhập", "Cấp id mới, lưu `user_id`, giờ tạo, giờ hoạt động cuối", "Giữ id cấp trước lúc đăng nhập"],
            why: "Giữ id cũ là session fixation; xem Authentication & Authorization. NIST đòi session secret ít nhất 64 bit, sinh bằng bộ sinh ngẫu nhiên được duyệt (https://pages.nist.gov/800-63-4/sp800-63b/session/).",
          },
          {
            cells: ["Mỗi request", "Kiểm cả idle lẫn absolute timeout, rồi cập nhật giờ hoạt động cuối", "Tin `Max-Age` của cookie hoặc timer JavaScript"],
            why: "NIST: hết một trong hai timeout thì phiên phải bị kết thúc; hoạt động chỉ đặt lại inactivity timeout (https://pages.nist.gov/800-63-4/sp800-63b/session/).",
          },
          {
            cells: ["Đổi quyền", "Cấp id mới khi đổi mật khẩu, đổi role, vào chế độ admin", "Chỉ đổi id lúc đăng nhập"],
            why: "OWASP: id phải được tạo lại sau mọi lần đổi mức quyền, kể cả đổi mật khẩu hay chuyển từ user thường sang admin (https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html).",
          },
          {
            cells: ["Hành động nhạy cảm", "Hỏi lại mật khẩu hoặc MFA trước khi làm", "Tin phiên đã mở từ sáng"],
            why: "OWASP liệt kê đổi mật khẩu, đổi email, đăng nhập từ IP hay thiết bị lạ và luồng khôi phục tài khoản là sự kiện cần xác thực lại (https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html).",
          },
          {
            cells: ["Kết thúc", "Xoá bản ghi ở server khi logout, hết hạn hoặc bị thu hồi", "Chỉ xoá cookie ở trình duyệt"],
            why: "OWASP: logout phải vô hiệu phiên ít nhất ở server; sau đó không id nào của phiên được nhận lại.",
          },
        ],
      },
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
      title: "Thu hồi và bẫy hay gặp",
      points: [
        {
          t: "**Logout thu hồi mọi id của phiên** ở server, gồm cả refresh token đi kèm.",
          why: "OWASP: mọi session id thuộc cùng một phiên đăng nhập phải bị thu hồi cùng lúc (https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html). Chỉ xoá access token thì refresh token vẫn đổi được token mới.",
        },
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
