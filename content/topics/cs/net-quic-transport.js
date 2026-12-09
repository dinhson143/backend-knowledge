BK.topic({
  id: "net-quic-transport",
  track: "cs",
  section: "cs-net",
  title: "QUIC: connection ID, 0-RTT, recovery",
  goal: "Giải thích connection migration, rủi ro replay của 0-RTT và cách QUIC phát hiện mất gói",
  needs: ["net-udp", "net-http-versions", "net-tls"],
  tldr: {
    t: "QUIC nhận diện kết nối bằng **connection ID** nên sống qua đổi IP; **0-RTT** gửi dữ liệu trước handshake nhưng **replay** được; packet number chỉ tăng nên phát hiện mất gói rõ hơn TCP.",
    why: "Connection ID giữ gói tới đúng endpoint khi địa chỉ UDP/IP đổi (https://www.rfc-editor.org/rfc/rfc9000.html#section-5.1). Dữ liệu 0-RTT có thể bị kẻ tấn công gửi lại (https://www.rfc-editor.org/rfc/rfc9001.html#section-9.2). Gói mất được gửi lại với packet number mới (https://www.rfc-editor.org/rfc/rfc9002.html#section-4.2).",
  },
  story: {
    problem: "Điện thoại chuyển từ Wi-Fi sang 4G: kết nối TCP gắn với 4-tuple chết, app phải handshake lại và gửi lại request.",
    idea: "Tách danh tính kết nối khỏi địa chỉ, kiểm đường mới trước khi tin, và đánh số gói không bao giờ lặp.",
    tradeoff: "Load balancer phải hiểu connection ID; 0-RTT đẩy trách nhiệm chống replay lên app.",
  },
  diagrams: [
    {
      src: "content/svg/net-quic-transport-migration.svg",
      caption: "Điện thoại chuyển sang 4G gửi tiếp bằng connection ID mới, server kiểm đường mới bằng `PATH_CHALLENGE` rồi đặt lại congestion control.",
      source: "https://www.rfc-editor.org/rfc/rfc9000.html#section-9",
    },
  ],
  table: {
    head: ["Khái niệm", "Là gì", "Hệ quả cho backend"],
    rows: [
      {
        cells: ["Connection ID", "Mã mỗi bên chọn cho phía kia dùng, đi trong header gói.", "LB route theo connection ID thì client đổi IP vẫn tới đúng server."],
        why: "Mỗi endpoint chọn connection ID mà peer dùng và có thể cấp thêm bằng frame `NEW_CONNECTION_ID` (https://www.rfc-editor.org/rfc/rfc9000.html#section-5.1). Connection ID không được chứa thông tin giúp người ngoài nối các ID của cùng kết nối.",
      },
      {
        cells: ["Connection migration", "Client chuyển kết nối sang địa chỉ mới mà không handshake lại.", "Chỉ client được chủ động migrate trong QUIC v1."],
        why: "RFC 9000 ghi rõ chỉ client migrate được trong phiên bản này (https://www.rfc-editor.org/rfc/rfc9000.html#section-1). Không được migrate trước khi handshake được xác nhận (https://www.rfc-editor.org/rfc/rfc9000.html#section-9).",
      },
      {
        cells: ["Path validation", "Gửi `PATH_CHALLENGE` 8 byte ngẫu nhiên, chờ `PATH_RESPONSE` trả đúng.", "Chặn kẻ giả source IP kéo traffic tới nạn nhân."],
        why: "Frame `PATH_CHALLENGE` mang 64 bit dữ liệu (https://www.rfc-editor.org/rfc/rfc9000.html#section-19.17). Path validation kiểm gói gửi trên đường đó tới được peer, để gói từ peer đang migrate không mang source giả (https://www.rfc-editor.org/rfc/rfc9000.html#section-8.2).",
      },
      {
        cells: ["0-RTT", "Client dùng session ticket cũ để gửi dữ liệu ngay trong gói đầu.", "Tiết kiệm một RTT nhưng request có thể chạy hai lần."],
        why: "Client cần session ticket của lần kết nối trước (https://www.rfc-editor.org/rfc/rfc9001.html#section-4.6). Server từ chối 0-RTT bằng cách gửi EncryptedExtensions không có extension `early_data` (https://www.rfc-editor.org/rfc/rfc9001.html#section-4.6.2).",
      },
      {
        cells: ["Stateless reset", "Gói báo kết nối đã mất state, kết thúc bằng token 16 byte.", "Server restart mất state vẫn báo client đóng nhanh."],
        why: "Server crash hay mất state thì peer vẫn gửi tiếp; stateless reset là lựa chọn cuối giúp peer biết sớm kết nối không dùng được (https://www.rfc-editor.org/rfc/rfc9000.html#section-10.3). Token đổi trong handshake được mã hoá nên chỉ hai bên biết.",
      },
    ],
  },
  sections: [
    {
      title: "Client đổi mạng: migration từng bước",
      flow: true,
      points: [
        {
          t: "**Gửi từ địa chỉ mới** — client gửi frame thường từ IP/port mới, dùng connection ID chưa dùng ở đường cũ.",
          why: "Endpoint không được dùng lại một connection ID khi gửi từ nhiều địa chỉ local (https://www.rfc-editor.org/rfc/rfc9000.html#section-9.5). Người quan sát mạng vì vậy khó nối hai đường thành một người dùng.",
        },
        {
          t: "**Server thấy địa chỉ lạ** — gói khớp connection ID nhưng source khác, server bắt buộc kiểm đường mới.",
          why: "Endpoint MUST chạy path validation khi thấy địa chỉ peer đổi, trừ khi đã kiểm địa chỉ đó trước (https://www.rfc-editor.org/rfc/rfc9000.html#section-9). Đổi địa chỉ do NAT rebinding cũng thuộc diện phải kiểm.",
        },
        {
          t: "**Thử thách đường mới** — server gửi `PATH_CHALLENGE`, client trả `PATH_RESPONSE` cùng 8 byte.",
          why: "Trước khi kiểm xong, server bị giới hạn chỉ gửi gấp ba số byte nhận từ địa chỉ đó (https://www.rfc-editor.org/rfc/rfc9000.html#section-8). Xem UDP & Datagram cho cùng giới hạn lúc handshake.",
        },
        {
          t: "**Reset congestion control** — xác nhận xong, đặt lại congestion controller và RTT estimator cho đường mới.",
          why: "Đường 4G có băng thông và RTT khác Wi-Fi nên số đo cũ gây gửi quá tay (https://www.rfc-editor.org/rfc/rfc9000.html#section-9.4). Nếu chỉ port đổi, thường do NAT rebinding, endpoint MAY giữ state cũ.",
        },
      ],
    },
    {
      title: "Load balancer và connection ID",
      points: [
        {
          t: "**LB băm 4-tuple làm hỏng migration** — client đổi IP thì gói đi tới server khác không có state.",
          why: "RFC 9000 nêu hai cách giữ liên tục: chuyển gói sang đúng server theo connection ID bằng cơ chế ngoài, hoặc dùng `preferred_address` trỏ tới địa chỉ riêng của server (https://www.rfc-editor.org/rfc/rfc9000.html#section-5.2.3).",
        },
        {
          t: "**Không giữ được thì tắt migration** — server SHOULD gửi transport parameter `disable_active_migration`.",
          why: "Client nhận tham số này không được gửi gói từ địa chỉ local khác tới địa chỉ server đã dùng lúc handshake (https://www.rfc-editor.org/rfc/rfc9000.html#section-9). NAT rebinding vẫn có thể xảy ra nên server vẫn phải xử lý.",
        },
        {
          t: "**Route theo connection ID** — LB và server thống nhất độ dài cố định hoặc cách mã hoá.",
          why: "Gói short header chỉ mang Destination Connection ID, không ghi độ dài, nên LB phải biết trước cách đọc (https://www.rfc-editor.org/rfc/rfc9000.html#section-5.1). Phần route vẫn không được để người ngoài nối các ID với nhau.",
        },
      ],
    },
    {
      title: "0-RTT và replay",
      points: [
        {
          t: "**Chống replay là việc của app** — QUIC chỉ bảo đảm frame của chính nó idempotent.",
          why: "RFC 9001 §9.2: xử lý frame QUIC không bị replay ảnh hưởng, nhưng dữ liệu app mang theo thì có. App protocol dùng QUIC MUST mô tả cách dùng 0-RTT và biện pháp chống replay (https://www.rfc-editor.org/rfc/rfc9001.html#section-9.2).",
        },
        {
          t: "**Tắt 0-RTT** là cách phòng replay hiệu quả nhất.",
          why: "Đây là câu nguyên văn của RFC 9001 §9.2 (https://www.rfc-editor.org/rfc/rfc9001.html#section-9.2). Server nhận 0-RTT còn tốn xử lý và tính toán hơn kết nối thường.",
        },
        {
          t: "**Server HTTP có ba cách**: từ chối early data ở tầng TLS, hoãn xử lý tới khi handshake xong, hoặc trả **425 Too Early**.",
          why: "RFC 8470 coi ba cách hiệu quả như nhau (https://www.rfc-editor.org/rfc/rfc8470#section-3). Tầng TLS chỉ nhận hết hoặc bỏ hết early data; hoãn xử lý và 425 thì quyết được theo từng request.",
        },
        {
          t: "**Client chỉ gửi method an toàn** trong early data; nhận 425 thì MUST gửi lại sau handshake.",
          why: "Không có thông tin khác thì client MUST NOT gửi method không an toàn trong early data (https://www.rfc-editor.org/rfc/rfc8470#section-4). Method an toàn vẫn có thể có side effect, nên server mới là bên quyết định cuối.",
        },
        {
          t: "**Proxy báo origin bằng header `Early-Data: 1`** khi chuyển tiếp request tới trong early data.",
          why: "Intermediary không biết request nào chịu được replay, nên origin nhìn header này rồi trả 425 nếu cần (https://www.rfc-editor.org/rfc/rfc8470#section-5.1). Intermediary nhận early data MUST hỗ trợ cơ chế 425.",
        },
      ],
    },
    {
      title: "Loss recovery: khác TCP ở đâu",
      table: {
        head: ["Điểm", "TCP", "QUIC"],
        rows: [
          {
            cells: ["Gửi lại", "Gửi lại cùng sequence number.", "Gửi lại frame trong gói mới, packet number mới."],
            why: "TCP không biết ACK thuộc lần gửi đầu hay lần gửi lại (retransmission ambiguity). QUIC tách thứ tự gửi (packet number) khỏi thứ tự giao (offset của STREAM frame), nên RTT đo chính xác hơn (https://www.rfc-editor.org/rfc/rfc9002.html#section-4.2).",
          },
          {
            cells: ["Báo mất theo số gói", "Ba duplicate ACK thì fast retransmit.", "Gói sau đã ACK cách 3 số thì gói trước coi như mất."],
            why: "`kPacketThreshold` khuyến nghị là 3 và SHOULD NOT nhỏ hơn 3, theo thực hành của TCP (https://www.rfc-editor.org/rfc/rfc9002.html#section-6.1.1).",
          },
          {
            cells: ["Báo mất theo thời gian", "RACK của TCP dùng ngưỡng tương đương 5/4 RTT.", "Gói gửi quá 9/8 RTT trước gói đã ACK thì coi như mất."],
            why: "Ngưỡng là max(kTimeThreshold × max(smoothed_rtt, latest_rtt), kGranularity), với `kTimeThreshold` 9/8 và `kGranularity` 1 ms (https://www.rfc-editor.org/rfc/rfc9002.html#section-6.1.2).",
          },
          {
            cells: ["Hết giờ không thấy ACK", "RTO hết thì thu congestion window về nhỏ.", "PTO gửi 1–2 gói thăm dò, không thu window."],
            why: "Một gói mất ở đuôi không chứng tỏ nghẽn kéo dài; QUIC chỉ thu window khi khai báo persistent congestion (https://www.rfc-editor.org/rfc/rfc9002.html#section-4.7). Mỗi lần PTO hết hạn, khoảng PTO nhân đôi (https://www.rfc-editor.org/rfc/rfc9002.html#section-6.2.1).",
          },
          {
            cells: ["ACK", "SACK tối đa ba dải; receiver được rút lại SACK.", "Nhiều dải ACK; đã ACK thì không rút lại."],
            why: "QUIC không cho reneging (https://www.rfc-editor.org/rfc/rfc9002.html#section-4.4) và hỗ trợ nhiều dải ACK (https://www.rfc-editor.org/rfc/rfc9002.html#section-4.5). Không reneging làm cài đặt đơn giản hơn và giảm áp lực bộ nhớ cho sender.",
          },
        ],
      },
    },
    {
      title: "Ví dụ: tính ngưỡng mất gói và PTO (Python)",
      code: {
        lang: "python",
        lines: [
          ["K_TIME_THRESHOLD = 9 / 8", "RFC 9002 §6.1.2"],
          ["K_GRANULARITY = 0.001", "1 ms, tính bằng giây"],
          "",
          "def loss_delay(smoothed_rtt, latest_rtt):",
          "    return max(K_TIME_THRESHOLD * max(smoothed_rtt, latest_rtt), K_GRANULARITY)",
          "",
          "def pto(smoothed_rtt, rttvar, max_ack_delay, pto_count):",
          ["    base = smoothed_rtt + max(4 * rttvar, K_GRANULARITY) + max_ack_delay", "Công thức §6.2.1"],
          ["    return base * (2 ** pto_count)", "Mỗi lần PTO hết hạn thì nhân đôi"],
          "",
          ["srtt, latest, var, ack_delay = 0.040, 0.050, 0.005, 0.025", "RTT 40 ms, mẫu mới 50 ms"],
          ["print(f\"loss delay: {loss_delay(srtt, latest) * 1000:.2f} ms\")", "56.25 ms"],
          "for n in range(3):",
          ["    print(f\"PTO lần {n}: {pto(srtt, var, ack_delay, n) * 1000:.0f} ms\")", "85, 170, 340 ms"],
        ],
      },
    },
  ],
  tips: [
    {
      t: "Bật 0-RTT ở edge thì nói rõ: chỉ cho `GET` idempotent, endpoint ghi dữ liệu trả 425 hoặc đợi handshake xong.",
      why: "Kẻ tấn công có thể chép early data sang instance server khác, và client tự retry làm request chạy hai lần (https://www.rfc-editor.org/rfc/rfc8470#section-4).",
    },
    "Hỏi về HTTP/3 sau load balancer thì nhắc LB phải route theo connection ID, nếu không migration vô nghĩa.",
  ],
  cards: [
    ["Vì sao QUIC sống được khi client đổi từ Wi-Fi sang 4G?", "Kết nối nhận diện bằng connection ID, không bằng 4-tuple. Server kiểm đường mới bằng `PATH_CHALLENGE` rồi reset congestion control."],
    ["Vì sao `POST /payments` không nên đi trong 0-RTT?", "Dữ liệu 0-RTT có thể bị replay, nên thanh toán có thể chạy hai lần. Server nên trả 425 Too Early hoặc đợi handshake xong."],
    ["QUIC tránh retransmission ambiguity của TCP thế nào?", "Gói gửi lại luôn có packet number mới, nên ACK chỉ rõ lần gửi nào tới nơi và RTT đo đúng."],
  ],
});
