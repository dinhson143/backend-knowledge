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
      t: "**ETag + `If-Match`** chống lost update: chỉ ghi khi bản trên server chưa đổi, sai thì **412** (https://www.rfc-editor.org/rfc/rfc9110#section-13.1.1).",
      why: "Hai người cùng sửa từ một bản thì người ghi sau đè mất thay đổi của người trước. ETag là optimistic locking qua HTTP.",
    },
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
