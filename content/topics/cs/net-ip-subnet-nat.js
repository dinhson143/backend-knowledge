BK.topic({
  id: "net-ip-subnet-nat",
  track: "cs",
  section: "cs-net",
  title: "IP, CIDR, Subnet & NAT",
  goal: "Đọc được sơ đồ VPC: tính kích thước CIDR, chia subnet và giải thích vai trò NAT",
  needs: ["networking"],
  tldr: {
    t: "**CIDR** `10.0.0.0/16` giữ 16 bit đầu làm phần mạng, nên có 2^16 địa chỉ. **Subnet** chia mạng thành khối nhỏ hơn. **NAT** cho nhiều máy dùng IP private chung một IP public để ra ngoài.",
    why: "Số sau dấu `/` là số bit significant; bit còn lại đánh số host (https://www.rfc-editor.org/rfc/rfc4632).",
  },
  story: {
    problem: "Đọc sơ đồ VPC có `10.0.0.0/16`, hai subnet public và hai subnet private mà không biết con số nào nghĩa gì.",
    idea: "Prefix cho biết bao nhiêu bit thuộc mạng; dải private không đi ra Internet nên cần NAT khi muốn gọi ra ngoài.",
    tradeoff: "Chọn prefix nhỏ quá thì hết địa chỉ, lớn quá thì khó ghép mạng khi hai mạng trùng dải.",
  },
  table: {
    head: ["CIDR", "Số địa chỉ", "Gợi nhớ"],
    rows: [
      { cells: ["/16", "65536", "2^(32-16)"], why: "RFC 4632 dùng /24 làm ví dụ: 24 bit đầu là mạng, 8 bit còn lại là host, tức 256 địa chỉ (https://www.rfc-editor.org/rfc/rfc4632)." },
      ["/24", "256", "2^8"],
      ["/28", "16", "2^4"],
    ],
  },
  points: [
    {
      t: "**Địa chỉ dùng được**: thư viện `ipaddress` của Python đếm `num_addresses` gồm cả địa chỉ mạng và broadcast; `hosts()` bỏ hai địa chỉ đó, trừ `/31` và `/32` (https://docs.python.org/3/library/ipaddress.html).",
      why: "Địa chỉ đầu định danh mạng, địa chỉ cuối là broadcast, nên /24 có 254 host. Nhà cung cấp cloud có thể giữ thêm địa chỉ, xem tài liệu của họ.",
    },
    "**Private range** theo RFC 1918: `10.0.0.0/8`, `172.16.0.0/12`, `192.168.0.0/16`. Máy dùng dải này không có kết nối IP tới bên ngoài doanh nghiệp, chỉ ra được qua gateway trung gian (https://www.rfc-editor.org/rfc/rfc1918).",
    {
      t: "**Subnet private cho database**: database chỉ cần được service gọi tới, nên đặt ở dải private để không có đường vào từ Internet.",
      why: "Địa chỉ private không có ý nghĩa toàn cục và không được định tuyến qua ranh giới enterprise (https://www.rfc-editor.org/rfc/rfc1918).",
    },
    {
      t: "**NAT** kiểu NAPT ánh xạ cặp (IP private, port) thành (IP public, port được cấp), nên nhiều máy dùng chung một IP public. Binding sinh ra từ gói outbound đầu tiên (https://www.rfc-editor.org/rfc/rfc3022).",
      why: "Gói trả về có đích là IP public và port đã cấp; NAT tra bảng binding để dịch ngược về máy private.",
    },
    "**Giới hạn của NAT**: phiên gần như chỉ do phía trong khởi tạo, nên truy cập từ ngoài vào cần ánh xạ tĩnh trước; mất addressing đầu-cuối; một số giao thức như FTP cần ALG (https://www.rfc-editor.org/rfc/rfc3022).",
    {
      t: "**Hai dải chồng nhau** làm đích nhập nhằng khi nối hai mạng. Chọn dải không chồng nhau ngay từ đầu; `overlaps()` kiểm được (https://docs.python.org/3/library/ipaddress.html).",
      why: "Internet chuyển tiếp theo longest match; hai dải giống nhau thì một địa chỉ khớp cả hai (https://www.rfc-editor.org/rfc/rfc4632).",
    },
  ],
  sections: [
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
    "Tính nhanh số địa chỉ bằng 2^(32 - prefix); /24 là 256, mỗi bit bớt đi thì gấp đôi.",
    "Vẽ sơ đồ: service ở subnet có đường ra Internet, database ở subnet private chỉ ra ngoài qua NAT khi cần.",
  ],
  cards: [
    ["/24 có bao nhiêu địa chỉ?", "256 (2^8), trong đó 254 địa chỉ host dùng được theo quy ước mạng và broadcast."],
    ["Vì sao DB đặt ở private subnet?", "Địa chỉ private không có đường định tuyến vào từ Internet; chỉ máy trong mạng gọi được tới."],
    ["NAT làm gì?", "Dịch (IP private, port) thành (IP public, port) cho gói đi ra và dịch ngược gói trả về, nên nhiều máy chung một IP public."],
  ],
});
