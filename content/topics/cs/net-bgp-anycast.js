BK.topic({
  id: "net-bgp-anycast",
  track: "cs",
  section: "cs-net",
  title: "BGP, Routing & Anycast",
  goal: "Giải thích vì sao DNS và CDN dùng anycast, và route leak, BGP hijack làm traffic đi lạc",
  needs: ["net-ip-subnet-nat", "net-dns-deep"],
  tldr: {
    t: "Internet là nhiều **AS** nối nhau bằng **BGP**; mỗi AS quảng bá các prefix mình tới được. **Anycast** quảng bá một prefix từ nhiều nơi; route leak và hijack là quảng bá sai.",
    why: "AS là tập router do một bên quản trị; BGP là giao thức route giữa các AS, chạy trên TCP port 179 (https://www.rfc-editor.org/rfc/rfc4271). Router chuyển gói theo route khớp dài nhất, nên ai quảng bá prefix nào sẽ hút traffic của prefix đó (https://www.rfc-editor.org/rfc/rfc4632#section-5.1).",
  },
  story: {
    problem: "Một mạng ở xa quảng bá nhầm prefix của bạn, và user ở vài quốc gia không gọi được API.",
    idea: "Hiểu BGP chọn route thế nào để dùng anycast có chủ đích và để người khác lọc được quảng bá sai.",
    tradeoff: "BGP dựa vào lòng tin giữa các AS: bạn chỉ quản được quảng bá của mình, không quản được mạng khác.",
  },
  diagrams: [
    {
      src: "content/svg/net-bgp-anycast-route-selection.svg",
      caption: "AS 64500 chọn route có `LOCAL_PREF` cao hơn dù AS_PATH dài hơn, rồi chèn số AS của mình khi quảng bá tiếp.",
      source: "https://www.rfc-editor.org/rfc/rfc4271#section-9.1",
    },
  ],
  table: {
    head: ["Khái niệm", "Là gì"],
    rows: [
      {
        cells: ["AS (Autonomous System)", "Tập router do một bên quản trị, định danh bằng số ASN."],
        why: "Định nghĩa ở RFC 4271 mục 1.1 (https://www.rfc-editor.org/rfc/rfc4271). ISP, cloud và công ty lớn tự chạy AS; app của bạn thường nằm trong AS của cloud.",
      },
      ["Prefix", "Khối địa chỉ CIDR mà một AS quảng bá, ví dụ `203.0.113.0/24`."],
      {
        cells: ["BGP session", "Hai router láng giềng trao đổi route qua TCP port 179."],
        why: "Message UPDATE vừa quảng bá route mới vừa rút route cũ qua trường WITHDRAWN ROUTES. KEEPALIVE gửi khoảng mỗi một phần ba Hold Time để giữ phiên (https://www.rfc-editor.org/rfc/rfc4271).",
      },
      ["AS_PATH", "Danh sách AS mà một quảng bá đã đi qua, AS gốc đứng cuối."],
      {
        cells: ["Longest match", "Router gửi gói theo route có prefix dài nhất khớp với IP đích."],
        why: "Có cả `10.0.0.0/16` và `10.0.1.0/24` thì gói tới `10.0.1.5` đi theo /24 (https://www.rfc-editor.org/rfc/rfc4632#section-5.1). Đây vừa là cách chuyển nhà cung cấp, vừa là đường để hijack.",
      },
    ],
  },
  sections: [
    {
      title: "BGP chọn route thế nào",
      intro: "Mỗi khi nhận UPDATE, router BGP đi qua bốn bước; ba bước sau là ba pha của RFC 4271 mục 9.1. Policy đứng trước độ dài đường.",
      flow: true,
      points: [
        {
          t: "**Nhận UPDATE** — láng giềng quảng bá prefix kèm AS_PATH, hoặc rút route cũ.",
          why: "Route nhận vào đi qua filter của AS nhận trước khi được xét. RFC 7454 khuyên giới hạn số route nhận từ mỗi peer để một sự cố bên kia không tràn bảng route (https://www.rfc-editor.org/rfc/rfc7454#section-8).",
        },
        {
          t: "**Tính độ ưu tiên** — AS gán mức ưu tiên cho mỗi route theo policy của mình, ví dụ `LOCAL_PREF`.",
          why: "Route từ AS khác được chấm theo policy cấu hình sẵn; route trong AS mang sẵn mức đó qua `LOCAL_PREF` (https://www.rfc-editor.org/rfc/rfc4271#section-9.1.1). Vì policy xét trước, route có AS_PATH ngắn chưa chắc thắng.",
        },
        {
          t: "**Chọn route tốt nhất** — ưu tiên cao nhất thắng; hoà thì AS_PATH ngắn hơn thắng, rồi tới các tiêu chí phụ.",
          why: "Thứ tự hoà: AS_PATH ngắn nhất, ORIGIN, MULTI_EXIT_DISC, route eBGP trước iBGP, chi phí nội bộ tới NEXT_HOP, rồi BGP Identifier (https://www.rfc-editor.org/rfc/rfc4271#section-9.1.2.2).",
        },
        {
          t: "**Quảng bá tiếp** — route được chọn đi tiếp tới láng giềng mà policy cho phép, kèm AS của mình trên AS_PATH.",
          why: "Pha 3 của mục 9.1 quyết định route đi ra ngoài (https://www.rfc-editor.org/rfc/rfc4271#section-9.1.3). Gửi sang AS khác thì router chèn số AS của mình vào đầu AS_PATH (https://www.rfc-editor.org/rfc/rfc4271#section-5.1.2). Quảng bá vượt phạm vi dự định ở bước này chính là route leak.",
        },
      ],
    },
    {
      title: "Anycast hay DNS để đưa user tới gần",
      table: {
        head: ["Tiêu chí", "Anycast", "DNS theo latency"],
        rows: [
          {
            cells: ["Cách chọn nơi phục vụ", "Nhiều site quảng bá cùng prefix; BGP đưa gói tới site gần nhất.", "DNS trả IP của POP gần user nhất."],
            why: "\"Gần nhất\" là theo metric của routing, không theo địa lý (https://www.rfc-editor.org/rfc/rfc7094). CloudFront dùng DNS để chọn POP có latency thấp nhất (https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/HowCloudFrontWorks.html).",
          },
          {
            cells: ["Ví dụ", "Root DNS server, Cloudflare, AWS Global Accelerator.", "CloudFront, Route 53 latency routing."],
            why: "Cuối 2007 đã có ít nhất 10 trên 13 root server dùng anycast (https://www.rfc-editor.org/rfc/rfc7094). Cloudflare quảng bá cùng IP từ các data center khắp thế giới (https://developers.cloudflare.com/learning-paths/get-started/concepts/cloudflare-ips/); IP tĩnh của Global Accelerator cũng là anycast (https://docs.aws.amazon.com/global-accelerator/latest/dg/introduction-how-it-works.html). Route 53 có latency routing policy (https://docs.aws.amazon.com/Route53/latest/DeveloperGuide/routing-policy.html).",
          },
          ["IP client nhìn thấy", "Một IP cố định cho mọi nơi.", "IP khác nhau theo vị trí user."],
          {
            cells: ["Khi một site hỏng", "Phải rút quảng bá route của site đó.", "Đổi record, client đổi theo khi TTL hết."],
            why: "Không rút route thì traffic vẫn chảy về site hỏng (https://www.rfc-editor.org/rfc/rfc7094#section-2.3). Bên DNS phụ thuộc cache theo TTL. Xem DNS.",
          },
        ],
      },
    },
    {
      title: "Anycast: điều cần nhớ",
      points: [
        {
          t: "**Hợp nhất với request một gói qua UDP**, như phần lớn truy vấn DNS.",
          why: "RFC 7094 coi anycast là an toàn khi request nằm gọn trong một gói, transport không trạng thái và câu trả lời gửi về IP unicast (https://www.rfc-editor.org/rfc/rfc7094#section-3.2).",
        },
        {
          t: "**TCP sống lâu có thể đứt** khi route đổi giữa chừng và gói sau tới site khác.",
          why: "Site mới không có trạng thái kết nối nên thường trả reset, và kết nối chắc chắn bị gián đoạn (https://www.rfc-editor.org/rfc/rfc7094#section-4.2). Suy ra: client WebSocket hay gRPC stream qua anycast nên có sẵn logic reconnect.",
        },
        {
          t: "**Anycast chia nhỏ DDoS**: mỗi site chỉ nhận phần tấn công từ vùng của nó.",
          why: "Đừng rút route của site đang bị tấn công kéo dài: tấn công chỉ dời sang site kế bên và có thể làm sập dây chuyền (https://www.rfc-editor.org/rfc/rfc7094#section-4.4).",
        },
        {
          t: "**Đừng rút rồi quảng bá lại liên tục** khi health check chập chờn.",
          why: "Route bật tắt liên tục có thể bị route flap damping ở mạng khác chặn, kể cả đường còn tốt (https://www.rfc-editor.org/rfc/rfc7094#section-4.5).",
        },
      ],
    },
    {
      title: "Route leak và BGP hijack",
      table: {
        head: ["Sự cố", "Chuyện gì xảy ra", "Chặn bằng"],
        rows: [
          {
            cells: ["Route leak", "Một AS quảng bá route vượt phạm vi dự định.", "Filter theo quan hệ peer, giới hạn số prefix nhận."],
            why: "Ví dụ: AS có hai nhà cung cấp đẩy route học từ bên này sang bên kia, biến mình thành đường trung chuyển. Định nghĩa ở RFC 7908 mục 2; mục 3 chia sáu loại, gồm cả AS bóc AS_PATH rồi quảng bá như prefix của mình (https://www.rfc-editor.org/rfc/rfc7908). Giới hạn max-prefix ở RFC 7454 mục 8.",
          },
          {
            cells: ["Hijack cùng prefix", "AS khác quảng bá prefix của bạn với chính nó là AS gốc.", "RPKI ROV: ROA ghi AS nào được làm gốc."],
            why: "ROV xếp route thành Valid, Invalid hoặc NotFound so với ROA đã ký (https://www.rfc-editor.org/rfc/rfc6811#section-2). RFC 7454 khuyên bỏ route Invalid (https://www.rfc-editor.org/rfc/rfc7454#section-6.1.2.2.2).",
          },
          {
            cells: ["Hijack prefix dài hơn", "Quảng bá `/24` nằm trong `/20` của bạn; longest match kéo traffic về họ.", "Tự quảng bá `/24`; ROA không cho prefix dài hơn."],
            why: "Ví dụ này ở RFC 4632 mục 12 (https://www.rfc-editor.org/rfc/rfc4632#section-12). Prefix IPv4 dài hơn /24 và IPv6 dài hơn /48 thường bị lọc, nên `/24` của chính bạn khó bị đè (https://www.rfc-editor.org/rfc/rfc7454#section-6.1.3). Câu cuối là suy ra từ hai RFC.",
          },
          {
            cells: ["Giả AS_PATH", "Kẻ tấn công đặt AS hợp lệ ở cuối một AS_PATH giả.", "ROV không chặn được; cần xác thực cả đường đi."],
            why: "ROV chỉ kiểm AS gốc, không kiểm đường đi, và tự nhận là chống cấu hình nhầm hơn là chống tấn công (https://www.rfc-editor.org/rfc/rfc6811#section-6).",
          },
        ],
      },
    },
    {
      title: "Kỹ sư backend làm gì",
      points: [
        {
          t: "**Có IP riêng thì tạo ROA** cho mọi prefix trước khi quảng bá.",
          why: "AWS BYOIP bắt tạo ROA cho ASN 16509 và 14618 của Amazon; prefix nhỏ nhất là /24 với IPv4 và /48 với IPv6 quảng bá công khai (https://docs.aws.amazon.com/AWSEC2/latest/UserGuide/prepare-for-byoip.html).",
        },
        {
          t: "**Mã hoá và xác thực đầu cuối** để traffic bị hút sai đường không đọc hay giả được.",
          why: "RFC 7094 nêu rủi ro man-in-the-middle khi dùng anycast và khuyên mô hình bảo mật đầu cuối như IPsec hay DNSSEC (https://www.rfc-editor.org/rfc/rfc7094#section-4.4). TLS có cùng vai trò cho HTTP. Xem TLS & mTLS.",
        },
        {
          t: "**Lỗi chỉ ở một số mạng hay quốc gia** mà server khoẻ thì nghi routing trước khi nghi code.",
          why: "Route leak và hijack chỉ ảnh hưởng tới AS nhận route sai, nên user ở các mạng khác vẫn bình thường. Đây là suy luận từ cách BGP quảng bá theo từng láng giềng.",
        },
      ],
    },
  ],
  tips: [
    "Hỏi vì sao DNS dùng anycast: nói **truy vấn một gói UDP** nên đổi site không hỏng gì, và DDoS bị chia theo site.",
    "Đề xuất anycast cho kết nối dài thì nói luôn rủi ro route đổi làm reset TCP và cách client reconnect.",
  ],
  cards: [
    ["Vì sao quảng bá `/24` thắng `/20` dù AS_PATH dài hơn?", "Router chuyển gói theo longest match trước; AS_PATH chỉ dùng để chọn giữa các route của cùng một prefix."],
    ["RPKI ROV chặn được loại hijack nào?", "Hijack đổi AS gốc. Nó không chặn AS_PATH giả có AS hợp lệ ở cuối."],
    ["Vì sao anycast hợp với DNS hơn với TCP sống lâu?", "Truy vấn DNS thường là một gói UDP; route đổi giữa kết nối TCP làm gói tới site khác và kết nối bị reset."],
  ],
});
