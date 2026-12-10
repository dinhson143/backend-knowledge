BK.topic({
  id: "net-http-versions",
  track: "cs",
  section: "cs-net",
  title: "HTTP/1.1, HTTP/2, HTTP/3",
  goal: "Giải thích multiplexing, head-of-line blocking và vì sao QUIC dùng UDP",
  needs: ["net-tcp-deep"],
  tldr: {
    t: "Cùng ngữ nghĩa HTTP, khác cách đặt request lên kết nối. **HTTP/2** ghép nhiều stream trên một kết nối TCP. **HTTP/3** chạy trên QUIC, mỗi stream khôi phục độc lập.",
    why: "HTTP/2 gỡ head-of-line blocking (HOL) tầng ứng dụng, nhưng TCP vẫn giao byte đúng thứ tự (https://www.rfc-editor.org/rfc/rfc9113#section-1). Gỡ tầng transport phải đổi sang QUIC.",
  },
  story: {
    problem: "Trang 80 tài nguyên: HTTP/1.1 mở nhiều kết nối, HTTP/2 trên mạng di động thì một gói rơi làm cả 80 đứng.",
    idea: "Tách request khỏi kết nối: HTTP/2 chia frame theo stream, HTTP/3 đẩy stream xuống transport.",
    tradeoff: "HTTP/2 nhạy mất gói và lệch tải L4; HTTP/3 cần UDP, nên server vẫn phải phục vụ bản cũ.",
  },
  diagrams: [
    {
      src: "content/svg/net-http-versions-hol.svg",
      caption: "Một gói mất chỉ chặn kết nối chứa nó ở HTTP/1.1, chặn mọi stream trên kết nối TCP ở HTTP/2, và chỉ chặn stream chứa nó ở HTTP/3.",
      source: "https://www.rfc-editor.org/rfc/rfc9114#section-2",
    },
    {
      src: "content/svg/net-url-to-page-rtt.svg",
      caption: "RTT trước byte HTML đầu: TCP + TLS 1.3 cần 3, TLS 1.2 cần 4, QUIC cần 2, QUIC 0-RTT cần 1.",
      source: "https://www.rfc-editor.org/rfc/rfc9000",
    },
  ],
  table: {
    head: ["", "HTTP/1.1", "HTTP/2", "HTTP/3"],
    rows: [
      {
        cells: ["Transport", "TCP (thường + TLS)", "TCP + TLS (ALPN `h2`)", "QUIC trên UDP, TLS 1.3 (`h3`)"],
        why: "`h2c` nâng cấp từ HTTP/1.1 không mã hoá đã bị bỏ (https://www.rfc-editor.org/rfc/rfc9113#section-3.1). HTTP/3 dùng ALPN `h3` (https://www.rfc-editor.org/rfc/rfc9114#section-3.1).",
      },
      {
        cells: ["Định dạng", "Văn bản, header lặp nguyên văn", "Nhị phân, nén HPACK", "Nhị phân, nén QPACK"],
        why: "Header dài lặp lại làm đầy congestion window ban đầu; nén giảm byte trong những RTT đầu (https://www.rfc-editor.org/rfc/rfc9113#section-1).",
      },
      {
        cells: ["Nhiều request đồng thời", "Một request/kết nối, mở nhiều kết nối", "Nhiều stream trên một kết nối", "Mỗi request một QUIC stream"],
        why: "Pipelining buộc trả response đúng thứ tự, nên request chậm chặn mọi response sau (https://www.rfc-editor.org/rfc/rfc9112#section-9.3.2).",
      },
      {
        cells: ["Mất một gói", "Chặn kết nối đó", "Chặn **mọi** stream", "Chỉ chặn stream chứa gói"],
        why: "TCP giao byte đúng thứ tự, nên stream B chờ gói của A. QUIC giữ các stream độc lập (https://www.rfc-editor.org/rfc/rfc9114#section-2).",
      },
      {
        cells: ["Handshake kết nối mới", "TCP 1 RTT + TLS 1.3 1 RTT", "Như HTTP/1.1", "1 RTT gộp, 0-RTT khi quen"],
        why: "QUIC tích hợp handshake TLS 1.3 (https://www.rfc-editor.org/rfc/rfc9000#section-1). Dữ liệu 0-RTT có thể bị replay (https://www.rfc-editor.org/rfc/rfc8446#section-8).",
      },
      {
        cells: ["Đổi mạng (Wi-Fi sang 4G)", "Kết nối chết, mở lại", "Kết nối chết, mở lại", "Giữ được nhờ connection ID"],
        why: "TCP gắn với 4-tuple IP/port. QUIC nhận diện bằng connection ID nên sống qua đổi địa chỉ (https://www.rfc-editor.org/rfc/rfc9000#section-9). Xem QUIC: connection ID, 0-RTT, recovery.",
      },
    ],
  },
  points: [
    {
      t: "**QUIC chạy trên UDP** để triển khai được trên OS và mạng hiện có (https://www.rfc-editor.org/rfc/rfc9000#section-1).",
      why: "Giao thức tầng 4 mới khó đi qua thiết bị mạng. UDP không có thứ tự, ACK, congestion control, nên QUIC tự làm (https://www.rfc-editor.org/rfc/rfc9002). Đổi lại QUIC khôi phục theo từng stream.",
    },
    {
      t: "**Không có UDP thì về TCP**: client SHOULD thử HTTP trên TCP (https://www.rfc-editor.org/rfc/rfc9114#section-3.1). Server quảng bá HTTP/3 bằng `Alt-Svc: h3=\":443\"`.",
      why: "Lần đầu tới host thường vẫn đi TCP. Client chỉ thử QUIC sau khi biết server hỗ trợ.",
    },
    {
      t: "**HPACK sang QPACK**: HPACK cần header tới đúng thứ tự, QUIC không đảm bảo, nên QPACK cập nhật bảng qua stream riêng (https://www.rfc-editor.org/rfc/rfc9114#section-2).",
      why: "Giữ HPACK thì stream B chờ mục bảng của stream A, HOL quay lại qua cửa sau.",
    },
    "**Ưu tiên request**: RFC 9113 deprecate priority dạng cây của RFC 7540 (https://www.rfc-editor.org/rfc/rfc9113#section-5.3.2); thay bằng header `Priority` của RFC 9218 (https://www.rfc-editor.org/rfc/rfc9218).",
    {
      t: "**Flow control hai tầng**: theo stream và theo kết nối bằng `WINDOW_UPDATE` (https://www.rfc-editor.org/rfc/rfc9113#section-5.2).",
      why: "Thiếu flow control theo stream, một download đọc chậm chiếm hết window và chặn stream khác. Số stream song song do `SETTINGS_MAX_CONCURRENT_STREAMS` giới hạn, RFC khuyên không dưới 100 (https://www.rfc-editor.org/rfc/rfc9113#section-6.5.2).",
    },
    {
      t: "**Rapid Reset (CVE-2023-44487)**: client mở stream rồi huỷ ngay bằng `RST_STREAM`, lặp liên tục, nên giới hạn `SETTINGS_MAX_CONCURRENT_STREAMS` không chặn được (https://www.cve.org/CVERecord?id=CVE-2023-44487).",
      why: "Stream bị reset chuyển ngay sang trạng thái closed (https://www.rfc-editor.org/rfc/rfc9113#section-6.4), mà chỉ stream open hoặc half-closed mới tính vào giới hạn (https://www.rfc-editor.org/rfc/rfc9113#section-5.1.2), nên client lập tức được mở stream mới. Trong khi đó server và proxy vẫn phải nhận và chuyển tiếp từng request đã bị huỷ. Ở Cloudflare, kết nối giữa proxy giải mã TLS và proxy xử lý logic phía sau bị bão hoà, nên một phần client nhận lỗi 502 (https://blog.cloudflare.com/technical-breakdown-http2-rapid-reset-ddos-attack/). Cách giảm thiểu là vá server và proxy, đếm số `RST_STREAM` client gửi trên mỗi kết nối và đóng kết nối có dấu hiệu lạm dụng. Phần chặn tấn công ở edge được trình bày trong bài DDoS và WAF ở edge.",
    },
  ],
  sections: [
    {
      title: "Ảnh hưởng tới thiết kế backend",
      points: [
        {
          t: "**LB L4 chia gRPC không đều**: nhiều RPC chung một kết nối HTTP/2 giữ lâu (https://grpc.github.io/grpc/core/md_doc__p_r_o_t_o_c_o_l-_h_t_t_p2.html), L4 chỉ chọn backend lúc mở kết nối.",
          why: "Dùng LB tầng ứng dụng chia theo stream (https://grpc.io/blog/grpc-load-balancing/), hoặc client-side load balancing.",
        },
        {
          t: "**Mỗi chặng chọn phiên bản riêng**: client tới CDN/LB có thể HTTP/3, LB tới app thường HTTP/1.1 hoặc HTTP/2.",
          why: "HTTP/3 lợi ở mạng xa, hay mất gói, hay đổi mạng. Trong datacenter HTTP/1.1 keep-alive hay HTTP/2 thường đủ.",
        },
        "**Domain sharding và gộp file** là mẹo né giới hạn HTTP/1.1. Với HTTP/2 chúng vô dụng, sharding còn hại vì tốn DNS, handshake, slow start.",
      ],
    },
  ],
  tips: [
    "QUIC vẫn **tin cậy**, có ACK và congestion control; nó nhanh nhờ handshake gộp và khôi phục theo stream, không phải vì bỏ ACK.",
  ],
  cards: [
    ["HTTP/2 gỡ HOL nào, còn để lại cái nào?", "Gỡ HOL tầng ứng dụng nhờ multiplexing. Còn HOL của TCP: mất một gói chặn mọi stream."],
    ["Vì sao QUIC chạy trên UDP?", "Để đi qua OS và mạng hiện có. QUIC tự làm tin cậy, thứ tự theo stream, congestion control ở trên."],
    ["Vì sao gRPC sau L4 LB hay lệch tải?", "Nhiều RPC chung một kết nối HTTP/2 giữ lâu, L4 chỉ chọn backend khi mở kết nối. Dùng L7 LB hoặc client-side LB."],
  ],
  related: ["lb"],
});
