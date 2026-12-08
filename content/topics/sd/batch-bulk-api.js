BK.topic({
  id: "batch-bulk-api",
  track: "sd",
  section: "sd-core",
  title: "Batch & Bulk API",
  goal: "Thiết kế endpoint gom nhiều thao tác, trả kết quả từng phần tử và retry an toàn",
  needs: ["api-design"],
  tldr: {
    t: "**Batch API** gom nhiều thao tác vào một request để bớt round trip. Cần chọn: **atomic hay partial success**, cách báo kết quả từng phần tử, và **giới hạn** số phần tử, kích thước.",
    why: "Microsoft Graph gom tới 20 request vào một lần gọi `$batch` để giảm độ trễ mạng (https://learn.microsoft.com/en-us/graph/json-batching). DynamoDB `BatchWriteItem` nhận tới 25 thao tác put hoặc delete, tối đa 16 MB mỗi lần gọi (https://docs.aws.amazon.com/amazondynamodb/latest/APIReference/API_BatchWriteItem.html).",
  },
  story: {
    problem: "Client import 10.000 contact bằng 10.000 request: chậm vì round trip, và lỗi giữa chừng thì không biết dòng nào đã ghi.",
    idea: "Gửi theo lô có giới hạn, server trả kết quả cho từng phần tử, client chỉ gửi lại phần tử lỗi.",
    tradeoff: "Client phải đọc kết quả từng phần tử; mã HTTP của cả lô không còn nói đủ thành công hay thất bại.",
  },
  diagrams: [
    {
      src: "content/svg/batch-bulk-api-seq.svg",
      caption: "Một lô ba contact: server kiểm cả lô, chạy từng phần tử, trả 200 với kết quả 201, 400, 429 theo từng phần tử; client chỉ gửi lại phần tử bị throttle.",
      source: "https://docs.aws.amazon.com/amazondynamodb/latest/APIReference/API_BatchWriteItem.html",
    },
  ],
  table: {
    head: ["Kiểu", "Lỗi một phần tử thì sao", "Ví dụ chính thức"],
    rows: [
      {
        cells: ["Atomic", "Cả lô thất bại, không phần tử nào được ghi.", "Batch create đồng bộ theo Google AIP-233."],
        why: "AIP-233 yêu cầu batch create đồng bộ phải atomic; batch bất đồng bộ được phép partial success khi request đặt `return_partial_success` (https://google.aip.dev/233). Atomic dễ hiểu cho client nhưng một phần tử xấu chặn cả lô.",
      },
      {
        cells: ["Partial success, mảng kết quả", "Phần tử khác vẫn chạy; response liệt kê phần tử lỗi.", "SQS `SendMessageBatch`, DynamoDB `BatchWriteItem`."],
        why: "SQS trả hai danh sách `Successful` và `Failed`, và khuyên kiểm lỗi từng phần tử kể cả khi nhận HTTP 200 (https://docs.aws.amazon.com/AWSSimpleQueueService/latest/APIReference/API_SendMessageBatch.html). DynamoDB trả phần tử chưa xử lý trong `UnprocessedItems`, cùng dạng với request để gửi lại thẳng.",
      },
      {
        cells: ["Partial success, 207 Multi-Status", "Response 207 chứa status riêng cho từng resource.", "WebDAV theo RFC 4918."],
        why: "RFC 4918 định nghĩa 207 là trạng thái cho nhiều thao tác độc lập; người nhận phải đọc body để biết thành công hay thất bại. Mã 207 dùng được cả khi thành công, thành công một phần lẫn thất bại (https://www.rfc-editor.org/rfc/rfc4918#section-13). Body mặc định là XML; dùng 207 cho JSON API là quy ước riêng, không có trong RFC.",
      },
    ],
  },
  sections: [
    {
      title: "Xử lý một lô ở server",
      flow: true,
      points: [
        {
          t: "**Kiểm cả lô trước** — quá số phần tử, quá kích thước hoặc trùng id thì từ chối cả lô bằng 4xx.",
          why: "DynamoDB từ chối cả lô khi quá 25 thao tác, quá 16 MB, một item quá 400 KB, hoặc hai thao tác trên cùng một item (https://docs.aws.amazon.com/amazondynamodb/latest/APIReference/API_BatchWriteItem.html). SQS trả `BatchEntryIdsNotDistinct` khi hai entry cùng `Id`.",
        },
        {
          t: "**Tra idempotency key của lô** — key đã thấy thì trả lại response đã lưu, không chạy lại.",
          why: "Header `Idempotency-Key` đang là Internet-Draft của IETF (bản -09), chưa thành RFC (https://datatracker.ietf.org/doc/draft-ietf-httpapi-idempotency-key-header/). Draft khuyên trả 422 khi key cũ đi với payload khác, 409 khi request cùng key còn đang chạy. Xem Idempotency.",
        },
        {
          t: "**Chạy từng phần tử** — gắn kết quả với `id` hoặc chỉ số của phần tử trong request.",
          why: "Microsoft Graph có thể trả response khác thứ tự request, nên mỗi request phải có `id` để ghép (https://learn.microsoft.com/en-us/graph/json-batching). Elasticsearch `_bulk` trả `items` theo đúng thứ tự gửi và đặt `errors: true` khi có thao tác lỗi (https://www.elastic.co/docs/api/doc/elasticsearch/operation/operation-bulk).",
        },
        {
          t: "**Trả kết quả** — lô hợp lệ thì trả 200 hoặc 207 kèm mảng kết quả, lỗi nằm trong từng phần tử.",
          why: "Graph trả 400 khi lô sai định dạng và 200 khi parse được; 200 không có nghĩa từng request bên trong thành công (https://learn.microsoft.com/en-us/graph/json-batching). Request phụ thuộc request đã lỗi qua `dependsOn` nhận 424 Failed Dependency.",
        },
      ],
    },
    {
      title: "Handler partial success (Python, chạy được)",
      code: {
        lang: "python",
        lines: [
          "MAX_ITEMS = 100",
          "store, seen = {}, {}",
          "",
          "def create_one(item):",
          "    if \"email\" not in item:",
          "        return 400, {\"error\": \"thiếu email\"}",
          "    store[item[\"email\"]] = item",
          "    return 201, {\"id\": item[\"email\"]}",
          "",
          "def handle_batch(key, items):",
          "    if len(items) > MAX_ITEMS:",
          ["        return 413, None", "Quá giới hạn thì từ chối cả lô."],
          "    if key in seen:",
          ["        return 200, seen[key]", "Retry cùng key: trả lại kết quả cũ."],
          "    results = []",
          "    for i, item in enumerate(items):",
          "        status, body = create_one(item)",
          ["        results.append({\"index\": i, \"status\": status, **body})", "Kết quả gắn chỉ số phần tử."],
          "    resp = {\"results\": results}",
          "    seen[key] = resp",
          "    return 200, resp",
          "",
          "status, resp = handle_batch(\"k1\", [{\"email\": \"a@x\"}, {\"name\": \"b\"}])",
          ["print(status, [r[\"status\"] for r in resp[\"results\"]])", "In: 200 [201, 400]"],
          "assert resp[\"results\"][1][\"status\"] == 400",
          "again = handle_batch(\"k1\", [{\"email\": \"a@x\"}, {\"name\": \"b\"}])",
          "assert again[1] is resp",
          "assert handle_batch(\"k2\", [{}] * 101)[0] == 413",
        ],
      },
    },
  ],
  points: [
    {
      t: "**Client chỉ gửi lại phần tử lỗi tạm thời**, kèm exponential backoff; lỗi 4xx của phần tử thì sửa dữ liệu, không retry.",
      why: "AWS khuyên mạnh dùng exponential backoff khi gửi lại `UnprocessedItems`, vì gửi ngay thì các thao tác vẫn bị throttle (https://docs.aws.amazon.com/amazondynamodb/latest/APIReference/API_BatchWriteItem.html). SQS gắn `SenderFault` vào từng entry lỗi, cho biết lỗi do phía gọi hay không (https://docs.aws.amazon.com/AWSSimpleQueueService/latest/APIReference/API_BatchResultErrorEntry.html).",
    },
    {
      t: "**Giới hạn lô theo cả số phần tử lẫn byte**, và ghi giới hạn vào tài liệu API.",
      why: "SQS giới hạn 10 message và 1 MiB tổng payload mỗi lô (https://docs.aws.amazon.com/AWSSimpleQueueService/latest/APIReference/API_SendMessageBatch.html). Elasticsearch giới hạn request HTTP 100 MB mặc định và nói không có số thao tác đúng cho mọi workload, phải đo. AIP-233 yêu cầu ghi số request tối đa trong comment của trường `requests`.",
    },
    {
      t: "**Rate limit tính theo phần tử**, không theo số lần gọi batch.",
      why: "Microsoft Graph đánh giá từng request trong lô theo giới hạn throttling riêng, request vượt giới hạn nhận 429 (https://learn.microsoft.com/en-us/graph/json-batching). Suy luận: tính theo lần gọi thì một lô lớn lách được rate limit. Xem Rate Limiting.",
    },
    {
      t: "**Batch không thay transaction**: `BatchWriteItem` atomic từng item, không atomic cả lô.",
      why: "Mỗi `PutItem`, `DeleteItem` trong lô là atomic, còn cả lô thì không (https://docs.aws.amazon.com/amazondynamodb/latest/APIReference/API_BatchWriteItem.html). Cần tất cả hoặc không thì dùng API transaction riêng hoặc thiết kế atomic như AIP-233.",
    },
  ],
  tips: [
    "Thiết kế bulk import: nói giới hạn lô, atomic hay partial, kết quả gắn id từng phần tử, idempotency key và retry phần lỗi.",
  ],
  cards: [
    ["Batch trả HTTP 200, client đã yên tâm chưa?", "Chưa. Với partial success, 200 chỉ nghĩa là lô hợp lệ; client phải đọc status của từng phần tử trong body."],
    ["207 Multi-Status được định nghĩa ở đâu và body mặc định là gì?", "RFC 4918 (WebDAV); body mặc định là XML với phần tử gốc `multistatus`, mỗi `response` có status riêng."],
    ["Vì sao kết quả batch phải gắn id hoặc chỉ số phần tử?", "Server có thể trả khác thứ tự, như Microsoft Graph; không có id thì client không biết phần tử nào lỗi để gửi lại."],
  ],
});
