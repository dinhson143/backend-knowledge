BK.topic({
  id: "net-mtu-pmtud",
  track: "cs",
  section: "cs-net",
  title: "MTU, PMTUD & MSS Clamping",
  goal: "Chẩn đoán kết nối treo khi payload lớn đi qua VPN, overlay hoặc tunnel",
  needs: ["net-tcp-deep", "net-ip-subnet-nat"],
  tldr: {
    t: "**MTU** là gói IP lớn nhất một link chuyển được. Tunnel làm MTU nhỏ đi; nếu ICMP báo \"gói quá lớn\" bị chặn, kết nối **mở được nhưng treo** khi payload lớn.",
    why: "PMTUD dựa vào ICMP để bên gửi biết đường đi hẹp tới đâu. Mất ICMP thì gói lớn bị rớt im lặng, còn SYN và request nhỏ vẫn qua (https://www.rfc-editor.org/rfc/rfc2923#section-2.1).",
  },
  story: {
    problem: "Health check xanh, API nhỏ chạy, nhưng response vài chục KB qua VPN hoặc pod overlay treo tới timeout.",
    idea: "Cho bên gửi biết MTU thật của đường đi: mở ICMP, clamp MSS ở cửa tunnel, hoặc bật PLPMTUD.",
    tradeoff: "MTU nhỏ hơn an toàn nhưng tốn thêm header mỗi gói; MTU lớn chỉ lợi khi cả đường đi hỗ trợ.",
  },
  diagrams: [
    {
      src: "content/svg/net-mtu-pmtud-black-hole.svg",
      caption: "Router cửa tunnel báo ICMP để server hạ PMTU xuống 1450, còn khi firewall chặn ICMP thì gói lớn rớt im lặng và kết nối treo.",
      source: "https://www.rfc-editor.org/rfc/rfc2923#section-2.1",
    },
  ],
  table: {
    head: ["Đường đi", "Header thêm", "MTU còn lại trên link 1500"],
    rows: [
      {
        cells: ["Ethernet thường, không tunnel", "Không có", "1500, MSS TCP IPv4 là 1460"],
        why: "MSS (maximum segment size) là phần dữ liệu TCP lớn nhất mỗi segment, bằng MTU trừ header IP và TCP cố định (https://www.rfc-editor.org/rfc/rfc9293#section-3.7.1). IPv4 không option: 20 + 20 byte.",
      },
      {
        cells: ["IP-in-IP (IPv4)", "20 byte", "1480"],
        why: "Số overhead theo hướng dẫn MTU của Calico (https://docs.tigera.io/calico/latest/networking/configuring/mtu).",
      },
      {
        cells: ["VXLAN overlay (IPv4 / IPv6)", "50 / 70 byte", "1450 / 1430"],
        why: "Calico khuyên đặt MTU của pod bằng MTU vật lý trừ overhead; trộn nhiều kiểu đóng gói thì lấy giá trị nhỏ nhất (https://docs.tigera.io/calico/latest/networking/configuring/mtu).",
      },
      {
        cells: ["WireGuard (IPv4 / IPv6)", "60 / 80 byte", "1440 / 1420"],
        why: "WireGuard đặt bit DF, nên MTU đặt quá lớn làm gói bị rớt thay vì bị chia nhỏ (https://docs.tigera.io/calico/latest/networking/configuring/mtu).",
      },
    ],
  },
  sections: [
    {
      title: "PMTUD chạy thế nào và gãy ở đâu",
      intro: "PMTUD (Path MTU Discovery) cho bên gửi tìm MTU nhỏ nhất trên đường đi. Bước cuối là chỗ hay gãy trong thực tế.",
      flow: true,
      points: [
        {
          t: "**Handshake trao MSS** — mỗi bên báo MSS theo MTU link của chính nó, không biết các link ở giữa.",
          why: "MSS option chỉ được gửi trong segment SYN (https://www.rfc-editor.org/rfc/rfc9293#section-3.2). Không nhận được option thì IPv4 phải giả định 536, IPv6 là 1220 (https://www.rfc-editor.org/rfc/rfc9293#section-3.7.1).",
        },
        {
          t: "**Gửi gói lớn với bit DF** — bên gửi lấy MTU link đầu tiên làm ước lượng và cấm router chia nhỏ gói.",
          why: "DF (Don't Fragment) là cờ trong header IPv4 (https://www.rfc-editor.org/rfc/rfc1191). IPv6 không có cờ DF (https://www.rfc-editor.org/rfc/rfc8201) và mạng IPv6 không chia gói giữa đường (https://docs.aws.amazon.com/AWSEC2/latest/UserGuide/network_mtu.html).",
        },
        {
          t: "**Router hẹp báo ICMP** — router rớt gói quá lớn và gửi về ICMP kèm MTU của chặng kế tiếp.",
          why: "IPv4 dùng ICMP Destination Unreachable \"Fragmentation Needed\" (type 3, code 4) với trường Next-Hop MTU (https://www.rfc-editor.org/rfc/rfc1191#section-4). IPv6 dùng ICMPv6 Packet Too Big (https://www.rfc-editor.org/rfc/rfc8201).",
        },
        {
          t: "**Bên gửi hạ PMTU** — bên gửi gửi lại bằng segment nhỏ hơn, các gói sau đi qua được.",
          why: "Tầng IP gắn mỗi PMTU đã học với một đường đi, thường lưu trong route theo đích (https://www.rfc-editor.org/rfc/rfc1191#section-6.2). RFC 1191 khuyên chờ khoảng 10 phút sau lần giảm rồi mới thử tăng lại.",
        },
        {
          t: "**ICMP bị chặn: black hole** — gói lớn rớt im lặng, TCP gửi lại mãi tới timeout.",
          why: "Firewall chặn toàn bộ ICMP hoặc router không gửi ICMP thì bên gửi không bao giờ biết phải giảm. Bulk transfer chết ở gói lớn đầu tiên (https://www.rfc-editor.org/rfc/rfc2923#section-2.1).",
        },
      ],
    },
    {
      title: "Nhận ra và sửa",
      points: [
        {
          t: "**Dấu hiệu đặc trưng**: handshake và request nhỏ thành công, response hoặc upload lớn treo.",
          why: "Man page của TCPMSS kể đúng các triệu chứng: browser kết nối rồi treo, mail nhỏ đi được còn mail lớn treo, ssh chạy còn scp treo (https://man7.org/linux/man-pages/man8/iptables-extensions.8.html).",
        },
        {
          t: "**Không chặn ICMP \"gói quá lớn\"** trong security group, network ACL hay firewall.",
          why: "AWS ghi rõ: network ACL chặn ICMP vẫn làm mất phản hồi PMTUD dù security group cho phép (https://docs.aws.amazon.com/AWSEC2/latest/UserGuide/network_mtu.html).",
        },
        {
          t: "**MSS clamping** — gateway của tunnel sửa MSS trong SYN xuống vừa PMTU; hai đầu TCP gửi segment nhỏ theo MSS mới.",
          why: "Target `TCPMSS --clamp-mss-to-pmtu` đặt MSS = PMTU trừ 40 (IPv4) hoặc 60 (IPv6). Không chạy đúng khi đường đi và đường về có PMTU khác nhau (https://man7.org/linux/man-pages/man8/iptables-extensions.8.html).",
        },
        {
          t: "**MSS clamping chỉ cứu TCP**; UDP, QUIC và tunnel lồng nhau vẫn cần MTU đúng trên interface.",
          why: "Suy ra từ cơ chế: TCPMSS chỉ sửa gói TCP SYN (https://man7.org/linux/man-pages/man8/iptables-extensions.8.html). Giao thức không có MSS option thì không có gì để sửa.",
        },
        {
          t: "**PLPMTUD**: đặt `tcp_mtu_probing = 1` để TCP tự dò MTU khi phát hiện black hole.",
          why: "PLPMTUD dò bằng gói thử của TCP, không cần ICMP (https://www.rfc-editor.org/rfc/rfc4821). Mặc định Linux là 0 (tắt); 1 chỉ bật khi thấy black hole; 2 luôn bật (https://man7.org/linux/man-pages/man7/tcp.7.html).",
        },
        {
          t: "**Jumbo frame chỉ trong VPC**: chỉ lợi khi cả đường đi hỗ trợ, không dùng cho traffic ra internet.",
          why: "AWS: jumbo frame 9001 trong VPC; traffic qua internet gateway, VPN và giữa region (trừ qua transit gateway) chỉ tới 1500. Gói vượt giới hạn bị chia nhỏ ở thiết bị giữa đường, hoặc bị rớt nếu có DF. AWS khuyên đặt MTU theo route hoặc dùng ENI riêng cho traffic ra ngoài (https://docs.aws.amazon.com/AWSEC2/latest/UserGuide/network_mtu.html).",
        },
      ],
    },
    {
      title: "Ví dụ: đo và chữa trên Linux",
      code: {
        lang: "bash",
        lines: [
          ["ping -M do -s 1472 10.0.2.15", "DF bật; 1472 + 8 byte ICMP + 20 byte IPv4 = 1500. Lỗi thì giảm `-s` tới khi qua."],
          ["tracepath -n 10.0.2.15", "Không cần root; in `pmtu` tại chặng MTU nhỏ đi."],
          ["sysctl -w net.ipv4.tcp_mtu_probing=1", "Bật PLPMTUD khi phát hiện ICMP black hole."],
          "",
          "# Trên gateway của tunnel: hạ MSS trong mọi SYN đi qua",
          "iptables -t mangle -A FORWARD -p tcp --tcp-flags SYN,RST SYN \\",
          "  -j TCPMSS --clamp-mss-to-pmtu",
        ],
      },
    },
  ],
  tips: [
    "Nghe \"kết nối được nhưng treo với dữ liệu lớn, chỉ qua VPN\": nghĩ ngay tới MTU và ICMP bị chặn.",
  ],
  cards: [
    ["Vì sao black hole PMTUD vẫn cho handshake thành công?", "SYN và request nhỏ không vượt MTU nên đi qua; chỉ gói lớn bị rớt im lặng vì ICMP báo lỗi bị chặn."],
    ["Pod chạy VXLAN trên link 1500 nên đặt MTU bao nhiêu?", "1450 cho IPv4, vì VXLAN thêm 50 byte header."],
    ["MSS clamping làm gì?", "Gateway sửa MSS trong gói SYN xuống PMTU trừ header, nên hai đầu TCP không gửi segment quá lớn."],
  ],
});
