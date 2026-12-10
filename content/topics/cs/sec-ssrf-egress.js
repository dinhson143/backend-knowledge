BK.topic({
  id: "sec-ssrf-egress",
  track: "cs",
  section: "cs-security",
  title: "SSRF: egress proxy và metadata",
  goal: "Chặn SSRF thêm ở tầng hạ tầng: egress proxy, IMDSv2, quyền tối thiểu cho instance",
  needs: ["sec-web-attacks", "net-ip-subnet-nat"],
  tldr: {
    t: "Kiểm URL trong code có lúc lọt: encoding IP lạ, parser lệch, thư viện resolve lại. Thêm lớp hạ tầng: **egress proxy** là đường ra duy nhất, **IMDSv2**, role tối thiểu.",
    why: "OWASP gọi denylist là dễ bị vượt và khuyên chặn thêm ở tầng mạng bằng firewall và network segmentation (https://cheatsheetseries.owasp.org/cheatsheets/Server_Side_Request_Forgery_Prevention_Cheat_Sheet.html). Lớp sau chỉ cần chặn được cái lớp trước để lọt.",
  },
  story: {
    problem: "Validator chặn chuỗi `169.254.169.254` nhưng lọt dạng IPv6 ánh xạ của nó, và app server ra internet trực tiếp nên không lớp nào chặn tiếp.",
    idea: "Mọi request tới URL của user đi qua một proxy riêng tự kiểm IP; app server không có đường ra nào khác.",
    tradeoff: "Thêm một hop và một thành phần phải chạy HA; webhook, crawler, client SDK đều phải cấu hình proxy.",
  },
  diagrams: [
    {
      src: "content/svg/sec-ssrf-egress-proxy.svg",
      caption: "App chỉ ra ngoài qua egress proxy, proxy tra ACL, resolve rồi từ chối IP nội bộ và kết nối đúng IP đã kiểm.",
      source: "https://github.com/stripe/smokescreen",
    },
  ],
  table: {
    head: ["Lớp", "Chặn được", "Vẫn lọt khi"],
    rows: [
      {
        cells: ["Kiểm URL trong code", "Đích nội bộ viết rõ ràng", "Encoding lạ, parser lệch, resolve lần hai"],
        why: "Resolve, kiểm IP, kết nối đúng IP đã kiểm, tắt redirect. Xem OWASP Top 10: XSS, SSRF, IDOR.",
      },
      {
        cells: ["Egress proxy", "Mọi đích không public, host ngoài ACL của service", "App còn đường ra trực tiếp bỏ qua proxy"],
        why: "Smokescreen của Stripe là HTTP CONNECT proxy cho phần lớn traffic ra ngoài: resolve rồi từ chối IP nội bộ, kèm allowlist host theo service (https://github.com/stripe/smokescreen).",
      },
      {
        cells: ["Firewall, security group cho egress", "App không có route ra ngoài trừ qua proxy", "Đích nội bộ cùng mạng không bị chặn"],
        why: "OWASP khuyên định nghĩa luồng hợp lệ ở firewall và network segmentation để chặn ngay ở tầng mạng (https://cheatsheetseries.owasp.org/cheatsheets/Server_Side_Request_Forgery_Prevention_Cheat_Sheet.html).",
      },
      {
        cells: ["IMDSv2 bắt buộc", "SSRF chỉ điều khiển URL, không lấy được token", "SSRF đặt được method và header tuỳ ý"],
        why: "OWASP gọi IMDSv2 là lớp phòng thủ thêm, giảm một phần các ca SSRF, và khuyên tắt IMDSv1.",
      },
      {
        cells: ["Role tối thiểu cho instance, pod", "Credential lộ vẫn ít quyền", "Role gắn quyền rộng như `*`"],
        why: "SSRF tới metadata lấy được credential của role gắn với máy. Role hẹp giới hạn thiệt hại khi mọi lớp trước đều lọt.",
      },
    ],
  },
  sections: [
    {
      title: "Request đi qua egress proxy",
      flow: true,
      points: [
        {
          t: "App gửi request tới URL của user **qua proxy**, xác thực bằng mTLS.",
          why: "Smokescreen kiểm client certificate theo CA và CRL đã cấu hình, mặc định lấy common name làm danh tính service (https://github.com/stripe/smokescreen).",
        },
        {
          t: "Proxy tra **ACL theo service**: host có trong danh sách cho phép của service đó không.",
          why: "Mỗi service có chế độ cho host ngoài danh sách: open (cho qua), report (cho qua và cảnh báo), enforce (chặn). Chạy report trước để biết service gọi đi đâu rồi mới enforce.",
        },
        {
          t: "Proxy **resolve DNS rồi kiểm IP**, từ chối địa chỉ không public.",
          why: "Kiểm sau resolve ngay trong proxy nên tên miền trỏ về IP nội bộ cũng bị chặn, kể cả khi app quên kiểm.",
        },
        {
          t: "Proxy kết nối tới **đúng IP đã kiểm** và trả response về app.",
          why: "Resolve lần hai giữa lúc kiểm và lúc kết nối mở đường DNS rebinding (https://cheatsheetseries.owasp.org/cheatsheets/Server_Side_Request_Forgery_Prevention_Cheat_Sheet.html).",
        },
      ],
    },
    {
      title: "Bẫy hay gặp",
      points: [
        {
          t: "**Chỉ nhận `http` và `https`**; scheme khác như `file://`, `gopher://` bị từ chối.",
          why: "OWASP: SSRF không chỉ là HTTP; server còn đọc file hay nói FTP, SMB, SMTP nếu thư viện hỗ trợ scheme đó (https://cheatsheetseries.owasp.org/cheatsheets/Server_Side_Request_Forgery_Prevention_Cheat_Sheet.html).",
        },
        {
          t: "**So IP sau khi chuẩn hoá** bằng thư viện parse IP, không so chuỗi người dùng nhập.",
          why: "Hex, octal, dword và IPv6 ánh xạ IPv4 đều viết được cùng một địa chỉ. OWASP: dùng output của thư viện để so, và unmap về IPv4 gốc trước khi so với dải cấm.",
        },
        {
          t: "**Hai parser đọc host khác nhau thì từ chối**, không cố hoà giải.",
          why: "Ví dụ của OWASP: `http://example.com\\@evil.com` được parser WHATWG đọc host là `example.com`, còn `urllib` của Python đọc là `evil.com`. Validator dùng một parser, HTTP client dùng parser kia là lọt.",
        },
        {
          t: "**IMDSv2**: lấy token bằng `PUT` kèm header TTL, rồi gửi token trong mọi `GET`; đặt `HttpTokens=required`.",
          why: "Token sống tối đa 6 giờ và chỉ hợp lệ trên instance tạo ra nó; `PUT` có `X-Forwarded-For` bị từ chối (https://docs.aws.amazon.com/AWSEC2/latest/UserGuide/configuring-instance-metadata-service.html). Giá trị khi launch lấy theo thứ tự: cấu hình instance, mặc định của account, rồi AMI; nên đặt `required` ở account hoặc ép bằng IAM.",
        },
        {
          t: "**Đặt hop limit IMDS là 1** khi pod không cần credential của node; lớn hơn thì container cũng lấy được.",
          why: "Hop limit là số hop mạng response của `PUT` được đi; container qua thêm một hop nên limit 1 chặn nó (https://docs.aws.amazon.com/AWSEC2/latest/UserGuide/configuring-instance-metadata-options.html). AMI đăng ký `ImdsSupport=v2.0` mặc định đặt hop limit 2. Trên EKS, cấp quyền riêng cho pod bằng Pod Identity hoặc IRSA. Xem EKS: deploy, scale 2 lớp và Pod Identity.",
        },
        {
          t: "**Blind SSRF vẫn nguy hiểm** dù app không trả response cho user.",
          why: "Kẻ tấn công không đọc được dữ liệu nhưng vẫn dò được hệ thống nội bộ, đôi khi dẫn tới chạy code từ xa. Phát hiện bằng kỹ thuật out-of-band như domain do mình kiểm soát (https://portswigger.net/web-security/ssrf/blind).",
        },
      ],
    },
  ],
  tips: [
    "Thiết kế tính năng nhận URL: nói kiểm trong code, rồi egress proxy, IMDSv2 và role hẹp cho trường hợp lọt.",
  ],
  cards: [
    ["Vì sao cần egress proxy khi code đã kiểm URL?", "Validator lọt vì encoding, parser lệch hay thư viện resolve lại. Proxy kiểm IP tập trung và app không có đường ra khác."],
    ["IMDSv2 chặn SSRF thế nào?", "Phải `PUT` lấy token kèm header rồi gửi token trong `GET`. SSRF chỉ điều khiển URL không làm được hai bước này."],
    ["Hop limit IMDS bằng 2 có rủi ro gì?", "Container trên node cũng lấy được credential của node. Đặt 1 và cấp quyền riêng cho pod."],
  ],
  related: ["eks-flow"],
});
