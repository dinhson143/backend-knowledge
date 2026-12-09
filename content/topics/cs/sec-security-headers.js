BK.topic({
  id: "sec-security-headers",
  track: "cs",
  section: "cs-security",
  title: "Security Response Headers",
  goal: "Đặt HSTS, nosniff, Referrer-Policy, COOP, COEP, CORP đúng giá trị và bật HSTS an toàn",
  needs: ["sec-xss-csp", "net-tls"],
  tldr: {
    t: "**Security response header** bật thêm hàng rào trong trình duyệt: **HSTS** ép HTTPS, `nosniff` cấm đoán MIME, Referrer-Policy giữ URL không lộ, COOP, COEP, CORP tách trang khỏi origin lạ.",
    why: "Header chỉ là lớp phụ; lỗ hổng trong code vẫn phải sửa ở code. Giá trị khuyên dùng lấy từ OWASP HTTP Headers Cheat Sheet (https://cheatsheetseries.owasp.org/cheatsheets/HTTP_Headers_Cheat_Sheet.html). CSP và `frame-ancestors` nằm ở topic riêng: xem XSS & Content Security Policy.",
  },
  story: {
    problem: "User gõ `shop.example` ở Wi-Fi quán cà phê; request `http` đầu tiên bị chặn giữa đường và chuyển tới trang giả.",
    idea: "Trả HSTS để trình duyệt tự đổi sang `https` từ lần sau, và preload để cả lần đầu cũng không đi `http`.",
    tradeoff: "HSTS với `includeSubDomains` khoá mọi subdomain vào HTTPS; subdomain nội bộ chưa có TLS sẽ không mở được.",
  },
  diagrams: [
    {
      src: "content/svg/sec-security-headers-hsts-rollout.svg",
      caption: "HSTS bật qua bốn mức `max-age` tăng dần, để lỗi cấu hình ở mức đầu chỉ khoá trình duyệt vài phút thay vì nhiều tháng.",
      source: "https://hstspreload.org/",
    },
  ],
  table: {
    head: ["Header", "Giá trị OWASP khuyên", "Chặn gì"],
    rows: [
      {
        cells: ["`Strict-Transport-Security`", "`max-age=63072000; includeSubDomains; preload`", "Trình duyệt đi `http` hoặc cho bấm qua lỗi chứng chỉ."],
        why: "`max-age` là số giây trình duyệt nhớ host chỉ dùng HTTPS; `includeSubDomains` áp cho mọi subdomain. Gặp lỗi TLS ở host HSTS, trình duyệt không cho người dùng bấm bỏ qua (https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Strict-Transport-Security).",
      },
      {
        cells: ["`X-Content-Type-Options`", "`nosniff`", "Trình duyệt đoán file `text/plain` là HTML hoặc script."],
        why: "Với `nosniff`, script và stylesheet có MIME sai bị chặn, các response khác dùng nguyên `Content-Type` đã khai (https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/X-Content-Type-Options). Header chỉ đúng khi `Content-Type` được đặt chuẩn cho mọi response. Xem Kiểm và phục vụ file không tin cậy.",
      },
      {
        cells: ["`Referrer-Policy`", "`strict-origin-when-cross-origin`", "Path và query chứa token lộ sang site khác qua `Referer`."],
        why: "Giá trị này gửi đủ URL cho request cùng origin, chỉ gửi origin khi sang origin khác qua HTTPS, và không gửi gì khi hạ xuống HTTP. Đây là mặc định khi không đặt policy, theo bản sửa spec Fetch tháng 11/2020 (https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Referrer-Policy). OWASP vẫn khuyên đặt rõ thay vì dựa vào mặc định.",
      },
      {
        cells: ["`Permissions-Policy`", "`geolocation=(), camera=(), microphone=()`", "Script hoặc iframe lạ dùng tính năng trình duyệt site không cần."],
        why: "OWASP khuyên tắt mọi tính năng site không dùng, hoặc chỉ cho domain được phép (https://cheatsheetseries.owasp.org/cheatsheets/HTTP_Headers_Cheat_Sheet.html).",
      },
      {
        cells: ["`X-XSS-Protection`", "`0`, hoặc không đặt.", "Không dùng để chống XSS; OWASP khuyên tắt."],
        why: "OWASP khuyên không đặt hoặc tắt hẳn header này (https://cheatsheetseries.owasp.org/cheatsheets/HTTP_Headers_Cheat_Sheet.html). Chống XSS bằng encode output và CSP.",
      },
      {
        cells: ["`Server`, `X-Powered-By`", "Bỏ hẳn, hoặc giá trị không lộ phiên bản.", "Lộ tên và phiên bản phần mềm server đang chạy."],
        why: "OWASP: bỏ mọi `X-Powered-By`; `Server` thì bỏ hoặc đặt giá trị không mang thông tin (https://cheatsheetseries.owasp.org/cheatsheets/HTTP_Headers_Cheat_Sheet.html).",
      },
    ],
  },
  sections: [
    {
      title: "Bật HSTS mà không khoá nhầm",
      intro: "HSTS khó rút lại vì trình duyệt nhớ theo `max-age`. hstspreload.org đề xuất tăng dần qua bốn bước.",
      flow: true,
      points: [
        {
          t: "**Rà mọi subdomain** — kiểm tra từng subdomain, cả subdomain nội bộ, chạy được HTTPS.",
          why: "`includeSubDomains` áp HSTS cho cả subdomain không public, nên một máy nội bộ chỉ có `http` sẽ không mở được (https://hstspreload.org/).",
        },
        {
          t: "**Thử với `max-age` ngắn** — gửi `max-age=300; includeSubDomains` trên mọi response HTTPS.",
          why: "Lỗi ở giai đoạn này chỉ khoá trình duyệt 5 phút. Header gửi qua `http` bị trình duyệt bỏ qua, để kẻ đứng giữa không sửa được nó (https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Strict-Transport-Security).",
        },
        {
          t: "**Tăng dần `max-age`** — lên một tuần (`604800`) rồi một tháng (`2592000`), chờ hết mỗi mức.",
          why: "Mỗi giai đoạn theo dõi trang lỗi và metric như traffic, sửa xong rồi chờ đủ `max-age` của giai đoạn đó mới sang mức sau (https://hstspreload.org/).",
        },
        {
          t: "**Gửi preload** — `max-age` ít nhất `31536000`, có `includeSubDomains` và `preload`, cổng 80 redirect sang HTTPS cùng host.",
          why: "Preload đưa domain vào danh sách cài sẵn trong trình duyệt, nên lần truy cập đầu tiên cũng không đi `http` (https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Strict-Transport-Security). Gỡ khỏi danh sách mất nhiều tháng mới tới người dùng Chrome (https://hstspreload.org/).",
        },
      ],
    },
    {
      title: "COOP, COEP, CORP: tách trang khỏi origin lạ",
      intro: "Ba header này chặn trang khác giữ tham chiếu tới cửa sổ của bạn hoặc nhúng tài nguyên của bạn.",
      table: {
        head: ["Header", "Ai đặt, trên response nào", "Làm gì"],
        rows: [
          {
            cells: ["`Cross-Origin-Opener-Policy` (COOP)", "Trang HTML của bạn.", "`same-origin` tách cửa sổ khỏi trang khác origin mở nó hoặc do nó mở."],
            why: "Trang lạ mở trang của bạn bằng `window.open()` không đọc được global object, và cửa sổ mở trong nhóm mới không dùng được `window.opener` (https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Cross-Origin-Opener-Policy). Mặc định là `unsafe-none`; `same-origin-allow-popups` giữ được popup OAuth hay thanh toán.",
          },
          {
            cells: ["`Cross-Origin-Resource-Policy` (CORP)", "Tài nguyên của bạn: ảnh, script, JSON.", "Chặn site khác nhúng tài nguyên bằng request `no-cors`."],
            why: "Giá trị `same-origin`, `same-site` hoặc `cross-origin` nói ai được nạp tài nguyên (https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Cross-Origin-Resource-Policy). OWASP khuyên `same-site`.",
          },
          {
            cells: ["`Cross-Origin-Embedder-Policy` (COEP)", "Trang HTML của bạn.", "`require-corp` chỉ nạp tài nguyên khác origin có CORP cho phép hoặc qua CORS."],
            why: "`credentialless` cho nạp tài nguyên `no-cors` không có CORP nhưng bỏ cookie khỏi request (https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Cross-Origin-Embedder-Policy). Dùng nó khi CDN bên thứ ba chưa gửi CORP.",
          },
        ],
      },
      points: [
        {
          t: "**Cross-origin isolated** cần COOP `same-origin` cùng COEP `require-corp` hoặc `credentialless`; khi đó mới dùng được `SharedArrayBuffer`.",
          why: "Trang isolated chỉ chung browsing context group với trang cùng origin và có thể chạy trong process riêng, giảm XS-Leaks (https://developer.mozilla.org/en-US/docs/Web/API/Window/crossOriginIsolated). `performance.now()` cũng chính xác hơn. Kiểm bằng `window.crossOriginIsolated`.",
        },
        {
          t: "**COOP một mình chưa đủ**: vẫn cần cookie `HttpOnly` và kiểm Fetch Metadata.",
          why: "MDN ghi rõ COOP không được coi là biện pháp bảo mật đủ khi đứng riêng (https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Cross-Origin-Opener-Policy). Xem CORS, cookie & CSRF cho Fetch Metadata.",
        },
      ],
    },
  ],
  tips: [
    "Kể header theo việc chặn: HSTS cho downgrade, `nosniff` cho đoán MIME, CSP cho XSS, COOP và CORP cho rò rỉ khác origin.",
  ],
  cards: [
    ["Vì sao HSTS vẫn hở ở lần truy cập đầu?", "Trình duyệt chưa nhận header nên request `http` đầu tiên vẫn bị chặn được; preload list vá chỗ này."],
    ["Gửi `Strict-Transport-Security` qua `http` có tác dụng không?", "Không. Trình duyệt bỏ qua để kẻ đứng giữa không sửa hay tự thêm header."],
    ["COEP `require-corp` làm vỡ ảnh từ CDN khác thì sửa sao?", "Cho CDN gửi CORP hoặc nạp qua CORS; không được thì dùng COEP `credentialless`."],
  ],
});
