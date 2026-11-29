BK.topic({
  id: "net-url-to-page",
  track: "cs",
  section: "cs-net",
  title: "Gõ URL thì chuyện gì xảy ra",
  goal: "Kể đủ các bước từ DNS tới render và bước nào tốn thời gian",
  needs: ["networking"],
  tldr: {
    t: "DNS ra IP, mở TCP, bắt tay TLS, gửi GET, server trả HTML, trình duyệt parse và render. Trước byte đầu, thời gian nằm ở **số vòng mạng**; sau đó là CSS và JS chặn render.",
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
  table: {
    head: ["Bước", "Chuyện gì xảy ra", "Tốn gì", "Bỏ qua/giảm nhờ"],
    rows: [
      {
        cells: ["1. Phân tích URL", "Tách scheme, host, path; HSTS nâng lên `https`", "Không tốn mạng", "Không có"],
        why: "HSTS cho trình duyệt tự đổi sang `https`, bỏ một vòng redirect `301` (https://www.rfc-editor.org/rfc/rfc6797#section-8.3).",
      },
      {
        cells: ["2. DNS", "Cache trình duyệt, OS, resolver; resolver đi theo referral", "0 RTT nếu cache, nhiều RTT nếu không", "TTL, cache ở mọi tầng"],
        why: "TTL dài thì nhanh nhưng đổi IP chậm có hiệu lực. Resolver nhận referral từ root xuống, mỗi bước một vòng mạng (https://www.rfc-editor.org/rfc/rfc1034).",
      },
      {
        cells: ["3. TCP", "Bắt tay SYN, SYN-ACK, ACK", "1 RTT", "Keep-alive, HTTP/2 dùng chung kết nối"],
        why: "Hai bên thống nhất số thứ tự trước khi gửi dữ liệu. Tái dùng kết nối bỏ hẳn chi phí này.",
      },
      {
        cells: ["4. TLS", "Chọn thuật toán, xác thực chứng chỉ, tạo khoá", "TLS 1.3: 1 RTT; TLS 1.2: 2 RTT", "TLS 1.3, resumption, HTTP/3"],
        why: "QUIC gộp handshake transport với TLS 1.3, có 0-RTT khi quen (https://www.rfc-editor.org/rfc/rfc9000). 0-RTT có thể bị replay.",
      },
      {
        cells: ["5. HTTP request tới server", "Qua CDN, LB, gateway tới app, cache, DB", "Xử lý server + lời gọi nội bộ", "CDN cache, cache app, index DB"],
        why: "Đoạn backend kiểm soát: edge cache trả lời không cần origin, mỗi lời gọi nội bộ cộng thêm latency.",
      },
      {
        cells: ["6. Response", "Byte đầu về (TTFB), HTML về dần", "Mạng + xử lý server", "Nén, streaming, nội dung quan trọng sớm"],
        why: "Slow start chỉ gửi ít ở vòng đầu, nên MDN khuyên đặt đủ thứ để render vào khoảng 14KB đầu.",
      },
      {
        cells: ["7. Parse và tải tài nguyên", "HTML thành DOM, CSS thành CSSOM", "Thêm request mỗi tài nguyên", "`async`/`defer`, preload"],
        why: "`<script>` thường dừng parse tới khi chạy xong vì có thể sửa DOM. CSS chặn chạy JS và chặn render.",
      },
      {
        cells: ["8. Render", "Render tree, layout, paint, composite", "CPU/GPU máy user", "Khai kích thước ảnh, JS nhỏ"],
        why: "Ảnh không khai kích thước gây reflow. Mỗi khung hình chỉ có khoảng 16.67ms trên main thread.",
      },
    ],
  },
  points: [
    {
      t: "**Đếm theo RTT**: kết nối HTTPS mới ≈ **3 RTT** trước byte HTML đầu. RTT 100ms là 300ms, chưa tính server xử lý.",
      why: "Băng thông không rút ngắn vòng. Hai tối ưu chính: **bớt vòng** (tái dùng kết nối, TLS 1.3, QUIC) và rút ngắn vòng (CDN gần user).",
    },
    {
      t: "**Cache ở mọi tầng cắt bước**: DNS cache bỏ bước 2, kết nối còn mở bỏ bước 3–4, `Cache-Control`/`ETag` bỏ cả request, CDN không tới origin.",
      why: "Phân biệt lần đầu với lần sau cho thấy bạn biết cache nào bỏ bước nào.",
    },
    {
      t: "**Phía server là phần backend sở hữu**: DNS trỏ CDN hoặc LB, LB kết thúc TLS, app đọc cache, DB, gọi service khác.",
      why: "Interviewer hay hỏi tiếp \"tới server rồi sao\" để chuyển sang System Design.",
    },
    {
      t: "**Phiên bản HTTP** ảnh hưởng bước 3–7: HTTP/2 ghép request trên một kết nối nhưng **không** gỡ HOL của TCP (https://www.rfc-editor.org/rfc/rfc9113); HTTP/3 trên QUIC tin cậy theo stream (https://www.rfc-editor.org/rfc/rfc9114).",
      why: "Trên TCP, một gói mất làm mọi request trên kết nối phải chờ.",
    },
  ],
  tips: [
    "Mở bằng khung 30 giây theo dòng thời gian, rồi hỏi muốn đào sâu phần mạng, server hay trình duyệt.",
    "Gắn **con số** cho mỗi bước (số RTT, 14KB, 16.67ms) và nói cache nào bỏ được bước đó.",
  ],
  cards: [
    ["Kết nối HTTPS mới tốn mấy RTT trước byte HTML đầu?", "Khoảng 3 RTT (TCP, TLS 1.3, request), cộng DNS nếu chưa cache. TLS 1.2 thêm 1 RTT."],
    ["Vì sao `<script>` thiếu `async`/`defer` làm trang chậm hiện?", "Nó dừng parse HTML tới khi tải và chạy xong. `defer` chạy theo thứ tự sau parse; `async` chạy ngay khi tải xong."],
    ["Đổi IP domain mà vài user vẫn vào IP cũ. Vì sao?", "Record cũ còn trong cache tới khi hết TTL. Hạ TTL trước khi đổi IP."],
  ],
  related: ["lb", "realtime"],
});
