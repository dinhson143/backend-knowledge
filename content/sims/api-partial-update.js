BK.sim({
  id: "api-partial-update",
  title: "Hai client cùng PATCH: lost update và If-Match",
  topics: ["api-partial-update"],
  scenario: "Client A và B cùng đọc user 42 ở ETag `v7` rồi mỗi bên thêm một tag bằng JSON Merge Patch; xem tag nào còn lại.",
  context: "JSON Merge Patch (`application/merge-patch+json`) thay **cả mảng** và đọc `null` là xoá field (https://www.rfc-editor.org/rfc/rfc7396). **ETag** là nhãn phiên bản server gửi kèm response; client gửi lại nó trong `If-Match` để chỉ ghi khi resource chưa đổi (https://www.rfc-editor.org/rfc/rfc9110#section-13.1.1). Theo dõi dưới DB: ETag và mảng `tags`.",
  nodes: [
    { id: "A", x: 100, y: 65, label: "Client A" },
    { id: "B", x: 100, y: 235, label: "Client B" },
    { id: "api", x: 390, y: 150, label: "API" },
    { id: "db", x: 680, y: 150, label: "DB: user 42", w: 150, s: "v7 · tags=[dev]" },
  ],
  variants: [
    {
      name: "PATCH không điều kiện",
      steps: [
        {
          note: "A và B cùng `GET /users/42`, đều nhận `tags=[dev]` và `ETag: \"v7\"`.",
          msgs: [{ par: [["A", "api", "GET /users/42"], ["B", "api", "GET /users/42"]] }, { par: [["api", "A", "200 · v7", "ok"], ["api", "B", "200 · v7", "ok"]] }],
          set: { A: "bản v7 · [dev]", B: "bản v7 · [dev]" },
          detail: "Hai người mở cùng màn hình sửa user. Mỗi client giữ một bản sao `v7` trong bộ nhớ và sẽ sửa trên bản sao đó.",
        },
        {
          note: "A gửi Merge Patch `{tags:[dev,vip], nickname:null}`, **không** kèm `If-Match`.",
          msgs: [["A", "api", "PATCH tags, nickname"], ["api", "db", "ghi tags, xoá nickname"], ["api", "A", "200 · v8", "ok"]],
          set: { db: "v8 · tags=[dev,vip]", A: "đã thêm vip" },
          detail: "Mảng không sửa được từng phần tử, nên A phải gửi cả mảng mới `[dev,vip]`. `nickname: null` nghĩa là **xoá** field `nickname`, không phải gán giá trị `null` (https://www.rfc-editor.org/rfc/rfc7396).",
        },
        {
          note: "B thêm `beta` trên bản cũ và gửi `{tags:[dev,beta]}`, cũng không có `If-Match`.",
          msgs: [["B", "api", "PATCH tags=[dev,beta]", "warn"]],
          set: { B: "gửi từ bản v7", api: "không kiểm phiên bản" },
          detail: "B không biết A vừa ghi. Request không có điều kiện nào, nên API không có cách nào biết B đang sửa trên bản `v7` đã cũ.",
        },
        {
          note: "API áp patch: mảng `tags` bị **thay cả mảng**, `vip` của A mất.",
          msgs: [["api", "db", "ghi tags=[dev,beta]", "err"], ["api", "B", "200 · v9", "ok"]],
          set: { db: "v9 · tags=[dev,beta]", B: "đã thêm beta" },
          bad: ["db"],
          detail: "Cả hai request đều nhận `200`, không ai thấy lỗi. RFC 5789 cảnh báo va chạm giữa các PATCH có thể **nguy hiểm hơn** va chạm giữa các PUT (https://www.rfc-editor.org/rfc/rfc5789).",
        },
        {
          note: "A tải lại trang và thấy `vip` biến mất dù đã nhận `200`.",
          msgs: [["A", "api", "GET /users/42"], ["api", "A", "200 · v9 · [dev,beta]", "err"]],
          set: { A: "mất vip" },
          bad: ["A"],
          detail: "Đây là lỗi **lost update**: lần ghi sau đè lần ghi trước mà không bên nào được báo. RFC 9110 nêu đúng tên lỗi này khi giải thích vì sao có `If-Match` (https://www.rfc-editor.org/rfc/rfc9110#section-13.1.1).",
          lesson: "PATCH không kèm điều kiện thì bản sao cũ vẫn ghi được; Merge Patch thay cả mảng nên thay đổi của người ghi trước mất im lặng.",
        },
      ],
    },
    {
      name: "PATCH kèm If-Match",
      steps: [
        {
          note: "A và B cùng `GET /users/42`, đều nhận `tags=[dev]` và `ETag: \"v7\"`.",
          msgs: [{ par: [["A", "api", "GET /users/42"], ["B", "api", "GET /users/42"]] }, { par: [["api", "A", "200 · v7", "ok"], ["api", "B", "200 · v7", "ok"]] }],
          set: { A: "bản v7 · [dev]", B: "bản v7 · [dev]" },
          detail: "Lần này mỗi client lưu thêm ETag `v7` để gửi lại khi ghi. RFC 5789 khuyên dùng **strong ETag** trong `If-Match` cho PATCH (https://www.rfc-editor.org/rfc/rfc5789).",
        },
        {
          note: "A gửi `PATCH` kèm `If-Match: \"v7\"`; ETag hiện tại là `v7` nên khớp.",
          msgs: [["A", "api", "PATCH · If-Match v7"], ["api", "db", "v7 khớp · ghi"], ["api", "A", "200 · v8", "ok"]],
          set: { db: "v8 · tags=[dev,vip]", A: "đã thêm vip · v8", api: "so ETag trước khi ghi" },
          good: ["A"],
          detail: "Server phải kiểm `If-Match` **trước** khi thực hiện method, bằng phép so sánh mạnh (strong comparison): hai ETag phải giống hệt (https://www.rfc-editor.org/rfc/rfc9110#section-13.1.1). Response trả ETag mới `v8` để A sửa tiếp.",
        },
        {
          note: "B gửi `PATCH` kèm `If-Match: \"v7\"`, nhưng DB đã ở `v8`: server trả **412**.",
          msgs: [["B", "api", "PATCH · If-Match v7", "warn"], ["api", "db", "v7 ≠ v8 · không ghi"], ["api", "B", "412 Precondition Failed", "err"]],
          set: { B: "nhận 412", db: "v8 · tags=[dev,vip]" },
          good: ["db"],
          detail: "Điều kiện sai thì server **không được** thực hiện method và có thể báo bằng `412 Precondition Failed` (https://www.rfc-editor.org/rfc/rfc9110#section-13.1.1). Từ đó suy ra một điều về cách cài đặt (không phải câu chữ của RFC): việc kiểm và việc ghi nên gộp thành một thao tác nguyên tử ở DB, ví dụ minh hoạ là `UPDATE … WHERE version = 7`. Nếu tách thành hai bước (đọc version rồi mới ghi) thì vẫn còn khe hở để hai request cùng qua bước kiểm trước khi bên nào kịp ghi.",
        },
        {
          note: "B `GET` lại, thấy `tags=[dev,vip]` ở `v8`.",
          msgs: [["B", "api", "GET /users/42"], ["api", "B", "200 · v8 · [dev,vip]", "ok"]],
          set: { B: "bản v8 · [dev,vip]" },
          detail: "`412` báo bản của B đã cũ, nên B lấy lại trạng thái mới nhất thay vì đoán. Giao diện có thể hiện cho người dùng thấy A vừa thêm `vip`.",
        },
        {
          note: "B gộp thay đổi thành `[dev,vip,beta]` và gửi lại với `If-Match: \"v8\"`.",
          msgs: [["B", "api", "PATCH · If-Match v8"], ["api", "db", "v8 khớp · ghi"], ["api", "B", "200 · v9", "ok"]],
          set: { db: "v9 · [dev,vip,beta]", B: "đã thêm beta · v9" },
          good: ["db", "B"],
          detail: "Cả `vip` và `beta` đều còn. Google API làm tương tự bằng field `etag` trong request Update và trả lỗi `ABORTED` khi etag không khớp (https://google.aip.dev/134).",
          lesson: "Gửi `If-Match` với ETag đã đọc thì bản sao cũ nhận `412` thay vì ghi đè; client đọc lại, gộp rồi gửi lại.",
        },
      ],
    },
  ],
});
