BK.topic({
  id: "net-cors-cookies",
  track: "cs",
  section: "cs-net",
  title: "CORS, cookie & CSRF",
  goal: "Cấu hình CORS, cookie flag và chặn CSRF",
  needs: ["net-http-semantics"],
  tldr: {
    t: "**CORS**: trình duyệt cho script origin khác **đọc response** khi server cho phép. CSRF lợi dụng cookie tự gửi kèm. Chặn CSRF bằng token và cookie flag, không bằng CORS.",
    why: "Request đơn giản vẫn tới server và vẫn chạy; CORS chỉ quyết định script có được đọc kết quả hay không (https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/CORS).",
  },
  story: {
    problem: "Trang lạ gửi form POST tới API chuyển tiền, trình duyệt tự đính cookie phiên của nạn nhân.",
    idea: "Bắt request đổi trạng thái mang thứ trang lạ không đọc được: CSRF token, header tuỳ chỉnh.",
    tradeoff: "Thêm token vào mọi form và request, cấu hình CORS chặt hơn.",
  },
  diagrams: [
    {
      src: "content/svg/net-cors-cookies.svg",
      caption: "Simple request gửi thẳng và chỉ cần Access-Control-Allow-Origin để script đọc được, còn request khác phải qua preflight OPTIONS trước khi gửi request thật.",
      source: "https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/CORS",
    },
  ],
  table: {
    head: ["Cookie flag", "Tác dụng", "Chống"],
    rows: [
      {
        cells: ["`HttpOnly`", "JavaScript không đọc được cookie", "XSS lấy cắp phiên"],
        why: "Cookie vẫn đi kèm `fetch()`, nên XSS vẫn gửi request thay user được; flag chỉ giảm thiệt hại (https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Set-Cookie).",
      },
      ["`Secure`", "Chỉ gửi qua HTTPS", "Nghe lén trên mạng"],
      {
        cells: ["`SameSite=Lax`", "Không gửi ở request con cross-site", "Phần lớn CSRF"],
        why: "Lax vẫn gửi cookie khi điều hướng top-level bằng GET, nên GET không được đổi trạng thái.",
      },
      ["`SameSite=None`", "Gửi mọi nơi, bắt buộc kèm `Secure`", "Không chống gì"],
      ["Tiền tố `__Host-`", "Bắt `Secure`, `Path=/`, không `Domain`", "Subdomain ghi đè cookie"],
    ],
  },
  points: [
    {
      t: "**Simple request**: GET, HEAD, POST với `Content-Type` là form hoặc `text/plain`, không header tuỳ chỉnh. Còn lại phải **preflight** `OPTIONS` trước.",
      why: "Form HTML vốn gửi được những request này từ xưa, nên server không cần đồng ý để nhận. Preflight bảo vệ server khỏi kiểu request mà form không gửi được.",
    },
    {
      t: "`Access-Control-Max-Age` cho trình duyệt cache kết quả preflight; không gửi header này thì chỉ cache 5 giây.",
      why: "Trình duyệt còn đặt trần riêng: Firefox 24 giờ, Chromium 2 giờ (https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Access-Control-Max-Age). Thiếu header này thì gần như mọi request không đơn giản tốn thêm một vòng OPTIONS.",
    },
    {
      t: "**Gửi kèm cookie** (`credentials: \"include\"`): server phải trả `Access-Control-Allow-Credentials: true` và **một origin cụ thể**, không được `*`.",
      why: "Phản chiếu nguyên header `Origin` mà không kiểm allowlist thì mọi trang đều đọc được dữ liệu của user đang đăng nhập.",
    },
    {
      t: "**Trả origin cụ thể thì thêm `Vary: Origin`**, để cache không phát response của origin này cho origin khác.",
      why: "`Access-Control-Allow-Origin` đổi theo header `Origin` của request; thiếu `Vary: Origin` thì CDN hay cache trình duyệt có thể dùng lại bản đã lưu cho origin khác, và request hợp lệ bị CORS chặn (https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Access-Control-Allow-Origin).",
    },
    {
      t: "Chống CSRF: **synchronizer token** (có session), **signed double-submit cookie** (stateless), kiểm `Sec-Fetch-Site`.",
      why: "Trang lạ gửi được request nhưng không đọc được token trong trang hay cookie của origin khác, nên không đoán ra token. `Sec-Fetch-Site` do trình duyệt đặt, script không giả được (https://cheatsheetseries.owasp.org/cheatsheets/Cross-Site_Request_Forgery_Prevention_Cheat_Sheet.html).",
    },
    {
      t: "API chỉ gọi bằng `fetch` có thể bắt buộc **header tuỳ chỉnh** như `X-CSRF-Token`.",
      why: "Header tuỳ chỉnh buộc preflight, và CORS chặt sẽ từ chối origin lạ, nên trang lạ không gửi được request mang header đó.",
    },
    "**XSS phá mọi lớp chống CSRF**, vì script chạy ngay trên origin của bạn (https://cheatsheetseries.owasp.org/cheatsheets/Cross-Site_Request_Forgery_Prevention_Cheat_Sheet.html).",
  ],
  tips: [
    "Hỏi \"CORS chặn ở đâu\": trình duyệt chặn script đọc response; server vẫn nhận request.",
  ],
  cards: [
    ["CORS chặn ở client hay server?", "Trình duyệt chặn script đọc response. Request đơn giản vẫn tới server và vẫn được xử lý."],
    ["SameSite cookie chống gì?", "Chống CSRF bằng cách không gửi cookie trong request cross-site. Lax vẫn gửi khi điều hướng GET."],
    ["Vì sao không dùng `*` khi gửi kèm cookie?", "Trình duyệt từ chối; nếu cho phép thì mọi trang đọc được dữ liệu của user đang đăng nhập."],
  ],
});
