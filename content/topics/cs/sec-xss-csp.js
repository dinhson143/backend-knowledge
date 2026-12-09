BK.topic({
  id: "sec-xss-csp",
  track: "cs",
  section: "cs-security",
  title: "XSS & Content Security Policy",
  goal: "Phân biệt ba loại XSS, đưa dữ liệu vào trang an toàn và bật strict CSP, Trusted Types",
  needs: ["sec-web-attacks", "net-cors-cookies"],
  tldr: {
    t: "**XSS**: dữ liệu không tin được vào trang và bị chạy như code. Chặn chính bằng encode theo ngữ cảnh và **sink** (API ghi vào trang) an toàn; CSP, Trusted Types là lớp phụ.",
    why: "Định nghĩa theo OWASP (https://cheatsheetseries.owasp.org/cheatsheets/Cross_Site_Scripting_Prevention_Cheat_Sheet.html). MDN: CSP không thay được sanitize; làm cả hai để CSP vẫn bảo vệ khi sanitize lọt (https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/CSP).",
  },
  story: {
    problem: "Comment chứa `<img src=x onerror=...>` được gán vào `innerHTML`; ai mở bài viết cũng chạy script gửi request thay họ.",
    idea: "Đưa dữ liệu vào trang bằng sink coi nó là text, và bật CSP để script không có nonce không chạy dù lọt.",
    tradeoff: "Strict CSP buộc bỏ inline script và event handler inline, phải sửa nhiều template cũ.",
  },
  diagrams: [
    {
      src: "content/svg/sec-xss-csp-stored-attack.svg",
      caption: "Comment chứa `<img onerror>` được lưu rồi gán vào `innerHTML` ở trình duyệt người đọc, trừ khi trang dùng `textContent` hoặc strict CSP chặn handler không có nonce.",
      source: "https://cheatsheetseries.owasp.org/cheatsheets/Cross_Site_Scripting_Prevention_Cheat_Sheet.html",
    },
  ],
  table: {
    head: ["Loại XSS", "Payload nằm ở đâu", "Server thấy payload?"],
    rows: [
      {
        cells: ["Stored", "Lưu trong database, ví dụ comment, rồi trả cho mọi người xem.", "Có, nằm trong dữ liệu đã lưu."],
        why: "Payload chạy với mọi người mở trang, không cần dụ từng người mở link (https://community.owasp.org/Types_of_Cross-Site_Scripting).",
      },
      {
        cells: ["Reflected", "Nằm trong request, server phản chiếu ngay vào response.", "Có, trong request đó."],
        why: "Ví dụ: trang tìm kiếm in lại từ khoá không encode. Kẻ tấn công phải dụ nạn nhân mở link chứa payload.",
      },
      {
        cells: ["DOM-based", "Script phía client đọc dữ liệu rồi ghi vào DOM bằng sink nguy hiểm.", "Có thể không: response không đổi."],
        why: "OWASP chia lại thành server XSS và client XSS; DOM-based là một phần của client XSS, và cả hai đều có thể stored hoặc reflected (https://community.owasp.org/Types_of_Cross-Site_Scripting). Bộ lọc chặn request ở server có thể bỏ sót XSS xảy ra hoàn toàn trong trình duyệt (https://cheatsheetseries.owasp.org/cheatsheets/Cross_Site_Scripting_Prevention_Cheat_Sheet.html).",
      },
    ],
  },
  sections: [
    {
      title: "Stored XSS đi từng bước",
      flow: true,
      points: [
        {
          t: "**Kẻ tấn công đăng comment** chứa thẻ có event handler; server lưu như dữ liệu thường.",
          why: "Server không chạy payload nên không thấy gì bất thường. Lọc ở server dễ sót vì payload chỉ thành code khi vào đúng ngữ cảnh ở trình duyệt.",
        },
        {
          t: "**Mọi người mở bài** đều nhận comment đó, không cần dụ từng nạn nhân mở link.",
          why: "Đây là chỗ stored XSS khác reflected XSS: payload nằm sẵn trong dữ liệu của site, nên ai xem bài cũng bị chạy script, kẻ tấn công không phải gửi link độc cho từng người (https://community.owasp.org/Types_of_Cross-Site_Scripting).",
        },
        {
          t: "**Script client gán vào `innerHTML`**; trình duyệt parse thành thẻ và chạy `onerror`.",
          why: "`innerHTML` parse chuỗi thành HTML. Ảnh `src=x` nạp lỗi nên handler chạy với quyền của người đọc, trên origin của site.",
        },
        {
          t: "**Chặn gốc**: dùng `textContent` hoặc `createTextNode`.",
          why: "Hai sink này không parse HTML nên payload chỉ hiện như chữ (https://cheatsheetseries.owasp.org/cheatsheets/Cross_Site_Scripting_Prevention_Cheat_Sheet.html). Cần cho user soạn HTML thì sanitize bằng DOMPurify.",
        },
        {
          t: "**Lớp phụ**: strict CSP chỉ chạy script mang nonce đúng.",
          why: "Handler inline không có nonce nên bị chặn dù payload lọt qua bước 4. MDN nhắc CSP không thay được sanitize (https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/CSP).",
        },
      ],
    },
    {
      title: "Đưa dữ liệu vào trang an toàn",
      table: {
        head: ["Dữ liệu rơi vào", "Cách làm đúng"],
        rows: [
          ["Nội dung HTML", "Encode entity cho `&`, `<`, `>`, `\"`, `'`; template của framework làm sẵn."],
          ["Giá trị attribute", "Encode cho attribute và luôn đặt giá trị trong dấu nháy."],
          {
            cells: ["Tham số trong URL", "Percent-encode giá trị bằng `encodeURIComponent()`."],
            why: "Chỉ encode giá trị tham số, không encode cả URL; URL do code xử lý vẫn là ngữ cảnh nguy hiểm (https://cheatsheetseries.owasp.org/cheatsheets/Cross_Site_Scripting_Prevention_Cheat_Sheet.html).",
          },
          {
            cells: ["CSS", "Không ghép dữ liệu vào CSS; dùng `setProperty()` với giá trị trong allowlist."],
            why: "OWASP khuyên không chèn dữ liệu không tin được vào CSS; `setProperty()` với tên thuộc tính cố định và giá trị trong allowlist chỉ đổi được đúng một thuộc tính (https://cheatsheetseries.owasp.org/cheatsheets/Cross_Site_Scripting_Prevention_Cheat_Sheet.html).",
          },
          {
            cells: ["HTML do user soạn (rich text)", "Sanitize bằng DOMPurify, không sửa output sau khi sanitize."],
            why: "OWASP khuyên DOMPurify, nhắc cập nhật sanitizer thường xuyên và không sửa output sau khi sanitize, vì sửa xong có thể mở lại lỗ (https://cheatsheetseries.owasp.org/cheatsheets/Cross_Site_Scripting_Prevention_Cheat_Sheet.html).",
          },
        ],
      },
      points: [
        {
          t: "**Tránh ngữ cảnh nguy hiểm**: không đặt dữ liệu trong `<script>`, `<style>`, comment HTML, tên tag hay tên attribute, `eval()`, `setTimeout()` với chuỗi.",
          why: "Ở các chỗ này encode không đủ, vì trình duyệt hiểu dữ liệu là code theo luật riêng của ngữ cảnh đó (https://cheatsheetseries.owasp.org/cheatsheets/Cross_Site_Scripting_Prevention_Cheat_Sheet.html). Với event, OWASP khuyên dùng `addEventListener()` với hàm tin được và truyền giá trị của user như dữ liệu.",
        },
        {
          t: "**`setAttribute` chỉ an toàn khi tên attribute cố định**; event handler và `srcdoc` hiểu giá trị là code.",
          why: "Attribute chứa URL còn phải kiểm URL (https://cheatsheetseries.owasp.org/cheatsheets/Cross_Site_Scripting_Prevention_Cheat_Sheet.html). Nếu chỉ cần hiện chữ thì đừng dùng attribute hay `innerHTML`, hãy dùng `textContent` hoặc `createTextNode` như bước 4 của luồng stored XSS.",
        },
        {
          t: "**Lối thoát của framework**: `dangerouslySetInnerHTML` (React), `bypassSecurityTrustAs*` (Angular), `unsafeHTML` (Lit) mở lại lỗ XSS.",
          why: "Framework tự escape khi render; các API này cố ý bỏ qua bước đó, nên dữ liệu đi qua chúng phải được sanitize trước (https://cheatsheetseries.owasp.org/cheatsheets/Cross_Site_Scripting_Prevention_Cheat_Sheet.html).",
        },
      ],
    },
    {
      title: "Strict CSP",
      intro: "CSP là header trình duyệt dùng để quyết định script nào được chạy. Strict CSP tin script theo nonce hoặc hash, không theo danh sách host.",
      table: {
        head: ["Directive", "Làm gì"],
        rows: [
          {
            cells: ["`script-src 'nonce-…'`", "Chỉ chạy script mang đúng nonce của response này."],
            why: "Nonce phải khác nhau ở mỗi response và không đoán được (https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/CSP). Script kẻ tấn công chèn vào không biết nonce nên không chạy.",
          },
          {
            cells: ["`'strict-dynamic'`", "Script đã tin được nạp thêm script khác không cần nonce."],
            why: "Tiện cho thư viện tự nạp script con, nhưng nếu script đó tạo `<script>` từ dữ liệu không tin được thì CSP không chặn (https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/CSP).",
          },
          ["`object-src 'none'`", "Chặn mọi `<object>` và `<embed>`."],
          ["`base-uri 'none'`", "Chặn thẻ `<base>` đổi gốc của URL tương đối."],
          {
            cells: ["`frame-ancestors 'none'`", "Không cho trang khác nhúng trang này vào `<iframe>`."],
            why: "Chặn clickjacking: trang lạ nhúng trang của bạn trong suốt rồi lừa user bấm. Directive này thay `X-Frame-Options` và linh hoạt hơn (https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/CSP). Xem Security Response Headers cho các header bảo mật khác.",
          },
          {
            cells: ["`require-trusted-types-for 'script'`", "Gán chuỗi thường vào sink như `innerHTML` sẽ ném `TypeError`."],
            why: "Sink chỉ nhận object do một policy tạo ra, ví dụ policy gọi DOMPurify; directive `trusted-types` giới hạn tên policy được tạo (https://developer.mozilla.org/en-US/docs/Web/API/Trusted_Types_API). Trusted Types thành Baseline từ tháng 2/2026.",
          },
        ],
      },
      points: [
        {
          t: "**CSP theo danh sách host yếu**: dễ vô tình cho phép domain có chỗ chạy được script tuỳ ý.",
          why: "MDN dẫn ví dụ tích hợp Google Analytics phải thêm 187 domain Google vào allowlist (https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/CSP). Danh sách dài như vậy khó giữ đúng, nên strict CSP dùng nonce hoặc hash.",
        },
        {
          t: "**Triển khai bằng `Content-Security-Policy-Report-Only` trước**: trình duyệt báo vi phạm nhưng không chặn.",
          why: "Có cả hai header thì header thường được áp, bản Report-Only chỉ báo, nên thử được policy mới cạnh policy cũ. Report-Only không đặt được bằng thẻ `<meta>` (https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/CSP).",
        },
      ],
    },
    {
      title: "Ví dụ: escape output và gắn CSP có nonce (Python)",
      code: {
        lang: "python",
        lines: [
          "import html",
          "import secrets",
          "",
          "def render_comment(comment):",
          ["    nonce = secrets.token_urlsafe(16)", "Nonce mới, ngẫu nhiên cho mỗi response."],
          "    body = (f\"<p>{html.escape(comment)}</p>\"",
          ["            f'<script nonce=\"{nonce}\" src=\"/app.js\"></script>')", "Chỉ script của mình mang nonce."],
          "    csp = (f\"script-src 'nonce-{nonce}' 'strict-dynamic'; \"",
          "           \"object-src 'none'; base-uri 'none'; frame-ancestors 'none'\")",
          "    return body, {\"Content-Security-Policy\": csp}",
          "",
          "body, headers = render_comment('<img src=x onerror=\"alert(1)\">')",
          ["print(body.split(\"<script\")[0])", "In <p>&lt;img src=x onerror=&quot;alert(1)&quot;&gt;</p>"],
          ["print(headers[\"Content-Security-Policy\"].startswith(\"script-src 'nonce-\"))", "In True"],
        ],
      },
    },
  ],
  tips: [
    "Hỏi chống XSS: kể encode theo ngữ cảnh và sink an toàn trước, rồi strict CSP và Trusted Types như lớp phụ.",
  ],
  cards: [
    ["DOM-based XSS khác reflected XSS ở đâu?", "Reflected: server chèn payload vào response. DOM-based: script phía client tự ghi payload vào DOM, response có thể không đổi."],
    ["Vì sao strict CSP dùng nonce thay cho danh sách host?", "Danh sách host dài, dễ có domain chạy được script tuỳ ý. Nonce mỗi response khác, script chèn vào không biết."],
    ["Đã có CSP thì còn cần encode output không?", "Cần. CSP là lớp phụ; MDN nói CSP không thay được sanitize."],
  ],
});
