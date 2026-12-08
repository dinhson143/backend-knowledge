BK.topic({
  id: "api-design",
  track: "sd",
  section: "sd-core",
  title: "API Design",
  goal: "Chọn REST, GraphQL hay gRPC và thiết kế endpoint, pagination",
  needs: ["networking"],
  tldr: {
    t: "**REST** là mặc định. GraphQL khi nhiều loại client cần dữ liệu khác nhau. **gRPC** cho service-to-service cần tốc độ, type safety, streaming.",
    why: "REST dựa trên HTTP nên CDN, browser, cache hiểu sẵn. GraphQL cho client tự chọn field; gRPC đáng giá khi bạn kiểm soát cả hai đầu.",
  },
  story: {
    problem: "API là hợp đồng: đổi sau khi app mobile phát hành là làm hỏng bản đang chạy trên máy user.",
    idea: "Chọn kiểu API theo người dùng nó, rồi áp quy ước sẵn: resource, method, status code, pagination, versioning, idempotency.",
    tradeoff: "REST hay fetch thừa/thiếu, GraphQL khó cache và dễ N+1, gRPC khó dùng từ browser.",
  },
  table: {
    head: ["Kiểu", "Chọn khi", "Điểm yếu"],
    rows: [
      {
        cells: ["REST", "Mặc định cho public API", "Fetch thừa/thiếu, nhiều round-trip"],
        why: "GET cache được ở CDN/browser. Nhưng mỗi endpoint trả shape cố định: cần 3 field vẫn nhận 30, cần 3 resource thì gọi 3 lần.",
      },
      {
        cells: ["GraphQL", "Nhiều client cần shape khác nhau", "N+1, khó cache, server phức tạp"],
        why: "Mọi query qua một `POST /graphql` nên khó cache theo URL. Resolve từng field riêng nên 50 event gọi `venue` 50 lần; **DataLoader** gom thành một `WHERE id IN (...)`.",
      },
      {
        cells: ["RPC / gRPC", "Service-to-service, cần tốc độ, streaming", "Khó debug tay, browser hỗ trợ kém"],
        why: "Protobuf nhị phân và HTTP/2 multiplex nên nhanh; client sinh từ schema nên sai kiểu lỗi lúc compile. Browser cần proxy gRPC-Web.",
      },
    ],
  },
  points: [
    {
      t: "**Resource + method** — URL là danh từ số nhiều (`/events/{id}/bookings`), hành động nằm ở GET, POST, PUT, PATCH, DELETE.",
      why: "GET an toàn nên cache được, PUT/DELETE idempotent nên retry được, POST thì không. Path định danh, query param để lọc, body chứa dữ liệu tạo/sửa. Sửa một phần: xem Partial Update: PATCH & Update Mask.",
    },
    {
      t: "**Status code** — 5xx (nhất là 503) retry được; 4xx không retry, trừ 408 và 429. Đừng trả `200` kèm `{\"error\": ...}`.",
      why: "Client và proxy đọc status code để quyết định retry, nên lỗi bọc trong `200` sẽ bị coi là thành công. 429 và 503 thường kèm `Retry-After` (https://www.rfc-editor.org/rfc/rfc9110#section-15, RFC 6585 §4). 401 và 403: xem Authentication & Authorization.",
    },
    {
      t: "+ Việc dài trả **`202 Accepted`** kèm URL trạng thái để client poll. Sửa đồng thời dùng **ETag** + `If-Match`, bản đã đổi thì `412`.",
      why: "202 không giữ kết nối tới khi việc xong (https://www.rfc-editor.org/rfc/rfc9110#section-15.3.3). `If-Match` chặn lost update: ghi đè bản người khác vừa sửa (https://www.rfc-editor.org/rfc/rfc9110#section-13.1.1).",
    },
    {
      t: "**Pagination** — offset (`?offset=20&limit=10`) chậm khi offset lớn và lệch khi có item mới; **cursor** (`?cursor=<id>`) ổn định, hợp infinite scroll.",
      why: "`OFFSET 10000` buộc DB đọc rồi bỏ 10000 dòng. Cursor dùng `WHERE id < :cursor` đi thẳng vào index và neo theo item.",
    },
    {
      t: "**Versioning** — URL `/v1/events` phổ biến, dễ thấy; hoặc header tự đặt / media type. Không có header chuẩn riêng cho version.",
      why: "Client cũ (app chưa update) vẫn gọi API cũ, nên thay đổi phá vỡ phải ra version mới chạy song song.",
    },
    {
      t: "**Security** — API key cho máy gọi máy; JWT trong **HttpOnly cookie** + SameSite cho web; RBAC phân quyền; rate limit theo user, IP, endpoint.",
      why: "HttpOnly nên JavaScript không đọc được token khi bị XSS. Thiếu rate limit thì một client retry vòng lặp cũng đủ làm sập service.",
    },
    {
      t: "+ **Idempotency** — POST tạo đơn/thanh toán nhận `Idempotency-Key` để retry an toàn.",
      why: "Timeout thì client không biết đơn đã tạo chưa. Server lưu key kèm kết quả lần đầu, request trùng key nhận lại kết quả cũ.",
    },
  ],
  tips: [
    {
      t: "Lấy `userId` từ token, đừng lấy từ body/path cho hành động của chính user.",
      why: "Token do server ký nên không giả được. Đổi id trong body thành của người khác là đọc được dữ liệu của họ (IDOR).",
    },
  ],
  cards: [
    [
      "GraphQL N+1 là gì, giải thế nào?",
      "Mỗi resolver con gọi DB riêng: 1 query cha + N query con. DataLoader gom key trong một tick thành 1 query `WHERE id IN (...)`.",
    ],
    [
      "Vì sao retry PUT an toàn còn POST thì không?",
      "PUT idempotent: gửi lại cùng body cho cùng trạng thái. POST tạo mới mỗi lần, nên retry cần `Idempotency-Key` để server trả lại kết quả cũ.",
    ],
    [
      "Khi nào chọn gRPC thay REST?",
      "Service-to-service nội bộ cần hiệu năng, type safety qua generated client, hoặc streaming 2 chiều.",
    ],
  ],
});
