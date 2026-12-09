BK.topic({
  id: "sec-request-smuggling",
  track: "cs",
  section: "cs-security",
  title: "HTTP Request Smuggling & Desync",
  goal: "Giải thích CL.TE, TE.CL, H2 downgrade và cấu hình proxy, ALB để chặn request smuggling",
  needs: ["net-http-semantics", "forward-reverse-proxy"],
  tldr: {
    t: "**Request smuggling**: front-end và back-end hiểu **ranh giới request** khác nhau trên cùng kết nối, nên phần thừa của request này thành đầu request sau. Chặn bằng cách từ chối request mơ hồ.",
    why: "RFC 9112 định nghĩa smuggling là lợi dụng khác biệt khi parse giữa nhiều bên nhận để giấu request phụ trong một request trông vô hại (https://www.rfc-editor.org/rfc/rfc9112#section-11.2). HTTP/1.1 có hai cách báo độ dài body là `Content-Length` và `Transfer-Encoding: chunked` (https://portswigger.net/web-security/request-smuggling).",
  },
  story: {
    problem: "Proxy kiểm quyền `/admin` rồi chuyển tiếp; back-end lại thấy một `GET /admin` giấu trong body và chạy nó.",
    idea: "Mọi hop phải đồng ý một độ dài duy nhất; request có framing mơ hồ thì trả 400 và đóng kết nối.",
    tradeoff: "Từ chối chặt tay có thể chặn client cũ gửi header lệch chuẩn nhưng vô hại.",
  },
  diagrams: [
    {
      src: "content/svg/sec-request-smuggling-cl-te.svg",
      caption: "Front-end cắt luồng byte theo `Content-Length`, back-end cắt theo chunked, nên `GET /admin` giấu trong body thành đầu request của người dùng kế tiếp.",
      source: "https://portswigger.net/web-security/request-smuggling",
    },
  ],
  table: {
    head: ["Biến thể", "Front-end đọc theo", "Back-end đọc theo"],
    rows: [
      {
        cells: ["CL.TE", "`Content-Length`.", "`Transfer-Encoding: chunked`."],
        why: "Body chứa chunk `0` kết thúc sớm rồi tới request giấu. Front-end chuyển tiếp cả body theo `Content-Length`; back-end dừng ở chunk `0`, phần còn lại thành đầu request kế tiếp (https://portswigger.net/web-security/request-smuggling).",
      },
      {
        cells: ["TE.CL", "`Transfer-Encoding: chunked`.", "`Content-Length` ngắn hơn body thật."],
        why: "Front-end đọc đủ các chunk và chuyển tiếp hết; back-end chỉ đọc số byte trong `Content-Length`, phần chunk còn lại bị hiểu là request mới (https://portswigger.net/web-security/request-smuggling).",
      },
      {
        cells: ["TE.TE", "`Transfer-Encoding`, nhưng một bên bỏ qua header bị làm rối.", "Bên còn lại vẫn đọc `Transfer-Encoding`."],
        why: "Kẻ tấn công viết `Transfer-Encoding` lệch chuẩn một chút để chỉ một bên nhận ra nó; khi đó tấn công quy về CL.TE hoặc TE.CL (https://portswigger.net/web-security/request-smuggling).",
      },
      {
        cells: ["H2.CL, H2.TE", "Độ dài của frame HTTP/2.", "`content-length` hoặc `transfer-encoding` sau khi proxy hạ xuống HTTP/1.1."],
        why: "Khi proxy viết lại request HTTP/2 thành HTTP/1.1, cùng một request có tới ba cách báo độ dài (https://portswigger.net/web-security/request-smuggling/advanced/http2-downgrading). RFC 9113 coi `content-length` lệch tổng DATA frame là malformed và intermediary không được chuyển tiếp (https://www.rfc-editor.org/rfc/rfc9113#section-8.1.1). Message HTTP/2 chứa `transfer-encoding` cũng là malformed (https://www.rfc-editor.org/rfc/rfc9113#section-8.2.2).",
      },
    ],
  },
  sections: [
    {
      title: "Một request CL.TE đi qua hai tầng",
      intro: "Front-end và back-end dùng chung kết nối keep-alive. Bốn bước sau cho thấy phần thừa thành request của người khác.",
      flow: true,
      points: [
        {
          t: "**Gửi request mơ hồ** — kẻ tấn công gửi cả `Content-Length` lẫn `Transfer-Encoding: chunked`.",
          why: "`Content-Length` bao cả chunk `0` lẫn request giấu phía sau. RFC 9112 nói message có cả hai header có thể là dấu hiệu smuggling và nên bị xử lý như lỗi (https://www.rfc-editor.org/rfc/rfc9112#section-6.3).",
        },
        {
          t: "**Front-end chuyển tiếp nguyên body** — front-end đọc theo `Content-Length` nên coi đây là một request.",
          why: "Kiểm tra ở front-end như WAF hay chặn path `/admin` chỉ thấy `POST /`, vì request giấu nằm trong body.",
        },
        {
          t: "**Back-end cắt ở chunk `0`** — back-end đọc theo chunked, phần sau chunk `0` nằm lại trong buffer kết nối.",
          why: "RFC 9112 cho `Transfer-Encoding` thắng `Content-Length`, nên back-end làm đúng chuẩn vẫn tách khác front-end nếu front-end không theo chuẩn (https://www.rfc-editor.org/rfc/rfc9112#section-6.3).",
        },
        {
          t: "**Request kế tiếp bị nối đuôi** — request của người dùng khác trên cùng kết nối được ghép sau phần giấu.",
          why: "Hậu quả gồm vượt kiểm soát ở front-end, lấy được request của người khác kèm cookie, đầu độc cache (https://portswigger.net/web-security/request-smuggling/exploiting). Kết nối từ proxy tới back-end được dùng lại cho nhiều người nên một người gửi làm hỏng request của người sau.",
        },
      ],
    },
    {
      title: "Ví dụ: hai cách đọc cùng một request (Python)",
      code: {
        lang: "python",
        lines: [
          "def parse(raw):",
          "    head, _, body = raw.partition(b\"\\r\\n\\r\\n\")",
          "    lines = head.decode().split(\"\\r\\n\")[1:]",
          "    headers = {k.strip().lower(): v.strip() for k, v in (x.split(\":\", 1) for x in lines)}",
          "    return headers, body",
          "",
          ["def read_by_cl(headers, body):", "Cách đọc của front-end."],
          "    n = int(headers[\"content-length\"])",
          "    return body[:n], body[n:]",
          "",
          ["def read_by_te(body):", "Cách đọc của back-end: chunked, dừng ở chunk 0."],
          "    pos = 0",
          "    while True:",
          "        end = body.index(b\"\\r\\n\", pos)",
          "        size = int(body[pos:end], 16)",
          "        pos = end + 2 + size + 2",
          "        if size == 0:",
          "            return body[:pos], body[pos:]",
          "",
          "smuggled = b\"GET /admin HTTP/1.1\\r\\nX: \"",
          "body = b\"0\\r\\n\\r\\n\" + smuggled",
          "raw = (b\"POST / HTTP/1.1\\r\\nHost: shop.example\\r\\n\"",
          ["       b\"Content-Length: \" + str(len(body)).encode() + b\"\\r\\n\"", "Content-Length bao cả phần giấu."],
          "       b\"Transfer-Encoding: chunked\\r\\n\\r\\n\" + body)",
          "",
          "headers, b = parse(raw)",
          "forwarded, front_left = read_by_cl(headers, b)",
          "_, back_left = read_by_te(forwarded)",
          ["print(front_left)", "In b'': front-end thấy đúng một request."],
          ["print(back_left)", "In b'GET /admin HTTP/1.1\\r\\nX: ': đầu request bị giấu."],
          "",
          "def accept(headers):",
          "    if \"content-length\" in headers and \"transfer-encoding\" in headers:",
          ["        return 400", "Từ chối framing mơ hồ; RFC 9112 bắt đóng kết nối sau đó."],
          "    return 200",
          "",
          ["print(accept(headers))", "In 400"],
        ],
      },
    },
    {
      title: "Giảm thiểu ở proxy và ALB",
      table: {
        head: ["Biện pháp", "Làm gì"],
        rows: [
          {
            cells: ["Từ chối framing mơ hồ", "Trả 400 rồi đóng kết nối khi có cả CL lẫn TE hoặc CL sai."],
            why: "Server được phép từ chối request có cả hai header, và dù xử lý thế nào cũng phải đóng kết nối sau khi trả lời (https://www.rfc-editor.org/rfc/rfc9112#section-6.1). `Content-Length` không hợp lệ trong request thì phải trả 400 và đóng kết nối (https://www.rfc-editor.org/rfc/rfc9112#section-6.3).",
          },
          {
            cells: ["Proxy chuẩn hoá trước khi chuyển tiếp", "Proxy bỏ `Content-Length` khi có `Transfer-Encoding`, rồi gửi một độ dài duy nhất."],
            why: "RFC 9112: intermediary chọn chuyển tiếp message có cả hai header thì phải xoá `Content-Length` và xử lý `Transfer-Encoding` trước khi gửi tiếp (https://www.rfc-editor.org/rfc/rfc9112#section-6.3).",
          },
          {
            cells: ["HTTP/2 tới tận back-end", "Không hạ HTTP/2 xuống HTTP/1.1 giữa các tầng."],
            why: "PortSwigger khuyên dùng HTTP/2 end to end; nếu buộc phải hạ cấp thì kiểm request đã viết lại, từ chối xuống dòng trong header, dấu hai chấm trong tên header (https://portswigger.net/web-security/request-smuggling). RFC 9113 buộc intermediary kiểm field trước khi dịch sang phiên bản HTTP khác (https://www.rfc-editor.org/rfc/rfc9113#section-10.3).",
          },
          {
            cells: ["ALB `routing.http.desync_mitigation_mode`", "Mặc định `defensive`: chặn request mức Severe, đóng kết nối với Ambiguous."],
            why: "ALB phân loại request thành Compliant, Acceptable, Ambiguous, Severe theo RFC 7230 bằng thư viện http_desync_guardian. `monitor` cho qua tất cả; `defensive` chặn Severe bằng 400, Ambiguous vẫn route nhưng đóng kết nối client và target; `strictest` chỉ nhận Compliant (https://docs.aws.amazon.com/elasticloadbalancing/latest/application/edit-load-balancer-attributes.html#desync-mitigation-mode).",
          },
          {
            cells: ["ALB `routing.http.drop_invalid_header_fields.enabled`", "Bật để ALB bỏ header không hợp lệ thay vì chuyển cho target."],
            why: "Mặc định là `false`, tức header không hợp lệ được route tới target (https://docs.aws.amazon.com/elasticloadbalancing/latest/APIReference/API_LoadBalancerAttribute.html). AWS không gọi đây là biện pháp chống desync; đặt ở đây là suy luận: bớt header lệch chuẩn thì bớt chỗ cho hai tầng hiểu khác nhau.",
          },
        ],
      },
      points: [
        {
          t: "**Theo dõi metric trước khi siết**: `DesyncMitigationMode_NonCompliant_Request_Count` đếm request lệch RFC 7230 trên ALB.",
          why: "Access log của ALB ghi phân loại của từng request kèm mã lý do nếu không đạt chuẩn (https://docs.aws.amazon.com/elasticloadbalancing/latest/application/edit-load-balancer-attributes.html#desync-mitigation-mode). Xem log trước rồi mới chuyển sang `strictest` để không chặn nhầm client thật.",
        },
        {
          t: "**Đóng kết nối khi lỗi**: back-end gặp exception ở tầng server thì bỏ kết nối thay vì dùng tiếp.",
          why: "PortSwigger khuyên không bao giờ giả định request không có body và bỏ kết nối khi có exception ở tầng server (https://portswigger.net/web-security/request-smuggling). Byte còn sót trong buffer có thể bị đọc thành request sau. Tắt connection reuse tới back-end giúp với một số kiểu tấn công nhưng không chặn được request tunnelling.",
        },
      ],
    },
  ],
  tips: [
    "Hỏi request smuggling: nói gốc là hai tầng đếm độ dài khác nhau, kể CL.TE, TE.CL, rồi cách chặn request mơ hồ.",
  ],
  cards: [
    ["Vì sao request smuggling cần một proxy đứng trước?", "Lỗi nằm ở chỗ hai bên parse cùng byte khác nhau trên kết nối dùng chung; một server đơn lẻ không có bên thứ hai để lệch."],
    ["Dùng HTTP/2 với client có hết smuggling không?", "Không, nếu proxy hạ xuống HTTP/1.1 khi gọi back-end; H2.CL và H2.TE khai thác bước viết lại đó."],
    ["ALB mặc định xử lý request mơ hồ thế nào?", "Chế độ `defensive`: vẫn route request Ambiguous nhưng đóng kết nối client và target, chặn hẳn request Severe."],
  ],
});
