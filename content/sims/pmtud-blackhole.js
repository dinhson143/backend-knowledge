BK.sim({
  id: "pmtud-blackhole",
  title: "PMTUD qua tunnel: ICMP về được thì hạ cỡ gói, bị chặn thì black hole",
  topics: ["net-mtu-pmtud"],
  scenario: "Client gọi API qua tunnel VXLAN có MTU (kích thước gói IP lớn nhất một link mang được) là 1450; xem PMTUD (Path MTU Discovery, cách bên gửi dò MTU nhỏ nhất trên đường) chạy ra sao, so lúc ICMP \"Fragmentation Needed\" về tới server với lúc firewall chặn ICMP.",
  context: "Mỗi bên báo MSS (Maximum Segment Size, phần dữ liệu TCP lớn nhất trong một segment) theo MTU link của chính nó trong SYN, nên không ai biết link hẹp ở giữa (https://www.rfc-editor.org/rfc/rfc9293#section-3.7.1). Gói IPv4 có bit DF thì router không được chia nhỏ: gói quá lớn bị rớt và router gửi về ICMP type 3, code 4 kèm Next-Hop MTU (https://www.rfc-editor.org/rfc/rfc1191#section-4). Mất ICMP thì bên gửi không bao giờ biết phải giảm (https://www.rfc-editor.org/rfc/rfc2923#section-2.1).",
  nodes: [
    { id: "srv", x: 110, y: 80, label: "Server API", s: "link MTU 1500" },
    { id: "fw", x: 300, y: 250, label: "Firewall" },
    { id: "rt", x: 500, y: 80, label: "Router tunnel", s: "MTU 1450 (VXLAN)" },
    { id: "cli", x: 690, y: 250, label: "Client", s: "link MTU 1500" },
  ],
  links: [["srv", "fw"], ["fw", "rt"], ["rt", "cli"]],
  h: 320,
  variants: [
    {
      name: "ICMP về được: server hạ PMTU",
      steps: [
        {
          note: "Client và server bắt tay TCP, mỗi bên báo **MSS 1460** theo MTU 1500 của link mình.",
          msgs: [["cli", "rt", "SYN, MSS 1460"], ["rt", "fw", "SYN"], ["fw", "srv", "SYN"], ["srv", "fw", "SYN-ACK, MSS 1460"], ["fw", "rt", "SYN-ACK"], ["rt", "cli", "SYN-ACK", "ok"]],
          set: { srv: "kết nối mở · MSS 1460", cli: "kết nối mở" },
          detail: "MSS option chỉ đi trong segment SYN (https://www.rfc-editor.org/rfc/rfc9293#section-3.2). Link 1450 của tunnel nằm giữa đường nên không bên nào biết tới nó.",
        },
        {
          note: "Server gửi response bằng gói **1500 byte có DF**, router cửa tunnel rớt gói vì lớn hơn MTU 1450.",
          msgs: [["srv", "fw", "1500 byte, DF"], ["fw", "rt", "1500 byte, DF", "err"]],
          set: { rt: "rớt: 1500 > 1450" },
          bad: ["rt"],
          detail: "DF (Don't Fragment) cấm router chia nhỏ gói, nên router chỉ còn cách rớt (https://www.rfc-editor.org/rfc/rfc1191). IPv6 không có cờ DF và không chia gói giữa đường (https://www.rfc-editor.org/rfc/rfc8201).",
        },
        {
          note: "Router gửi về ICMP **Fragmentation Needed** kèm MTU 1450, firewall cho qua tới server.",
          msgs: [["rt", "fw", "ICMP Frag Needed, MTU 1450", "warn"], ["fw", "srv", "ICMP Frag Needed, MTU 1450", "warn"]],
          set: { fw: "cho qua ICMP", srv: "PMTU tới client = 1450" },
          detail: "IPv4 dùng ICMP Destination Unreachable type 3, code 4 với trường Next-Hop MTU; IPv6 dùng ICMPv6 Packet Too Big (https://www.rfc-editor.org/rfc/rfc1191#section-4). Tầng IP lưu PMTU đã học theo route của đích (https://www.rfc-editor.org/rfc/rfc1191#section-6.2).",
        },
        {
          note: "Server gửi lại bằng gói **1450 byte**, response đi trọn tới client.",
          msgs: [["srv", "fw", "1450 byte, DF"], ["fw", "rt", "1450 byte, DF"], ["rt", "cli", "response đủ", "ok"]],
          set: { cli: "nhận đủ response" },
          good: ["srv", "cli"],
          detail: "Các gói sau tới cùng đích dùng PMTU 1450 ngay. RFC 1191 khuyên chờ khoảng 10 phút sau lần giảm rồi mới thử tăng lại.",
          lesson: "PMTUD chạy được nhờ ICMP từ router hẹp, nên đường đi phải cho ICMP \"gói quá lớn\" về tới bên gửi.",
        },
      ],
    },
    {
      name: "Firewall chặn ICMP: black hole",
      steps: [
        {
          note: "Bắt tay TCP thành công vì SYN và SYN-ACK nhỏ hơn nhiều so với 1450 byte.",
          msgs: [["cli", "rt", "SYN, MSS 1460"], ["rt", "fw", "SYN"], ["fw", "srv", "SYN"], ["srv", "fw", "SYN-ACK"], ["fw", "rt", "SYN-ACK"], ["rt", "cli", "SYN-ACK", "ok"]],
          set: { srv: "kết nối mở · MSS 1460", cli: "kết nối mở", fw: "chặn mọi ICMP" },
          detail: "Request và response nhỏ cũng qua được, nên health check xanh: đây là lý do lỗi MTU khó nhận ra (https://www.rfc-editor.org/rfc/rfc2923#section-2.1).",
        },
        {
          note: "Server gửi response lớn bằng gói 1500 byte có DF, router rớt gói như trước.",
          msgs: [["srv", "fw", "1500 byte, DF"], ["fw", "rt", "1500 byte, DF", "err"]],
          set: { rt: "rớt: 1500 > 1450" },
          bad: ["rt"],
        },
        {
          note: "Router gửi ICMP Fragmentation Needed nhưng **firewall chặn**, server không nhận được gì.",
          msgs: [["rt", "fw", "ICMP Frag Needed, MTU 1450", "err"]],
          set: { fw: "chặn ICMP", srv: "PMTU vẫn 1500" },
          bad: ["fw"],
          detail: "AWS ghi rõ network ACL chặn ICMP vẫn làm mất phản hồi PMTUD dù security group cho phép (https://docs.aws.amazon.com/AWSEC2/latest/UserGuide/network_mtu.html).",
        },
        {
          note: "TCP gửi lại đúng gói 1500 byte, gói lại bị rớt im lặng, và response treo tới timeout.",
          msgs: [["srv", "fw", "gửi lại 1500, DF"], ["fw", "rt", "gửi lại 1500, DF", "err"]],
          set: { srv: "gửi lại mãi", cli: "treo chờ response" },
          bad: ["srv", "cli"],
          detail: "Việc truyền dữ liệu lớn bị kẹt ngay ở gói lớn đầu tiên, vì TCP cứ gửi lại cùng cỡ gói (https://www.rfc-editor.org/rfc/rfc2923#section-2.1). Cách chữa: mở ICMP \"gói quá lớn\", `TCPMSS --clamp-mss-to-pmtu` ở gateway của tunnel (https://man7.org/linux/man-pages/man8/iptables-extensions.8.html), hoặc `tcp_mtu_probing = 1` để TCP tự dò lại MSS khi phát hiện black hole (https://man7.org/linux/man-pages/man7/tcp.7.html).",
          lesson: "Chặn ICMP biến lỗi MTU thành kết nối **mở được nhưng treo**, vì chỉ gói lớn rớt còn handshake và request nhỏ vẫn qua.",
        },
      ],
    },
  ],
});
