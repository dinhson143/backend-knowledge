BK.topic({
  id: "edge-ddos-waf",
  track: "sd",
  section: "sd-core",
  title: "DDoS và WAF ở edge",
  goal: "Chặn DDoS theo tầng, khoá origin chỉ nhận CDN và bật rule WAF mà không chặn nhầm",
  needs: ["lb-gateway-cdn", "rate-limiting"],
  tldr: {
    t: "DDoS **L3/L4** do mạng edge của CDN hấp thụ; **L7** cần WAF đếm tần suất. Origin **chỉ nhận traffic từ CDN**, rule WAF mới chạy count trước khi block.",
    why: "WAF (web application firewall) lọc request HTTP theo rule. Shield Standard tự chặn các tấn công L3/L4 phổ biến cho mọi khách AWS, nhưng HTTP flood gồm request hợp lệ về cú pháp nên phải lọc theo tần suất và hành vi (https://docs.aws.amazon.com/waf/latest/developerguide/ddos-standard-summary.html). Origin lộ IP thì kẻ tấn công đi vòng qua mọi lớp ở edge.",
  },
  story: {
    problem: "Đã có CDN và WAF nhưng bot gọi thẳng IP origin, còn rule mới bật chặn luôn API upload của khách.",
    idea: "Hấp thụ ở edge, khoá origin chỉ nhận CDN, rule mới chạy count để đo chặn nhầm rồi mới block.",
    tradeoff: "Thêm một lớp cấu hình phải khớp với app; rate limit ở edge thô và trễ, không thay được hạn mức nghiệp vụ.",
  },
  diagrams: [
    {
      src: "content/svg/edge-ddos-waf-rule-rollout.svg",
      caption: "Edge hấp thụ tấn công và origin chỉ nhận traffic từ CDN; rule WAF mới đi từ staging qua Count, đọc log, thu hẹp rồi mới Block.",
      source: "https://docs.aws.amazon.com/waf/latest/developerguide/ddos-overview.html",
    },
  ],
  sections: [
    {
      title: "DDoS theo tầng",
      table: {
        head: ["Tầng", "Ví dụ", "Ai chặn"],
        rows: [
          {
            cells: ["L3 volumetric", "UDP reflection làm nghẽn đường truyền", "Mạng edge của nhà cung cấp, tự động"],
            why: "Tấn công volumetric có thể lên tới Tbps; AWS dựa vào dung lượng giảm thiểu của toàn mạng edge để chặn cỡ này (https://docs.aws.amazon.com/whitepapers/latest/aws-best-practices-ddos-resiliency/mitigation-techniques.html). Shield Standard bảo vệ đầy đủ nhất cho CloudFront, Route 53 và Global Accelerator (https://docs.aws.amazon.com/waf/latest/developerguide/ddos-standard-summary.html).",
          },
          {
            cells: ["L4 protocol", "SYN flood làm cạn bảng kết nối", "Edge kiểm bằng SYN cookie trước khi chuyển tiếp"],
            why: "SYN flood làm cạn trạng thái kết nối của server, load balancer hay firewall (https://docs.aws.amazon.com/waf/latest/developerguide/ddos-overview.html). Edge của AWS xác thực kết nối bằng SYN cookie không giữ trạng thái rồi mới chuyển vào dịch vụ (https://docs.aws.amazon.com/whitepapers/latest/aws-best-practices-ddos-resiliency/mitigation-techniques.html). Xem TCP chuyên sâu.",
          },
          {
            cells: ["L7 HTTP flood", "Rất nhiều request hợp lệ như `GET /search`", "WAF: rate-based rule, rule chống DDoS, challenge"],
            why: "Mỗi request đều hợp lệ nên không lọc theo gói tin được; phải so tần suất và lệch khỏi baseline. AWS `AWSManagedRulesAntiDDoSRuleSet` challenge các request `GET` và block nguồn nghi ngờ khi phát hiện sự kiện (https://docs.aws.amazon.com/waf/latest/developerguide/aws-managed-rule-groups-anti-ddos.html).",
          },
        ],
      },
    },
    {
      title: "Tấn công làm cạn kết nối và stream",
      intro: "Ba kiểu này làm cạn kết nối, stream hoặc bộ nhớ mà không cần nhiều request hoàn chỉnh, nên phải chặn theo từng kết nối ở proxy.",
      table: {
        head: ["Kiểu", "Làm cạn bằng cách", "Chặn bằng"],
        rows: [
          {
            cells: ["Slowloris, slow POST", "Giữ nhiều kết nối, gửi header hoặc body nhỏ giọt", "Timeout đọc header và body, giới hạn kết nối mỗi IP"],
            why: "Mỗi kết nối giữ một worker mà gần như không tốn băng thông; request chưa gửi xong thì chưa được đếm, nên rate-based rule của WAF không thấy. Slowloris từng làm sập Apache bản cũ, khi chưa có `mod_reqtimeout`, chỉ bằng các request gửi dở (https://cveawg.mitre.org/api/cve/CVE-2007-6750). Nginx trả `408` nếu header không tới đủ trong `client_header_timeout` (mặc định 60s), còn `client_body_timeout` chỉ đo khoảng giữa hai lần đọc nên body nhỏ giọt vẫn lọt (https://nginx.org/en/docs/http/ngx_http_core_module.html#client_body_timeout). Apache có `RequestReadTimeout` với `MinRate` để đòi tốc độ gửi tối thiểu (https://httpd.apache.org/docs/2.4/mod/mod_reqtimeout.html), còn `limit_conn` của Nginx giới hạn kết nối mỗi IP (https://nginx.org/en/docs/http/ngx_http_limit_conn_module.html). App dành một thread cho mỗi kết nối nên đứng sau proxy bất đồng bộ (như event MPM của Apache), để kết nối chậm chỉ chiếm proxy (https://httpd.apache.org/docs/2.4/misc/security_tips.html).",
          },
          {
            cells: ["HTTP/2 Rapid Reset (CVE-2023-44487)", "Mở stream rồi huỷ ngay bằng `RST_STREAM`, lặp liên tục", "Vá server; đếm reset mỗi kết nối rồi đóng bằng `GOAWAY`"],
            why: "Stream đã huỷ không tính vào trần stream đồng thời, nên client mở tiếp mãi còn server vẫn phải xử lý từng stream. Kiểu này bị khai thác thật từ tháng 8 đến tháng 10 năm 2023 (https://cveawg.mitre.org/api/cve/CVE-2023-44487). RFC 9113 cho phép coi hoạt động đáng ngờ là connection error loại `ENHANCE_YOUR_CALM` và yêu cầu implementation theo dõi, đặt giới hạn cho các frame dễ bị lạm dụng (https://www.rfc-editor.org/rfc/rfc9113#section-10.5). Cơ chế đếm stream chi tiết: xem bài HTTP/1.1, HTTP/2, HTTP/3.",
          },
          {
            cells: ["HTTP/2 CONTINUATION flood (4/2024)", "Gửi mãi frame `CONTINUATION` không có cờ `END_HEADERS`, nên header không bao giờ kết thúc", "Vá server; giới hạn tổng kích thước header của một request trước khi giải mã"],
            why: "Header chỉ hoàn tất khi nhận cờ `END_HEADERS`, mà nhiều implementation không giới hạn số frame `CONTINUATION`. Tuỳ server, phần header tích luỹ gây hết bộ nhớ, hoặc việc giải mã Huffman từng frame làm cạn CPU: Envoy tốn khoảng một core cho mỗi 300 Mbit/s traffic tấn công. Lighttpd chặn bằng cách giới hạn header thô ở 64 KB và chỉ giải mã HPACK khi đã có `END_HEADERS` (https://kb.cert.org/vuls/id/421644). `SETTINGS_MAX_HEADER_LIST_SIZE` chỉ là lời khuyên cho phía gửi, nên server phải tự áp giới hạn (https://www.rfc-editor.org/rfc/rfc9113#section-10.5.1).",
          },
        ],
      },
    },
    {
      title: "Origin chỉ nhận traffic từ CDN",
      intro: "Mỗi lớp chặn một đường vòng; kết hợp lớp mạng với lớp chứng minh request đi qua đúng cấu hình CDN của bạn.",
      table: {
        head: ["Lớp", "Chặn được", "Vẫn lọt khi"],
        rows: [
          {
            cells: ["Allowlist IP của CDN", "Request không đi qua CDN", "Request đi qua một cấu hình CDN không phải của bạn"],
            why: "Prefix list `com.amazonaws.global.cloudfront.origin-facing` chứa IP origin-facing của mọi CloudFront, không riêng distribution của bạn (https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/LocationsOfEdgeServers.html). Suy ra: distribution của tài khoản khác cũng qua được lớp này, nên AWS hướng dẫn thêm header bí mật. Cloudflare xếp allowlist IP ở mức an toàn vừa phải (https://developers.cloudflare.com/fundamentals/security/protect-your-origin-server/).",
          },
          {
            cells: ["Header bí mật do CDN gắn", "Request qua CDN nhưng không qua distribution của bạn", "Header lộ qua log hoặc kết nối HTTP thường"],
            why: "AWS bảo coi tên và giá trị header như mật khẩu, sinh ngẫu nhiên, dùng HTTPS tới origin và xoay định kỳ (https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/restrict-access-to-load-balancer.html). Xoay bằng cách thêm header mới, cho ALB nhận cả hai, rồi mới gỡ header cũ. Bạn sửa rule mặc định của listener ALB thành fixed response `403` cho request thiếu header.",
          },
          {
            cells: ["mTLS từ CDN tới origin", "Client không có chứng chỉ của CDN", "Dùng chứng chỉ mặc định dùng chung của CDN"],
            why: "Authenticated Origin Pulls của Cloudflare yêu cầu SSL Full hoặc Full (strict). Chứng chỉ mặc định chỉ chứng minh request đến từ mạng Cloudflare; tải chứng chỉ riêng mới chứng minh đến từ zone của bạn (https://developers.cloudflare.com/fundamentals/security/protect-your-origin-server/).",
          },
          {
            cells: ["Origin không có IP public", "Mọi kết nối trực tiếp từ internet", "Còn endpoint khác public bỏ qua CDN"],
            why: "CloudFront VPC origins phục vụ từ subnet private không lộ ra internet (https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/restrict-access-to-load-balancer.html). Cloudflare Tunnel nối origin vào Cloudflare mà không cần IP định tuyến công khai (https://developers.cloudflare.com/fundamentals/security/protect-your-origin-server/).",
          },
        ],
      },
      points: [
        {
          t: "**IP origin cũ vẫn lộ** sau khi lên CDN: đổi IP origin, rà bản ghi DNS và mail server.",
          why: "Lịch sử DNS giữ IP trước khi lên CDN; bản ghi SPF, TXT có thể chứa IP; mail server chung máy với web để lộ IP qua thư bounce (https://developers.cloudflare.com/fundamentals/security/protect-your-origin-server/).",
        },
      ],
    },
    {
      title: "Bật rule WAF mới mà không chặn nhầm",
      intro: "Rule chặn nhầm là sự cố do chính bạn gây ra. Năm bước đi từ đo đạc tới block.",
      flow: true,
      points: [
        {
          t: "**Thử ở staging** — chạy rule với traffic thử đến khi hiểu tác động.",
          why: "AWS khuyên test và tune ở staging trước, rồi mới test bằng count mode trên traffic production (https://docs.aws.amazon.com/waf/latest/developerguide/web-acl-testing.html).",
        },
        {
          t: "**Bật Count trên production** — rule ghi nhận match nhưng không chặn; managed rule group thì override action sang Count.",
          why: "AWS gọi override sang Count là cách phổ biến nhất để thử rule group trước khi chạy thật. Count không kết thúc đánh giá nên request vẫn đi qua các rule sau, người dùng không bị ảnh hưởng (https://docs.aws.amazon.com/waf/latest/developerguide/web-acl-rule-group-override-options.html).",
        },
        {
          t: "**Đọc log tìm false positive** — gom request khớp theo rule và endpoint, xem cái nào là khách thật.",
          why: "Ví dụ `SizeRestrictions_BODY` trong Core rule set block body trên 8 KB, nên bật nguyên group là chặn API nhận JSON lớn hay upload (https://docs.aws.amazon.com/waf/latest/developerguide/aws-managed-rule-groups-baseline.html).",
        },
        {
          t: "**Thu hẹp rule gây nhầm** — giữ riêng rule đó ở Count, rồi block theo label của nó trừ endpoint cần.",
          why: "Tắt cả group là mất mọi rule còn lại. Rule ở Count vẫn gắn label, nên một rule chạy sau group block request có label đó trừ path `/upload` (https://docs.aws.amazon.com/waf/latest/developerguide/waf-labels.html). Đừng Allow riêng `/upload`: Allow kết thúc đánh giá nên mọi rule sau bị bỏ qua (https://docs.aws.amazon.com/waf/latest/developerguide/web-acl-rule-group-override-options.html).",
        },
        {
          t: "**Chuyển Block từng rule** — theo dõi số request bị block và đặt alarm khi tăng đột biến.",
          why: "Thay đổi web ACL lan truyền mất từ vài giây tới vài phút; trong khoảng đó có nơi đã áp action mới, có nơi chưa (https://docs.aws.amazon.com/waf/latest/developerguide/web-acl-testing.html).",
        },
      ],
    },
    {
      title: "Bẫy hay gặp",
      points: [
        {
          t: "**WAF chỉ kiểm phần đầu body** — mặc định 8 KB trên ALB, 16 KB trên CloudFront; phần sau đi thẳng tới origin.",
          why: "Giới hạn nâng được tới 64 KB. Ngoài console, oversize handling mặc định là Continue: chỉ kiểm phần trong giới hạn rồi cho qua cả request. AWS khuyên đặt một rule block body quá giới hạn ở ưu tiên đầu, trừ endpoint cần body lớn (https://docs.aws.amazon.com/waf/latest/developerguide/waf-oversize-request-components.html).",
        },
        {
          t: "**WAF sau CDN thấy IP CDN** — rate-based theo IP gộp nhiều user thành một nguồn.",
          why: "Qua proxy thì IP nguồn là proxy cuối. Forwarded IP config lấy địa chỉ đầu tiên trong `X-Forwarded-For`, mà kẻ tấn công tự sửa được header này (https://docs.aws.amazon.com/waf/latest/developerguide/waf-rule-statement-forwarded-ip-address.html). Có CloudFront thì gắn web ACL vào distribution.",
        },
        {
          t: "**Rate limit edge thô, trễ** — dùng để chặn flood; hạn mức theo user, tenant để ở app.",
          why: "AWS WAF ước lượng tốc độ, không khớp chính xác hạn mức, và có thể trễ tới vài phút, thường dưới 30 giây. Cửa sổ chỉ chọn 60, 120, 300 hoặc 600 giây, hạn mức thấp nhất là 10 (https://docs.aws.amazon.com/waf/latest/developerguide/waf-rule-statement-type-rate-based-high-level-settings.html, https://docs.aws.amazon.com/waf/latest/developerguide/waf-rule-statement-type-rate-based-caveats.html). Thuật toán và hạn mức nghiệp vụ: xem Rate Limiting.",
        },
      ],
    },
  ],
  tips: [
    "Thiết kế có CDN: nói ba lớp — edge hấp thụ L3/L4, WAF đếm tần suất cho L7, origin chỉ nhận traffic từ CDN.",
  ],
  cards: [
    ["Vì sao HTTP flood khó chặn hơn SYN flood?", "Mỗi request đều hợp lệ về giao thức, nên phải lọc theo tần suất, hành vi và baseline thay vì theo gói tin."],
    ["Chỉ allowlist IP của CloudFront ở origin đã đủ chưa?", "Chưa. Prefix list gồm mọi CloudFront, nên thêm header bí mật hoặc mTLS để chứng minh request qua distribution của bạn."],
    ["Request body 100 KB đi qua AWS WAF mặc định thì sao?", "WAF chỉ kiểm 8 hoặc 16 KB đầu, phần còn lại tới origin không bị kiểm, trừ khi có rule block body quá giới hạn."],
  ],
  related: ["lb"],
});
