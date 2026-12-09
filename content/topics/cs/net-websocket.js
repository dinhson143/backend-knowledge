BK.topic({
  id: "net-websocket",
  track: "cs",
  section: "cs-net",
  title: "WebSocket: handshake, frame, ping",
  goal: "Đọc handshake Upgrade, frame, ping và close code; cấu hình proxy để kết nối không bị cắt",
  needs: ["net-http-semantics", "net-tcp-deep"],
  tldr: {
    t: "**WebSocket** mở bằng một request HTTP `Upgrade`; server trả `101` rồi hai bên gửi **frame** hai chiều trên cùng kết nối TCP. Ping/pong giữ kết nối sống, close frame đóng kèm mã lý do.",
    why: "Sau handshake, kết nối không còn là HTTP: mỗi message đi thành một hoặc nhiều frame có opcode (https://www.rfc-editor.org/rfc/rfc6455#section-5). Chọn WebSocket hay SSE, polling: xem Realtime Updates.",
  },
  story: {
    problem: "Chat chạy tốt ở máy dev, lên production thì kết nối nào im quá 60 giây cũng bị proxy cắt.",
    idea: "Hiểu handshake và frame để proxy chuyển đúng `Upgrade`, server ping định kỳ và đóng bằng mã rõ nghĩa.",
    tradeoff: "Kết nối dài gắn với một server: deploy, scale và kiểm quyền phải xử lý cho từng kết nối đang mở.",
  },
  diagrams: [
    {
      src: "content/svg/net-websocket-handshake-frames.svg",
      caption: "Một GET có `Upgrade` được trả `101`, rồi cùng kết nối TCP chở frame hai chiều tới khi hai bên trao close frame.",
      source: "https://www.rfc-editor.org/rfc/rfc6455",
    },
  ],
  sections: [
    {
      title: "Handshake: từ HTTP sang WebSocket",
      flow: true,
      points: [
        {
          t: "**Client gửi GET Upgrade** — kèm `Upgrade: websocket`, `Connection: Upgrade`, `Sec-WebSocket-Key` ngẫu nhiên và `Origin`.",
          why: "Cơ chế đổi giao thức này thuộc HTTP/1.1. URI `ws://` mặc định cổng 80, `wss://` (WebSocket trên TLS) mặc định cổng 443 (https://www.rfc-editor.org/rfc/rfc6455#section-3).",
        },
        {
          t: "**Server kiểm Origin và danh tính** — không hợp lệ thì trả lỗi HTTP như `403`, không nâng cấp.",
          why: "RFC 6455 không quy định cách xác thực; server dùng cookie, HTTP authentication hay TLS như mọi HTTP server (https://www.rfc-editor.org/rfc/rfc6455#section-10.5). Từ chối Origin thì phải trả mã lỗi HTTP phù hợp (https://www.rfc-editor.org/rfc/rfc6455#section-4.2.2).",
        },
        {
          t: "**Server trả `101 Switching Protocols`** — kèm `Sec-WebSocket-Accept` tính từ key của client.",
          why: "Accept là base64 của SHA-1(key nối GUID `258EAFA5-E914-47DA-95CA-C5AB0DC85B11`), chứng minh server thật sự hiểu WebSocket. Mã khác 101 nghĩa là handshake chưa xong (https://www.rfc-editor.org/rfc/rfc6455#section-1.3).",
        },
        {
          t: "**Hai bên gửi frame** — kết nối TCP giờ chở frame WebSocket theo cả hai chiều, bất kỳ lúc nào.",
          why: "Không còn cặp request/response: server đẩy xuống mà không cần client hỏi trước (https://www.rfc-editor.org/rfc/rfc6455#section-5).",
        },
        {
          t: "**Đóng bằng close frame** — một bên gửi close kèm mã; bên kia gửi lại close rồi đóng TCP.",
          why: "Bên nhận close mà chưa gửi close thì phải gửi lại một close frame; đã gửi close thì không gửi thêm data frame. Sau đó server đóng TCP ngay, client nên chờ server đóng trước (https://www.rfc-editor.org/rfc/rfc6455#section-5.5.1).",
        },
      ],
    },
    {
      title: "Frame và opcode",
      intro: "Mỗi frame có opcode cho biết loại. Control frame (close, ping, pong) có payload tối đa 125 byte và không được chia nhỏ.",
      table: {
        head: ["Opcode", "Loại", "Cần nhớ"],
        rows: [
          {
            cells: ["`0x1`", "Text", "Toàn bộ message phải là UTF-8 hợp lệ."],
            why: "Quy định ở https://www.rfc-editor.org/rfc/rfc6455#section-5.6. Dữ liệu nhị phân như protobuf đi bằng frame binary.",
          },
          ["`0x2`", "Binary", "Byte tuỳ app định nghĩa, ví dụ protobuf."],
          ["`0x0`", "Continuation", "Mảnh tiếp theo khi một message bị chia nhiều frame."],
          ["`0x8`", "Close", "Báo đóng, payload có thể chứa mã đóng và lý do."],
          {
            cells: ["`0x9` / `0xA`", "Ping / Pong", "Nhận ping thì phải trả pong cùng payload."],
            why: "Ngoại lệ duy nhất: đã nhận close frame thì không cần trả pong (https://www.rfc-editor.org/rfc/rfc6455#section-5.5.2). Pong phải mang đúng application data của ping (https://www.rfc-editor.org/rfc/rfc6455#section-5.5.3).",
          },
        ],
      },
    },
    {
      title: "Mã đóng hay gặp",
      intro: "Cột \"Nghĩa\" theo RFC 6455 §7.4.1; cột \"Khi nào thấy\" là tình huống ví dụ. Deploy gateway không gây reconnect storm: xem Realtime Gateway Ở Quy Mô Lớn.",
      table: {
        head: ["Mã", "Nghĩa", "Khi nào thấy"],
        rows: [
          ["1000", "Đóng bình thường, xong việc.", "Client hoặc server chủ động kết thúc phiên."],
          ["1001", "Going away: một bên rời đi.", "Server tắt để deploy, trình duyệt rời trang."],
          {
            cells: ["1006", "Đóng bất thường, không có close frame.", "TCP đứt, proxy cắt, process chết."],
            why: "1006 là giá trị dành riêng, không bên nào được gửi trong close frame; thư viện tự gán khi kết nối mất mà không có close frame (https://www.rfc-editor.org/rfc/rfc6455#section-7.4.1).",
          },
          ["1008", "Vi phạm policy, mã chung khi không có mã cụ thể hơn.", "Auth hết hạn, message bị cấm."],
          ["1009", "Message quá lớn để xử lý.", "Vượt trần cỡ message của server."],
          ["1011", "Server gặp lỗi không lường trước.", "Exception trong handler phía server."],
        ],
      },
    },
    {
      title: "Proxy và kết nối dài",
      points: [
        {
          t: "**Client phải mask mọi frame**; server nhận frame không mask thì đóng kết nối, server không mask frame gửi đi.",
          why: "Mask bằng khoá ngẫu nhiên làm script độc không chọn được byte xuất hiện trên đường truyền, nên không lừa được proxy cache cũ hiểu nhầm thành request HTTP và đầu độc cache (https://www.rfc-editor.org/rfc/rfc6455#section-10.3).",
        },
        {
          t: "**Reverse proxy phải chuyển `Upgrade`** — Nginx cần đặt `Upgrade` và `Connection` tường minh.",
          why: "`Upgrade` là hop-by-hop header nên proxy không tự chuyển sang upstream. Client không biết có proxy nên không dùng `CONNECT` được như với forward proxy (https://nginx.org/en/docs/http/websocket.html).",
        },
        {
          t: "**Ping ngắn hơn idle timeout** — Nginx và ALB mặc định cắt kết nối im lặng sau 60 giây.",
          why: "Nginx đóng khi upstream không gửi gì trong 60 giây, chỉnh bằng `proxy_read_timeout` hoặc cho server gửi ping (https://nginx.org/en/docs/http/websocket.html). ALB đóng kết nối không có byte nào đi qua trong idle timeout, mặc định 60 giây, chỉnh từ 1 tới 4000 giây; AWS khuyên gửi ít nhất 1 byte trước mỗi chu kỳ (https://docs.aws.amazon.com/elasticloadbalancing/latest/application/edit-load-balancer-attributes.html#connection-idle-timeout).",
        },
        {
          t: "**HTTP/2 dùng extended CONNECT** — WebSocket chạy trên một stream, không có `Upgrade` và `Sec-WebSocket-Key`.",
          why: "RFC 8441: server bật `SETTINGS_ENABLE_CONNECT_PROTOCOL = 1`, client gửi `CONNECT` với pseudo-header `:protocol: websocket`. Stream đó thay vai kết nối TCP và được ghép chung với stream khác (https://www.rfc-editor.org/rfc/rfc8441).",
        },
      ],
    },
    {
      title: "Bảo mật",
      points: [
        {
          t: "**Chống CSWSH** (cross-site WebSocket hijacking) — kiểm `Origin` theo allowlist ở mỗi handshake.",
          why: "Trình duyệt tự gửi cookie trong handshake, nên trang độc mở được kết nối đã đăng nhập (https://cheatsheetseries.owasp.org/cheatsheets/WebSocket_Security_Cheat_Sheet.html). Client ngoài trình duyệt giả được `Origin`, nên Origin không thay được xác thực (https://www.rfc-editor.org/rfc/rfc6455#section-10.1).",
        },
        {
          t: "**Không đặt token trong query string** — gửi token ở message đầu tiên qua `wss`, sai thì đóng.",
          why: "Query string hay bị ghi vào access log. OWASP khuyên chưa nhận dữ liệu cần bảo vệ trước khi xác thực xong, và đóng khi thất bại hoặc hết giờ (https://cheatsheetseries.owasp.org/cheatsheets/WebSocket_Security_Cheat_Sheet.html).",
        },
        {
          t: "**Message là input không tin cậy** — đặt trần cỡ message và kiểm quyền cho từng action.",
          why: "OWASP gợi ý trần thường 64 KB hoặc nhỏ hơn, kiểm lại session định kỳ khoảng 30 phút và đóng kết nối khi user logout (https://cheatsheetseries.owasp.org/cheatsheets/WebSocket_Security_Cheat_Sheet.html). Suy ra: nếu chỉ kiểm quyền lúc handshake, quyền đã bị thu hồi vẫn dùng được tới khi kết nối đóng.",
        },
      ],
    },
    {
      title: "Ví dụ: tính Sec-WebSocket-Accept (Python)",
      code: {
        lang: "python",
        lines: [
          "import base64, hashlib",
          "",
          ["GUID = \"258EAFA5-E914-47DA-95CA-C5AB0DC85B11\"", "Hằng số cố định trong RFC 6455."],
          "",
          "def accept(key: str) -> str:",
          "    digest = hashlib.sha1((key + GUID).encode()).digest()",
          "    return base64.b64encode(digest).decode()",
          "",
          ["print(accept(\"dGhlIHNhbXBsZSBub25jZQ==\"))", "s3pPLMBiTxaQ9kYGzzhZRbK+xOo=, khớp ví dụ trong RFC."],
        ],
      },
    },
    {
      title: "Ví dụ: Nginx làm proxy cho WebSocket",
      code: {
        lang: "nginx",
        lines: [
          "location /chat/ {",
          "    proxy_pass http://backend;",
          ["    proxy_http_version 1.1;", "Cần với Nginx trước 1.29.7."],
          ["    proxy_set_header Upgrade $http_upgrade;", "Chuyển hop-by-hop header sang upstream."],
          "    proxy_set_header Connection \"upgrade\";",
          ["    proxy_read_timeout 1h;", "Hoặc giữ 60s và cho server gửi ping."],
          "}",
        ],
      },
    },
  ],
  tips: [
    "Bị hỏi \"WebSocket rớt đúng mỗi 60 giây\": nghĩ tới idle timeout của proxy hoặc load balancer, sửa bằng ping định kỳ.",
  ],
  cards: [
    ["Server trả mã nào khi đồng ý nâng cấp lên WebSocket?", "`101 Switching Protocols`, kèm `Sec-WebSocket-Accept` tính từ `Sec-WebSocket-Key` của client."],
    ["Vì sao client phải mask frame?", "Để script độc không điều khiển được byte trên đường truyền và đầu độc proxy cache hiểu nhầm traffic."],
    ["Thấy close code 1006 nghĩa là gì?", "Kết nối mất mà không có close frame: TCP đứt, proxy cắt hoặc process chết. Không bên nào gửi được mã này."],
  ],
});
