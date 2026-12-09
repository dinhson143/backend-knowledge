BK.topic({
  id: "sec-pki-certificates",
  track: "cs",
  section: "cs-security",
  title: "PKI & Certificate Lifecycle",
  goal: "Giải thích client tin chứng chỉ thế nào, cấp bằng ACME, thu hồi và CT log",
  needs: ["net-tls", "sec-crypto-primitives"],
  tldr: {
    t: "**PKI** (hạ tầng khoá công khai) cho client tin một public key nhờ chuỗi chữ ký tới **CA gốc** trong trust store. Vòng đời chứng chỉ: cấp, kiểm, hết hạn hoặc bị thu hồi.",
    why: "Với mỗi chứng chỉ trong chuỗi, client kiểm chữ ký bằng public key của mắt trên, hạn dùng, trạng thái thu hồi và tên issuer khớp (https://www.rfc-editor.org/rfc/rfc5280#section-6.1.3). Kiểm tên miền là bước riêng. Xem TLS & mTLS.",
  },
  story: {
    problem: "Chứng chỉ một năm gia hạn bằng tay; người phụ trách nghỉ việc, chứng chỉ hết hạn lúc nửa đêm và mọi client báo lỗi.",
    idea: "Dùng **ACME**: client tự chứng minh quyền domain, lấy chứng chỉ ngắn hạn và tự gia hạn trước hạn.",
    tradeoff: "Hạn càng ngắn càng phải tự động hoá trọn vẹn và cảnh báo khi gia hạn thất bại.",
  },
  diagrams: [
    {
      src: "content/svg/sec-pki-certificates-acme-http01.svg",
      caption: "ACME client đặt order, chứng minh quyền domain bằng token HTTP-01 mà CA tự gọi tới kiểm, gửi CSR rồi tải chuỗi chứng chỉ và tự gia hạn.",
      source: "https://www.rfc-editor.org/rfc/rfc8555",
    },
  ],
  table: {
    head: ["Trường X.509", "Chứa gì", "Client dùng để"],
    rows: [
      ["Subject, Issuer", "Tên chủ chứng chỉ và tên CA đã ký.", "Nối chứng chỉ với mắt trên của chuỗi."],
      ["Validity (`notBefore`, `notAfter`)", "Khoảng thời gian chứng chỉ có hiệu lực.", "Từ chối chứng chỉ chưa tới hạn hoặc đã hết hạn."],
      {
        cells: ["`subjectAltName` (SAN)", "Danh sách tên miền hoặc IP chứng chỉ được dùng cho.", "So với tên host client định gọi."],
        why: "Client so tên host với SAN và không dùng Common Name (https://www.rfc-editor.org/rfc/rfc9525). Bỏ bước so tên thì chứng chỉ hợp lệ của một domain khác cũng được chấp nhận.",
      },
      {
        cells: ["`basicConstraints` (`cA`)", "Chứng chỉ này có được ký chứng chỉ khác không.", "Chặn leaf tự đóng vai CA."],
        why: "Mọi intermediate trong chuỗi phải có `basicConstraints` với `cA` là TRUE (https://www.rfc-editor.org/rfc/rfc5280#section-6.1.4). Thiếu kiểm này thì ai có chứng chỉ leaf hợp lệ cũng ký được chứng chỉ cho domain bất kỳ.",
      },
      {
        cells: ["`keyUsage`", "Key được dùng cho việc gì: ký, trao khoá, ký chứng chỉ.", "Từ chối key dùng sai mục đích."],
        why: "Có bit `keyCertSign` thì bit `cA` của `basicConstraints` cũng phải bật (https://www.rfc-editor.org/rfc/rfc5280#section-4.2.1.3).",
      },
    ],
  },
  sections: [
    {
      title: "Cấp chứng chỉ bằng ACME",
      intro: "ACME (RFC 8555) là giao thức Let's Encrypt và nhiều CA dùng để cấp tự động. Năm bước đầu lấy chứng chỉ; bước sáu lặp lại khi gần hết hạn.",
      flow: true,
      points: [
        {
          t: "**Tạo account** — client đăng ký account với CA bằng một cặp key riêng.",
          why: "Mọi request sau được ký bằng key của account, nên CA biết ai đặt hàng (https://www.rfc-editor.org/rfc/rfc8555#section-7.3).",
        },
        {
          t: "**Đặt order** — client gửi danh sách tên miền muốn có trong chứng chỉ.",
          why: "CA trả về một authorization cho mỗi tên, mỗi authorization kèm các challenge client được chọn (https://www.rfc-editor.org/rfc/rfc8555#section-7.4).",
        },
        {
          t: "**Làm challenge** — client chứng minh kiểm soát từng tên miền bằng HTTP-01, DNS-01 hoặc TLS-ALPN-01.",
          why: "Với HTTP-01, CA tự gọi tới đường dẫn `/.well-known/acme-challenge/` cộng token trên port 80 của domain (https://www.rfc-editor.org/rfc/rfc8555#section-8.3). Với DNS-01, CA đọc bản ghi TXT tên `_acme-challenge` đặt trước domain (https://www.rfc-editor.org/rfc/rfc8555#section-8.4). Chỉ người kiểm soát server hoặc DNS mới đặt được token đó.",
        },
        {
          t: "**Finalize** — client gửi CSR chứa public key của chứng chỉ, private key không rời máy.",
          why: "CSR (certificate signing request) do client ký bằng private key tương ứng, nên CA chỉ thấy public key (https://www.rfc-editor.org/rfc/rfc8555#section-7.4).",
        },
        {
          t: "**Tải chứng chỉ** — client tải chuỗi leaf kèm intermediate rồi nạp vào server.",
          why: "Server phải gửi cả intermediate; thiếu nó thì client không cache sẵn sẽ báo lỗi. Xem TLS & mTLS.",
        },
        {
          t: "**Gia hạn sớm** — client hỏi CA thời điểm gia hạn qua ARI, hoặc gia hạn khi đã qua khoảng hai phần ba hạn dùng.",
          why: "Let's Encrypt khuyên dùng ARI (ACME Renewal Information) và cảnh báo rằng lịch cứng gia hạn mỗi 60 ngày sẽ không còn đủ khi hạn rút ngắn (https://letsencrypt.org/2025/12/02/from-90-to-45).",
        },
      ],
    },
    {
      title: "Chọn loại challenge",
      table: {
        head: ["Challenge", "CA kiểm ở đâu", "Wildcard", "Hợp khi"],
        rows: [
          {
            cells: ["HTTP-01", "File token trên web server, port 80", "Không", "Một web server public, dễ tự động"],
            why: "Không dùng được khi ISP chặn port 80; nhiều web server thì file phải có trên mọi máy (https://letsencrypt.org/docs/challenge-types/).",
          },
          {
            cells: ["DNS-01", "Bản ghi TXT trong DNS", "Có", "Cần wildcard hoặc server không public"],
            why: "Rủi ro: credential API của DNS nằm trên máy chạy client ACME, và có nhà cung cấp DNS không có API (https://letsencrypt.org/docs/challenge-types/).",
          },
          {
            cells: ["TLS-ALPN-01", "Chứng chỉ đặc biệt trả qua TLS, port 443", "Không", "Port 80 bị chặn, làm ở tầng TLS"],
            why: "Ít client ACME hỗ trợ, và khi có nhiều server sau cùng một tên thì mọi server phải trả cùng nội dung (https://letsencrypt.org/docs/challenge-types/).",
          },
        ],
      },
    },
    {
      title: "Thu hồi và hạn ngắn",
      intro: "Khi private key lộ, chứng chỉ vẫn hợp lệ tới `notAfter` trừ khi client biết nó đã bị thu hồi.",
      table: {
        head: ["Cách", "Client biết thế nào", "Đánh đổi"],
        rows: [
          {
            cells: ["CRL", "Tải danh sách serial bị thu hồi CA công bố", "Danh sách lớn dần, cập nhật theo chu kỳ"],
            why: "CRL định nghĩa trong RFC 5280 (https://www.rfc-editor.org/rfc/rfc5280#section-5). Let's Encrypt chỉ còn dùng CRL vì trình duyệt hỗ trợ rộng và không lộ site người dùng đang xem (https://letsencrypt.org/2024/12/05/ending-ocsp).",
          },
          {
            cells: ["OCSP", "Hỏi responder của CA trạng thái một chứng chỉ", "CA thấy IP nào đang xem site nào"],
            why: "Responder trả `good`, `revoked` hoặc `unknown` (https://www.rfc-editor.org/rfc/rfc6960). Let's Encrypt tắt OCSP ngày 6/8/2025 vì lý do riêng tư (https://letsencrypt.org/2024/12/05/ending-ocsp).",
          },
          {
            cells: ["OCSP stapling", "Server gửi kèm OCSP response trong handshake", "Server phải lấy và làm mới response"],
            why: "Client xin bằng extension `status_request`, server trả đúng một OCSP response (https://www.rfc-editor.org/rfc/rfc6066#section-8). Must-Staple bắt buộc stapling nhưng trình duyệt không áp rộng rãi, và Let's Encrypt đã bỏ hỗ trợ.",
          },
          {
            cells: ["Chứng chỉ ngắn hạn", "Không cần biết: chứng chỉ sớm hết hạn", "Bắt buộc tự động hoá gia hạn"],
            why: "Hạn ngắn giới hạn thời gian một key lộ còn dùng được (https://letsencrypt.org/2025/12/02/from-90-to-45). Đây cũng là cách service mesh cấp chứng chỉ cho workload. Xem Service-to-Service Authentication.",
          },
        ],
      },
      points: [
        {
          t: "**Hạn tối đa của chứng chỉ TLS public giảm từ 398 xuống 47 ngày**, theo từng bước từ tháng 3/2026 tới tháng 3/2029.",
          why: "Ballot SC-081 của CA/Browser Forum cũng rút thời gian dùng lại kết quả kiểm domain xuống 10 ngày (https://cabforum.org/2025/04/11/ballot-sc081v3-introduce-schedule-of-reducing-validity-and-data-reuse-periods/). Let's Encrypt đi từ 90 ngày xuống 64 ngày (2/2027) rồi 45 ngày (2/2028) (https://letsencrypt.org/2025/12/02/from-90-to-45).",
        },
      ],
    },
    {
      title: "Certificate Transparency",
      points: [
        {
          t: "**CT log** là log append-only dạng Merkle tree, ai cũng nộp và đọc được chứng chỉ public.",
          why: "Consistency proof chứng minh tree mới chỉ nối thêm vào tree cũ, không sửa lịch sử; inclusion proof chứng minh một chứng chỉ có trong log (https://www.rfc-editor.org/rfc/rfc9162#section-2.1).",
        },
        {
          t: "**SCT** (signed certificate timestamp) là lời hứa có chữ ký của log sẽ đưa chứng chỉ vào tree trong thời hạn cho phép.",
          why: "SCT tới client theo ba đường: nhúng trong chứng chỉ, extension TLS, hoặc trong OCSP response được staple (https://www.rfc-editor.org/rfc/rfc9162#section-6).",
        },
        {
          t: "**Chrome từ chối chứng chỉ public thiếu SCT** từ ít nhất hai log operator khác nhau.",
          why: "SCT nhúng cần 2 log với chứng chỉ hạn tới 180 ngày, 3 log nếu dài hơn. Chứng chỉ không đạt không bị coi là cấp sai, chỉ không được Chrome chấp nhận (https://googlechrome.github.io/CertificateTransparency/ct_policy.html).",
        },
        {
          t: "**CT phát hiện chứng chỉ cấp sai, không ngăn được**; chủ domain phải theo dõi log để thấy chứng chỉ lạ cho tên của mình.",
          why: "Monitor đọc mọi entry mới của log và tìm chứng chỉ đáng chú ý (https://www.rfc-editor.org/rfc/rfc9162#section-8.2). Thấy chứng chỉ lạ thì yêu cầu CA thu hồi.",
        },
      ],
    },
  ],
  tips: [
    "Hỏi \"trình duyệt tin chứng chỉ thế nào\": kể chuỗi chữ ký tới root, hạn, tên SAN, thu hồi, rồi CT.",
    "Nói về chứng chỉ trong thiết kế: ai cấp, hạn bao lâu, gia hạn tự động và cảnh báo khi thất bại.",
  ],
  cards: [
    ["Vì sao Let's Encrypt bỏ OCSP?", "OCSP cho CA thấy IP nào đang kiểm site nào. CRL không lộ thông tin này và trình duyệt hỗ trợ rộng."],
    ["Muốn wildcard `*.example.com` qua ACME thì dùng challenge nào?", "DNS-01. HTTP-01 và TLS-ALPN-01 không cấp được wildcard."],
    ["CT có chặn được CA cấp nhầm chứng chỉ cho domain của bạn không?", "Không. CT làm việc cấp nhầm bị lộ; bạn phải theo dõi log rồi yêu cầu thu hồi."],
  ],
});
