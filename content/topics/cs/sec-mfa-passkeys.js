BK.topic({
  id: "sec-mfa-passkeys",
  track: "cs",
  section: "cs-security",
  title: "MFA và passkey",
  goal: "Chọn yếu tố MFA, kiểm WebAuthn đúng và làm luồng khôi phục không thành lối vòng",
  needs: ["sec-account-abuse", "sec-session-lifecycle"],
  tldr: {
    t: "MFA không ngang nhau: SMS, OTP và push vẫn bị lừa qua trang giả; **passkey (WebAuthn)** chống phishing vì chữ ký gắn với domain. Lỗ thường nằm ở **luồng khôi phục**.",
    why: "AAL là mức tin cậy xác thực của NIST; AAL2 cần hai yếu tố. NIST bắt verifier ở AAL2 phải cho ít nhất một lựa chọn chống phishing, AAL3 thì bắt buộc (https://pages.nist.gov/800-63-4/sp800-63b/aal/). OWASP: khôi phục MFA không được cho kẻ tấn công đường vòng chiếm tài khoản (https://cheatsheetseries.owasp.org/cheatsheets/Multifactor_Authentication_Cheat_Sheet.html).",
  },
  story: {
    problem: "User nhập mã OTP vào trang đăng nhập giả; kẻ tấn công chuyển ngay mã đó sang trang thật và vào được.",
    idea: "Authenticator ký challenge kèm origin, nên chữ ký lấy từ trang giả không dùng được ở trang thật.",
    tradeoff: "Passkey cần luồng đăng ký riêng, hỗ trợ nhiều thiết bị và cách khôi phục khi mất máy.",
  },
  diagrams: [
    {
      src: "content/svg/sec-mfa-passkeys-webauthn-login.svg",
      caption: "Authenticator ký challenge cùng origin của trang, server kiểm challenge, origin, cờ UV và chữ ký rồi mới cấp session mới.",
      source: "https://www.w3.org/TR/webauthn-3/",
    },
  ],
  table: {
    head: ["Yếu tố", "Chống phishing", "Rủi ro chính"],
    rows: [
      {
        cells: ["SMS, cuộc gọi", "Không", "SIM swap, user bị lừa đọc mã"],
        why: "NIST xếp PSTN (mạng điện thoại, gồm SMS và cuộc gọi) là authenticator bị hạn chế: phải có lựa chọn khác và báo rủi ro cho user (https://pages.nist.gov/800-63-4/sp800-63b/authenticators/). OWASP khuyên không dùng cho app giữ dữ liệu cá nhân.",
      },
      {
        cells: ["Mã qua email", "Không", "An toàn ngang hộp mail, thường không có MFA"],
        why: "OWASP còn đặt câu hỏi email có tính là MFA không (https://cheatsheetseries.owasp.org/cheatsheets/Multifactor_Authentication_Cheat_Sheet.html).",
      },
      {
        cells: ["TOTP (app authenticator)", "Không", "Mã gõ được vào trang giả; seed lộ thì phải đăng ký lại"],
        why: "TOTP (RFC 6238) tính mã từ seed chung và đồng hồ, nên ai cầm mã trong cửa sổ hợp lệ đều dùng được (https://www.rfc-editor.org/rfc/rfc6238).",
      },
      {
        cells: ["Push bấm đồng ý", "Không", "MFA fatigue: spam push đến khi user bấm nhầm"],
        why: "NIST không còn chấp nhận kiểu so sánh rồi bấm đồng ý; user phải chuyển một bí mật giữa hai kênh, như gõ số hiện trên màn hình đăng nhập (https://pages.nist.gov/800-63-4/sp800-63b/authenticators/).",
      },
      {
        cells: ["Passkey, security key (WebAuthn)", "Có", "Mất thiết bị; passkey đồng bộ phụ thuộc tài khoản cloud"],
        why: "Chữ ký đổi theo origin nên trang giả không đăng nhập được (https://developer.mozilla.org/en-US/docs/Web/API/Web_Authentication_API). NIST gọi passkey đồng bộ là syncable authenticator: khoá vốn xuất ra được.",
      },
    ],
  },
  sections: [
    {
      title: "Đăng nhập bằng passkey: phía server",
      flow: true,
      points: [
        {
          t: "**Sinh challenge** ngẫu nhiên ít nhất 16 byte, gắn vào phiên chờ, chỉ dùng một lần.",
          why: "WebAuthn §13.4.3: challenge do server sinh ngẫu nhiên, nên dài ít nhất 16 byte, server giữ tạm đến khi xong thao tác (https://www.w3.org/TR/webauthn-3/). Challenge dùng lại được thì chữ ký cũ bị phát lại.",
        },
        {
          t: "Trình duyệt gọi `navigator.credentials.get()` với `rpId`; authenticator hỏi vân tay hoặc PIN rồi **ký**.",
          why: "Chữ ký phủ `clientDataJSON` (trình duyệt ghi lại những gì nó thấy, gồm challenge và origin) và `authenticatorData` (https://developer.mozilla.org/en-US/docs/Web/API/Web_Authentication_API/Attestation_and_Assertion). Vì vậy chữ ký đổi theo origin của trang.",
        },
        {
          t: "Server kiểm **challenge, origin, `rpId`, cờ UV**, rồi kiểm chữ ký bằng public key đã lưu.",
          why: "WebAuthn §7.2 liệt kê các bước: challenge khớp, origin đúng, `rpIdHash` là SHA-256 của RP ID, cờ UP bật, cờ UV bật khi đòi user verification (https://www.w3.org/TR/webauthn-3/). OWASP: chạm xác nhận có mặt không phải yếu tố thứ hai nên phải kiểm cờ UV (https://cheatsheetseries.owasp.org/cheatsheets/Multifactor_Authentication_Cheat_Sheet.html).",
          note: "Server chỉ giữ public key nên DB lộ không đăng nhập được.",
        },
        {
          t: "So `signCount` với giá trị đã lưu; không tăng thì nghi authenticator bị nhân bản.",
          why: "WebAuthn §6.1.1: khi một trong hai giá trị khác 0 mà số mới không lớn hơn số cũ, có thể có bản sao hoặc authenticator lỗi; RP tự quyết cách xử theo mức rủi ro (https://www.w3.org/TR/webauthn-3/).",
        },
        {
          t: "Cấp **session id mới**, ghi phương thức và thời điểm xác thực vào phiên.",
          why: "Phiên mang mức xác thực của lần đăng nhập tạo ra nó; ghi lại để quyết định step-up cho hành động nhạy cảm (https://pages.nist.gov/800-63-4/sp800-63b/session/).",
        },
      ],
    },
    {
      title: "Làm MFA cho đúng",
      points: [
        {
          t: "**TOTP chấp nhận mỗi mã đúng một lần**, cửa sổ lệch tối đa một bước 30 giây.",
          why: "RFC 6238 §5.2: bước mặc định 30 giây, cho tối đa một bước trễ mạng, và verifier MUST NOT nhận lần gửi thứ hai của cùng mã (https://www.rfc-editor.org/rfc/rfc6238). OWASP: cập nhật bản ghi atomic để hai instance verifier không cùng nhận một mã.",
        },
        {
          t: "**Seed TOTP lưu mã hoá**, key nằm trong HSM hoặc KMS, chỉ giải mã lúc kiểm mã.",
          why: "OWASP khuyên giữ key mã hoá seed trong HSM. Đổi mật khẩu không vô hiệu seed cũ; seed có thể đã lộ thì bắt user đăng ký seed mới (https://cheatsheetseries.owasp.org/cheatsheets/Multifactor_Authentication_Cheat_Sheet.html).",
        },
        {
          t: "**Push bắt user gõ số hiện trên màn hình đăng nhập**, và giới hạn số push mỗi tài khoản.",
          why: "Kẻ đã có mật khẩu spam push đến khi user bấm đồng ý cho xong. NIST khuyên giới hạn tốc độ hoặc tổng số push (https://pages.nist.gov/800-63-4/sp800-63b/authenticators/); OWASP gợi ý number matching và theo dõi đợt push dồn dập.",
        },
        {
          t: "**Mọi đường đăng nhập qua MFA**: web, app mobile, API riêng.",
          why: "OWASP nhấn mạnh phủ mọi đường đăng nhập, kể cả API và app mobile riêng (https://cheatsheetseries.owasp.org/cheatsheets/Multifactor_Authentication_Cheat_Sheet.html). Một endpoint cũ chỉ cần mật khẩu là đủ vô hiệu MFA.",
        },
        {
          t: "**Đổi hay tắt factor, đổi email: xác thực lại bằng factor đã đăng ký**, báo qua kênh khác.",
          why: "OWASP: không chỉ dựa vào phiên đang mở khi đổi factor, và báo user qua kênh ngoài (https://cheatsheetseries.owasp.org/cheatsheets/Multifactor_Authentication_Cheat_Sheet.html). Phiên bị trộm mà đổi được factor là chiếm luôn tài khoản.",
        },
        {
          t: "**Khôi phục bằng recovery code dùng một lần** cấp lúc bật MFA; reset qua support phải xác minh danh tính chặt.",
          why: "OWASP liệt kê recovery code dùng một lần, đăng ký nhiều loại factor và quy trình support kiểm danh tính. NIST: recovery code có ít nhất 64 bit ngẫu nhiên, lưu dạng hash bằng hàm một chiều được duyệt, vô hiệu sau khi dùng và cấp mã mới (https://pages.nist.gov/800-63-4/sp800-63b/events/).",
        },
        {
          t: "**Mật khẩu đúng mà MFA sai**: báo user kèm thời gian, trình duyệt, vị trí, gợi ý đổi mật khẩu.",
          why: "OWASP: tình huống này có thể nghĩa là mật khẩu đã lộ (https://cheatsheetseries.owasp.org/cheatsheets/Multifactor_Authentication_Cheat_Sheet.html).",
        },
      ],
    },
  ],
  tips: [
    "Bị hỏi \"MFA bằng SMS có đủ không\": nêu SIM swap và phishing, đề xuất passkey, giữ TOTP làm dự phòng.",
  ],
  cards: [
    ["Vì sao passkey chống phishing còn TOTP thì không?", "Chữ ký passkey gắn với origin nên trang giả không dùng được. Mã TOTP là chuỗi số, gõ vào trang nào cũng được."],
    ["MFA fatigue là gì, chặn thế nào?", "Spam push đến khi user bấm đồng ý. Bắt user gõ số hiện trên màn hình đăng nhập, giới hạn số push."],
    ["Lỗ MFA hay nằm ở đâu ngoài bước đăng nhập?", "Luồng khôi phục, đổi factor bằng phiên sẵn có, và endpoint cũ chỉ cần mật khẩu."],
  ],
});
