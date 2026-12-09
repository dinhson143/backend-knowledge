BK.topic({
  id: "net-netfilter",
  track: "cs",
  section: "cs-net",
  title: "Netfilter, nftables & conntrack",
  goal: "Đọc đường đi của gói qua netfilter hook, viết rule stateful và biết khi nào cần XDP",
  needs: ["net-ip-subnet-nat", "net-tcp-deep"],
  tldr: {
    t: "**Netfilter** là chuỗi hook trong network stack Linux; iptables và nftables gắn rule vào hook. **Conntrack** gán trạng thái kết nối cho firewall stateful và NAT; **XDP** chạy sớm hơn, ở driver.",
    why: "Module kernel đăng ký hàm ở một hook kèm priority; mỗi hàm trả verdict như `NF_ACCEPT`, `NF_DROP`, `NF_QUEUE` (https://www.netfilter.org/documentation/HOWTO/netfilter-hacking-HOWTO-3.html). nftables dùng lại hook, conntrack, NAT của netfilter, chỉ thay phần phân loại gói (https://wiki.nftables.org/wiki-nftables/index.php/Netfilter_hooks).",
  },
  story: {
    problem: "Firewall trên host và kube-proxy đều chặn hoặc đổi địa chỉ gói, nhưng lúc debug không biết rule nằm ở đâu.",
    idea: "Mọi thứ đó là rule gắn vào vài hook cố định trên đường gói đi qua kernel, dựa trên bảng conntrack.",
    tradeoff: "Rule iptables duyệt tuần tự và conntrack tốn bộ nhớ mỗi kết nối; tải rất lớn phải chuyển sang set, map hoặc XDP.",
  },
  diagrams: [
    {
      src: "content/svg/net-netfilter-hooks.svg",
      caption: "Gói vào qua prerouting, routing chọn input hay forward, và mọi gói đi ra, kể cả gói do process tạo qua output, đều qua postrouting.",
      source: "https://wiki.nftables.org/wiki-nftables/index.php/Netfilter_hooks",
    },
  ],
  sections: [
    {
      title: "Gói đi qua các hook theo thứ tự",
      flow: true,
      points: [
        {
          t: "**Driver nhận gói** — XDP, nếu có, chạy ở đây, trước khi kernel cấp `sk_buff`.",
          why: "XDP chạy chương trình BPF lúc driver vừa lấy gói khỏi receive ring, chưa cấp skb, chưa qua GRO (https://docs.cilium.io/en/latest/reference-guides/bpf/progtypes/). Hook `ingress` của nftables cũng chạy trước prerouting, gắn với một interface, khi gói chưa được ghép fragment.",
        },
        {
          t: "**prerouting** — ghép fragment, conntrack gán trạng thái, rồi DNAT đổi địa chỉ đích.",
          why: "Trong một hook, netfilter chạy theo priority tăng dần: defrag -400, conntrack -200, nên chain `nat` phải có priority lớn hơn -200 (https://wiki.nftables.org/wiki-nftables/index.php/Netfilter_hooks). DNAT làm ở prerouting nên routing và filter phía sau thấy đích thật (https://www.netfilter.org/documentation/HOWTO/NAT-HOWTO-6.html).",
        },
        {
          t: "**Routing quyết định** — gói cho máy này đi tiếp sang `input`, gói cho máy khác sang `forward`.",
          why: "Gói chỉ qua `forward` khi bật `/proc/sys/net/ipv4/ip_forward`, theo đường prerouting, forward, postrouting (https://wiki.nftables.org/wiki-nftables/index.php/Netfilter_hooks).",
        },
        {
          t: "**input hoặc forward** — chain `filter` quyết định accept hay drop.",
          why: "Bảng `filter` của iptables chỉ gắn vào LOCAL_IN, FORWARD, LOCAL_OUT, nên mỗi gói có đúng một chỗ để lọc (https://www.netfilter.org/documentation/HOWTO/netfilter-hacking-HOWTO-3.html). Gói do process trong máy tạo ra đi `output` rồi `postrouting`.",
        },
        {
          t: "**postrouting** — SNAT hoặc masquerade đổi địa chỉ nguồn, rồi gói ra card mạng.",
          why: "Masquerade là dạng đặc biệt của SNAT; port forwarding là dạng của DNAT (https://www.netfilter.org/documentation/HOWTO/netfilter-hacking-HOWTO-3.html). PRE_ROUTING hợp để đổi đích, POST_ROUTING hợp để đổi nguồn.",
        },
      ],
    },
    {
      title: "iptables hay nftables",
      table: {
        head: ["Tiêu chí", "iptables (xtables)", "nftables"],
        rows: [
          {
            cells: ["Bảng và chain", "Có sẵn `filter`, `nat`, `mangle`, `raw` và chain mặc định.", "Không có sẵn; tự tạo base chain ở hook cần dùng."],
            why: "Chain mặc định của iptables được đăng ký kể cả khi không dùng, và có báo cáo chúng làm giảm hiệu năng (https://wiki.nftables.org/wiki-nftables/index.php/What_is_nftables%3F).",
          },
          {
            cells: ["Tra rule", "Duyệt tuần tự từng rule, O(n).", "Set và verdict map tra gần O(1)."],
            why: "kube-proxy chế độ iptables có thời gian xử lý gói đầu tiên của kết nối tăng theo số Service; nftables dùng một rule với verdict map nên gần như không đổi (https://kubernetes.io/blog/2025/02/28/nftables-kube-proxy/).",
          },
          {
            cells: ["Cập nhật", "Ghi lại cả khối rule.", "Thêm hoặc xoá một rule không đụng phần còn lại."],
            why: "Ruleset nftables lưu dạng danh sách liên kết, iptables là một khối nguyên (https://wiki.nftables.org/wiki-nftables/index.php/What_is_nftables%3F). Với kube-proxy, update của nftables chỉ tỉ lệ với số Service vừa đổi.",
          },
          {
            cells: ["IPv4 và IPv6", "Hai bộ rule riêng: `iptables` và `ip6tables`.", "Family `inet` thấy cả hai trong một chain."],
            why: "Family `inet` cho base chain nhận cả IPv4 lẫn IPv6, nên không phải nhân đôi ruleset (https://wiki.nftables.org/wiki-nftables/index.php/What_is_nftables%3F).",
          },
          {
            cells: ["Trạng thái", "Công cụ xtables đã thành legacy.", "Khuyên dùng cho code mới; có lớp `iptables-nft` tương thích."],
            why: "Netfilter Workshop 2018 quyết định coi công cụ dựa trên setsockopt là legacy; bản mới có hậu tố `-nft` chạy trên backend nf_tables (https://wiki.nftables.org/wiki-nftables/index.php/Legacy_xtables_tools).",
          },
        ],
      },
    },
    {
      title: "Conntrack: firewall stateful và NAT",
      table: {
        head: ["Trạng thái", "Nghĩa"],
        rows: [
          { cells: ["`new`", "Mới thấy gói một chiều, có gói mở kết nối hợp lệ như SYN."], why: "Một chiều nghĩa là chưa thấy gói trả lời; khi gói hợp lệ đi cả hai chiều, trạng thái thành `established` (https://wiki.nftables.org/wiki-nftables/index.php/Matching_connection_tracking_stateful_metainformation)." },
          { cells: ["`established`", "Đã thấy gói hợp lệ cả hai chiều; với TCP là xong handshake."], why: "Rule `ct state established,related accept` đặt đầu chain cho phép traffic trả lời mà không phải mở port vào." },
          ["`related`", "Kết nối phụ sinh ra từ kết nối chính, như kênh data của FTP."],
          ["`invalid`", "Gói không khớp hành vi mong đợi của kết nối; thường drop."],
          ["`untracked`", "Gói được loại khỏi conntrack bằng `notrack`."],
        ],
      },
      points: [
        {
          t: "**NAT chỉ tra rule cho gói đầu** của kết nối; các gói sau dùng lại kết quả trong conntrack.",
          why: "Chỉ gói đầu của kết nối mới đi qua bảng `nat`, kết quả áp cho mọi gói sau của cùng kết nối (https://www.netfilter.org/documentation/HOWTO/netfilter-hacking-HOWTO-3.html). NAT engine xây trên conntrack, nên tắt conntrack là mất NAT (https://wiki.nftables.org/wiki-nftables/index.php/Connection_Tracking_System).",
        },
        {
          t: "**Mỗi kết nối chiếm một entry**; bảng đầy thì kết nối mới bị drop.",
          why: "Entry TCP established giữ mặc định 5 ngày (432000 giây, `nf_conntrack_tcp_timeout_established`), entry time_wait 120 giây, nên kết nối bỏ dở không đóng chiếm bảng rất lâu (https://docs.kernel.org/networking/nf_conntrack-sysctl.html). Chẩn đoán bảng đầy: xem Packet Capture: tcpdump, mtr, conntrack.",
        },
        {
          t: "**Traffic không cần trạng thái** bỏ qua conntrack bằng `notrack` trong chain priority `raw`.",
          why: "Priority `raw` là -300, chạy trước conntrack -200, nên gói được đánh dấu untracked trước khi tạo entry (https://wiki.nftables.org/wiki-nftables/index.php/Netfilter_hooks). Wiki nftables lấy ví dụ bỏ conntrack cho port 80 và 443 (https://wiki.nftables.org/wiki-nftables/index.php/Setting_packet_connection_tracking_metainformation). Đổi lại, gói đó không dùng được NAT hay rule `ct state`.",
        },
      ],
    },
    {
      title: "XDP: lọc trước cả netfilter",
      points: [
        {
          t: "**Chương trình XDP trả một action**: `XDP_DROP`, `XDP_PASS`, `XDP_TX`, `XDP_REDIRECT` hoặc `XDP_ABORTED`.",
          why: "DROP bỏ gói ngay ở driver, PASS cấp skb và đưa lên stack như bình thường, TX gửi lại ra card vừa nhận, REDIRECT gửi sang card khác (https://docs.cilium.io/en/latest/reference-guides/bpf/progtypes/). REDIRECT còn đưa được gói sang CPU khác hoặc socket AF_XDP (https://docs.ebpf.io/linux/program-type/BPF_PROG_TYPE_XDP/). ABORTED giống DROP nhưng bắn tracepoint báo lỗi.",
        },
        {
          t: "**Dùng cho DDoS, LB L4** — nơi phần lớn gói bị drop hoặc chuyển tiếp.",
          why: "Drop trước khi cấp skb tránh phần tốn nhất của network stack, nên chi phí mỗi gói rất thấp (https://docs.cilium.io/en/latest/reference-guides/bpf/progtypes/). Rule phức tạp, cần conntrack hay NAT vẫn để nftables.",
        },
        {
          t: "**Gói bị `XDP_DROP` không hiện trong tcpdump**; phải tự đếm drop bằng map hay counter.",
          why: "Gói bị bỏ trước điểm tcpdump bắt (https://docs.ebpf.io/linux/program-type/BPF_PROG_TYPE_XDP/). Chế độ generic chạy được trên mọi driver nhưng gọi sau khi đã cấp skb, nên mất lợi thế tốc độ.",
        },
      ],
    },
    {
      title: "Ví dụ: firewall stateful cho web server (nft)",
      code: {
        lang: "text",
        lines: [
          ["table inet firewall {", "Family inet: một chain cho cả IPv4 và IPv6; rút từ https://wiki.nftables.org/wiki-nftables/index.php/Simple_ruleset_for_a_server"],
          "    chain inbound {",
          ["        type filter hook input priority 0; policy drop;", "Mặc định drop mọi gói vào"],
          ["        ct state vmap { established : accept, related : accept, invalid : drop }", "Verdict map theo trạng thái conntrack"],
          ["        iifname lo accept", "Cho loopback"],
          ["        icmpv6 type { nd-neighbor-solicit, nd-router-advert, nd-neighbor-advert } accept", "Thiếu dòng này thì IPv6 mất kết nối"],
          ["        tcp dport { 22, 80, 443 } accept", "Set port, tra một lần"],
          "    }",
          "}",
        ],
      },
    },
  ],
  tips: [
    {
      t: "Kể theo đường đi của gói: driver, prerouting, routing, input hoặc forward, postrouting; nêu DNAT ở đầu, SNAT ở cuối.",
      why: "kube-proxy mode `iptables` và `nftables` đều cài rule vào các hook này. Chọn mode: xem Networking trong cluster Kubernetes.",
    },
    "Cluster hay host có hàng nghìn rule thì đề xuất nftables với set và verdict map thay vì thêm rule iptables tuần tự.",
  ],
  cards: [
    ["Vì sao firewall stateful chỉ cần mở port vào mà response vẫn đi được?", "Conntrack đánh dấu gói trả lời là `established`; rule `ct state established,related accept` cho qua."],
    ["DNAT và SNAT nằm ở hook nào, vì sao?", "DNAT ở prerouting để routing thấy đích mới; SNAT ở postrouting sau khi đã chọn đường."],
    ["Vì sao XDP chặn DDoS rẻ hơn iptables?", "XDP chạy ở driver trước khi cấp `sk_buff`, nên gói bị drop không tốn chi phí network stack."],
  ],
});
