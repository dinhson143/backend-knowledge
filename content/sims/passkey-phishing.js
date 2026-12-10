BK.sim({
  id: "passkey-phishing",
  title: "Trang giả lừa đăng nhập: OTP bị chuyển tiếp, passkey thì không",
  topics: ["sec-mfa-passkeys"],
  scenario: "User mở `shop-login.example`, một bản sao của `shop.example` do kẻ tấn công dựng; so đăng nhập bằng mật khẩu kèm OTP với đăng nhập bằng passkey.",
  context: "TOTP là chuỗi số tính từ secret chung và đồng hồ, gõ vào trang nào cũng dùng được trong cửa sổ hợp lệ (https://www.rfc-editor.org/rfc/rfc6238). Với passkey, trình duyệt chỉ cho `rpId` trùng hoặc là hậu tố domain của trang đang mở, và authenticator chỉ ký bằng credential có đúng `rpId` đó (https://developer.mozilla.org/en-US/docs/Web/API/PublicKeyCredentialRequestOptions). Chữ ký còn phủ `clientDataJSON` chứa origin, server kiểm origin trước khi cấp phiên (https://www.w3.org/TR/webauthn-3/).",
  nodes: [
    { id: "user", x: 110, y: 60, label: "User", s: "tưởng là shop.example" },
    { id: "auth", x: 110, y: 260, label: "Authenticator", w: 150, s: "passkey shop.example" },
    { id: "fake", x: 400, y: 160, label: "Trang giả", w: 160, s: "shop-login.example" },
    { id: "real", x: 690, y: 160, label: "Trang thật", s: "shop.example" },
  ],
  h: 320,
  variants: [
    {
      name: "Mật khẩu và OTP",
      steps: [
        {
          note: "User gõ mật khẩu vào trang giả; trang giả gửi ngay mật khẩu đó sang trang thật.",
          msgs: [["user", "fake", "email + mật khẩu"], ["fake", "real", "email + mật khẩu", "warn"], ["real", "fake", "cần OTP"]],
          set: { fake: "đã có mật khẩu", real: "chờ OTP" },
          detail: "Trang giả đứng giữa và chuyển tiếp trong thời gian thực, nên trang thật thấy một lần đăng nhập bình thường.",
        },
        {
          note: "Trang giả hỏi OTP; user đọc mã từ app authenticator và gõ vào.",
          msgs: [["fake", "user", "nhập mã 6 số"], ["auth", "user", "TOTP 492018"], ["user", "fake", "492018"]],
          set: { user: "đã gõ OTP" },
          detail: "Mã TOTP không mang thông tin trang nào đang hỏi nó, nên user không có tín hiệu gì để nhận ra trang giả.",
        },
        {
          note: "Trang giả gửi mã sang trang thật trong cửa sổ 30 giây, và trang thật cấp phiên cho kẻ tấn công.",
          msgs: [["fake", "real", "492018", "warn"], ["real", "fake", "session cookie", "err"]],
          set: { fake: "cầm session của user", real: "đăng nhập thành công" },
          bad: ["user", "real"],
          detail: "Mã đúng và dùng lần đầu nên trang thật không có lý do từ chối. SMS và push bấm đồng ý cũng bị chuyển tiếp theo cùng cách.",
          lesson: "OTP chỉ chứng minh user cầm mã, không chứng minh user đang ở đúng trang, nên trang giả chuyển tiếp được.",
        },
      ],
    },
    {
      name: "Passkey",
      steps: [
        {
          note: "User bấm đăng nhập trên trang giả; trang giả xin trang thật một challenge để chuyển tiếp.",
          msgs: [["user", "fake", "đăng nhập bằng passkey"], ["fake", "real", "bắt đầu đăng nhập", "warn"], ["real", "fake", "challenge 32 byte"]],
          set: { real: "challenge chờ, dùng 1 lần" },
          detail: "Challenge ngẫu nhiên, dài ít nhất 16 byte, chỉ dùng một lần (WebAuthn §13.4.3).",
        },
        {
          note: "Trang giả gọi `get()` với `rpId: \"shop.example\"`, và trình duyệt chặn vì đó không phải domain của trang đang mở.",
          msgs: [["fake", "auth", "get(), rpId=shop.example", "err"]],
          set: { fake: "lỗi: rpId không hợp lệ" },
          bad: ["fake"],
          detail: "Trình duyệt kiểm `rpId` trùng origin hoặc là hậu tố domain của origin; `shop.example` không phải hậu tố của `shop-login.example`. User không cần nhận ra domain lạ, trình duyệt làm thay.",
        },
        {
          note: "Trang giả thử lại với `rpId` của chính nó, nhưng authenticator không có passkey nào cho domain đó.",
          msgs: [["fake", "auth", "get(), rpId=shop-login.example"], ["auth", "fake", "không có credential", "err"]],
          set: { auth: "không ký gì" },
          detail: "Authenticator chỉ dùng credential có `rpId` khớp với yêu cầu. Passkey của `shop.example` không bao giờ được đưa ra ở trang khác.",
        },
        {
          note: "Trang giả không có assertion hợp lệ để gửi, nên trang thật không cấp phiên.",
          msgs: [["fake", "real", "không có chữ ký hợp lệ", "err"], ["real", "fake", "từ chối", "err"]],
          set: { real: "từ chối, challenge hết hạn" },
          good: ["real", "user"],
          detail: "Lớp thứ hai: nếu có chữ ký nào đó thì `clientDataJSON` vẫn ghi origin trang giả, và server kiểm origin theo WebAuthn §7.2 sẽ từ chối.",
          lesson: "Passkey gắn với domain nên trang giả không lấy được chữ ký dùng ở trang thật, dù user không nhận ra mình đang ở trang giả.",
        },
      ],
    },
  ],
});
