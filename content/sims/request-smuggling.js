BK.sim({
  id: "request-smuggling",
  title: "Request smuggling CL.TE: phần thừa thành đầu request của người khác",
  topics: ["sec-request-smuggling"],
  scenario: "Kẻ tấn công gửi một `POST /` có cả `Content-Length` lẫn `Transfer-Encoding: chunked` qua proxy, ngay sau đó người dùng B gửi `GET /home` trên cùng kết nối keep-alive tới back-end.",
  context: "Front-end cắt luồng byte theo `Content-Length`, back-end cắt theo chunked, và hai bên dùng chung một kết nối keep-alive cho nhiều người dùng (https://portswigger.net/web-security/request-smuggling). RFC 9112 cho server từ chối request có cả hai header và buộc đóng kết nối sau khi trả lời (https://www.rfc-editor.org/rfc/rfc9112#section-6.1).",
  nodes: [
    { id: "atk", x: 110, y: 60, label: "Kẻ tấn công" },
    { id: "ub", x: 110, y: 230, label: "Người dùng B", s: "cookie của B" },
    { id: "fe", x: 400, y: 145, label: "Front-end proxy", w: 150, s: "chặn path /admin" },
    { id: "be", x: 690, y: 145, label: "Back-end", s: "đọc chunked" },
  ],
  links: [["atk", "fe"], ["ub", "fe"], ["fe", "be"]],
  h: 290,
  variants: [
    {
      name: "CL.TE: front-end đọc CL, back-end đọc TE",
      steps: [
        {
          note: "Kẻ tấn công gửi `POST /` mà `Content-Length` bao cả chunk `0` lẫn `GET /admin` giấu phía sau.",
          msgs: [["atk", "fe", "POST / · CL + TE chunked", "warn"]],
          set: { atk: "giấu GET /admin" },
          detail: "Body là `0\\r\\n\\r\\n` theo sau là `GET /admin HTTP/1.1` và header dở `X: `. RFC 9112 nói message có cả hai header có thể là dấu hiệu smuggling (https://www.rfc-editor.org/rfc/rfc9112#section-6.3).",
        },
        {
          note: "Front-end đọc theo `Content-Length`, chỉ thấy `POST /` hợp lệ và chuyển tiếp nguyên body.",
          msgs: [["fe", "be", "POST / (cả body)"]],
          set: { fe: "thấy POST /: cho qua" },
          detail: "Kiểm tra path ở front-end không thấy `/admin` vì request giấu nằm trong body.",
        },
        {
          note: "Back-end đọc chunked, dừng ở chunk `0`, trả lời `POST /` và để `GET /admin` lại trong buffer kết nối.",
          msgs: [["be", "fe", "200 cho POST /", "ok"], ["fe", "atk", "200", "ok"]],
          set: { be: "buffer: GET /admin, X:" },
          bad: ["be"],
          detail: "Back-end cho `Transfer-Encoding` thắng `Content-Length` như RFC 9112 §6.3 (https://www.rfc-editor.org/rfc/rfc9112#section-6.3), nhưng không đóng kết nối sau khi trả lời như §6.1 bắt buộc, nên phần thừa còn nằm lại trong buffer. Front-end đọc theo `Content-Length` cũng sai chuẩn.",
        },
        {
          note: "B gửi `GET /home` qua cùng kết nối, back-end ghép nó sau phần giấu và chạy `GET /admin` với cookie của B.",
          msgs: [["ub", "fe", "GET /home, cookie B"], ["fe", "be", "GET /home, cookie B"], ["be", "fe", "response của /admin", "err"], ["fe", "ub", "response của /admin", "err"]],
          set: { be: "chạy GET /admin (B)", ub: "nhận nhầm response" },
          bad: ["be", "ub"],
          detail: "Dòng `GET /home` bị nuốt vào giá trị header `X:`, còn các header phía sau như cookie của B vẫn được giữ. Hậu quả gồm vượt kiểm soát ở front-end, lấy request của người khác kèm cookie, đầu độc cache (https://portswigger.net/web-security/request-smuggling/exploiting).",
          lesson: "Hai tầng đếm độ dài body khác nhau trên một kết nối dùng chung thì byte thừa của người này thành request của người sau.",
        },
      ],
    },
    {
      name: "Front-end từ chối framing mơ hồ",
      steps: [
        {
          note: "Kẻ tấn công gửi đúng request cũ có cả `Content-Length` lẫn `Transfer-Encoding: chunked`.",
          msgs: [["atk", "fe", "POST / · CL + TE chunked", "warn"]],
          set: { fe: "kiểm framing", atk: "giấu GET /admin" },
        },
        {
          note: "Front-end thấy cả hai header nên trả **400** và đóng kết nối, không chuyển gì tới back-end.",
          msgs: [["fe", "atk", "400 Bad Request, đóng", "err"]],
          set: { fe: "CL + TE: 400, đóng" },
          good: ["fe"],
          detail: "Cách khác là chuẩn hoá: intermediary xoá `Content-Length`, xử lý `Transfer-Encoding` rồi mới chuyển tiếp với một độ dài duy nhất (https://www.rfc-editor.org/rfc/rfc9112#section-6.3). ALB có `routing.http.desync_mitigation_mode`, mặc định `defensive`; chế độ `strictest` chặn mọi request không theo RFC 7230 (https://docs.aws.amazon.com/elasticloadbalancing/latest/application/edit-load-balancer-attributes.html#desync-mitigation-mode).",
        },
        {
          note: "B gửi `GET /home` và nhận đúng trang của mình vì buffer kết nối tới back-end sạch.",
          msgs: [["ub", "fe", "GET /home, cookie B"], ["fe", "be", "GET /home, cookie B"], ["be", "fe", "200 /home", "ok"], ["fe", "ub", "200 /home", "ok"]],
          set: { be: "buffer sạch", ub: "nhận /home" },
          good: ["be", "ub"],
          lesson: "Mọi hop phải thống nhất một độ dài; request có framing mơ hồ thì trả 400 và đóng kết nối thay vì đoán.",
        },
      ],
    },
  ],
});
