BK.topic({
  id: "net-dns-deep",
  track: "cs",
  section: "cs-net",
  title: "DNS",
  goal: "Giải thích resolve đệ quy, TTL, loại record và DNS load balancing",
  needs: ["networking"],
  tldr: {
    t: "**Recursive resolver** đi hỏi thay client: root, rồi TLD, rồi authoritative server. Mỗi câu trả lời được cache theo **TTL**, nên đổi IP không có hiệu lực ngay.",
    why: "TTL là thời hạn một record được nằm trong cache (https://www.rfc-editor.org/rfc/rfc1034). Cache còn hạn thì không ai hỏi lại authoritative server.",
  },
  story: {
    problem: "Đổi IP server xong, một phần user vẫn gọi IP cũ hàng giờ.",
    idea: "Hạ TTL trước khi đổi, đợi TTL cũ hết hạn, rồi mới đổi record.",
    tradeoff: "TTL ngắn làm resolver hỏi lại nhiều hơn và phụ thuộc authoritative server hơn.",
  },
  diagrams: [
    {
      src: "content/svg/net-dns-deep.svg",
      caption: "Resolver đi hỏi root, TLD rồi authoritative bằng các referral thay client, và cache từng câu trả lời theo TTL.",
      source: "https://www.rfc-editor.org/rfc/rfc1034",
    },
  ],
  table: {
    head: ["Record", "Chứa gì", "Dùng khi"],
    rows: [
      ["A / AAAA", "Một địa chỉ IPv4 / IPv6", "Trỏ tên vào server"],
      {
        cells: ["CNAME", "Tên chuẩn của một alias", "Trỏ tên vào tên khác"],
        why: "Node có CNAME thì không được có record khác (https://www.rfc-editor.org/rfc/rfc1034). Vì vậy apex domain, nơi đã có SOA và NS, không đặt CNAME được.",
      },
      ["NS", "Server authoritative cho zone", "Uỷ quyền subdomain"],
      ["MX", "Mail server kèm độ ưu tiên", "Nhận email; số nhỏ ưu tiên"],
      ["TXT", "Chuỗi văn bản tuỳ mục đích", "Xác minh domain, SPF"],
    ],
  },
  points: [
    {
      t: "**Recursive vs iterative**: resolver tự đi hỏi tới cùng (recursive) hoặc chỉ trả về referral, tức địa chỉ server nên hỏi tiếp (iterative).",
      why: "RFC 1034 bắt buộc kiểu iterative, recursive là tuỳ chọn (https://www.rfc-editor.org/rfc/rfc1034). Client thường gửi một câu recursive tới resolver của ISP hoặc cloud.",
    },
    "**TTL** là số giây 32 bit; TTL 0 nghĩa là không cache (https://www.rfc-editor.org/rfc/rfc1035).",
    {
      t: "**Negative caching**: NXDOMAIN cũng bị cache, thời hạn là min của SOA TTL và trường MINIMUM (https://www.rfc-editor.org/rfc/rfc2308).",
      why: "Hỏi một tên trước khi tạo record thì câu trả lời \"không tồn tại\" nằm trong cache, tạo xong vẫn chưa thấy.",
    },
    {
      t: "DNS chạy **port 53**, UDP trước. Bản gốc giới hạn UDP **512 byte**; dài hơn thì bật bit TC, client hỏi lại qua TCP.",
      why: "Giới hạn 512 byte và bit TC ở RFC 1035 (https://www.rfc-editor.org/rfc/rfc1035). EDNS(0) cho client báo nhận được gói UDP lớn hơn 512 byte, giảm số lần phải chuyển TCP (https://www.rfc-editor.org/rfc/rfc6891).",
    },
    {
      t: "**DNS load balancing**: chọn record theo trọng số, độ trễ, sức khoẻ. Route 53 multivalue trả tối đa **8 record khoẻ** ngẫu nhiên (https://docs.aws.amazon.com/Route53/latest/DeveloperGuide/routing-policy.html).",
      why: "DNS không biết tải thật của server và bị cache theo TTL. Nó chia tải thô giữa region; trong region vẫn cần load balancer.",
    },
    {
      t: "**Serve-stale**: resolver được trả record đã hết hạn khi không gọi được authoritative server, TTL khuyến nghị 30 giây (https://www.rfc-editor.org/rfc/rfc8767).",
      why: "Authoritative server sập thì user vẫn resolve được tên cũ thay vì lỗi ngay.",
    },
  ],
  sections: [
    {
      title: "Ví dụ: tra cứu bằng dig",
      code: {
        lang: "bash",
        lines: [
          ["dig example.com A", "Hỏi resolver mặc định; cột thứ hai của ANSWER là TTL còn lại."],
          ["dig +trace example.com", "Tự đi từ root xuống TLD rồi authoritative, thấy từng referral."],
          ["dig @1.1.1.1 example.com AAAA", "Hỏi một resolver cụ thể, record IPv6."],
        ],
      },
    },
  ],
  tips: [
    "Đổi IP an toàn: hạ TTL trước ít nhất một TTL cũ, đổi record, theo dõi, rồi nâng TTL lại.",
  ],
  cards: [
    ["Đổi IP mà client vẫn gọi IP cũ, vì sao?", "Resolver và client còn cache record theo TTL cũ. Chờ hết TTL, hoặc hạ TTL từ trước khi đổi."],
    ["A khác CNAME thế nào?", "A trỏ tên vào IP. CNAME trỏ tên vào tên khác và không được đứng chung với record nào khác."],
    ["Vì sao DNS load balancing không thay được load balancer?", "Bị cache theo TTL và không biết tải từng server, nên chỉ chia tải thô."],
  ],
});
