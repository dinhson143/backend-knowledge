BK.topic({
  id: "forward-reverse-proxy",
  track: "sd",
  section: "sd-core",
  title: "Forward Proxy & Reverse Proxy",
  goal: "Phân biệt proxy đại diện client hay server và đặt load balancer, API Gateway đúng vai",
  needs: ["lb-gateway-cdn"],
  tldr: {
    t: "**Forward proxy** đứng phía client, đi ra ngoài thay client; **reverse proxy** đứng trước server, nhận request thay server. Load balancer và API Gateway là reverse proxy chuyên một việc.",
    why: "MDN tóm gọn: forward proxy che danh tính client, reverse proxy che danh tính server. Reverse proxy dùng để load balancing, xác thực, giải mã TLS và cache (https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/Proxy_servers_and_tunneling).",
  },
  story: {
    problem: "Gọi mọi thứ là proxy làm thiết kế lẫn vai: lọc đường ra đặt sai chỗ, load balancer bị kỳ vọng làm auth.",
    idea: "Hỏi proxy đại diện cho ai: cho client là forward, cho server là reverse, rồi mới hỏi nó làm việc gì.",
    tradeoff: "Mỗi proxy thêm một hop, che IP thật của bên kia và phải được tin khi chuyển tiếp header.",
  },
  diagrams: [
    {
      src: "content/svg/forward-reverse-proxy-flow.svg",
      caption: "Request HTTPS từ mạng công ty đi qua forward proxy (che IP client) rồi tới reverse proxy nginx, nơi năm bước đánh số xử lý trước khi tới một instance api.",
      source: "https://nginx.org/en/docs/http/ngx_http_proxy_module.html",
    },
  ],
  table: {
    head: ["Thành phần", "Đại diện cho", "Việc chính"],
    rows: [
      {
        cells: ["Forward proxy", "Client, thường là mọi máy trong một mạng.", "Kiểm soát đường ra, cache, ẩn IP client."],
        why: "Forward proxy lưu và chuyển tiếp dịch vụ Internet cho cả nhóm client để giảm và kiểm soát băng thông; bản ẩn danh giúp user giấu IP (https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/Proxy_servers_and_tunneling). Proxy đường ra để chặn SSRF: xem SSRF: egress proxy và metadata.",
      },
      {
        cells: ["Reverse proxy", "Server; client không biết backend nào trả lời.", "Kết thúc TLS, cache, nén, chuyển request tới backend."],
        why: "Client chỉ thấy địa chỉ của proxy, nên backend đổi, thêm, bớt mà client không cần biết. nginx `proxy_pass` là ví dụ phổ biến (https://nginx.org/en/docs/http/ngx_http_proxy_module.html).",
      },
      {
        cells: ["Load balancer", "Server, như reverse proxy.", "Chia request cho các instance khoẻ của một service."],
        why: "LB L7 là reverse proxy HTTP chuyên chia tải. LB L4 chỉ chuyển tiếp kết nối theo IP và port, không đọc HTTP. Xem Load Balancer, API Gateway, CDN.",
      },
      {
        cells: ["API Gateway", "Server, cho API phơi ra ngoài.", "Auth, rate limit, routing và ghép response theo API."],
        why: "Gateway là reverse proxy hiểu API: biết client nào gọi endpoint nào nên áp được chính sách theo client. Xem API Gateway, BFF & API Composition.",
      },
    ],
  },
  sections: [
    {
      title: "Request đi qua reverse proxy",
      intro: "Năm bước nối tiếp trong reverse proxy, lấy nginx làm ví dụ.",
      flow: true,
      points: [
        {
          t: "**Kết thúc TLS** — proxy giữ chứng chỉ và giải mã request.",
          why: "Backend nhận HTTP thường hoặc TLS nội bộ, khỏi giữ chứng chỉ công khai. Đổi lại proxy thấy toàn bộ nội dung nên phải nằm trong vùng tin cậy.",
        },
        {
          t: "**Chọn upstream** — theo host và path chọn nhóm backend, rồi chọn một instance.",
          why: "Bước chọn instance là việc của load balancing. Xem Load Balancing Algorithms.",
        },
        {
          t: "**Viết lại header** — ghi IP client vào `X-Forwarded-For` hoặc `Forwarded`, đặt `Host` cho upstream.",
          why: "`Forwarded` là header chuẩn, `X-Forwarded-For` là chuẩn de facto và phổ biến hơn (https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/X-Forwarded-For). nginx mặc định gửi `Host $proxy_host` và `Connection close`, không chuyển `Host` gốc của client (https://nginx.org/en/docs/http/ngx_http_proxy_module.html).",
        },
        {
          t: "**Chờ upstream có timeout** — đặt giới hạn cho lúc kết nối và lúc chờ đọc response.",
          why: "nginx mặc định `proxy_connect_timeout 60s` và `proxy_read_timeout 60s`; timeout đọc tính giữa hai lần đọc liên tiếp, không phải cả response (https://nginx.org/en/docs/http/ngx_http_proxy_module.html). Backend treo thì proxy cắt kết nối thay vì giữ mãi.",
        },
        {
          t: "**Buffer response** — proxy đọc nhanh response từ upstream vào buffer rồi trả dần cho client.",
          why: "nginx mặc định `proxy_buffering on`; response không vừa RAM thì ghi một phần ra file tạm (https://nginx.org/en/docs/http/ngx_http_proxy_module.html). Nhờ vậy client chậm không giữ kết nối upstream. Tắt buffering thì response chuyển tới client ngay khi nhận, cần cho stream như SSE.",
        },
      ],
    },
    {
      title: "Lấy IP client sau LB L4",
      intro: "LB L4 không đọc HTTP nên không thêm `X-Forwarded-For`. Mặc định app chỉ thấy IP của LB, nên rate limit theo IP coi mọi client là một.",
      table: {
        head: ["Cách", "App lấy IP client từ đâu", "Đánh đổi"],
        rows: [
          {
            cells: ["PROXY protocol v2", "Header nhị phân LB chèn vào đầu kết nối TCP.", "App, hoặc nginx đứng trước app, phải bật chế độ đọc header này."],
            why: "Theo đặc tả, header nằm ở đầu mỗi kết nối (v1 dạng text, v2 nhị phân), và bên nhận phải được cấu hình rõ là chờ header, không được đoán có hay không. Bên nhận cũng chỉ nên nhận header từ proxy tin cậy, nếu không client tự gửi header để giả địa chỉ (https://www.haproxy.org/download/1.8/doc/proxy-protocol.txt). Trên NLB, health check cũng mang header này, nên target không parse được sẽ trả lỗi như HTTP 400 và bị đánh dấu unhealthy. NLB với listener TCP nối thêm header chứ không ghi đè header có sẵn, nên target có thể nhận nhiều header. Nếu target còn đường vào khác ngoài NLB thì header đầu tiên chưa chắc do NLB gửi (https://docs.aws.amazon.com/elasticloadbalancing/latest/network/edit-target-group-attributes.html).",
          },
          {
            cells: ["Giữ IP nguồn (client IP preservation)", "IP nguồn của chính kết nối, vì LB không thay IP nguồn của gói tin.", "Firewall của target phải mở cho IP client, không chỉ IP của LB."],
            why: "NLB mặc định bật tính năng này với target kiểu `instance`, nhưng tắt với target kiểu `ip` khi dùng TCP hoặc TLS. Muốn bật thì đặt thuộc tính `preserve_client_ip.enabled`; thay đổi chỉ áp dụng cho kết nối TCP mở sau đó. Gói tin phải đi thẳng từ LB tới target, nên target phải nằm cùng VPC với LB hoặc trong VPC peer cùng Region, và không đi qua Transit Gateway (https://docs.aws.amazon.com/elasticloadbalancing/latest/network/edit-target-group-attributes.html). Target thấy IP nào trong từng trường hợp: xem bài Elastic Load Balancing: ALB, NLB, GWLB.",
          },
          {
            cells: ["Kubernetes `externalTrafficPolicy: Local`", "IP nguồn của kết nối; node chỉ chuyển cho pod trên chính nó.", "Bỏ được một hop nhưng tải giữa các pod có thể lệch."],
            why: "Service kiểu `LoadBalancer` mặc định dùng `externalTrafficPolicy: Cluster`: IP nguồn bị che và request có thể đi thêm một hop sang node khác, đổi lại tải được chia đều. `Local` giữ IP nguồn, nhưng LB của một số cloud chia đều theo node và không biết mỗi node có bao nhiêu pod, nên node chạy một pod nhận tải ngang node chạy năm pod (https://kubernetes.io/docs/tasks/access-application-cluster/create-external-load-balancer/).",
          },
        ],
      },
    },
    {
      title: "Cần nhớ",
      points: [
        {
          t: "**Tin `X-Forwarded-For` có chọn lọc** — chỉ tin phần proxy của mình thêm, đọc từ phải sang.",
          why: "Client tự gửi được header này và proxy chỉ nối thêm, nên IP bên trái có thể giả. Rate limit theo IP giả làm vượt giới hạn hoặc qua mặt kiểm soát truy cập. Server nhận kết nối thẳng từ Internet thì không phần nào của header đáng tin (https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/X-Forwarded-For). Xem Rate Limiting.",
        },
        {
          t: "**HTTPS qua forward proxy dùng `CONNECT`** — proxy mở tunnel TCP, client tự bắt tay TLS với server đích.",
          why: "Proxy chỉ chuyển byte đã mã hoá nên không cache hay đọc được nội dung. Không phải proxy nào cũng hỗ trợ `CONNECT`, nhiều proxy chỉ cho cổng 443 (https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/Proxy_servers_and_tunneling).",
        },
        {
          t: "**Reverse proxy là cửa vào chung** — một bản duy nhất thành single point of failure.",
          why: "Mọi request đều qua nó, nên chạy ít nhất hai bản sau một địa chỉ chung. Xem High Availability & Redundancy.",
        },
      ],
    },
  ],
  tips: [
    "Vẽ cửa vào thì ghi rõ TLS kết thúc ở đâu và proxy nào thêm `X-Forwarded-For`.",
  ],
  cards: [
    ["Forward proxy khác reverse proxy ở điểm nào?", "Forward đại diện client đi ra và che IP client; reverse đại diện server nhận vào và che backend."],
    ["Vì sao không rate limit theo IP đầu tiên trong `X-Forwarded-For`?", "Client tự gửi được header này, proxy chỉ nối thêm; chỉ IP do proxy của mình thêm mới đáng tin."],
    ["Load balancer và API Gateway liên quan gì tới reverse proxy?", "Cả hai là reverse proxy: LB chuyên chia tải, Gateway thêm auth, rate limit và routing theo API."],
  ],
  related: ["lb"],
});
