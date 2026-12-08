BK.topic({
  id: "net-packet-diagnostics",
  track: "cs",
  section: "cs-net",
  title: "Packet Capture: tcpdump, mtr, conntrack",
  goal: "Bắt gói để tìm ai gửi RST, gói nào bị retransmit, chặng nào mất gói, conntrack có đầy",
  needs: ["net-tcp-deep", "os-linux-diagnostics"],
  tldr: {
    t: "Log chỉ ghi reset hay timeout thì bắt gói: **tcpdump** cho biết ai gửi RST, gói nào gửi lại; **mtr** chỉ chặng có loss; **conntrack** cho biết bảng connection tracking có đầy không.",
    why: "tcpdump ghi gói thô ra file để đọc lại bằng `-r` (https://www.tcpdump.org/manpages/tcpdump.1.html). mtr gộp traceroute và ping trong một công cụ (https://www.bitwizard.nl/mtr/). conntrack là giao diện userspace tới bảng connection tracking của Netfilter (https://manpages.debian.org/bookworm/conntrack/conntrack.8.en.html).",
  },
  story: {
    problem: "Client báo \"connection reset by peer\" vài lần mỗi giờ; server không có log lỗi, đội mạng nói mạng ổn.",
    idea: "Bắt gói ở cả hai đầu, lọc RST, xem ai gửi và ngay sau gói nào.",
    tradeoff: "Capture tốn CPU, disk và chứa dữ liệu nhạy cảm, nên phải lọc hẹp và giới hạn số gói.",
  },
  diagrams: [
    {
      src: "content/svg/net-packet-diagnostics-who-sent-rst.svg",
      caption: "Capture ở app thấy RST ngay sau query còn capture ở server không thấy gói nào, nên RST đến từ NLB đã hết idle timeout.",
      source: "https://docs.aws.amazon.com/elasticloadbalancing/latest/network/network-load-balancers.html",
    },
  ],
  sections: [
    {
      title: "Tìm ai gửi RST",
      flow: true,
      points: [
        {
          t: "**Kết nối trong pool im lặng** lâu hơn idle timeout của NLB, mặc định 350 giây.",
          why: "NLB bỏ theo dõi kết nối im lặng quá timeout; gửi dữ liệu sau đó thì client nhận RST (https://docs.aws.amazon.com/elasticloadbalancing/latest/network/network-load-balancers.html).",
        },
        {
          t: "**App gửi query** trên kết nối cũ và nhận RST.",
          why: "Log app chỉ ghi \"connection reset by peer\", không nói peer là ai. Vì vậy cần capture thay vì đoán.",
        },
        {
          t: "**So capture hai đầu**: app thấy RST sau query, server không thấy gói nào.",
          why: "tcpdump chỉ thấy gói qua interface của host đang bắt. Gói không tới server thì RST sinh ra ở giữa đường, không phải do server.",
        },
        {
          t: "**Sửa gốc**: keep-alive hoặc idle timeout của pool ngắn hơn timeout của middlebox.",
          why: "Pool tự đóng hoặc làm mới kết nối trước khi middlebox quên nó. Tăng retry chỉ che triệu chứng.",
        },
      ],
    },
    {
      title: "Chọn công cụ theo triệu chứng",
      table: {
        head: ["Triệu chứng", "Công cụ", "Nhìn gì"],
        rows: [
          {
            cells: ["\"Connection reset by peer\"", "`tcpdump` lọc cờ RST.", "Ai gửi RST, ngay sau gói nào."],
            why: "Trong output của tcpdump, cờ `R` là RST, `S` là SYN, `F` là FIN, `P` là PSH, dấu chấm là ACK (https://www.tcpdump.org/manpages/tcpdump.1.html).",
          },
          {
            cells: ["Chậm hoặc timeout ngắt quãng", "`tcpdump`, `ss -ti`, `sar -n ETCP 1`.", "Segment cùng sequence gửi lại nhiều lần."],
            why: "`sar -n ETCP` cho `retrans/s` toàn host, `ss -ti` cho từng kết nối; xem Chẩn đoán một host Linux. tcpdump cho thấy chính xác gói nào bị gửi lại và vào lúc nào.",
          },
          {
            cells: ["Mất gói tới đích ở xa", "`mtr` chế độ report.", "Loss và latency theo từng chặng."],
            why: "mtr tìm từng chặng giữa máy bạn và đích rồi gửi ICMP ECHO tới từng chặng để đo chất lượng đường (https://www.bitwizard.nl/mtr/).",
          },
          {
            cells: ["Kết nối mới rớt trên host có NAT hoặc iptables", "`conntrack -C`, `dmesg`.", "Số entry chạm `nf_conntrack_max`."],
            why: "Khi bảng conntrack đầy, kết nối mới bị drop và kernel ghi `nf_conntrack: table full, dropping packet` (https://www.alibabacloud.com/help/en/ecs/the-application-on-the-ecs-instance-occasionally-suffers-packet-loss-and-the-kernel-log-contains-the-error-message-kernel-nf-conntrack-table-full-dropping-packet).",
          },
        ],
      },
    },
    {
      title: "Bắt gói bằng tcpdump",
      intro: "Ghi ra file với filter hẹp, rồi đọc lại file bằng nhiều filter khác nhau.",
      code: {
        lang: "bash",
        lines: [
          ["sudo tcpdump -i any -n -c 5000 -w /tmp/db.pcap 'host 10.0.1.5 and port 5432'", "`-i any` bắt mọi interface, `-n` không đổi IP ra tên, `-c` dừng sau 5000 gói."],
          ["tcpdump -n -r /tmp/db.pcap 'tcp[tcpflags] & (tcp-rst) != 0'", "Chỉ gói có cờ RST."],
          ["tcpdump -n -r /tmp/db.pcap 'tcp[tcpflags] & (tcp-syn|tcp-fin) != 0'", "Chỉ gói mở và đóng kết nối."],
        ],
      },
      points: [
        {
          t: "**Luôn có filter và `-c`** để capture không làm đầy disk trên host đang bận.",
          why: "`-c` thoát sau đủ số gói; snaplen mặc định là 262144 byte nên mỗi gói được ghi gần như trọn (https://www.tcpdump.org/manpages/tcpdump.1.html). `host` và `port` khớp cả chiều nguồn lẫn đích (https://www.tcpdump.org/manpages/pcap-filter.7.html).",
        },
        {
          t: "**`tcp[tcpflags]` chỉ khớp gói IPv4**; với IPv6 cần filter khác.",
          why: "Man page pcap-filter ghi các accessor `tcp[]`, `udp[]`, `icmp[]` hiện không khớp gói IPv6 (https://www.tcpdump.org/manpages/pcap-filter.7.html). Service chạy dual-stack mà chỉ lọc bằng `tcp[tcpflags]` sẽ bỏ sót RST đi qua IPv6.",
        },
        {
          t: "**`-i any` không bật promiscuous mode**, nên chỉ thấy gói của chính host.",
          why: "`any` là pseudo-interface bắt từ mọi interface thường của hệ điều hành và không chạy promiscuous (https://www.tcpdump.org/manpages/tcpdump.1.html).",
        },
      ],
    },
    {
      title: "Đọc RST: ai gửi và vì sao",
      table: {
        head: ["Nguyên nhân", "Dấu hiệu trong capture", "Kiểm tiếp"],
        rows: [
          {
            cells: ["Không có process listen ở port", "SYN đi, RST quay về ngay.", "`ss -ltn` trên server."],
            why: "RFC 9293: kết nối không tồn tại (CLOSED) thì mọi segment tới, trừ RST, đều nhận RST (https://www.rfc-editor.org/rfc/rfc9293#section-3.5.2).",
          },
          {
            cells: ["App abort hoặc đóng khi còn dữ liệu chưa đọc", "RST giữa kết nối, ngay sau một gói dữ liệu.", "Log crash, code đóng socket sớm."],
            why: "Abort gửi RST và bỏ ngay trạng thái kết nối (https://www.rfc-editor.org/rfc/rfc9293#section-3.6). Với host cài half-duplex close, RFC khuyên gửi RST khi app gọi CLOSE lúc dữ liệu nhận còn trong buffer chưa đọc (mục 3.6.1).",
          },
          {
            cells: ["Accept queue đầy và bật `tcp_abort_on_overflow`", "Handshake xong rồi nhận RST.", "`ss -ltn` xem queue của socket listen."],
            why: "`tcp_abort_on_overflow` reset kết nối khi service accept chậm; mặc định tắt để kết nối tự hồi phục khi tràn chỉ do burst (https://docs.kernel.org/networking/ip-sysctl.html). Tài liệu dặn chỉ bật khi chắc daemon không thể tăng tốc accept. Hai queue của `listen()`: xem TCP chuyên sâu.",
          },
          {
            cells: ["Middlebox hết idle timeout", "Gói đầu tiên sau một lúc im lặng nhận RST.", "Idle timeout của LB, NAT so với keep-alive."],
            why: "Network Load Balancer của AWS bỏ theo dõi kết nối im lặng quá idle timeout, mặc định 350 giây; gửi dữ liệu sau đó thì client nhận RST (https://docs.aws.amazon.com/elasticloadbalancing/latest/network/network-load-balancers.html). Đặt keep-alive của pool ngắn hơn timeout này.",
          },
        ],
      },
    },
    {
      title: "Đọc retransmit",
      points: [
        {
          t: "**Retransmit** hiện ra là segment có sequence đã gửi trước đó, gửi lại sau một khoảng chờ.",
          why: "Wireshark đánh dấu TCP Retransmission khi segment có dữ liệu, SYN hoặc FIN mà sequence kế tiếp mong đợi đã lớn hơn sequence của nó (https://www.wireshark.org/docs/wsug_html_chunked/ChAdvTCPAnalysis.html). Mở file `.pcap` bằng Wireshark để có sẵn các nhãn này.",
        },
        {
          t: "**Bắt ở cả hai đầu** để biết gói mất ở đoạn nào: rời máy gửi chưa, tới máy nhận chưa.",
          why: "Đây là cách làm suy ra từ việc tcpdump chỉ thấy gói đi qua interface của host đang bắt. Gói có ở bên gửi mà không có ở bên nhận thì mất ở giữa đường.",
        },
        {
          t: "**Zero window** là bên nhận bảo dừng gửi: lỗi nằm ở app nhận đọc chậm, không phải mạng.",
          why: "Wireshark gắn TCP ZeroWindow khi receive window bằng 0, thường là vấn đề hiệu năng hay capacity ở phía nhận (https://www.wireshark.org/docs/wsug_html_chunked/ChAdvTCPAnalysis.html). Flow control: xem TCP chuyên sâu.",
        },
        {
          t: "**Kết nối mất mạng giữa chừng** có thể treo hơn 15 phút nếu app không đặt timeout riêng.",
          why: "Với `tcp_retries2` mặc định 15, timeout giả định khi retransmit không được ACK là 924,6 giây, và đây là cận dưới (https://docs.kernel.org/networking/ip-sysctl.html).",
        },
      ],
    },
    {
      title: "mtr và conntrack",
      points: [
        {
          t: "**`mtr -n -r -c 100 <đích>`** chạy 100 vòng rồi in bảng loss và latency từng chặng.",
          why: "`-r` là chế độ report chạy đúng số vòng của `-c`, mỗi vòng một giây; `-n` không phân giải tên (https://manpages.debian.org/bookworm/mtr-tiny/mtr.8.en.html). Man page cũng nhắc mỗi instance mtr tạo khá nhiều traffic.",
        },
        {
          t: "**Loss ở một chặng giữa** mà chặng cuối không loss thường không phải mất gói thật.",
          why: "Phần BUGS của mtr ghi một số router ưu tiên thấp gói ICMP ECHO, nên độ tin cậy đo được thấp hơn thực tế (https://manpages.debian.org/bookworm/mtr-tiny/mtr.8.en.html). Đọc loss ở chặng cuối là suy luận từ đó: chỉ loss kéo tới đích mới ảnh hưởng traffic.",
        },
        {
          t: "**`mtr -T -P 443`** gửi TCP SYN tới đúng port dịch vụ thay cho ICMP.",
          why: "`-T` dùng SYN thay ICMP ECHO, `-P` chọn port đích (https://manpages.debian.org/bookworm/mtr-tiny/mtr.8.en.html). Hữu ích khi đường đi chặn ICMP.",
        },
        {
          t: "**`conntrack -C`** so với `nf_conntrack_max` cho biết bảng còn chỗ hay không.",
          why: "`nf_conntrack_max` mặc định bằng `nf_conntrack_buckets`, tính bằng RAM chia 16384 và nằm trong khoảng 1024 tới 262144 (https://docs.kernel.org/networking/nf_conntrack-sysctl.html). `nf_conntrack_count` là số entry đang cấp phát.",
        },
        {
          t: "**Entry established sống 5 ngày** theo mặc định, nên kết nối bỏ dở không đóng chiếm bảng rất lâu.",
          why: "`nf_conntrack_tcp_timeout_established` mặc định 432000 giây, `nf_conntrack_tcp_timeout_time_wait` mặc định 120 giây (https://docs.kernel.org/networking/nf_conntrack-sysctl.html).",
        },
        {
          t: "**`conntrack -L -p tcp --dport 5432`** liệt kê entry theo port; **`conntrack -E`** xem sự kiện theo thời gian thực.",
          why: "`-L` liệt kê bảng, `-S` in thống kê của kernel, `-E` in log sự kiện, `-D` xoá entry (https://manpages.debian.org/bookworm/conntrack/conntrack.8.en.html).",
        },
      ],
    },
  ],
  tips: [
    "Hỏi \"client thấy connection reset\": bắt gói ở cả hai đầu, lọc RST, xem ai gửi rồi đối chiếu bốn nguyên nhân thường gặp.",
  ],
  cards: [
    ["SYN đi, RST quay về ngay nghĩa là gì?", "Kết nối không tồn tại ở phía nhận, thường vì không có process listen ở port đó; kiểm bằng `ss -ltn`."],
    ["mtr thấy 40% loss ở chặng 5, chặng cuối 0% loss. Có mất gói không?", "Thường không; router chặng 5 ưu tiên thấp ICMP. Chỉ loss kéo tới chặng cuối mới đáng lo."],
    ["Vì sao kết nối qua NLB im lặng lâu rồi gửi tiếp thì bị RST?", "NLB bỏ theo dõi kết nối sau idle timeout, mặc định 350 giây; đặt keep-alive ngắn hơn."],
  ],
});
