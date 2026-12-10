BK.topic({
  id: "net-http-semantics",
  track: "cs",
  section: "cs-net",
  title: "HTTP Semantics",
  goal: "Chọn method, status code, header cache đúng nghĩa",
  needs: ["networking"],
  tldr: {
    t: "Method nói **gọi lại có an toàn không**. Status code nói **ai sai, làm gì tiếp**. Header cache và ETag giúp không tải lại, không ghi đè nhau.",
    why: "Proxy, cache và client retry dựa vào các nghĩa này. Dùng sai thì retry làm trùng đơn, cache trả dữ liệu riêng tư.",
  },
  story: {
    problem: "Client retry một POST tạo đơn khi timeout, user bị trừ tiền hai lần.",
    idea: "Chọn method theo nghĩa; thao tác không idempotent thì thêm idempotency key.",
    tradeoff: "Phải thiết kế URL và payload theo tài nguyên, không theo hành động tuỳ ý.",
  },
  diagrams: [
    {
      src: "content/svg/net-http-semantics-etag-if-match.svg",
      caption: "Hai người cùng sửa từ ETag \"v1\": người ghi sau nhận 412 thay vì đè mất thay đổi của người ghi trước.",
      source: "https://www.rfc-editor.org/rfc/rfc9110#section-13.1.1",
    },
  ],
  table: {
    head: ["Method", "Safe", "Idempotent", "Dùng cho"],
    rows: [
      ["GET, HEAD", "Có", "Có", "Đọc"],
      {
        cells: ["PUT", "Không", "Có", "Thay toàn bộ tài nguyên"],
        why: "Gửi lại cùng một PUT cho cùng kết quả, nên client và proxy được retry (https://www.rfc-editor.org/rfc/rfc9110#section-9.2.2).",
      },
      ["DELETE", "Không", "Có", "Xoá"],
      {
        cells: ["POST", "Không", "Không", "Tạo mới, lệnh tuỳ ý"],
        why: "Gửi lại có thể tạo bản ghi thứ hai. Cần idempotency key nếu muốn retry an toàn.",
      },
      {
        cells: ["PATCH", "Không", "Không", "Sửa một phần"],
        why: "Patch như \"tăng 1\" cho kết quả khác mỗi lần gọi (https://www.rfc-editor.org/rfc/rfc5789).",
      },
    ],
  },
  points: [
    "**Safe** (chỉ đọc) gồm GET, HEAD, OPTIONS, TRACE; **idempotent** gồm các method safe cộng PUT, DELETE (https://www.rfc-editor.org/rfc/rfc9110#section-9.2.1).",
    {
      t: "**401 vs 403**: 401 là chưa xác thực, phải kèm `WWW-Authenticate` (https://www.rfc-editor.org/rfc/rfc9110#section-15.5.2). 403 là đã biết bạn là ai nhưng không cho.",
      why: "Đăng nhập lại không đổi được 403. Muốn giấu tài nguyên có tồn tại hay không thì trả 404 thay 403 (https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Status/403).",
    },
    {
      t: "**422**: cú pháp đúng nhưng nội dung không xử lý được; gửi lại y nguyên vẫn lỗi (https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Status/422).",
      why: "400 thì khác: request hỏng cú pháp, như JSON thiếu ngoặc.",
    },
    "**409** xung đột với trạng thái hiện tại (https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Status/409). **429** gửi quá nhiều, có thể kèm `Retry-After` (https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Status/429).",
    {
      t: "**`If-None-Match`** cho conditional GET: ETag khớp thì trả **304** không có body. ETag yếu có tiền tố `W/` (https://www.rfc-editor.org/rfc/rfc9110#section-8.8.3).",
      why: "Client tiết kiệm băng thông, server vẫn kiểm tra được bản mới nhất.",
    },
  ],
  table2Title: "Cache-Control hay dùng",
  table2: {
    head: ["Directive", "Nghĩa"],
    rows: [
      ["`no-store`", "Không cache lưu gì cả"],
      {
        cells: ["`no-cache`", "Được lưu, phải hỏi server trước khi dùng"],
        why: "Nhiều người tưởng `no-cache` là cấm cache; thực ra cấm là `no-store` (https://www.rfc-editor.org/rfc/rfc9111#section-5.2.2.4).",
      },
      ["`max-age=N`", "Tươi trong N giây"],
      {
        cells: ["`private`", "Chỉ cache của một user được lưu"],
        why: "CDN và proxy là shared cache. Response có dữ liệu riêng mà thiếu `private` có thể bị phát cho user khác (https://www.rfc-editor.org/rfc/rfc9111#section-5.2.2.7).",
      },
      ["`s-maxage=N`", "Chỉ cho shared cache, đè `max-age`"],
    ],
  },
  sections: [
    {
      title: "Chống lost update bằng ETag",
      flow: true,
      points: [
        {
          t: "**Cả hai cùng GET** và nhận cùng `ETag: \"v1\"`.",
          why: "ETag là định danh phiên bản của tài nguyên; server đổi ETag mỗi khi nội dung đổi (https://www.rfc-editor.org/rfc/rfc9110#section-8.8.3).",
        },
        {
          t: "**Người đầu PUT kèm `If-Match: \"v1\"`**: khớp, server ghi và trả ETag mới.",
          why: "Server chỉ thực hiện method khi điều kiện `If-Match` đúng (https://www.rfc-editor.org/rfc/rfc9110#section-13.1.1). Không có điều kiện thì PUT luôn ghi đè.",
        },
        {
          t: "**Người sau PUT kèm `If-Match: \"v1\"`**: không khớp, server trả **412** và không ghi.",
          why: "Đây là optimistic locking: không khoá lúc đọc, chỉ kiểm phiên bản lúc ghi. Thiếu bước này thì người ghi sau đè mất thay đổi của người trước.",
        },
        {
          t: "**Người sau GET lại** bản mới, gộp thay đổi rồi ghi với ETag mới.",
          why: "412 là lỗi của client theo nghĩa: gửi lại y nguyên vẫn lỗi. Phải đọc lại phiên bản hiện tại trước khi thử lại.",
        },
      ],
    },
    {
      title: "Tải tiếp bằng Range request",
      intro: "Range request xin một đoạn byte thay vì cả file, nên tải tiếp được sau khi rớt mạng. Tải lên tiếp thì xem bài Resumable upload và presigned URL.",
      flow: true,
      points: [
        {
          t: "**Server báo hỗ trợ** — response đầu tiên có `Accept-Ranges: bytes` và một ETag mạnh (strong ETag, không có tiền tố `W/`).",
          why: "`Accept-Ranges` chỉ là gợi ý: client vẫn được gửi range khi không thấy nó, và không được coi nó là lời hứa cho lần sau, vì request sau có thể qua một proxy khác. Server không hỗ trợ thì có thể gửi `Accept-Ranges: none` (https://www.rfc-editor.org/rfc/rfc9110#section-14.3).",
        },
        {
          t: "**Client xin phần còn thiếu** — đã có 1000 byte đầu thì gửi `Range: bytes=1000-` kèm `If-Range: \"<ETag đã nhận>\"`.",
          why: "Byte đánh số từ 0 và hai đầu đều tính, nên `bytes=0-499` là 500 byte đầu; bỏ số cuối nghĩa là tới hết file, `bytes=-500` là 500 byte cuối (https://www.rfc-editor.org/rfc/rfc9110#section-14.1.2). Range chỉ có nghĩa với GET; method khác thì server phải bỏ qua header này (https://www.rfc-editor.org/rfc/rfc9110#section-14.2).",
        },
        {
          t: "**Server so `If-Range`** — ETag còn khớp thì gửi đoạn được xin; file đã đổi thì bỏ qua `Range` và trả cả file mới với **200**.",
          why: "Thiếu `If-Range`, client có thể ghép 1000 byte của bản cũ với phần đuôi của bản mới thành một file hỏng mà không hay biết. Phép so ở đây là so khớp mạnh (strong comparison): client không được đặt ETag yếu vào `If-Range`, và chỉ dùng ngày `Last-Modified` khi không có ETag (https://www.rfc-editor.org/rfc/rfc9110#section-13.1.5).",
        },
        {
          t: "**Client nhận 206 và đọc `Content-Range`** — ví dụ `Content-Range: bytes 1000-4999/5000` cho biết đoạn nào tới và file dài bao nhiêu.",
          why: "206 Partial Content nghĩa là body chỉ chứa một phần. Server được phép gửi ít hơn phần xin, nên client phải đọc `Content-Range` để biết còn thiếu gì (https://www.rfc-editor.org/rfc/rfc9110#section-15.3.7). Server cũng được bỏ qua `Range` hoàn toàn và trả 200, nên client phải xử lý được cả trường hợp đó.",
        },
      ],
    },
    {
      title: "Range: các trường hợp ngoài đường chính",
      points: [
        {
          t: "**Range vượt kích thước file** thì server nên trả **416 Range Not Satisfiable**, kèm `Content-Range: bytes */<độ dài>` để client biết độ dài thật.",
          why: "Nhiều server trả luôn 200 với cả file thay vì 416, nên client không được dựa vào việc sẽ nhận 416 (https://www.rfc-editor.org/rfc/rfc9110#section-15.5.17).",
        },
        {
          t: "**Xin nhiều đoạn một lúc** (`bytes=0-99,500-599`) thì 206 có body `multipart/byteranges`, mỗi phần mang `Content-Range` riêng.",
          why: "Phần header chung của response không có `Content-Range` (mỗi phần đã mang riêng) để khỏi nhầm với response một đoạn (https://www.rfc-editor.org/rfc/rfc9110#section-15.3.7.2). Server được từ chối hoặc bỏ qua danh sách nhiều đoạn nhỏ, chồng lấn, vì đó là dấu hiệu tấn công từ chối dịch vụ (DoS) (https://www.rfc-editor.org/rfc/rfc9110#section-14.2).",
        },
        {
          t: "**Tải song song từng đoạn**: client mở nhiều kết nối, mỗi kết nối GET một range của cùng một object S3.",
          why: "Tổng throughput (lượng byte tải được mỗi giây) cao hơn so với một request tải cả object, và rớt mạng chỉ phải tải lại đoạn hỏng. Object tải lên bằng multipart upload thì nên GET theo đúng ranh giới part (https://docs.aws.amazon.com/AmazonS3/latest/userguide/optimizing-performance-guidelines.html). CDN cache file lớn theo range thế nào xem bài CDN: push vs pull & dynamic content.",
        },
      ],
    },
  ],
  tips: [
    "Hỏi \"PUT vs PATCH vs POST\": trả lời bằng idempotent hay không và ai được retry.",
  ],
  cards: [
    ["PUT khác PATCH thế nào?", "PUT gửi bản đầy đủ, idempotent. PATCH gửi thay đổi một phần, không đảm bảo idempotent."],
    ["`no-cache` có cấm cache không?", "Không. Được lưu nhưng phải xác nhận lại với server; cấm lưu là `no-store`."],
    ["ETag dùng để làm gì?", "`If-None-Match` để nhận 304 thay vì tải lại; `If-Match` để chặn ghi đè, sai thì 412."],
  ],
});
