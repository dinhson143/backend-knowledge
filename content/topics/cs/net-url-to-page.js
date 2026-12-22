BK.topic({
  id: "net-url-to-page",
  track: "cs",
  section: "cs-net",
  title: "Gõ URL thì chuyện gì xảy ra",
  goal: "Kể đủ các bước từ DNS tới render và bước nào tốn thời gian",
  needs: ["networking"],
  tldr: {
    t: "DNS ra IP, mở TCP, bắt tay TLS, gửi GET, nhận HTML, parse và render. Trước byte đầu, chậm do **số vòng mạng**; sau đó do CSS, JS chặn render.",
    why: "Mỗi bước chờ bước trước, nên độ trễ cộng theo RTT chứ không theo băng thông. Tối ưu nhắm vào bớt vòng hoặc bớt thứ chặn render.",
  },
  story: {
    problem: "Trả lời một dòng thì nông, kể mọi tầng OSI thì hết giờ.",
    idea: "Kể theo **dòng thời gian**: mỗi bước làm gì, tốn mấy RTT, cache nào bỏ qua được.",
    tradeoff: "5 phút không đủ cho mọi tầng, nên chọn độ sâu theo vị trí: backend, frontend hay SRE.",
  },
  diagrams: [
    {
      src: "content/svg/net-url-to-page-rtt.svg",
      caption: "Chưa tính DNS: TCP + TLS 1.3 cần 3 RTT tới byte HTML đầu, TLS 1.2 cần 4, QUIC cần 2, QUIC 0-RTT cần 1.",
      source: "https://developer.mozilla.org/en-US/docs/Web/Performance/Guides/How_browsers_work",
    },
  ],
  sections: [
    {
      title: "Từ URL tới trang hiện ra: 8 bước",
      intro: "Mỗi bước chờ bước trước xong: trước byte HTML đầu là mạng, sau đó là trình duyệt.",
      as: "flow",
      flow: true,
      table: {
        head: ["Bước", "Làm gì", "Tốn gì", "Giảm nhờ"],
        rows: [
          {
            cells: ["Phân tích URL", "Tách scheme, host, path; HSTS nâng `http` lên `https`.", "Không tốn mạng.", "HSTS bỏ luôn một redirect `301`."],
            why: "HSTS cho trình duyệt tự đổi sang `https` trước khi gửi, nên không cần vòng redirect `301` (https://www.rfc-editor.org/rfc/rfc6797#section-8.3).",
          },
          {
            cells: ["Tra DNS", "Hỏi cache trình duyệt, OS, resolver; resolver đi theo referral.", "0 RTT nếu có cache, nhiều RTT nếu không.", "Cache ở mọi tầng, theo TTL."],
            why: "Resolver nhận referral từ root xuống tới name server của domain, mỗi bước một vòng mạng (https://www.rfc-editor.org/rfc/rfc1034). TTL dài thì nhanh nhưng đổi IP chậm có hiệu lực.",
          },
          {
            cells: ["Bắt tay TCP", "Client và server trao SYN, SYN-ACK, ACK.", "1 RTT.", "Keep-alive, hoặc HTTP/2 dùng chung kết nối."],
            why: "Hai bên thống nhất số thứ tự trước khi gửi dữ liệu. Tái dùng kết nối đã mở bỏ hẳn chi phí này.",
          },
          {
            cells: ["Bắt tay TLS", "Chọn thuật toán, kiểm chứng chỉ, tạo khoá phiên.", "TLS 1.3 mất 1 RTT, TLS 1.2 mất 2 RTT.", "TLS 1.3, session resumption, HTTP/3."],
            why: "QUIC gộp handshake transport với TLS 1.3 và có 0-RTT khi đã quen server (https://www.rfc-editor.org/rfc/rfc9000). 0-RTT có thể bị replay nên chỉ hợp request idempotent.",
          },
          {
            cells: ["Gửi request tới server", "Request đi qua CDN, LB, gateway tới app, cache, DB.", "Thời gian xử lý server cộng các lời gọi nội bộ.", "CDN cache, cache ở app, index DB."],
            why: "Đây là đoạn backend kiểm soát. Edge cache trả lời mà không cần chạm origin; mỗi lời gọi nội bộ cộng thêm latency.",
          },
          {
            cells: ["Nhận response", "Byte đầu về (TTFB), rồi HTML về dần.", "Thời gian mạng cộng xử lý server.", "Nén, streaming, đặt nội dung quan trọng lên đầu."],
            why: "TCP slow start chỉ gửi ít gói ở vòng đầu, nên MDN khuyên nhét đủ thứ để render vào khoảng 14KB đầu (https://developer.mozilla.org/en-US/docs/Web/Performance/Guides/How_browsers_work).",
          },
          {
            cells: ["Parse và tải tài nguyên", "HTML thành DOM, CSS thành CSSOM, tải tiếp tài nguyên.", "Thêm request cho mỗi tài nguyên.", "`async`/`defer` cho script, preload."],
            why: "`<script>` thường dừng parse tới khi chạy xong vì có thể sửa DOM. CSS chặn việc chạy JS và chặn render.",
          },
          {
            cells: ["Render", "Dựng render tree, layout, paint, composite.", "CPU và GPU của máy user.", "Khai báo kích thước ảnh, giữ JS nhỏ."],
            why: "Ảnh không khai kích thước làm layout tính lại (reflow). Mỗi khung hình chỉ có khoảng 16.67ms trên main thread.",
          },
        ],
      },
    },
    {
      title: "Cách đếm và cách kể",
      points: [
        {
          t: "**Đếm theo RTT**: kết nối HTTPS mới tốn khoảng **3 RTT** trước byte HTML đầu.",
          why: "Với RTT 100ms thì mất 300ms, chưa tính server xử lý. Băng thông không rút ngắn vòng. Hai hướng tối ưu: **bớt vòng** (tái dùng kết nối, TLS 1.3, QUIC) và rút ngắn vòng (CDN gần user).",
        },
        {
          t: "**Cache mọi tầng cắt bước**: mỗi cache hit bỏ qua các bước phía sau nó.",
          why: "DNS cache bỏ bước tra DNS; kết nối còn mở bỏ cả bắt tay TCP và TLS; `Cache-Control`/`ETag` bỏ cả request; CDN khỏi tới origin. Phân biệt lần đầu với lần sau cho thấy bạn biết cache nào bỏ bước nào.",
        },
        {
          t: "**Phía server là của backend**: DNS trỏ CDN hoặc LB, LB kết thúc TLS, app đọc cache và DB.",
        },
        {
          t: "**Phiên bản HTTP** đổi cách gửi request: HTTP/2 ghép nhiều request trên một kết nối TCP, HTTP/3 chạy trên QUIC.",
          why: "HTTP/2 gỡ head-of-line blocking tầng ứng dụng nhưng còn HOL của TCP: một gói mất làm mọi stream chờ (https://www.rfc-editor.org/rfc/rfc9113). Xem HTTP/1.1, HTTP/2, HTTP/3.",
        },
        {
          t: "**Lần đầu thường chưa HTTP/3**: trình duyệt chỉ biết server có `h3` qua `Alt-Svc` hoặc bản ghi DNS `HTTPS`.",
          why: "`Alt-Svc` chỉ tới sau khi đã có một kết nối HTTP, tức đã tốn các vòng TCP và TLS. Bản ghi `HTTPS` (RFC 9460) trả danh sách ALPN ngay lúc tra DNS, nên client chọn được HTTP/3 từ kết nối đầu (https://www.rfc-editor.org/rfc/rfc9460).",
        },
      ],
    },
  ],
  tips: [
    "Mở bằng khung 30 giây theo dòng thời gian, rồi hỏi muốn đào sâu phần mạng, server hay trình duyệt.",
  ],
  cards: [
    ["Kết nối HTTPS mới tốn mấy RTT trước byte HTML đầu?", "Khoảng 3 RTT (TCP, TLS 1.3, request), cộng DNS nếu chưa cache. TLS 1.2 thêm 1 RTT."],
    ["Vì sao `<script>` thiếu `async`/`defer` làm trang chậm hiện?", "Nó dừng parse HTML tới khi tải và chạy xong. `defer` chạy theo thứ tự sau parse; `async` chạy ngay khi tải xong."],
    ["Đổi IP domain mà vài user vẫn vào IP cũ. Vì sao?", "Record cũ còn trong cache tới khi hết TTL. Hạ TTL trước khi đổi IP."],
  ],
  related: ["lb", "realtime"],
});
