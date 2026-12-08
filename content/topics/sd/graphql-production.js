BK.topic({
  id: "graphql-production",
  track: "sd",
  section: "sd-core",
  title: "GraphQL trên production",
  goal: "Chặn N+1, query đắt và lỗi ẩn sau mã 200 khi chạy GraphQL cho nhiều client",
  needs: ["api-design", "api-gateway-bff"],
  tldr: {
    t: "Client tự chọn shape nên server phải tự lo: **DataLoader** chống N+1, **giới hạn độ sâu và chi phí** query, cache theo id thay vì URL, và đọc `errors` trong body thay vì HTTP status.",
    why: "Mọi query đi vào một endpoint và lượng việc do client quyết định, nên rate limit theo request, cache theo URL và giám sát theo status không còn đủ. graphql.org khuyên xếp nhiều lớp phòng thủ chồng lên nhau (https://graphql.org/learn/security/).",
  },
  story: {
    problem: "Một query lồng `posts { author { posts } }` sinh hàng nghìn câu SQL, vượt rate limit theo request và vẫn trả 200.",
    idea: "Gom lời gọi theo tick bằng DataLoader, chấm điểm query trước khi chạy, và giám sát lỗi theo `errors` trong body.",
    tradeoff: "Server phải tự làm batching, cost analysis, cache và giám sát mà REST được HTTP với CDN lo sẵn.",
  },
  diagrams: [
    {
      src: "content/svg/graphql-production-dataloader.svg",
      caption: "DataLoader biến 1 + N câu SQL thành một batch: resolver xin key, hết tick chạy một câu IN, map lại theo thứ tự key, key trùng lấy từ cache của request.",
      source: "https://github.com/graphql/dataloader",
    },
  ],
  sections: [
    {
      title: "DataLoader gom N+1 thành một batch",
      intro: "N+1 là 1 query lấy danh sách rồi N query lấy phần liên quan; mỗi resolver chạy độc lập nên GraphQL sinh N+1 mặc định.",
      flow: true,
      points: [
        {
          t: "**Resolver gọi `load(id)`** — mỗi `Post.author` gọi `authorLoader.load(post.authorId)` và nhận Promise, chưa query gì.",
          why: "Resolver của từng post không biết các post khác, nên không tự gom được. DataLoader tách việc xin key khỏi việc đọc dữ liệu (https://github.com/graphql/dataloader).",
        },
        {
          t: "**Hết tick, batch chạy một lần** — DataLoader gọi batch function với mọi key đã xin, thành một `WHERE id IN (...)`.",
          why: "README của DataLoader ghi nó gom mọi lời gọi `load` trong cùng một frame thực thi, tức một tick của event loop (https://github.com/graphql/dataloader). Cache memo làm key trùng chỉ tới batch function một lần.",
        },
        {
          t: "**Trả mảng đúng thứ tự key** — phần tử thứ i của kết quả phải ứng với key thứ i.",
          why: "Batch function phải trả mảng cùng độ dài và cùng thứ tự với mảng key (https://github.com/graphql/dataloader). SQL `IN` không giữ thứ tự và bỏ qua id không tồn tại, nên phải map lại theo id và điền `null` hoặc `Error` cho chỗ thiếu.",
        },
        {
          t: "**Cache trong request** — tạo loader mới mỗi request, gọi lại cùng key thì dùng kết quả đã có.",
          why: "Loader dùng chung giữa các request làm dữ liệu user này hiện trong request của user khác (https://github.com/graphql/dataloader). Cache này không thay Redis hay cache dùng chung; nó chỉ chống đọc lặp trong một request.",
        },
      ],
    },
    {
      title: "Chặn query đắt",
      intro: "Mỗi lớp chặn một kiểu tấn công; dùng nhiều lớp cùng lúc.",
      table: {
        head: ["Lớp chặn", "Chặn được", "Bỏ lọt"],
        rows: [
          {
            cells: ["Giới hạn độ sâu", "Query lồng sâu như `friends { friends { friends } }`", "Query nông nhưng lặp một field bằng nhiều alias"],
            why: "Lồng field kiểu list làm dữ liệu tăng theo cấp số nhân, nên graphql.org khuyên đặt giới hạn riêng, nhỏ hơn, cho độ lồng của list (https://graphql.org/learn/security/).",
          },
          {
            cells: ["Giới hạn alias và batch", "Một request chứa trăm alias hoặc trăm operation", "Một field đơn lẻ nhưng resolve rất đắt"],
            why: "OWASP gọi batching là kiểu brute force riêng của GraphQL: trăm lần thử login trong một request lọt qua rate limit đếm request ở Nginx (https://cheatsheetseries.owasp.org/cheatsheets/GraphQL_Cheat_Sheet.html).",
          },
          {
            cells: ["Phân tích chi phí (query complexity)", "Query vượt ngân sách điểm, chặn trước khi chạy", "Field có trọng số đặt sai so với chi phí thật"],
            why: "Gán trọng số cho type và field rồi cộng lên để ước chi phí (https://graphql.org/learn/security/). GitHub bắt `first`/`last` trong 1–100, trần 500.000 node mỗi call, 5.000 điểm mỗi giờ mỗi user (https://docs.github.com/en/graphql/overview/rate-limits-and-query-limits-for-the-graphql-api).",
          },
          {
            cells: ["Trusted documents (allowlist)", "Mọi query chưa đăng ký trước lúc build", "Không dùng được cho API công khai"],
            why: "Client nộp document vào allowlist ở bước build, lúc chạy chỉ gửi ID và server từ chối ID lạ; bên thứ ba viết query riêng nên không đăng ký trước được (https://graphql.org/learn/security/). graphql.org đánh giá allowlist hiệu quả hơn tắt introspection.",
          },
          {
            cells: ["Timeout ở tầng ứng dụng", "Resolver chạy lâu bất thường", "Tài nguyên đã tốn trước lúc timeout"],
            why: "Timeout trong ứng dụng dừng được việc resolve còn lại, tốt hơn timeout ở hạ tầng, nhưng thường kích hoạt khi query đã ăn tài nguyên (https://cheatsheetseries.owasp.org/cheatsheets/GraphQL_Cheat_Sheet.html).",
          },
        ],
      },
    },
    {
      title: "Lỗi nằm trong body",
      points: [
        {
          t: "**Lỗi field vẫn trả 2xx**: `data` có kết quả một phần, `errors` liệt kê lỗi kèm `path`.",
          why: "Field nullable lỗi thì thành `null`; field non-null lỗi thì `null` lan lên cha nullable gần nhất (https://spec.graphql.org/October2021/). Bản nháp GraphQL over HTTP bắt 2xx khi `data` khác null, và với `application/graphql-response+json` đề xuất mã `294 Partial Success` mà client cũ coi như 200 (https://http-spec.graphql.org/draft/).",
        },
        {
          t: "**Lỗi parse hoặc validation không có `data`**; bản nháp GraphQL over HTTP bắt trả 4xx.",
          why: "Lỗi request xảy ra trước khi chạy nên spec bắt bỏ `data` (https://spec.graphql.org/October2021/). Với `application/graphql-response+json`, bản nháp khuyên 400 cho lỗi parse và 422 cho lỗi validation (https://http-spec.graphql.org/draft/).",
        },
        {
          t: "**Đếm lỗi theo `errors` và tên operation**, không theo HTTP status.",
          why: "Lỗi field vẫn đi kèm mã 2xx, nên dashboard chỉ đếm 5xx không thấy chúng. Gắn mã lỗi máy đọc được vào `extensions`, vùng spec dành cho implementer (https://spec.graphql.org/October2021/).",
        },
        {
          t: "**Che chi tiết lỗi ngoài môi trường dev**, trả mã lỗi chung thay cho stack trace.",
          why: "Thông báo lỗi chi tiết để lộ data source; kể cả khi tắt introspection, kẻ tấn công vẫn đoán được schema bằng cách gửi tên field sai nhiều lần (https://graphql.org/learn/security/).",
        },
      ],
    },
    {
      title: "Cache, phân quyền, federation",
      points: [
        {
          t: "**Không cache theo URL được**: mọi query đi qua một endpoint, nên cache theo id toàn cục của object.",
          why: "Ở REST, URL là định danh toàn cục mà cache dựa vào; GraphQL không có thứ tương đương. graphql.org khuyên trả field `id` duy nhất toàn cục, ví dụ ghép tên type với id; client cũng tự ghép được `__typename` với id (https://graphql.org/learn/caching/).",
        },
        {
          t: "**Automatic persisted query (APQ)** gửi hash SHA-256 thay cho query, đủ ngắn để dùng GET và cache ở CDN.",
          why: "Server chưa có hash thì trả `PERSISTED_QUERY_NOT_FOUND`, client gửi lại cả query và hash (https://www.apollographql.com/docs/apollo-server/performance/apq). Mutation vẫn đi POST: bản nháp GraphQL over HTTP cấm GET cho mutation (https://http-spec.graphql.org/draft/).",
        },
        {
          t: "**APQ không phải bảo mật**: client nào cũng đăng ký được query mới; muốn allowlist thì dùng trusted documents.",
          why: "APQ lưu bất kỳ query nào client gửi lần đầu kèm hash, nên chỉ giảm kích thước request (https://www.apollographql.com/docs/apollo-server/performance/apq). Trusted documents đăng ký lúc build, server từ chối ID lạ (https://graphql.org/learn/security/).",
        },
        {
          t: "**Phân quyền ở business layer**, resolver chỉ gọi xuống; kiểm đến từng field, cả node lẫn edge.",
          why: "Ví dụ của graphql.org: `Post.body` chỉ trả cho tác giả, luật đặt ở repository chứ không ở resolver để mọi đường vào dùng chung (https://graphql.org/learn/authorization/). OWASP dẫn ca edge có kiểm nhưng node tra theo id thì không; có id không có nghĩa là có quyền (https://cheatsheetseries.owasp.org/cheatsheets/GraphQL_Cheat_Sheet.html).",
        },
        {
          t: "**Tắt introspection ở production** khi API chỉ phục vụ client của mình.",
          why: "graphql.org gọi đây là bảo mật nhờ che giấu, không đủ một mình vì schema vẫn đoán được qua thông báo lỗi (https://graphql.org/learn/security/).",
        },
        {
          t: "**Federation**: nhiều subgraph, mỗi cái một GraphQL API, ghép thành supergraph sau một router; entity có `@key` để nối field giữa các subgraph.",
          why: "Client gọi router như gọi một API; router tự gọi các subgraph cần thiết (https://www.apollographql.com/docs/graphos/schema-design/federated-schemas/federation). Mỗi subgraph góp field cho entity cần reference resolver, có thể bị gọi nhiều lần mỗi query nên cũng cần DataLoader (https://www.apollographql.com/docs/graphos/schema-design/federated-schemas/entities/intro).",
        },
      ],
    },
  ],
  tips: [
    "Hỏi GraphQL N+1 thì trả lời DataLoader gom theo tick, rồi nói luôn loader phải tạo mới mỗi request.",
    "Rate limit GraphQL theo điểm chi phí của query, không theo số request.",
  ],
  cards: [
    ["Vì sao batch function của DataLoader phải giữ thứ tự key?", "DataLoader trả kết quả thứ i cho lời gọi `load` thứ i; SQL `IN` không giữ thứ tự nên phải map lại theo id."],
    ["Giới hạn độ sâu bỏ lọt kiểu query nào?", "Query nông lặp một field bằng trăm alias, hoặc gói nhiều operation trong một request."],
    ["APQ khác trusted documents ở đâu?", "APQ nhận query mới từ bất kỳ client nào, chỉ giảm kích thước; trusted documents chỉ chạy query đăng ký lúc build."],
  ],
  related: ["n-plus-one", "token-bucket"],
});
