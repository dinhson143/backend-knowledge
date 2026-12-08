BK.topic({
  id: "net-udp",
  track: "cs",
  section: "cs-net",
  title: "UDP & Datagram",
  goal: "Chọn UDP đúng chỗ và tự lo mất gói, cỡ datagram, NAT timeout, amplification",
  needs: ["net-tcp-deep", "net-sockets"],
  tldr: {
    t: "**UDP** gửi từng **datagram** (gói độc lập) không handshake, không ACK, không giữ thứ tự. Header chỉ 8 byte; mất gói, cỡ gói và tốc độ gửi là việc của app.",
    why: "Header UDP có bốn trường 16 bit: source port, destination port, length, checksum. RFC 768 ghi rõ không bảo đảm giao tới và không chống trùng (https://www.rfc-editor.org/rfc/rfc768). App cần tin cậy thì phải tự làm (https://www.rfc-editor.org/rfc/rfc8085#section-3.3).",
  },
  story: {
    problem: "Voice hoặc game chạy trên TCP: một gói mất làm mọi gói sau chờ retransmit, dữ liệu tới trễ thì đã vô dụng.",
    idea: "UDP giao datagram ngay khi tới; app tự quyết gói nào gửi lại, gói nào bỏ.",
    tradeoff: "App phải tự làm reliability, congestion control, chọn cỡ gói và giữ NAT mapping, những việc TCP làm sẵn.",
  },
  diagrams: [
    {
      src: "content/svg/net-udp-amplification.svg",
      caption: "Request nhỏ mang source IP giả của nạn nhân làm nhiều server UDP mở trả response lớn gấp nhiều lần về nạn nhân.",
      source: "https://www.cisa.gov/news-events/alerts/2014/01/17/udp-based-amplification-attacks",
    },
  ],
  table: {
    head: ["Tiêu chí", "TCP", "UDP"],
    rows: [
      ["Mở kết nối", "Handshake ba bước trước byte đầu tiên.", "Không handshake, gửi datagram ngay."],
      {
        cells: ["Đơn vị dữ liệu", "Dòng byte, không giữ ranh giới message.", "Mỗi lần gửi là một datagram, tới nguyên vẹn hoặc mất hẳn."],
        why: "Trên Linux, mỗi lần nhận trả đúng một datagram; buffer nhỏ hơn datagram thì phần thừa bị cắt và cờ `MSG_TRUNC` được bật (https://man7.org/linux/man-pages/man7/udp.7.html).",
      },
      {
        cells: ["Mất, trùng, sai thứ tự", "Kernel retransmit và sắp lại thứ tự.", "Có thể xảy ra cả ba; app tự xử lý."],
        why: "RFC 8085 yêu cầu app UDP chịu được gói tới trễ hoặc trùng trong khoảng 2 phút (MSL), và tự sắp lại nếu cần thứ tự (https://www.rfc-editor.org/rfc/rfc8085#section-3.3).",
      },
      {
        cells: ["Congestion control", "Có sẵn trong kernel.", "Không có; app phải tự giới hạn tốc độ gửi."],
        why: "RFC 8085: app gửi ít không nên quá trung bình một datagram mỗi RTT tới một đích; không đo được RTT thì không quá một datagram mỗi 3 giây (https://www.rfc-editor.org/rfc/rfc8085#section-3.1.3).",
      },
      ["Dùng cho", "HTTP/1.1, HTTP/2, kết nối database, phần lớn RPC.", "DNS, QUIC (HTTP/3), voice, video, game."],
    ],
  },
  sections: [
    {
      title: "Amplification đi từng bước",
      flow: true,
      points: [
        {
          t: "**Kẻ tấn công gửi request nhỏ** với source IP là IP nạn nhân.",
          why: "UDP không có handshake nên server không kiểm được địa chỉ nguồn (https://www.cisa.gov/news-events/alerts/2014/01/17/udp-based-amplification-attacks).",
        },
        {
          t: "**Server trả response lớn** về source IP, tức về nạn nhân.",
          why: "Hệ số là byte response chia byte request: DNS 28–54, NTP khoảng 557, Memcached tới 51.000 theo bảng của CISA.",
        },
        {
          t: "**Nhiều server cùng trả**, traffic gộp lại làm ngập đường mạng của nạn nhân.",
          why: "Mỗi server chỉ thấy vài request nhỏ, nhưng nạn nhân nhận tổng của tất cả. Phòng thủ phía nạn nhân: xem DDoS và WAF ở edge.",
        },
        {
          t: "**Chặn ở server**: không trả response lớn cho request chưa xác thực.",
          why: "RFC 8085 gọi đây là vector amplification (https://www.rfc-editor.org/rfc/rfc8085#section-6). QUIC chặn sẵn: chưa xác thực địa chỉ thì server chỉ gửi tối đa ba lần số byte đã nhận (https://www.rfc-editor.org/rfc/rfc9000.html#section-8.1).",
        },
      ],
    },
    {
      title: "Cỡ datagram: tránh fragmentation",
      points: [
        {
          t: "**Trần lý thuyết** — payload tối đa 65.507 byte trên IPv4, 65.527 byte trên IPv6; không dùng làm cỡ thật.",
          why: "Đó là giới hạn của trường length và header IP (https://www.rfc-editor.org/rfc/rfc8085#section-1). Datagram vượt MTU bị chia fragment; RFC 8085 nói fragmentation làm giảm độ tin cậy và hiệu quả nên cần tránh.",
        },
        {
          t: "**Giữ datagram dưới PMTU** — payload tối đa bằng PMTU trừ header IP và 8 byte header UDP.",
          why: "PMTU (path MTU) là gói IP lớn nhất đi trọn đường tới đích. Không biết PMTU thì IPv4 dùng số nhỏ hơn giữa 576 byte và MTU chặng đầu, IPv6 dùng 1280 byte (https://www.rfc-editor.org/rfc/rfc8085#section-3.2). Xem MTU, PMTUD & MSS Clamping.",
        },
        {
          t: "**Linux mặc định dò PMTU** — gửi datagram vượt MTU đã biết thì lời gọi gửi trả `EMSGSIZE`.",
          why: "Kernel không tự chia nhỏ datagram đó mà báo lỗi, nên app phải tự cắt message nhỏ lại. Tắt hành vi này bằng socket option `IP_MTU_DISCOVER` hoặc `/proc/sys/net/ipv4/ip_no_pmtu_disc` (https://man7.org/linux/man-pages/man7/udp.7.html).",
        },
      ],
    },
    {
      title: "Tự làm phần TCP bỏ trống",
      points: [
        {
          t: "**Reliability theo nhu cầu** — gói cần chắc tới thì app tự đánh số, ACK và gửi lại; gói hết hạn thì bỏ.",
          why: "RFC 8085 bắt app cần giao tin cậy phải tự có cơ chế, và khuyên dùng transport chuẩn của IETF như TCP hay SCTP khi được (https://www.rfc-editor.org/rfc/rfc8085#section-3.3). QUIC là ví dụ làm đủ việc này trên UDP.",
        },
        {
          t: "**Congestion control** — app phải giảm tốc khi mạng nghẽn, tính trên tổng traffic tới một đích.",
          why: "Giới hạn áp cho mọi datagram tới cùng host, không riêng một socket (https://www.rfc-editor.org/rfc/rfc8085#section-3.1). Suy ra từ cơ chế: TCP giảm tốc khi mất gói, nên app UDP gửi dồn không giảm tốc sẽ chiếm phần băng thông TCP nhường ra.",
        },
        {
          t: "**NAT timeout** — NAT xoá mapping UDP khi im lặng; keepalive không dày hơn 15 giây một lần.",
          why: "RFC 4787 đòi NAT giữ mapping UDP từ 2 phút trở lên, nhưng nhiều thiết bị thực tế giữ ngắn hơn. RFC 8085 không khuyên keepalive cho mọi app; nếu cần thì thêm jitter (https://www.rfc-editor.org/rfc/rfc8085#section-3.5).",
        },
        {
          t: "**Chống gói giả chèn từ ngoài** — dùng source port ngẫu nhiên và chỉ nhận phản hồi khớp request đã gửi.",
          why: "Source IP của một datagram dễ bị giả nên không dùng để xác thực (https://www.rfc-editor.org/rfc/rfc8085#section-6). Port ngẫu nhiên làm kẻ ngoài đường khó đoán gói nào sẽ được nhận (https://www.rfc-editor.org/rfc/rfc8085#section-5.1).",
        },
        {
          t: "**Bật checksum** — IPv4 cho phép tắt bằng giá trị 0, IPv6 bắt buộc có.",
          why: "Checksum 0 trên IPv4 nghĩa là bên gửi không tính (https://www.rfc-editor.org/rfc/rfc768). IPv6 không có checksum ở header IP nên dựa vào checksum UDP (https://www.rfc-editor.org/rfc/rfc8085#section-3.4).",
        },
      ],
    },
    {
      title: "Amplification: UDP bị dùng để DDoS",
      points: [
        {
          t: "**Giả source IP** — kẻ tấn công ghi IP nạn nhân làm nguồn, server trả lời dồn về nạn nhân.",
          why: "UDP không có handshake nên server không kiểm được địa chỉ nguồn. Gửi qua nhiều server khuếch đại cùng lúc thì nạn nhân bị ngập traffic (https://www.cisa.gov/news-events/alerts/2014/01/17/udp-based-amplification-attacks).",
        },
        {
          t: "**Request nhỏ, response lớn** — hệ số khuếch đại băng thông của DNS là 28–54, Memcached tới 51.000.",
          why: "Cùng bảng của CISA: NTP khoảng 557, SSDP khoảng 31 (https://www.cisa.gov/news-events/alerts/2014/01/17/udp-based-amplification-attacks). Hệ số là tỉ lệ byte response trên byte request. Phía phòng thủ ở edge: xem DDoS và WAF ở edge.",
        },
        {
          t: "**Service UDP của mình** — không trả response lớn cho request ngắn chưa xác thực, và giới hạn số request trả lời.",
          why: "RFC 8085 gọi app trả response lớn cho request ngắn là vector amplification và khuyên xác thực trước khi trả lời (https://www.rfc-editor.org/rfc/rfc8085#section-6).",
        },
        {
          t: "**QUIC chặn sẵn** — server chưa xác thực địa chỉ client chỉ gửi tối đa ba lần số byte đã nhận.",
          why: "Client phải độn datagram chứa gói Initial tới ít nhất 1200 byte payload, nên server có đủ hạn mức để trả handshake (https://www.rfc-editor.org/rfc/rfc9000.html#section-8.1).",
        },
      ],
    },
    {
      title: "Ví dụ: ranh giới datagram và tự retry (Python)",
      code: {
        lang: "python",
        lines: [
          "import socket",
          "",
          ["srv = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)", "SOCK_DGRAM = UDP"],
          ["srv.bind((\"127.0.0.1\", 0))", "Không listen, không accept: UDP không có kết nối."],
          "addr = srv.getsockname()",
          "cli = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)",
          "",
          ["cli.sendto(b\"abc\", addr)", "Mỗi sendto là một datagram."],
          "cli.sendto(b\"defgh\", addr)",
          ["print(srv.recvfrom(2048)[0])", "b'abc': không dính với gói sau như dòng byte TCP."],
          ["print(srv.recvfrom(2048)[0])", "b'defgh'"],
          "",
          "cli.settimeout(0.3)",
          ["for attempt in range(1, 4):", "Không ai trả lời: app tự đặt timeout và gửi lại."],
          "    cli.sendto(b\"ping\", addr)",
          "    try:",
          "        print(cli.recvfrom(2048))",
          "        break",
          "    except TimeoutError:",
          ["        print(\"timeout lần\", attempt)", "In ba dòng timeout rồi dừng."],
        ],
      },
    },
  ],
  tips: [
    {
      t: "Chọn UDP khi dữ liệu trễ là vô dụng hoặc cần tự quyết cách gửi lại; còn lại dùng TCP hoặc QUIC.",
      why: "RFC 8085 khuyên dùng transport chuẩn có sẵn reliability và congestion control trước khi tự làm trên UDP (https://www.rfc-editor.org/rfc/rfc8085#section-3.3). Vì sao HTTP/3 chọn UDP: xem HTTP/1.1, HTTP/2, HTTP/3.",
    },
  ],
  cards: [
    ["Gửi hai lần `sendto` qua UDP thì bên nhận đọc được mấy lần?", "Hai lần, mỗi lần đúng một datagram, nếu cả hai tới nơi. TCP thì có thể gộp hoặc cắt tuỳ ý."],
    ["Vì sao UDP bị dùng cho amplification DDoS?", "Không handshake nên source IP giả được; server trả response lớn hơn request nhiều lần về IP nạn nhân."],
    ["Không biết PMTU thì nên giữ datagram IPv6 dưới bao nhiêu?", "Gói IPv6 không quá 1280 byte, tức payload UDP là 1280 trừ header IPv6 và 8 byte UDP."],
  ],
});
