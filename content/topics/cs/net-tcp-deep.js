BK.topic({
  id: "net-tcp-deep",
  track: "cs",
  section: "cs-net",
  title: "TCP chuyên sâu",
  goal: "Giải thích handshake, TIME_WAIT, flow và congestion control",
  needs: ["networking"],
  tldr: {
    t: "TCP biến mạng hay rơi gói thành **dòng byte tin cậy, đúng thứ tự**. Năm cơ chế: handshake, ACK + retransmit, flow control, congestion control, đóng kết nối với **TIME_WAIT**.",
    why: "Thiếu congestion control thì khi mạng nghẽn mọi bên cùng gửi lại, router rớt thêm gói, băng thông dành hết cho bản gửi lại và mạng sụp (https://www.rfc-editor.org/rfc/rfc9293#section-3.8.2).",
  },
  story: {
    problem: "Mỗi request mở-đóng một kết nối: tải tăng thì `EADDRNOTAVAIL`, hàng chục nghìn socket TIME_WAIT.",
    idea: "Bên đóng trước giữ TIME_WAIT và một ephemeral port, nên dùng connection pool thay vì mở-đóng liên tục.",
    tradeoff: "Tin cậy tốn 1 RTT handshake, slow start, và một gói mất chặn mọi byte sau nó.",
  },
  table: {
    head: ["Cơ chế", "Làm gì", "Thiếu thì hỏng gì"],
    rows: [
      {
        cells: ["Handshake 3 bước", "SYN, SYN-ACK, ACK trao đổi ISN", "SYN cũ lạc đường mở nhầm kết nối"],
        why: "Mỗi bên gửi ISN và nhận xác nhận cho nó. ACK không khớp thì bên nhận trả RST (https://www.rfc-editor.org/rfc/rfc9293#section-3.5).",
      },
      {
        cells: ["Sequence, ACK, retransmit", "Đánh số byte, gửi lại khi mất", "Mất dữ liệu, giao sai thứ tự"],
        why: "3 duplicate ACK thì gửi lại ngay (https://www.rfc-editor.org/rfc/rfc5681#section-3.2). Retransmission timeout ban đầu 1 giây, nhân đôi mỗi lần hết hạn (https://www.rfc-editor.org/rfc/rfc6298).",
      },
      {
        cells: ["Flow control", "Bên nhận báo receive window", "Bên gửi nhanh làm tràn buffer bên nhận"],
        why: "Window 16 bit chỉ đủ 64 KB, nên có window scale. App đọc chậm làm window về 0, bên kia dừng chờ: backpressure tầng TCP (https://www.rfc-editor.org/rfc/rfc9293#section-3.8.6).",
      },
      {
        cells: ["Congestion control", "Gửi tối đa min(cwnd, receive window)", "Router rớt gói, congestion collapse"],
        why: "Receive window không biết router giữa đường đang đầy. cwnd là ước lượng của bên gửi, giảm khi mất gói (https://www.rfc-editor.org/rfc/rfc5681).",
      },
      {
        cells: ["Đóng + TIME_WAIT", "FIN/ACK mỗi chiều, bên đóng trước chờ 2×MSL", "Gói trễ lọt kết nối mới cùng 4-tuple"],
        why: "Spec lấy MSL = 2 phút (https://www.rfc-editor.org/rfc/rfc9293#section-3.6). Linux dùng `TCP_TIMEWAIT_LEN` = 60 giây (https://github.com/torvalds/linux/blob/master/include/net/tcp.h).",
      },
    ],
  },
  points: [
    {
      t: "**TIME_WAIT ở bên đóng trước**, có thể là client: mỗi socket giữ một ephemeral port 60 giây trên Linux.",
      why: "Mở-đóng kết nối liên tục thì port cạn dần, tới lúc `connect()` lỗi. Sửa gốc là **tái dùng kết nối**, không phải chỉnh kernel. Vì sao client hết port trước: xem Socket & giới hạn kết nối.",
    },
    {
      t: "**`tcp_fin_timeout` không phải TIME_WAIT**: nó là thời gian FIN_WAIT_2 của kết nối mồ côi, mặc định 60 giây (https://docs.kernel.org/networking/ip-sysctl.html).",
      why: "`tcp_tw_reuse` chỉ dùng lại socket TIME_WAIT khi an toàn về giao thức, mặc định 2 (chỉ loopback); tài liệu dặn không đổi nếu không có chuyên gia khuyên (https://docs.kernel.org/networking/ip-sysctl.html).",
    },
    {
      t: "**CLOSE_WAIT tăng mãi là bug app**: bên kia đã gửi FIN, kernel chờ app gọi `close()`.",
      why: "Nhận FIN mà chưa `close()` thì socket ở CLOSE_WAIT (https://www.rfc-editor.org/rfc/rfc9293#section-3.3.2). Exception bỏ qua `finally` hay response body không đọc hết làm socket nằm đó tới khi process chết.",
    },
    {
      t: "**Hai queue khi `listen()`**: SYN queue và accept queue. `backlog` bị cắt bởi `somaxconn`, mặc định 4096 từ Linux 5.4, trước đó 128 (https://man7.org/linux/man-pages/man2/listen.2.html).",
      why: "App `accept()` chậm thì accept queue đầy, kernel bỏ kết nối mới dù CPU rảnh. SYN queue tràn thì SYN cookie chống SYN flood.",
    },
    {
      t: "**Slow start**: initial window tối đa 10 segment, khoảng 14 600 byte (https://www.rfc-editor.org/rfc/rfc6928); cwnd gần **gấp đôi mỗi RTT** tới `ssthresh`.",
      why: "Response 1 MB trên kết nối mới cần nhiều RTT để cwnd đủ lớn. Kết nối ấm lợi cả băng thông, không chỉ handshake.",
    },
    {
      t: "**Mất gói hoặc nghỉ lâu thì cwnd giảm**. Linux mặc định **CUBIC**, giảm cwnd theo hệ số 0.7 (https://www.rfc-editor.org/rfc/rfc9438#section-4.6); `tcp_slow_start_after_idle = 1` reset cwnd sau lúc im lặng.",
      why: "Giải thích vì sao p99 nhảy sau mỗi lúc im lặng dù kết nối vẫn mở.",
    },
    {
      t: "**Nagle và keep-alive**: bật `TCP_NODELAY` cho message nhỏ (https://www.rfc-editor.org/rfc/rfc9293#section-3.7.4). Keep-alive mặc định tắt, Linux chờ 7200 giây mới thăm dò.",
      why: "Nagle cộng delayed ACK gây trễ thấy rõ. NAT hay LB xoá kết nối im lặng sớm hơn 2 giờ, nên pool phải tự loại kết nối nghỉ lâu.",
    },
  ],
  sections: [
    {
      title: "Ước lượng: một kết nối đi nhanh tới đâu?",
      points: [
        {
          t: "Throughput tối đa ≈ **window / RTT**. Window 64 KB, RTT 100 ms: khoảng 640 KB/s, dù đường truyền 1 Gbps.",
          why: "Lấp đầy đường truyền cần window ≥ băng thông × RTT (bandwidth-delay product).",
        },
        "Kết nối mới tốn **1 RTT handshake** (cộng 1 RTT TLS 1.3) rồi vài RTT slow start, nên client nghiêm túc đều dùng connection pool.",
      ],
    },
    {
      title: "Ví dụ: tuỳ chọn socket hay dùng (Python)",
      code: {
        lang: "python",
        lines: [
          "import socket",
          "",
          "srv = socket.socket(socket.AF_INET, socket.SOCK_STREAM)",
          ["srv.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)", "Restart server không bị \"Address already in use\" khi còn TIME_WAIT."],
          "srv.bind((\"127.0.0.1\", 0))",
          ["srv.listen(128)", "`backlog`: độ dài accept queue, bị cắt bởi `somaxconn`."],
          "",
          "cli = socket.create_connection(srv.getsockname())",
          ["cli.setsockopt(socket.IPPROTO_TCP, socket.TCP_NODELAY, 1)", "Tắt Nagle, gửi ngay message nhỏ."],
          ["cli.setsockopt(socket.SOL_SOCKET, socket.SO_KEEPALIVE, 1)", "Bật keep-alive; mặc định vẫn 2 giờ."],
          "conn, addr = srv.accept()",
          "cli.sendall(b\"ping\")",
          "print(conn.recv(4))",
          ["cli.close()", "Client đóng trước nên vào TIME_WAIT."],
          "conn.close(); srv.close()",
        ],
      },
    },
  ],
  diagrams: [
    {
      src: "content/svg/net-tcp-close-time-wait.svg",
      caption: "Bên đóng trước đi qua FIN-WAIT-1, FIN-WAIT-2 rồi giữ TIME-WAIT 2×MSL; bên kia nằm ở CLOSE-WAIT tới khi app gọi close().",
      source: "https://www.rfc-editor.org/rfc/rfc9293#section-3.6",
    },
  ],
  tips: [
    "Phân biệt **flow control** (bảo vệ bên nhận) với **congestion control** (bảo vệ mạng); lượng gửi là min của hai cửa sổ.",
  ],
  cards: [
    ["Vì sao handshake cần 3 bước?", "Mỗi bên gửi ISN và nhận ACK cho nó. Bước 3 giúp server biết SYN không phải bản cũ bị trùng."],
    ["TIME_WAIT nằm ở đâu, giữ bao lâu?", "Phía đóng trước. 2×MSL theo RFC 9293 (MSL = 2 phút); Linux cố định 60 giây."],
    ["Window 64 KB, RTT 50 ms: throughput tối đa?", "≈ 64 KB / 0.05 s ≈ 1.3 MB/s, bất kể băng thông."],
  ],
});
