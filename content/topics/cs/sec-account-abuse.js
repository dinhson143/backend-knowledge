BK.topic({
  id: "sec-account-abuse",
  track: "cs",
  section: "cs-security",
  title: "Chống brute force và credential stuffing",
  goal: "Bảo vệ đăng nhập và reset mật khẩu trước dò mật khẩu, stuffing và dò tài khoản",
  needs: ["auth", "rate-limiting"],
  tldr: {
    t: "Kẻ tấn công đổi cách đếm để né giới hạn, nên phòng thủ **nhiều lớp**: giới hạn theo tài khoản và nguồn, MFA, chặn mật khẩu đã lộ, **phản hồi giống nhau**.",
    why: "OWASP gọi MFA là biện pháp mạnh nhất chống phần lớn tấn công mật khẩu; các biện pháp khác riêng lẻ đều kém MFA nên cần xếp nhiều lớp (https://cheatsheetseries.owasp.org/cheatsheets/Credential_Stuffing_Prevention_Cheat_Sheet.html).",
  },
  story: {
    problem: "Bot thử cặp email và mật khẩu rò rỉ qua hàng nghìn IP, mỗi IP vài lần nên rate limit theo IP không báo động.",
    idea: "Đếm theo nhiều khoá (tài khoản, IP, thiết bị), thêm MFA và từ chối mật khẩu đã lộ lúc đặt.",
    tradeoff: "Khoá tài khoản sau vài lần sai giúp kẻ tấn công khoá nạn nhân; chặn quá tay làm người dùng thật không vào được.",
  },
  diagrams: [
    {
      src: "content/svg/sec-account-abuse-three-patterns.svg",
      caption: "Brute force dồn vào một tài khoản, spraying dồn vào một nguồn, còn credential stuffing rải mỗi cặp một lần nên né cả hai cách đếm.",
      source: "https://cheatsheetseries.owasp.org/cheatsheets/Credential_Stuffing_Prevention_Cheat_Sheet.html",
    },
  ],
  table: {
    head: ["Kiểu tấn công", "Cách thử", "Khoá đếm hiệu quả"],
    rows: [
      {
        cells: ["Brute force", "Nhiều mật khẩu cho một tài khoản", "Theo tài khoản"],
        why: "Giới hạn theo tài khoản chặn dò nhiều mật khẩu bất kể IP nào gửi. NIST đặt trần 100 lần sai liên tiếp trước khi vô hiệu authenticator và cho phép đặt thấp hơn (https://pages.nist.gov/800-63-4/sp800-63b/authenticators/).",
      },
      {
        cells: ["Password spraying", "Một vài mật khẩu phổ biến cho nhiều tài khoản", "Theo nguồn và theo mật khẩu đã thử"],
        why: "Mỗi tài khoản chỉ bị thử vài lần nên đếm theo tài khoản không thấy. OWASP gộp spraying cùng stuffing và brute force trong một cheat sheet (https://cheatsheetseries.owasp.org/cheatsheets/Credential_Stuffing_Prevention_Cheat_Sheet.html).",
      },
      {
        cells: ["Credential stuffing", "Cặp email và mật khẩu rò rỉ từ nơi khác", "Theo thiết bị, hành vi, mạng; chặn mật khẩu lộ"],
        why: "Mạng proxy giữ lượng mỗi IP thấp để né giới hạn; OWASP khuyên ngưỡng theo loại IP, nhiều cửa sổ thời gian, và chỉ chặn IP tạm thời (https://cheatsheetseries.owasp.org/cheatsheets/Credential_Stuffing_Prevention_Cheat_Sheet.html).",
      },
    ],
  },
  points: [
    {
      t: "**Bật MFA**, ưu tiên bước xác thực thêm theo rủi ro (thiết bị lạ, IP lạ, hành động nhạy cảm).",
      why: "MFA làm mật khẩu lộ không còn đủ để vào. OWASP gợi ý step-up cho giao dịch lớn hay thao tác admin (https://cheatsheetseries.owasp.org/cheatsheets/Credential_Stuffing_Prevention_Cheat_Sheet.html).",
    },
    {
      t: "**Chặn mật khẩu đã lộ và phổ biến khi đặt**, không áp quy tắc thành phần ký tự.",
      why: "NIST yêu cầu so mật khẩu mới với danh sách chặn mật khẩu phổ biến hoặc đã lộ. NIST cấm quy tắc bắt trộn loại ký tự, đặt độ dài tối thiểu 15 cho mật khẩu đơn yếu tố và 8 khi mật khẩu chỉ là một phần của MFA (https://pages.nist.gov/800-63-4/sp800-63b/authenticators/).",
    },
    {
      t: "**Làm chậm thay vì khoá cứng**: chờ tăng dần, CAPTCHA khi nghi ngờ.",
      why: "NIST liệt kê chờ tăng dần, bot detection và kỹ thuật theo rủi ro để giảm khả năng kẻ tấn công khoá người dùng thật (https://pages.nist.gov/800-63-4/sp800-63b/authenticators/). Khoá cứng theo tài khoản cho kẻ tấn công cách khoá nạn nhân.",
    },
    {
      t: "**Login và reset trả cùng thông báo, cùng thời gian** dù tài khoản có tồn tại hay không.",
      why: "OWASP yêu cầu thông báo lỗi chung cho login, reset và khôi phục mật khẩu, không thoát sớm khi user không tồn tại (https://cheatsheetseries.owasp.org/cheatsheets/Authentication_Cheat_Sheet.html). Với reset, thời gian phản hồi đồng đều nhờ xử lý bất đồng bộ hoặc chạy cùng một đường code (https://cheatsheetseries.owasp.org/cheatsheets/Forgot_Password_Cheat_Sheet.html).",
    },
    {
      t: "**Token reset**: CSPRNG, đủ dài, gắn một user, dùng một lần, có hạn, giới hạn số yêu cầu mỗi tài khoản.",
      why: "Đây là danh sách yêu cầu của OWASP; cheat sheet không ghi con số cụ thể cho độ dài hay hạn (https://cheatsheetseries.owasp.org/cheatsheets/Forgot_Password_Cheat_Sheet.html). Đừng đổi trạng thái tài khoản trước khi có token hợp lệ.",
    },
    {
      t: "**Link trong email (reset, xác minh, magic link) dựng từ base URL HTTPS cố định**, không từ header `Host` hay `X-Forwarded-Host`.",
      why: "Nếu code dựng link từ header, kẻ tấn công gửi yêu cầu reset cho email nạn nhân kèm `Host` trỏ về domain của mình. Email thật từ hệ thống khi đó chứa token hợp lệ nhưng link trỏ sang domain kẻ tấn công. Nạn nhân chỉ cần bấm vào link là token bị gửi tới server của kẻ tấn công, và hắn dùng token đó để đặt lại mật khẩu trên site thật; đây là password reset poisoning (https://portswigger.net/web-security/host-header/exploiting/password-reset-poisoning). OWASP yêu cầu URL reset được ghi cứng hoặc kiểm tra theo danh sách domain tin cậy, và phải dùng HTTPS (https://cheatsheetseries.owasp.org/cheatsheets/Forgot_Password_Cheat_Sheet.html). Trong Django, `ALLOWED_HOSTS` khiến `get_host()` từ chối host không nằm trong danh sách (kể cả `X-Forwarded-Host` khi bật `USE_X_FORWARDED_HOST`), nhưng code đọc thẳng header từ `request.META` thì bỏ qua lớp kiểm tra này (https://docs.djangoproject.com/en/stable/ref/settings/#allowed-hosts).",
    },
    "**Báo người dùng** khi đăng nhập đáng ngờ và cho xem lịch sử đăng nhập gần đây.",
  ],
  sections: [
    {
      title: "Ví dụ: đếm hai khoá và tránh lộ tài khoản (Python)",
      code: {
        lang: "python",
        lines: [
          "import time",
          "",
          "DUMMY_HASH = hash_password(\"x\")",
          ["fails: dict[str, list[float]] = {}", "Thực tế dùng Redis; ở đây minh hoạ trong bộ nhớ."],
          "",
          "def recent(key, window=900):",
          "    now = time.time()",
          "    fails[key] = [t for t in fails.get(key, []) if now - t < window]",
          "    return len(fails[key])",
          "",
          "def login(email, ip, password, users):",
          ["    if recent(f\"acct:{email}\") >= 10 or recent(f\"ip:{ip}\") >= 50:", "Hai khoá đếm: tài khoản và nguồn. Ngưỡng 10, 50 và cửa sổ 900 giây chỉ là ví dụ."],
          ["        return \"429: thử lại sau\"", "Chậm lại, không báo tài khoản có tồn tại."],
          "    user = users.get(email)",
          ["    stored = user.pw_hash if user else DUMMY_HASH", "Luôn tốn một lần hash."],
          "    ok = verify_password(password, stored) and user is not None",
          "    if not ok:",
          "        now = time.time()",
          "        fails.setdefault(f\"acct:{email}\", []).append(now)",
          "        fails.setdefault(f\"ip:{ip}\", []).append(now)",
          ["        return \"401: email hoặc mật khẩu sai\"", "Cùng một thông báo cho mọi nguyên nhân."],
          "    return \"200\"",
        ],
      },
    },
  ],
  tips: [
    "Bị hỏi \"khoá sau 5 lần sai\", nêu rủi ro **khoá nạn nhân** rồi đề xuất làm chậm và MFA.",
  ],
  cards: [
    ["Credential stuffing khác brute force ở đâu?", "Stuffing thử cặp email và mật khẩu rò rỉ từ nơi khác, mỗi tài khoản vài lần; brute force thử nhiều mật khẩu cho một tài khoản."],
    ["Vì sao rate limit theo IP không đủ?", "Botnet và proxy chia nhỏ lượng thử xuống mỗi IP vài lần; cần thêm đếm theo tài khoản, thiết bị và MFA."],
    ["Làm sao không lộ email có tồn tại?", "Cùng thông báo và cùng thời gian cho login sai và reset; luôn chạy một lần hash dù không có user."],
  ],
});
