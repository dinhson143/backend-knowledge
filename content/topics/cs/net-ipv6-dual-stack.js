BK.topic({
  id: "net-ipv6-dual-stack",
  track: "cs",
  section: "cs-net",
  title: "IPv6, dual-stack & Happy Eyeballs",
  goal: "Chạy service trên mạng dual-stack và IPv6-only mà không gãy kết nối, log hay rate limit",
  needs: ["net-ip-subnet-nat", "net-dns-deep", "net-tcp-deep"],
  tldr: {
    t: "IPv6 dùng địa chỉ **128 bit**, mỗi subnet là một /64, không cần NAT. **Dual-stack** chạy cả hai họ địa chỉ; **Happy Eyeballs** thử IPv6 trước, tự lùi về IPv4 khi IPv6 hỏng.",
    why: "Địa chỉ IPv6 dài 128 bit, phần interface ID của unicast dài 64 bit (https://www.rfc-editor.org/rfc/rfc4291#section-2.5.1). Happy Eyeballs v2 khuyến nghị chờ 250 ms rồi thử địa chỉ kế tiếp (https://www.rfc-editor.org/rfc/rfc8305#section-5).",
  },
  story: {
    problem: "Server có record AAAA nhưng đường IPv6 hỏng, client chờ hết timeout kết nối của TCP rồi mới thử IPv4.",
    idea: "Thử IPv6 trước, nhưng sau vài trăm mili giây chưa xong thì mở song song kết nối IPv4 và giữ kết nối nào xong trước.",
    tradeoff: "Phải vận hành hai họ địa chỉ: rule firewall, allowlist, cách ghi log và rate limit đều phải có thêm phần cho IPv6.",
  },
  diagrams: [
    {
      src: "content/svg/net-ipv6-dual-stack.svg",
      caption: "Client hỏi AAAA rồi A, xen kẽ địa chỉ hai họ và thử IPv6 trước; đường IPv6 hỏng nên sau 250 ms client thử IPv4 song song và giữ kết nối xong trước.",
      source: "https://www.rfc-editor.org/rfc/rfc8305",
    },
  ],
  table: {
    head: ["Khía cạnh", "IPv4", "IPv6"],
    rows: [
      {
        cells: ["Độ dài địa chỉ", "32 bit, viết bốn số thập phân.", "128 bit, viết tám nhóm hex, `::` thay cho một dãy nhóm toàn 0."],
        why: "`::` chỉ được xuất hiện một lần trong địa chỉ (https://www.rfc-editor.org/rfc/rfc4291#section-2.2). Dạng chuẩn để so sánh và in log: chữ hex viết thường, bỏ số 0 đứng đầu, `::` thay chuỗi nhóm 0 dài nhất (https://www.rfc-editor.org/rfc/rfc5952#section-4).",
      },
      {
        cells: ["Cỡ subnet", "Tuỳ ý, ví dụ /24 hay /28.", "Gần như luôn là /64."],
        why: "Interface ID của địa chỉ unicast bắt buộc dài 64 bit, nên phần prefix của subnet còn đúng 64 bit (https://www.rfc-editor.org/rfc/rfc4291#section-2.5.1). AWS cấp cho VPC một /56 và subnet lấy một /64 trong đó (https://docs.aws.amazon.com/vpc/latest/userguide/vpc-cidr-blocks.html).",
      },
      {
        cells: ["Địa chỉ public", "Không đủ, nên mạng nội bộ dùng địa chỉ private sau NAT.", "Dư thừa; mỗi địa chỉ là duy nhất toàn cầu nên mặc định là public."],
        why: "AWS nói thẳng: địa chỉ IPv6 duy nhất toàn cầu nên public theo mặc định; muốn chặn chiều vào thì dùng egress-only internet gateway chứ không dùng NAT (https://docs.aws.amazon.com/vpc/latest/userguide/egress-only-internet-gateway.html). NAT của IPv4 nằm ở bài \"IP, CIDR, Subnet & NAT\".",
      },
      {
        cells: ["Broadcast", "Có, ví dụ ARP gửi broadcast tìm MAC.", "Không có; multicast đảm nhận vai trò đó."],
        why: "RFC 4291 ghi rõ IPv6 không có địa chỉ broadcast (https://www.rfc-editor.org/rfc/rfc4291#section-2).",
      },
      {
        cells: ["Một host có mấy địa chỉ", "Thường một địa chỉ mỗi interface.", "Nhiều: link-local `fe80::/10`, địa chỉ ổn định và địa chỉ tạm."],
        why: "Link-local `fe80::/10` chỉ dùng trong một link (https://www.rfc-editor.org/rfc/rfc4291#section-2.5.6). Địa chỉ tạm (temporary address) là địa chỉ có interface ID ngẫu nhiên, host tự sinh trong prefix đang dùng để giấu danh tính (https://www.rfc-editor.org/rfc/rfc8981#section-3.4). Mặc định một địa chỉ tạm được ưu tiên khoảng một ngày và sống tối đa hai ngày (https://www.rfc-editor.org/rfc/rfc8981#section-3.8).",
      },
      {
        cells: ["Địa chỉ kèm port trong URL", "`192.0.2.10:443`", "Bọc trong ngoặc vuông: `[2001:db8::10]:443`."],
        why: "Không có ngoặc thì `2001:db8::1:80` không phân biệt được đâu là port, vì `::` có thể nuốt bất kỳ số nhóm nào (https://www.rfc-editor.org/rfc/rfc5952#section-6).",
      },
    ],
  },
  sections: [
    {
      title: "Happy Eyeballs v2: chọn IPv6 hay IPv4",
      intro: "Happy Eyeballs (RFC 8305) là thuật toán client dùng khi tên miền có cả A và AAAA. Sáu bước dưới đây khớp với số trên sơ đồ.",
      flow: true,
      points: [
        {
          t: "**Hỏi AAAA rồi A** — client gửi query AAAA trước, query A ngay sau, không chờ nhau.",
          why: "Gửi gần như cùng lúc để kết quả họ nào về trước cũng dùng được ngay (https://www.rfc-editor.org/rfc/rfc8305#section-3). Record A và AAAA được giải thích ở bài \"DNS\".",
        },
        {
          t: "**Chờ AAAA tối đa 50 ms** — A về trước thì client chờ AAAA thêm một khoảng ngắn gọi là Resolution Delay.",
          why: "AAAA về trước thì client thử IPv6 ngay. A về trước mà hết 50 ms chưa có AAAA thì client bắt đầu bằng IPv4; AAAA về muộn vẫn được thêm vào danh sách thử (https://www.rfc-editor.org/rfc/rfc8305#section-3).",
        },
        {
          t: "**Sắp xếp và xen kẽ** — client sắp thứ tự địa chỉ rồi xen kẽ hai họ: một IPv6, một IPv4, rồi tiếp.",
          why: "Thứ tự ban đầu theo quy tắc chọn địa chỉ mặc định của RFC 6724. Xen kẽ giúp một họ địa chỉ hỏng toàn bộ không chặn hết các lần thử đầu. First Address Family Count khuyến nghị là 1, tức chỉ một địa chỉ của họ ưu tiên đứng trước địa chỉ đầu tiên của họ kia (https://www.rfc-editor.org/rfc/rfc8305#section-8).",
        },
        {
          t: "**Thử địa chỉ đầu tiên** — client gửi SYN tới địa chỉ IPv6 đứng đầu danh sách.",
          why: "Khi đường IPv6 hỏng ở giữa mạng, SYN rớt im lặng và không có SYN-ACK nào về. Nếu chỉ thử tuần tự, client phải chờ hết timeout kết nối của TCP rồi mới sang IPv4.",
        },
        {
          t: "**Sau 250 ms thử tiếp** — chưa xong thì client mở thêm kết nối tới địa chỉ IPv4, lần thử cũ vẫn giữ.",
          why: "Khoảng chờ này là Connection Attempt Delay: mặc định khuyến nghị 250 ms; nếu tự chỉnh thì nên giữ trong khoảng 100 ms đến 2 giây, và tuyệt đối không dưới 10 ms (https://www.rfc-editor.org/rfc/rfc8305#section-5). Client có số đo RTT cũ thì có thể chỉnh khoảng này theo RTT.",
        },
        {
          t: "**Giữ kết nối thắng** — kết nối nào xong handshake trước thì được dùng, các lần thử còn lại bị huỷ.",
          why: "Sau khi có kết nối, resolver nên tiếp tục nhận câu trả lời DNS thêm một lúc (khuyến nghị 1 giây) để làm đầy cache cho lần sau (https://www.rfc-editor.org/rfc/rfc8305#section-5).",
        },
      ],
    },
    {
      title: "Mạng chỉ IPv6 gọi dịch vụ chỉ IPv4: DNS64 và NAT64",
      intro: "Pod hay instance chỉ có IPv6 vẫn phải gọi API bên ngoài chỉ có IPv4. DNS64 tổng hợp địa chỉ IPv6, NAT64 dịch gói theo địa chỉ đó.",
      flow: true,
      points: [
        {
          t: "**DNS64 tổng hợp AAAA** — tên chỉ có record A thì DNS64 ghép địa chỉ IPv4 sau prefix `64:ff9b::/96` thành một AAAA tổng hợp.",
          why: "`64:ff9b::/96` là Well-Known Prefix của RFC 6052, dùng khi không cấu hình prefix riêng (https://www.rfc-editor.org/rfc/rfc6147#section-2). Tên đã có AAAA thật thì DNS64 mặc định không tổng hợp (https://www.rfc-editor.org/rfc/rfc6147#section-5.1.1).",
        },
        {
          t: "**Gửi tới địa chỉ tổng hợp** — host gửi gói IPv6, route table đưa prefix `64:ff9b::/96` tới NAT64.",
          why: "Trên AWS, NAT gateway luôn có sẵn NAT64; route `64:ff9b::/96` trỏ tới NAT gateway, còn DNS64 bật theo subnet trên Route 53 Resolver (https://docs.aws.amazon.com/vpc/latest/userguide/nat-gateway-nat64-dns64.html).",
        },
        {
          t: "**NAT64 dịch sang IPv4** — bỏ prefix để lấy địa chỉ đích IPv4, thay nguồn bằng địa chỉ IPv4 của chính nó và ghi binding.",
          why: "NAT64 là stateful: binding giữa địa chỉ và port IPv6 với địa chỉ và port IPv4 được tạo khi gói đầu tiên của flow đi qua (https://www.rfc-editor.org/rfc/rfc6146#section-1.2). Nhiều client dùng chung một địa chỉ IPv4 theo kiểu NAPT, tức dịch cả địa chỉ lẫn port.",
        },
        {
          t: "**Response đi ngược binding** — server IPv4 trả lời NAT64, NAT64 dịch về IPv6 và gắn lại prefix vào địa chỉ nguồn.",
          why: "Vì cần binding có sẵn, phía IPv4 thường không tự mở kết nối vào host IPv6 được; muốn vậy phải tạo binding tĩnh (https://www.rfc-editor.org/rfc/rfc6146#section-1.2). DNSSEC có thể xung đột với AAAA tổng hợp, RFC 6147 mục 5.5 mô tả cách xử lý.",
        },
      ],
    },
    {
      title: "Dual-stack trên cloud và Kubernetes",
      table: {
        head: ["Thành phần", "Làm gì", "Cần nhớ"],
        rows: [
          {
            cells: ["Egress-only internet gateway (AWS)", "Cho instance IPv6 gọi ra internet, chặn internet mở kết nối vào.", "Chỉ cho IPv6; IPv4 vẫn dùng NAT gateway."],
            why: "Gateway này stateful: chuyển gói đi rồi cho response về. Không gắn được security group vào chính gateway; lọc traffic của subnet bằng network ACL. Route `::/0` trỏ tới nó (https://docs.aws.amazon.com/vpc/latest/userguide/egress-only-internet-gateway.html).",
          },
          {
            cells: ["NAT gateway với NAT64 (AWS)", "Cho workload IPv6-only gọi dịch vụ chỉ có IPv4.", "Cần bật DNS64 trên subnet và thêm route `64:ff9b::/96`."],
            why: "NAT64 có sẵn trên mọi NAT gateway, không cần bật. Route `::/0` của subnet IPv6-only nên trỏ tới egress-only internet gateway; nếu trỏ tới internet gateway thì host ngoài VPC mở được kết nối IPv6 vào (https://docs.aws.amazon.com/vpc/latest/userguide/nat-gateway-nat64-dns64.html).",
          },
          {
            cells: ["Service Kubernetes, `ipFamilyPolicy`", "Chọn `SingleStack`, `PreferDualStack` hoặc `RequireDualStack` cho cluster IP.", "Không khai báo thì Service là `SingleStack`."],
            why: "Dual-stack ổn định từ Kubernetes v1.23. `PreferDualStack` lùi về một họ khi cluster không hỗ trợ dual-stack, còn `RequireDualStack` thì tạo Service thất bại (https://kubernetes.io/docs/concepts/services-networking/dual-stack/).",
          },
          {
            cells: ["Service Kubernetes, `ipFamilies`", "Liệt kê họ địa chỉ và thứ tự, ví dụ `[\"IPv6\",\"IPv4\"]`.", "Không đổi được họ đầu tiên của Service đang chạy."],
            why: "Họ đầu tiên quyết định `.spec.clusterIP`; chỉ thêm hoặc bớt được họ thứ hai (https://kubernetes.io/docs/concepts/services-networking/dual-stack/). Phần mạng chung của cluster nằm ở bài \"Networking trong cluster Kubernetes\".",
          },
        ],
      },
    },
    {
      title: "Bẫy trong code backend",
      points: [
        {
          t: "**Rate limit IPv6 theo /64** — đếm theo từng địa chỉ (/128) vô dụng, vì một client giữ cả một /64 và đổi địa chỉ tuỳ ý.",
          why: "Suy ra từ cơ chế: host tự sinh địa chỉ tạm ngẫu nhiên trong prefix và thay khoảng mỗi ngày (https://www.rfc-editor.org/rfc/rfc8981#section-3.4), còn một /64 chứa 2^64 địa chỉ. RFC 6177 khuyến nghị cấp cho mỗi site nhiều /64, ví dụ một /56 (https://www.rfc-editor.org/rfc/rfc6177#section-2), nên tầng chặn thô có thể gom tiếp tới /56. Thuật toán đếm nằm ở bài \"Rate Limiting\".",
        },
        {
          t: "**Allowlist cần rule IPv6** — rule chỉ có CIDR IPv4 không khớp với client kết nối bằng IPv6.",
          why: "Khi bật AAAA cho domain, client hỗ trợ IPv6 sẽ ưu tiên IPv6 theo Happy Eyeballs, nên đối tác bị chặn hoặc được cho qua sai nếu rule chỉ viết cho IPv4. Rà cả security group lẫn network ACL: mỗi chỗ cần rule riêng cho dải IPv6.",
        },
        {
          t: "**Socket dual-stack trả IPv4 dạng `::ffff:a.b.c.d`** — code so khớp IP phải chuẩn hoá trước khi so.",
          why: "Socket IPv6 trên Linux nhận cả kết nối IPv4 và trả địa chỉ nguồn dạng IPv4-mapped (https://man7.org/linux/man-pages/man7/ipv6.7.html). Giá trị mặc định của option `IPV6_V6ONLY` lấy từ `/proc/sys/net/ipv6/bindv6only`; giá trị gốc là 0 nên socket IPv6 nhận cả IPv4 ngay từ đầu (https://man7.org/linux/man-pages/man2/IPV6_V6ONLY.2const.html).",
        },
        {
          t: "**Lưu IP ở dạng chuẩn** — log và lưu theo RFC 5952, vì so chuỗi giữa hai cách viết khác nhau của cùng địa chỉ sẽ trượt.",
          why: "`2001:0DB8::0001` và `2001:db8::1` là một địa chỉ; dạng chuẩn viết thường, bỏ số 0 đầu và rút gọn `::` tối đa (https://www.rfc-editor.org/rfc/rfc5952#section-4). Cột `VARCHAR(15)` viết cho IPv4 sẽ cắt mất địa chỉ IPv6. Tốt nhất lưu bằng kiểu địa chỉ riêng của database (ví dụ `inet` của PostgreSQL) thay vì chuỗi.",
        },
        {
          t: "**Parse ngoặc vuông trong URL** — với header `Host` và URL, tách port bằng `split(\":\")` sẽ vỡ với IPv6.",
          why: "Theo RFC 3986, địa chỉ IPv6 trong URL được bọc ngoặc vuông, ví dụ `[2001:db8::10]:443` (https://www.rfc-editor.org/rfc/rfc5952#section-6). Phải tách phần trong ngoặc trước; không có port thì dấu hai chấm cuối cùng cũng thuộc về địa chỉ.",
        },
      ],
    },
  ],
  tips: [
    "Bị hỏi \"bật IPv6 có làm chậm client không\": nhắc tới Happy Eyeballs: khi đường IPv6 hỏng, client chỉ mất thêm khoảng 250 ms.",
    "Thiết kế rate limiter hay chống abuse theo IP: nói rõ IPv6 đếm theo /64, IPv4 đếm theo từng địa chỉ.",
  ],
  cards: [
    ["Vì sao rate limit IPv6 theo /128 là vô dụng?", "Một client sở hữu cả /64 và tự sinh địa chỉ mới, nên mỗi request có thể mang một địa chỉ khác nhau."],
    ["Happy Eyeballs v2 chờ bao lâu trước khi thử địa chỉ kế tiếp?", "Connection Attempt Delay khuyến nghị 250 ms; chờ AAAA sau khi A về trước tối đa 50 ms."],
    ["Pod chỉ có IPv6 gọi API chỉ có IPv4 thế nào?", "DNS64 tổng hợp AAAA có prefix `64:ff9b::/96`, NAT64 dịch gói IPv6 đó sang IPv4 và giữ binding cho response."],
  ],
});
