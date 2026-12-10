BK.topic({
  id: "aws-api-gateway",
  track: "cloud",
  section: "cloud-aws",
  title: "Amazon API Gateway",
  goal: "Chọn loại API, authorizer và mức throttle khi đặt API Gateway trước Lambda",
  needs: ["aws-lambda", "api-gateway-bff", "aws-iam"],
  tldr: {
    t: "**API Gateway** nhận HTTP hoặc WebSocket, xác thực, throttle rồi gọi backend như Lambda. Chọn **HTTP API** khi chỉ cần route và JWT; chọn **REST API** khi cần API key, cache, WAF hay private endpoint.",
    why: "AWS mô tả HTTP API là bản ít tính năng hơn để giá thấp hơn; API key, throttle theo client, request validation, AWS WAF và private endpoint chỉ có ở REST API (https://docs.aws.amazon.com/apigateway/latest/developerguide/http-api-vs-rest.html). Integration timeout mặc định chỉ 29–30 giây (https://docs.aws.amazon.com/apigateway/latest/developerguide/api-gateway-execution-service-limits-table.html), nên việc chạy lâu thường phải tách sang xử lý bất đồng bộ.",
  },
  story: {
    problem: "Tự dựng server chỉ để nhận HTTP, kiểm token, chặn spam rồi gọi Lambda là thêm một tầng phải vá, scale và vận hành.",
    idea: "Để dịch vụ managed lo endpoint, xác thực, throttle và chuyển request sang backend; code chỉ còn logic nghiệp vụ.",
    tradeoff: "Đổi lấy timeout gần 30 giây, payload 10 MB, throttle chỉ là mục tiêu và cấu hình nhiều tầng dễ sai.",
  },
  diagrams: [
    {
      src: "content/svg/aws-api-gateway.svg",
      caption: "Một request đi qua REST API: endpoint, resource policy, authorizer, usage plan và throttle, cache của stage, integration tới Lambda, rồi response quay về client.",
      source: "https://docs.aws.amazon.com/apigateway/latest/developerguide/rest-api-develop.html",
    },
  ],
  sections: [
    {
      title: "Một request đi qua REST API",
      intro: "REST API có nhiều tầng nhất nên dùng làm mẫu. HTTP API đi cùng thứ tự nhưng không có usage plan, cache và mapping body.",
      flow: true,
      points: [
        {
          t: "**Vào endpoint của stage** — client gọi URL của một stage, ví dụ `prod`, qua endpoint edge-optimized, regional hoặc private.",
          why: "Stage là một bản deploy có tên, mang throttle và cache riêng. Edge-optimized là mặc định của REST API, định tuyến request qua điểm hiện diện (POP) của CloudFront gần client nhất. Regional dành cho client cùng region; private chỉ gọi được từ VPC qua interface VPC endpoint (https://docs.aws.amazon.com/apigateway/latest/developerguide/api-gateway-api-endpoint-types.html).",
        },
        {
          t: "**Lọc bằng resource policy** — policy gắn vào API chặn ngay request bị deny tường minh, trước khi gọi authorizer.",
          why: "Với Lambda authorizer, API Gateway xét resource policy hai lần: lần đầu chỉ tìm deny tường minh, lần sau gộp với policy authorizer trả về (https://docs.aws.amazon.com/apigateway/latest/developerguide/apigateway-authorization-flow.html). Nhờ vậy request từ IP hay VPC endpoint lạ không tốn một lần gọi Lambda.",
        },
        {
          t: "**Xác thực bằng authorizer** — IAM, Cognito, JWT hoặc Lambda authorizer quyết định cho qua; thiếu token thì trả 401, bị từ chối thì 403.",
          why: "Lambda authorizer trả về IAM policy và `principalId`; bật cache thì kết quả được dùng lại theo identity source trong TTL, không gọi Lambda nữa (https://docs.aws.amazon.com/apigateway/latest/developerguide/apigateway-use-lambda-authorizer.html). Bảng chọn authorizer nằm ở mục sau.",
        },
        {
          t: "**Đối chiếu usage plan và throttle** — API key được so với usage plan, rồi request qua các mức throttle theo token bucket; vượt mức thì trả 429.",
          why: "Key sai hoặc thiếu thì client nhận 403. Key có thể lấy từ header `x-api-key` hoặc do Lambda authorizer trả về (https://docs.aws.amazon.com/apigateway/latest/developerguide/api-gateway-api-key-source.html). Thứ tự áp dụng: usage plan theo client hoặc method, method của stage, account mỗi region, rồi giới hạn region của AWS (https://docs.aws.amazon.com/apigateway/latest/developerguide/api-gateway-request-throttling.html).",
        },
        {
          t: "**Tra cache của stage** — nếu stage bật cache và key đã có, API Gateway trả response đã lưu, không gọi backend.",
          why: "Cache chỉ có ở REST API, mặc định chỉ bật cho `GET`, TTL mặc định 300 giây, tối đa 3.600 giây, response tối đa 1 MB sau nén (https://docs.aws.amazon.com/apigateway/latest/developerguide/api-gateway-caching.html). Chỉ tham số được khai báo làm cache key mới tách entry: nếu chỉ `type` là cache key thì `?type=admin&department=A` và `?type=admin&department=B` nhận chung một response.",
        },
        {
          t: "**Gọi integration** — API Gateway gửi request tới Lambda, HTTP endpoint, service AWS hoặc VPC link, và chờ trong integration timeout.",
          why: "Proxy integration chuyển nguyên request theo định dạng chuẩn; non-proxy cho phép đổi tham số và body bằng mapping template ở integration request (https://docs.aws.amazon.com/apigateway/latest/developerguide/rest-api-develop.html). Timeout mặc định tối đa 29 giây với REST API.",
        },
        {
          t: "**Trả response** — integration response được map sang method response rồi gửi về client; proxy integration trả nguyên kết quả của backend.",
          why: "Non-proxy dùng integration response để đổi status code, header và body trước khi tới client; method response không sửa được body (https://docs.aws.amazon.com/apigateway/latest/developerguide/rest-api-develop.html). Lỗi do chính gateway sinh ra có mã mặc định: integration timeout là 504, throttle là 429, key sai là 403; REST API cho tuỳ biến chúng bằng gateway response (https://docs.aws.amazon.com/apigateway/latest/developerguide/supported-gateway-response-types.html).",
        },
      ],
    },
    {
      title: "REST API, HTTP API hay WebSocket API",
      table: {
        head: ["Loại", "Có gì", "Chọn khi"],
        rows: [
          {
            cells: ["HTTP API", "Route, JWT và Lambda authorizer, CORS, auto-deploy, VPC link tới ALB, NLB, Cloud Map.", "Proxy đơn giản tới Lambda hay service trong VPC, ưu tiên rẻ."],
            why: "HTTP API không có API key, usage plan, cache, WAF, request validation, X-Ray, private endpoint hay edge-optimized endpoint (https://docs.aws.amazon.com/apigateway/latest/developerguide/http-api-vs-rest.html). Integration timeout tối đa 30 giây và không nâng được (https://docs.aws.amazon.com/apigateway/latest/developerguide/http-api-quotas.html).",
          },
          {
            cells: ["REST API", "Thêm API key, usage plan, cache, WAF, request validation, mapping body, canary, private endpoint.", "Bán API cho đối tác, cần WAF, cache hay API chỉ gọi từ VPC."],
            why: "AWS khuyên chọn REST API khi cần API key, throttle theo client, request validation, AWS WAF hoặc private endpoint (https://docs.aws.amazon.com/apigateway/latest/developerguide/http-api-vs-rest.html). REST API còn hỗ trợ response streaming để vượt 29 giây và 10 MB (https://docs.aws.amazon.com/apigateway/latest/developerguide/response-transfer-mode.html).",
          },
          {
            cells: ["WebSocket API", "Kết nối hai chiều, route theo message, backend đẩy tin qua `@connections`.", "Chat, thông báo realtime mà không muốn tự giữ kết nối."],
            why: "Ba route có sẵn là `$connect`, `$disconnect`, `$default`; route selection expression như `${request.body.action}` chọn route theo message (https://docs.aws.amazon.com/apigateway/latest/developerguide/apigateway-websocket-api-overview.html). Kết nối bị đóng với mã 1001 sau 10 phút rảnh hoặc khi đủ 2 giờ, nên client phải tự kết nối lại.",
          },
        ],
      },
    },
    {
      title: "Chọn authorizer",
      table: {
        head: ["Authorizer", "Kiểm gì", "Hợp với"],
        rows: [
          {
            cells: ["IAM (SigV4)", "Chữ ký AWS của request và IAM policy của bên gọi.", "Service hoặc account AWS khác gọi API nội bộ."],
            why: "Bên gọi ký request bằng credential AWS; khác account thì cả IAM policy lẫn resource policy phải cùng cho phép (https://docs.aws.amazon.com/apigateway/latest/developerguide/apigateway-authorization-flow.html). Cơ chế policy xem bài AWS IAM: Policy, Role & Least Privilege.",
          },
          {
            cells: ["Cognito user pool", "Token do user pool cấp, chấp nhận mọi app client trong pool.", "Người dùng cuối đăng nhập bằng Cognito."],
            why: "Hợp khi muốn nhận token từ mọi app client của pool mà không phải liệt kê từng client ID (https://docs.aws.amazon.com/apigateway/latest/developerguide/rest-api-jwt-authorizer.html).",
          },
          {
            cells: ["JWT", "Chữ ký qua JWKS của issuer, `iss`, `aud`, `exp`, scope của route.", "Token OIDC hoặc OAuth 2.0 từ bất kỳ identity provider nào."],
            why: "Gateway tự kiểm, không chạy function nào (https://docs.aws.amazon.com/apigateway/latest/developerguide/http-api-jwt-authorizer.html). REST API cũng có JWT authorizer, kể cả private API, nhưng discovery document và JWKS của issuer phải truy cập được từ internet công cộng (https://docs.aws.amazon.com/apigateway/latest/developerguide/rest-api-jwt-authorizer.html).",
          },
          {
            cells: ["Lambda authorizer", "Logic tuỳ ý trong một function; trả IAM policy hoặc `isAuthorized` với HTTP API.", "Token không phải JWT, hoặc luật phân quyền cần tra DB."],
            why: "Mỗi lần cache miss, gateway phải gọi thêm một Lambda nên độ trễ tăng. Loại `REQUEST` dùng nhiều identity source làm cache key; loại `TOKEN` chỉ dùng một header (https://docs.aws.amazon.com/apigateway/latest/developerguide/apigateway-use-lambda-authorizer.html). HTTP API chờ authorizer tối đa 10 giây (https://docs.aws.amazon.com/apigateway/latest/developerguide/http-api-quotas.html).",
          },
        ],
      },
    },
    {
      title: "Giới hạn hay vướng",
      table: {
        head: ["Giới hạn", "Giá trị", "Hệ quả"],
        rows: [
          {
            cells: ["Throttle account mỗi region", "10.000 request/giây, burst 5.000, chung mọi API.", "Một API ồn ào làm API khác trong account nhận 429."],
            why: "Token bucket nạp 10.000 token mỗi giây, bucket chứa tối đa 5.000; xin tăng được phần rate, phần burst do AWS tự đặt. Một số region mới mặc định 2.500 và 1.250 (https://docs.aws.amazon.com/apigateway/latest/developerguide/limits.html). Cơ chế token bucket xem bài Rate Limiting.",
          },
          {
            cells: ["Integration timeout", "REST và WebSocket tối đa 29 giây; HTTP API 30 giây.", "Backend chạy lâu hơn thì client nhận 504 dù Lambda có thể vẫn chạy."],
            why: "REST API regional và private xin nâng quá 29 giây được, đổi lại có thể bị giảm throttle của account; edge-optimized thì không (https://docs.aws.amazon.com/apigateway/latest/developerguide/api-gateway-execution-service-limits-table.html). HTTP API cố định 30 giây (https://docs.aws.amazon.com/apigateway/latest/developerguide/http-api-quotas.html).",
          },
          {
            cells: ["Payload", "REST và HTTP API 10 MB; WebSocket 128 KB mỗi message, 32 KB mỗi frame.", "File lớn phải upload thẳng lên S3 bằng presigned URL."],
            why: "Message WebSocket lớn hơn 32 KB phải chia thành nhiều frame; frame quá cỡ làm kết nối bị đóng với mã 1009 (https://docs.aws.amazon.com/apigateway/latest/developerguide/apigateway-execution-service-websocket-limits-table.html). Lambda phía sau còn giới hạn 6 MB cho mỗi chiều khi gọi đồng bộ (https://docs.aws.amazon.com/lambda/latest/dg/gettingstarted-limits.html).",
          },
          {
            cells: ["Kết nối WebSocket", "Sống tối đa 2 giờ, rảnh 10 phút thì bị đóng.", "Client cần gửi message định kỳ và tự kết nối lại."],
            why: "API Gateway không giới hạn số kết nối đồng thời mà giới hạn 500 kết nối mới mỗi giây cho cả account (https://docs.aws.amazon.com/apigateway/latest/developerguide/apigateway-execution-service-websocket-limits-table.html). Sau sự cố, mọi client kết nối lại cùng lúc dễ chạm trần này.",
          },
        ],
      },
    },
    {
      title: "API Gateway, Function URL hay ALB trước Lambda",
      table: {
        head: ["Cách", "Có gì", "Chọn khi"],
        rows: [
          {
            cells: ["API Gateway", "Authorizer, throttle, usage plan, cache, WAF, custom domain, WebSocket.", "API production cần kiểm soát truy cập và lưu lượng ở cửa."],
            why: "Tài liệu Lambda khuyên dùng API Gateway cho ứng dụng production cần OpenAPI, nhiều kiểu xác thực, custom domain, throttle, cache hay biến đổi request (https://docs.aws.amazon.com/lambda/latest/dg/furls-http-invoke-decision.html).",
          },
          {
            cells: ["Lambda Function URL", "Endpoint HTTPS riêng của function; auth chỉ `AWS_IAM` hoặc `NONE`; có CORS.", "Webhook, prototype, việc đơn giản không cần tầng gateway."],
            why: "Function URL chỉ truy cập qua internet công cộng, không hỗ trợ PrivateLink (https://docs.aws.amazon.com/lambda/latest/dg/urls-configuration.html). Cách throttle duy nhất là reserved concurrency: khi số request đồng thời vượt mức này, hoặc số request mỗi giây vượt 10 lần mức này, URL trả 429.",
          },
          {
            cells: ["ALB với target Lambda", "Listener rule định tuyến theo path, host tới target group chứa một function.", "Đã có ALB phục vụ container và muốn thêm vài route chạy Lambda."],
            why: "Request và response JSON tối đa 1 MB, không hỗ trợ WebSocket, mỗi target group chỉ một function (https://docs.aws.amazon.com/elasticloadbalancing/latest/application/lambda-functions.html). Cách ALB định tuyến xem bài Elastic Load Balancing: ALB, NLB, GWLB.",
          },
        ],
      },
    },
    {
      title: "Bẫy hay gặp",
      points: [
        {
          t: "**API key không dùng để xác thực**; nó chỉ định danh client cho usage plan, còn xác thực dùng authorizer.",
          why: "Key thường đi trong header và bị ghi vào log. Một key hợp lệ của usage plan gọi được mọi API trong plan đó, kể cả API bạn không định mở (https://docs.aws.amazon.com/apigateway/latest/developerguide/api-gateway-api-usage-plans.html).",
        },
        {
          t: "**Throttle và quota chỉ là mục tiêu**, không chặn cứng; không dùng chúng để giới hạn chi phí hay thực thi hợp đồng.",
          why: "AWS ghi rõ throttle và quota chỉ được áp dụng theo kiểu cố gắng hết mức (best-effort), nên client đôi khi vượt được. AWS khuyên dùng AWS Budgets để theo dõi chi phí và AWS WAF để chặn request (https://docs.aws.amazon.com/apigateway/latest/developerguide/api-gateway-api-usage-plans.html). Quota theo tenant cần đếm lại phía service, xem bài Noisy Neighbor & Tenant Quota.",
        },
        {
          t: "**Policy trong cache của authorizer** phải phủ mọi method dùng authorizer đó, nếu không user bị chặn sai ở method khác.",
          why: "Cache key mặc định chỉ là identity source, nên policy trả về cho `GET /a` được dùng lại cho `POST /b` trong TTL (https://docs.aws.amazon.com/apigateway/latest/developerguide/configure-api-gateway-lambda-authorization.html). Với HTTP API, thêm `$context.routeKey` vào identity source để cache riêng từng route (https://docs.aws.amazon.com/apigateway/latest/developerguide/http-api-lambda-authorizer.html).",
        },
        {
          t: "**Xoay key ký JWT** phải giữ key cũ và mới cùng hợp lệ một thời gian, vì gateway cache public key.",
          why: "HTTP API cache public key lấy từ `jwks_uri` tới hai giờ (best-effort), nên AWS khuyên để một khoảng chuyển tiếp mà cả key cũ lẫn key mới đều hợp lệ (https://docs.aws.amazon.com/apigateway/latest/developerguide/http-api-jwt-authorizer.html). API ít request còn hay gặp cache miss, khi đó request phải chờ gateway tải lại key qua mạng.",
        },
        {
          t: "**Việc lâu hơn timeout** nên trả `202` kèm ID job ngay, xử lý nền qua queue, client hỏi lại hoặc nhận thông báo.",
          why: "Khi integration timeout, client nhận 504 nhưng Lambda có thể vẫn chạy tiếp, nên việc vẫn xảy ra và client retry thành hai lần (https://docs.aws.amazon.com/apigateway/latest/developerguide/response-transfer-mode.html). Cách gọi bất đồng bộ và retry xem bài AWS Lambda & Serverless.",
        },
      ],
    },
  ],
  tips: [
    "Vẽ API Gateway trước Lambda thì nói luôn ba trần: timeout 29 giây, payload 10 MB, throttle 10.000 request/giây mỗi region.",
    {
      t: "Hỏi chọn HTTP hay REST API thì kể tính năng cần; không cần API key, WAF, cache, private endpoint thì HTTP API đủ.",
      why: "Danh sách tính năng chỉ có ở REST API ngắn và cố định, nên quyết định gần như đọc ra từ yêu cầu (https://docs.aws.amazon.com/apigateway/latest/developerguide/http-api-vs-rest.html).",
    },
  ],
  cards: [
    [
      "Vì sao không nên dùng API key của usage plan để xác thực?",
      "Key đi trong header dễ lộ qua log, và một key hợp lệ gọi được mọi API trong cùng usage plan.",
    ],
    [
      "Lambda chạy 40 giây sau REST API regional mặc định thì client thấy gì?",
      "Client nhận 504 sau 29 giây, còn Lambda có thể vẫn chạy; nên đổi sang job bất đồng bộ hoặc response streaming.",
    ],
    [
      "Vì sao bật cache cho Lambda authorizer có thể chặn sai request?",
      "Cache key là identity source, nên policy sinh cho method này được dùng lại cho method khác của cùng token.",
    ],
  ],
});
