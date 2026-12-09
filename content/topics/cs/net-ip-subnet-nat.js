BK.topic({
  id: "net-ip-subnet-nat",
  track: "cs",
  section: "cs-net",
  title: "IP, CIDR, Subnet & NAT",
  goal: "Đọc được sơ đồ VPC: tính kích thước CIDR, chia subnet và giải thích vai trò NAT",
  needs: ["networking"],
  tldr: {
    t: "**CIDR** `10.0.0.0/16` giữ 16 bit đầu làm phần mạng: 2^16 địa chỉ. **Subnet** chia mạng thành khối nhỏ. NAT cho nhiều máy private dùng chung một IP public.",
    why: "Số sau dấu `/` là số bit significant; bit còn lại đánh số host (https://www.rfc-editor.org/rfc/rfc4632).",
  },
  story: {
    problem: "Đọc sơ đồ VPC có `10.0.0.0/16`, hai subnet public và hai subnet private mà không biết con số nào nghĩa gì.",
    idea: "Prefix cho biết bao nhiêu bit thuộc mạng; dải private không đi ra Internet nên cần NAT khi muốn gọi ra ngoài.",
    tradeoff: "Khối quá nhỏ (prefix dài như /28) thì hết địa chỉ; khối quá lớn dễ chồng dải khi nối hai mạng.",
  },
  diagrams: [
    {
      src: "content/svg/net-ip-subnet-nat-napt.svg",
      caption: "App ở subnet private gọi ra ngoài qua NAT, NAT ghi binding để dịch gói trả về, còn gói lạ từ ngoài không có binding nên không vào được.",
      source: "https://www.rfc-editor.org/rfc/rfc3022",
    },
  ],
  table: {
    head: ["CIDR", "Số địa chỉ", "Gợi nhớ"],
    rows: [
      ["/16", "65536", "2^(32-16)"],
      { cells: ["/24", "256", "2^8"], why: "24 bit đầu là mạng, 8 bit còn lại đánh số host, tức 256 địa chỉ (https://www.rfc-editor.org/rfc/rfc4632)." },
      ["/28", "16", "2^4"],
    ],
  },
  points: [
    {
      t: "**Địa chỉ host dùng được** ít hơn tổng: bỏ địa chỉ mạng và broadcast, trừ `/31` và `/32`.",
      why: "Địa chỉ đầu định danh mạng, địa chỉ cuối là broadcast, nên /24 có 254 host. Trong Python, `num_addresses` đếm cả hai, `hosts()` bỏ chúng (https://docs.python.org/3/library/ipaddress.html). Nhà cung cấp cloud có thể giữ thêm địa chỉ.",
    },
    {
      t: "**Private range** (RFC 1918): `10.0.0.0/8`, `172.16.0.0/12`, `192.168.0.0/16`; database đặt ở đây để không có đường vào từ Internet.",
      why: "Địa chỉ private không có ý nghĩa toàn cục và không được định tuyến qua ranh giới enterprise, nên ra ngoài phải qua gateway trung gian như NAT (https://www.rfc-editor.org/rfc/rfc1918).",
    },
    {
      t: "**NAT** kiểu NAPT ánh xạ (IP private, port) thành (IP public, port được cấp), nên nhiều máy dùng chung một IP public (https://www.rfc-editor.org/rfc/rfc3022).",
      why: "Binding sinh ra từ gói outbound đầu tiên. Gói trả về có đích là IP public và port đã cấp; NAT tra bảng binding để dịch ngược.",
    },
    {
      t: "**Giới hạn của NAT**: phiên gần như chỉ do phía trong khởi tạo; truy cập từ ngoài cần ánh xạ tĩnh trước.",
      why: "NAT làm mất addressing đầu-cuối, nên giao thức nhúng địa chỉ IP trong payload như FTP cần ALG (https://www.rfc-editor.org/rfc/rfc3022).",
    },
    {
      t: "**NAT hết port** khi nhiều máy cùng gọi một đích: mỗi IP public chỉ có hữu hạn port cho mỗi (IP, port) đích.",
      why: "Ví dụ NAT gateway của AWS cho mỗi IPv4 tối đa 55.000 kết nối đồng thời tới mỗi đích; thêm IP cho NAT để nâng (https://docs.aws.amazon.com/vpc/latest/userguide/nat-gateway-basics.html). Connection pool phía app giảm nhu cầu này.",
    },
    {
      t: "**Hai dải chồng nhau** làm đích nhập nhằng khi nối hai mạng, nên chọn dải không chồng ngay từ đầu.",
      why: "Định tuyến theo longest match; hai dải giống nhau thì một địa chỉ khớp cả hai (https://www.rfc-editor.org/rfc/rfc4632). Python kiểm bằng `overlaps()` (https://docs.python.org/3/library/ipaddress.html).",
    },
  ],
  sections: [
    {
      title: "Một gói đi qua NAPT",
      flow: true,
      points: [
        {
          t: "**App ở subnet private gửi gói** ra một API ngoài.",
          why: "Dải `10.0.0.0/8` là private, không được định tuyến qua Internet, nên phải qua gateway trung gian như NAT (https://www.rfc-editor.org/rfc/rfc1918).",
        },
        {
          t: "**NAT tạo binding** từ gói outbound đầu tiên và đổi source thành IP public cùng port được cấp.",
          why: "NAPT ánh xạ cặp (IP private, port) thành cặp (IP public, port), nên nhiều máy dùng chung một IP public (https://www.rfc-editor.org/rfc/rfc3022).",
        },
        {
          t: "**Gói trả về** tới IP public và port đã cấp; NAT tra binding rồi đổi đích về máy private.",
          why: "Port là thứ phân biệt máy nào trong mạng; mỗi IP public chỉ có hữu hạn port cho mỗi đích, nên NAT hết port khi nhiều máy cùng gọi một đích.",
        },
        {
          t: "**Gói từ ngoài không khớp binding** thì không vào được.",
          why: "Phiên gần như chỉ do phía trong khởi tạo; muốn nhận kết nối từ ngoài phải có ánh xạ tĩnh trước. Vì vậy DB ở subnet private không bị gọi vào từ Internet.",
        },
      ],
    },
    {
      title: "Ví dụ: chia VPC /16 thành subnet /24 (Python 3.14)",
      code: {
        lang: "python",
        lines: [
            "import ipaddress",
            "",
            "vpc = ipaddress.ip_network(\"10.0.0.0/16\")",
            ["print(vpc.num_addresses)", "65536 = 2^(32 - 16)"],
            "assert vpc.num_addresses == 2 ** (32 - 16)",
            "",
            "subnets = list(vpc.subnets(new_prefix=24))",
            "assert len(subnets) == 256 and subnets[0] == ipaddress.ip_network(\"10.0.0.0/24\")",
            ["public, private = subnets[0], subnets[1]", "Chia /16 thành các /24; tầng web và tầng DB mỗi tầng một /24."],
            "assert public.num_addresses == 256",
            ["assert len(list(public.hosts())) == 254", "Trừ địa chỉ mạng và broadcast (quy ước trong ipaddress)."],
            "",
            "assert not public.overlaps(private)",
            "assert public.overlaps(ipaddress.ip_network(\"10.0.0.128/25\"))",
            "",
            "assert ipaddress.ip_address(\"10.0.1.5\") in private",
            ["assert ipaddress.ip_address(\"10.0.1.5\").is_private", "Dải 10/8 là private (RFC 1918): không định tuyến ra Internet."],
            "assert ipaddress.ip_address(\"8.8.8.8\").is_global",
            "",
            "try:",
            "    ipaddress.ip_network(\"10.0.1.5/24\")",
            "except ValueError as e:",
            ["    print(e)", "10.0.1.5/24 has host bits set"],
            "assert ipaddress.ip_network(\"10.0.1.5/24\", strict=False) == private",
        ],
      },
    },
  ],
  tips: [
    "Hỏi vì sao subnet private gọi ra được mà không bị gọi vào: NAT chỉ có binding cho phiên do phía trong mở.",
  ],
  cards: [
    ["/24 có bao nhiêu địa chỉ?", "256 (2^8), trong đó 254 địa chỉ host dùng được theo quy ước mạng và broadcast."],
    ["Vì sao DB đặt ở private subnet?", "Địa chỉ private không có đường định tuyến vào từ Internet; chỉ máy trong mạng gọi được tới."],
    ["Nhiều pod gọi cùng một API ngoài qua một NAT thì hỏng gì trước?", "NAT hết port cho đích đó, kết nối mới lỗi. Thêm IP public cho NAT hoặc tái dùng kết nối."],
  ],
});
