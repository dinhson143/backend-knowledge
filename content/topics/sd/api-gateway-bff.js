BK.topic({
  id: "api-gateway-bff",
  track: "sd",
  section: "sd-core",
  title: "API Gateway, BFF & API Composition",
  goal: "Thiết kế API Gateway: routing, offloading, API composition và BFF cho từng loại client",
  needs: ["auth", "service-discovery"],
  tldr: {
    t: "**API Gateway** là cửa vào duy nhất: routing, offloading, ghép response. **BFF** là một gateway riêng cho mỗi loại client. Gateway không chứa business logic.",
    why: "API của service thường khác thứ client cần, và client không nên biết hệ chia thành bao nhiêu service (https://microservices.io/patterns/apigateway.html).",
  },
  story: {
    problem: "Màn hình đơn hàng trên mobile gọi thẳng 4 service qua 4G: 4 round-trip, 4 chỗ lỗi, 4 kiểu auth.",
    idea: "Client gửi một request; gateway kiểm token, gọi các service đồng thời, ghép đúng thứ màn hình cần.",
    tradeoff: "Thêm một hop, một thành phần phải giữ HA, và dễ bị nhồi logic thành monolith mới.",
  },
  diagrams: [
    {
      src: "content/svg/api-gateway-bff-compare.svg",
      caption: "Một gateway chung phải hợp mọi client, còn BFF cho mỗi loại client một backend riêng sau lớp gateway lo việc cắt ngang.",
      source: "https://learn.microsoft.com/en-us/azure/architecture/patterns/backends-for-frontends",
    },
  ],
  table: {
    head: ["Việc", "Gateway làm gì", "Rủi ro cần nói"],
    rows: [
      {
        cells: ["Routing", "Map path/host tới service", "Phải tra service discovery"],
        why: "Client không biết hệ chia thế nào, nên tách hay gộp service chỉ đổi route, không đổi app (https://microservices.io/patterns/apigateway.html).",
      },
      {
        cells: ["Offloading", "TLS, kiểm token, rate limit, log", "Không đẩy business logic lên"],
        why: "Gom việc chung để mỗi service khỏi cài lại. Gateway gom auth nên bị chiếm là lộ mọi service phía sau (https://learn.microsoft.com/en-us/azure/architecture/patterns/gateway-offloading).",
      },
      {
        cells: ["Aggregation / API composition", "Gọi nhiều service đồng thời, ghép", "Service chậm kéo cả response"],
        why: "Giảm round-trip qua mạng di động (https://learn.microsoft.com/en-us/azure/architecture/patterns/gateway-aggregation). Join trong bộ nhớ trên tập lớn thì kém (https://microservices.io/patterns/data/api-composition.html).",
      },
      {
        cells: ["BFF", "Một gateway cho mỗi loại trải nghiệm", "Code trùng, thêm service vận hành"],
        why: "Mỗi loại client một gateway riêng (https://microservices.io/patterns/apigateway.html). Đổi lại gần như chắc có code trùng (https://learn.microsoft.com/en-us/azure/architecture/patterns/backends-for-frontends).",
      },
    ],
  },
  points: [
    {
      t: "**Cần gateway vì** service hạt mịn hơn thứ client cần, mạng di động chậm, instance đổi chỗ, service nội bộ có thể dùng gRPC.",
      why: "Gọi thẳng thì client gánh discovery, ghép dữ liệu, và vỡ mỗi khi ranh giới service đổi (https://microservices.io/patterns/apigateway.html).",
    },
    {
      t: "**Gateway kiểm token, service kiểm quyền** từng tài nguyên (đơn 123 có thuộc user này không). Backend chỉ nhận request qua gateway.",
      why: "Gateway không biết quan hệ dữ liệu, chỉ kiểm ở đó là lỗi IDOR. Đừng tin header chuyển tiếp chưa kiểm; chặn đường vòng bằng mTLS, private subnet (https://learn.microsoft.com/en-us/azure/architecture/patterns/gateway-offloading).",
    },
    {
      t: "**External authorization (ext_authz)** — gateway tạm giữ request, hỏi một service quyết định, rồi chuyển tiếp kèm header đã chuẩn hóa.",
      why: "Service authz trả allow hoặc deny; allow thì có thể kèm header (actor, tenant, roles) để gateway gắn vào request xuống upstream. Backend khỏi tự giải JWT và RBAC. Envoy có filter này, NGINX có `auth_request` (https://www.envoyproxy.io/docs/envoy/latest/configuration/http/http_filters/ext_authz_filter, https://nginx.org/en/docs/http/ngx_http_auth_request_module.html).",
    },
    {
      t: "**Cache quyết định authz với TTL ngắn**, thêm kiểm trạng thái user (khoá, đổi quyền) để thu hồi có hiệu lực nhanh.",
      why: "JWT hết hạn mới mất hiệu lực thì quá chậm, còn hỏi service mỗi request thì thêm một hop. Cache quyết định giảm hop xuống dưới 1ms, đổi lại thu hồi chậm tối đa bằng TTL. Cần thu hồi nhanh hơn thì xoá cache khi quyền đổi.",
    },
    {
      t: "**API composition** — gọi đồng thời, timeout từng lời gọi, quyết định trước phần nào được thiếu.",
      why: "Gọi đồng thời thì latency bằng lời gọi chậm nhất. Trả dữ liệu một phần chấp nhận được nếu quyết định rõ trong policy. Ghép phức tạp đặt vào service sau gateway, vì ghép nặng tốn tài nguyên khác routing và làm chậm nó (https://learn.microsoft.com/en-us/azure/architecture/patterns/gateway-aggregation).",
    },
    {
      t: "**BFF: một trải nghiệm, một BFF**, do team client sở hữu. iOS và Android giống nhau thì dùng chung. GraphQL thay được một số BFF.",
      why: "Team UI đổi API theo nhịp của mình, không chờ team khác (https://samnewman.io/patterns/architectural/bff/). Một client hoặc client giống nhau thì không cần BFF. GraphQL cho client tự chọn field, đổi lại thêm N+1 và cache khó hơn.",
    },
    {
      t: "**Gateway không được thành SPOF** — nhiều instance sau LB, timeout, circuit breaker, bulkhead cho từng backend.",
      why: "Gateway chết là cả hệ chết, và một backend chậm có thể giữ hết connection của gateway. Authz tập trung cũng thành nút thắt: cache hết hạn đồng loạt thì mọi request dồn vào đó, nên gộp request trùng (single-flight) và tách pool riêng.",
    },
  ],
  sections: [
    {
      title: "API composition có timeout và response một phần (Python asyncio)",
      code: {
        lang: "python",
        lines: [
          "import asyncio",
          "",
          "async def order_svc(order_id):",
          "    await asyncio.sleep(0.05)",
          "    return {\"id\": order_id, \"status\": \"SHIPPED\"}",
          "",
          "async def shipping_svc(order_id):",
          "    await asyncio.sleep(0.05)",
          "    return {\"eta\": \"2026-12-01\"}",
          "",
          "async def review_svc(order_id):",
          ["    await asyncio.sleep(2)", "Service phụ đang chậm."],
          "    return {\"rating\": 5}",
          "",
          "async def optional(coro, timeout):",
          "    try:",
          "        return await asyncio.wait_for(coro, timeout)",
          "    except asyncio.TimeoutError:",
          ["        return None", "Phần tuỳ chọn: hết giờ thì bỏ."],
          "",
          "async def order_page(order_id):",
          ["    order, shipping, review = await asyncio.gather(", "Chạy đồng thời: latency bằng lời gọi chậm nhất."],
          ["        asyncio.wait_for(order_svc(order_id), 0.3),", "Phần bắt buộc: hết giờ thì cả request lỗi."],
          "        optional(shipping_svc(order_id), 0.3),",
          "        optional(review_svc(order_id), 0.3),",
          "    )",
          "    return {\"order\": order, \"shipping\": shipping, \"review\": review,",
          ["            \"partial\": shipping is None or review is None}", "Báo client phần nào thiếu."],
          "",
          ["print(asyncio.run(order_page(\"o-42\")))", "Sau ~0.3 giây: `review` = None, `partial` = True."],
        ],
      },
    },
    {
      title: "Gateway, load balancer, service mesh: đừng nhầm",
      table: {
        head: ["Thành phần", "Đứng ở đâu", "Việc chính"],
        rows: [
          {
            cells: ["Load balancer", "Trước instance của **một** service", "Chia tải, bỏ instance hỏng"],
            why: "LB không hiểu API, chỉ chọn instance. Gateway thường đứng sau một LB.",
          },
          {
            cells: ["API Gateway / BFF", "Giữa **client ngoài** và service", "Routing, offloading, aggregation"],
            why: "Traffic bắc–nam (từ ngoài vào), nên làm được auth và rate limit theo client.",
          },
          {
            cells: ["Service mesh", "Giữa **các service** với nhau", "Retry, mTLS, metric nội bộ"],
            why: "Traffic đông–tây: mesh lo load balancing, retry, circuit breaking, mTLS giữa service (https://learn.microsoft.com/en-us/azure/architecture/microservices/design/interservice-communication).",
          },
        ],
      },
    },
    {
      title: "Một request đi qua ext_authz",
      flow: true,
      points: [
        {
          t: "**Gateway xoá header tin cậy** do client tự gửi (actor, tenant, decision).",
          why: "Nếu không xoá, client giả được danh tính chỉ bằng cách gửi header cùng tên.",
        },
        {
          t: "**Hỏi service authz** với method, path, host, token.",
          why: "Route public hoặc route bypass được khai báo tường minh thì bỏ qua bước này; bypass là ngoại lệ có danh sách.",
        },
        {
          t: "**Phân xử**: thiếu token 401; sai tenant, user bị khoá hoặc thiếu permission 403.",
          why: "Permission lấy từ bảng route sang permission; user nhiều role thì hợp (union) các permission. Bảng này là contract kiểm thử được.",
        },
        {
          t: "**Allow thì gắn header đã xác thực** xuống upstream, kèm mã quyết định.",
          why: "Backend ghi audit (ai làm gì) từ header này. Deny kèm mã lý do máy đọc được giúp debug và kiểm toán mà không lộ chi tiết nội bộ cho client.",
        },
      ],
    },
    {
      title: "Hai loại client trên cùng gateway",
      table: {
        head: ["Client", "Cách xác thực", "Gateway làm gì"],
        rows: [
          {
            cells: ["Người dùng", "JWT, qua ext_authz", "Hỏi service authz rồi chuyển tiếp"],
            why: "Token của người dùng có hạn và gắn quyền, nên phù hợp quyết định tập trung.",
          },
          {
            cells: ["Thiết bị", "Chữ ký từng request bằng khoá riêng của thiết bị", "Tắt ext_authz cho nhóm path thiết bị, backend tự verify"],
            why: "Thiết bị không có JWT người dùng. Gateway tắt ext_authz theo route (Envoy có cờ `disabled` ở cấu hình per-route). Nhóm path bypass phải khai báo tường minh và backend phải kiểm chữ ký, timestamp.",
          },
        ],
      },
    },
    {
      title: "Bẫy hay gặp",
      points: [
        {
          t: "Viết nghiệp vụ trong gateway (tính giá, kiểm tồn kho).",
          why: "Mọi team phải sửa và deploy chung gateway, nên service không còn deploy độc lập.",
        },
        {
          t: "Một gateway chung, ai cũng thêm endpoint riêng.",
          why: "Gateway phình thành bottleneck phát hành. Client khác nhau rõ thì tách BFF.",
        },
        {
          t: "Gọi service nối tiếp, không timeout.",
          why: "Latency bằng tổng các lời gọi, và một service treo giữ request của user tới khi client tự timeout.",
        },
      ],
    },
  ],
  tips: [
    "Vẽ rõ client → LB → gateway/BFF → service, và nói gateway **không** làm gì: nghiệp vụ, quyền từng tài nguyên.",
    "Đề có cả web lẫn mobile thì hỏi hai bên cần dữ liệu khác nhau nhiều không, rồi mới đề xuất BFF.",
  ],
  cards: [
    [
      "API Gateway làm ba việc gì?",
      "Routing tới service, offloading (TLS, token, rate limit, log), aggregation: gọi nhiều service rồi ghép một response.",
    ],
    [
      "Gateway gom 3 service, một cái chậm thì trả gì?",
      "Timeout từng lời gọi. Phần bắt buộc lỗi thì trả lỗi; phần tuỳ chọn hết giờ thì trả một phần có đánh dấu, hoặc cache.",
    ],
    [
      "Gateway đã kiểm token, service còn kiểm gì?",
      "Quyền trên từng tài nguyên, và request thật sự đến từ gateway; không tin header chuyển tiếp chưa kiểm.",
    ],
  ],
  related: ["lb", "n-plus-one"],
});
