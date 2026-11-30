BK.topic({
  id: "api-gateway-bff",
  track: "sd",
  section: "sd-core",
  title: "API Gateway, BFF & API Composition",
  goal: "Thiết kế API Gateway: routing, offloading, API composition và BFF cho từng loại client",
  needs: ["lb-gateway-cdn", "auth", "service-discovery"],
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
      t: "**Vì sao cần gateway** — service hạt mịn hơn thứ client cần, mạng di động chậm, instance đổi chỗ liên tục, service nội bộ có thể dùng gRPC.",
      why: "Gọi thẳng thì client gánh discovery, ghép dữ liệu, và vỡ mỗi khi ranh giới service đổi (https://microservices.io/patterns/apigateway.html).",
    },
    {
      t: "**Gateway kiểm token, service kiểm quyền** từng tài nguyên (đơn 123 có thuộc user này không). Backend chỉ nhận request qua gateway.",
      why: "Gateway không biết quan hệ dữ liệu, chỉ kiểm ở đó là lỗi IDOR. Đừng tin header chuyển tiếp chưa kiểm; chặn đường vòng bằng mTLS, private subnet (https://learn.microsoft.com/en-us/azure/architecture/patterns/gateway-offloading).",
    },
    {
      t: "**API composition** — gọi đồng thời, timeout từng lời gọi, quyết định trước phần nào bắt buộc và phần nào được thiếu.",
      why: "Gọi đồng thời thì latency bằng lời gọi chậm nhất. Trả dữ liệu một phần chấp nhận được nếu quyết định rõ trong policy (https://learn.microsoft.com/en-us/azure/architecture/patterns/gateway-aggregation).",
    },
    {
      t: "**Ghép phức tạp đặt vào service sau gateway**, không viết trong gateway.",
      why: "Ghép nặng tốn tài nguyên khác routing và làm chậm nó (https://learn.microsoft.com/en-us/azure/architecture/patterns/gateway-aggregation). Gateway mỏng thì ít phải deploy.",
    },
    {
      t: "**BFF: một trải nghiệm, một BFF**, do team client sở hữu. iOS và Android giống nhau thì dùng chung.",
      why: "Team UI đổi API theo nhịp của mình, không chờ team khác (https://samnewman.io/patterns/architectural/bff/). Chỉ một client hoặc client gửi request giống nhau thì không cần BFF.",
    },
    {
      t: "**GraphQL thay được một số BFF** — client tự chọn field thay vì mỗi client một endpoint.",
      why: "Bỏ được lớp BFF riêng (https://learn.microsoft.com/en-us/azure/architecture/patterns/backends-for-frontends). Đổi lại phải lo N+1, độ sâu query, cache khó hơn.",
    },
    {
      t: "**Gateway không được thành SPOF** — nhiều instance sau LB, load test, có timeout, circuit breaker, bulkhead cho từng backend.",
      why: "Gateway chết là cả hệ chết, và một backend chậm có thể giữ hết connection của gateway.",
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
      title: "Bẫy hay gặp",
      points: [
        {
          t: "Viết nghiệp vụ trong gateway (tính giá, kiểm tồn kho).",
          why: "Mọi team phải sửa và deploy chung gateway, nên service không còn deploy độc lập.",
        },
        {
          t: "Một gateway chung, ai cũng thêm endpoint riêng.",
          why: "Gateway phình thành nút cổ chai phát hành. Client khác nhau rõ thì tách BFF.",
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
      "Timeout từng lời gọi. Phần bắt buộc lỗi thì trả lỗi; phần tuỳ chọn hết giờ thì trả response một phần có đánh dấu, hoặc dữ liệu cache.",
    ],
    [
      "Gateway đã kiểm token, service còn kiểm gì?",
      "Quyền trên từng tài nguyên, và request thật sự đến từ gateway; không tin header chuyển tiếp chưa kiểm.",
    ],
  ],
  related: ["lb"],
});
