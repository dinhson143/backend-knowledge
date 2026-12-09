BK.topic({
  id: "lb-algorithms",
  track: "sd",
  section: "sd-core",
  title: "Load Balancing Algorithms",
  goal: "Chọn thuật toán chia tải theo độ dài request, trạng thái backend và kiểu kết nối",
  needs: ["lb-gateway-cdn", "service-discovery"],
  tldr: {
    t: "Round robin chia đều **số request**, không chia đều **tải**. Request lệch độ dài thì dùng least request qua **power of two choices**; cần affinity thì hash; kết nối dài thì chia theo request.",
    why: "Google đo được round robin để CPU của task tải nặng nhất gấp tới 2 lần task nhẹ nhất (https://sre.google/sre-book/load-balancing-datacenter/). Least request đọc tải hiện tại của backend, nên request nặng không dồn vào cùng một chỗ.",
  },
  story: {
    problem: "Round robin chia đều request, nhưng vài request báo cáo 5 giây dồn vào một pod làm p99 cả service tăng vọt.",
    idea: "Chọn backend theo tín hiệu tải thật (số request đang chạy) và chia theo request thay vì theo kết nối.",
    tradeoff: "Thuật toán đọc tải phải biết trạng thái backend; backend lỗi nhanh trông như đang rảnh và hút thêm traffic.",
  },
  diagrams: [
    {
      src: "content/svg/lb-algorithms-rr-vs-p2c.svg",
      caption: "Cùng trạng thái tải, round robin gửi request kế tiếp vào backend đang kẹt vì tới lượt, còn P2C bốc hai backend và chọn cái ít request đang chạy hơn.",
      source: "https://www.envoyproxy.io/docs/envoy/latest/intro/arch_overview/upstream/load_balancing/load_balancers",
    },
  ],
  table: {
    head: ["Thuật toán", "Chọn backend theo", "Hợp khi", "Hỏng khi"],
    rows: [
      {
        cells: ["Round robin", "Lần lượt từng backend", "Request giống nhau, backend giống nhau", "Request dài ngắn lệch nhau nhiều"],
        why: "ALB mặc định `round_robin` và khuyên dùng khi request có độ phức tạp tương tự, target có năng lực tương tự (https://docs.aws.amazon.com/elasticloadbalancing/latest/application/edit-target-group-attributes.html). Nó không đọc tải, nên request nặng vẫn được chia như request nhẹ.",
      },
      {
        cells: ["Weighted round robin", "Lần lượt, backend trọng số cao xuất hiện nhiều hơn", "Backend khác cấu hình máy", "Trọng số tĩnh lệch khỏi sức chịu thật"],
        why: "Envoy cho endpoint trọng số cao xuất hiện thường hơn trong vòng xoay (https://www.envoyproxy.io/docs/envoy/latest/intro/arch_overview/upstream/load_balancing/load_balancers). Google cho backend tự báo QPS, lỗi, utilization để client tính trọng số động (https://sre.google/sre-book/load-balancing-datacenter/).",
      },
      {
        cells: ["Random", "Ngẫu nhiên trong các backend còn sống", "Không có active health check", "Không đọc tải, request nặng vẫn có thể dồn một chỗ"],
        why: "Envoy ghi random thường tốt hơn round robin khi không cấu hình health check, vì round robin dồn request của host lỗi sang host đứng ngay sau nó (https://www.envoyproxy.io/docs/envoy/latest/intro/arch_overview/upstream/load_balancing/load_balancers).",
      },
      {
        cells: ["Least request", "Backend có ít request đang chạy nhất", "Request dài ngắn khác nhau, backend khác nhau", "Backend lỗi nhanh trông như rảnh"],
        why: "ALB gọi là `least_outstanding_requests`. Với WebSocket, ALB chọn target theo thuật toán này một lần rồi gửi mọi message qua kết nối đó (https://docs.aws.amazon.com/elasticloadbalancing/latest/application/edit-target-group-attributes.html).",
      },
      {
        cells: ["Power of two choices (P2C)", "Bốc ngẫu nhiên 2 backend, lấy cái ít request hơn", "Nhiều LB chọn độc lập, cần tránh cùng dồn một host", "Backend lỗi nhanh vẫn trông rảnh, như least request"],
        why: "Envoy dùng P2C cho least request khi các trọng số bằng nhau; `choice_count` mặc định 2 (https://www.envoyproxy.io/docs/envoy/latest/api-v3/config/cluster/v3/cluster.proto). Envoy chọn P2C vì nó gần tốt bằng quét cả N host và chống herding: nhiều LB không cùng lao vào một host ít tải nhất (https://www.envoyproxy.io/docs/envoy/latest/intro/arch_overview/upstream/load_balancing/load_balancers). Mitzenmacher chứng minh 2 lựa chọn tốt hơn 1 theo cấp số mũ, còn 3 chỉ hơn 2 một hằng số (https://www.eecs.harvard.edu/~michaelm/abstracts/tpds2001.html).",
      },
      {
        cells: ["Ring hash, Maglev", "Hash của key (user, URL) trên vòng hoặc bảng", "Cần affinity: cache cục bộ, session", "Key nóng dồn một backend; hash không đọc tải"],
        why: "Thêm hay bớt một host trong N host chỉ ảnh hưởng khoảng 1/N request. Maglev dùng bảng 65537 phần tử, dựng nhanh hơn ring hash nhưng bớt host thì dời khoảng gấp đôi số key (https://www.envoyproxy.io/docs/envoy/latest/intro/arch_overview/upstream/load_balancing/load_balancers). Xem Consistent Hashing.",
      },
    ],
  },
  sections: [
    {
      title: "P2C chọn backend thế nào",
      flow: true,
      points: [
        {
          t: "**Bốc ngẫu nhiên 2 backend** trong số backend đang khoẻ.",
          why: "Envoy dùng P2C cho least request khi trọng số bằng nhau, `choice_count` mặc định 2 (https://www.envoyproxy.io/docs/envoy/latest/api-v3/config/cluster/v3/cluster.proto). Bốc ngẫu nhiên nên nhiều LB chạy độc lập hiếm khi bốc trùng cùng một cặp.",
        },
        {
          t: "**So số request đang chạy** của hai backend đó.",
          why: "Request báo cáo 5 giây giữ chỗ lâu nên backend kẹt nó có nhiều request đang chạy hơn. Round robin chỉ đếm lượt nên không thấy điều này.",
        },
        {
          t: "**Gửi request vào backend ít hơn**, không quét cả N backend.",
          why: "Nếu mọi LB cùng quét hết rồi chọn backend rảnh nhất, chúng cùng lao vào một host (herding); P2C tránh được mà vẫn gần tốt bằng quét cả N (https://www.envoyproxy.io/docs/envoy/latest/intro/arch_overview/upstream/load_balancing/load_balancers).",
        },
      ],
    },
    {
      title: "Kết nối dài: L4 chia kết nối, L7 chia request",
      points: [
        {
          t: "**L4 chọn backend mỗi kết nối** — gRPC, HTTP/2 giữ kết nối dài nên mọi RPC của nó dồn vào một backend.",
          why: "L4 chỉ chép byte giữa hai kết nối, không tách các stream bên trong (https://grpc.io/blog/grpc-load-balancing/). Client không kết nối lại thì backend mới scale ra không nhận được tải của client đó (https://github.com/grpc/proposal/blob/master/A9-server-side-conn-mgt.md). Chi tiết giao thức: xem HTTP/1.1, HTTP/2, HTTP/3.",
        },
        {
          t: "**Sửa bằng L7 hoặc client-side LB** — proxy L7 chia từng stream HTTP/2 ra nhiều backend.",
          why: "Client-side LB (gRPC tự giữ danh sách backend) bỏ được hop proxy nhưng phải có thư viện cho mỗi ngôn ngữ (https://grpc.io/blog/grpc-load-balancing/). Trên Kubernetes: xem Service Discovery, phần headless Service.",
        },
        {
          t: "**Phải giữ L4 thì đặt `MAX_CONNECTION_AGE`** ở server gRPC để client định kỳ kết nối lại.",
          why: "Hết tuổi, server gửi `GOAWAY` rồi cho RPC đang chạy làm xong; mỗi kết nối cộng jitter ±10% để không reconnect cùng lúc. Mặc định là vô hạn, nên không đặt thì kết nối sống mãi (https://github.com/grpc/proposal/blob/master/A9-server-side-conn-mgt.md).",
        },
        {
          t: "**Sticky session bỏ qua thuật toán** — chỉ request đầu được chọn, các request sau đi theo cookie.",
          why: "ALB dùng thuật toán cho lần chọn đầu, sau đó gửi cùng client về cùng target (https://docs.aws.amazon.com/elasticloadbalancing/latest/application/edit-target-group-attributes.html). Scale ra thêm target thì user cũ vẫn dính target cũ, tải lệch tới khi cookie hết hạn.",
        },
      ],
    },
    {
      title: "Bẫy khi chọn thuật toán",
      points: [
        {
          t: "**Least request hút vào backend lỗi** — backend trả `500` trong 1ms nên luôn có ít request đang chạy nhất.",
          why: "Google gọi hiện tượng này là sinkholing và sửa bằng cách đếm lỗi gần đây như request đang chạy (https://sre.google/sre-book/load-balancing-datacenter/). LB không có cách bù này thì cần outlier detection để loại backend đó. Xem LB Health Check & Outlier Detection.",
        },
        {
          t: "**Thuật toán khoá tính năng khác** — trên ALB, chỉ round robin dùng được slow start.",
          why: "`least_outstanding_requests` và `weighted_random` không bật được slow start; anomaly mitigation lại chỉ chạy với `weighted_random`, và `weighted_random` không dùng được sticky session (https://docs.aws.amazon.com/elasticloadbalancing/latest/application/edit-target-group-attributes.html).",
        },
        {
          t: "**Subsetting khi fleet lớn** — mỗi client chỉ nối một tập con backend thay vì nối tới mọi backend.",
          why: "Mỗi kết nối tốn bộ nhớ và CPU ở cả hai đầu, một phần vì health check định kỳ. Google dùng deterministic subsetting: trộn danh sách backend theo seed mỗi vòng để tải giữa các backend vẫn đều (https://sre.google/sre-book/load-balancing-datacenter/).",
        },
      ],
    },
  ],
  tips: [
    "Hỏi \"chọn thuật toán LB nào\": nêu độ dài request có lệch không, có cần affinity không, kết nối dài hay ngắn.",
    "Nhắc gRPC sau L4 LB dồn tải vào một backend và nêu cách sửa: L7, client-side LB hoặc `MAX_CONNECTION_AGE`.",
  ],
  cards: [
    ["Vì sao round robin vẫn làm lệch tải?", "Nó chia đều số request, không phải chi phí; request nặng dồn vào một backend thì backend đó quá tải."],
    ["Power of two choices làm gì và vì sao đủ tốt?", "Bốc ngẫu nhiên 2 backend, chọn cái ít request hơn. Hai lựa chọn đã giảm lệch tải theo cấp số mũ so với một."],
    ["Least request gặp backend lỗi nhanh thì sao?", "Backend trả lỗi ngay nên trông rảnh và hút thêm traffic (sinkholing). Đếm lỗi như request đang chạy hoặc bật outlier detection."],
  ],
  related: ["lb", "hash-ring"],
});
