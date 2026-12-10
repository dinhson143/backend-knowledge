BK.topic({
  id: "dns-traffic-routing",
  track: "sd",
  section: "sd-core",
  title: "DNS Traffic Routing & Failover",
  goal: "Chọn routing policy, health check và TTL để DNS đưa user tới region khoẻ",
  needs: ["net-dns-deep", "multi-region"],
  tldr: {
    t: "DNS trả IP khác nhau theo **routing policy**: weighted, latency-based, geolocation, failover. Health check loại endpoint hỏng khỏi câu trả lời. Failover mất thời gian phát hiện cộng **TTL** của cache.",
    why: "Route 53 kiểm health định kỳ chứ không kiểm lúc query tới (https://docs.aws.amazon.com/Route53/latest/DeveloperGuide/health-checks-how-route-53-chooses-records.html). Đổi câu trả lời xong, resolver vẫn dùng bản cache tới hết TTL. DNS chỉ chọn region hoặc endpoint; chia tải trong region vẫn là việc của load balancer. Cơ chế resolve và TTL: xem DNS.",
  },
  story: {
    problem: "Region chính sập; DNS đã trỏ sang region dự phòng nhưng nhiều user vẫn lỗi thêm vài phút.",
    idea: "Gắn health check cho từng record, đặt TTL ngắn cho record cần failover, để DNS tự trả region khoẻ.",
    tradeoff: "TTL ngắn tăng số query tới DNS; health check thô có thể báo khoẻ khi app đã hỏng.",
  },
  diagrams: [
    {
      src: "content/svg/dns-traffic-routing-failover.svg",
      caption: "Failover qua DNS với mặc định Route 53: phát hiện mất khoảng 90 giây, cộng TTL 60 giây của cache, tệ nhất khoảng 2,5 phút.",
      source: "https://docs.aws.amazon.com/Route53/latest/DeveloperGuide/dns-failover-determining-health-of-endpoints.html",
    },
  ],
  table: {
    head: ["Policy", "Chọn record theo", "Dùng khi"],
    rows: [
      {
        cells: ["Failover", "Primary khi khoẻ, secondary khi primary hỏng.", "Active-passive giữa hai region."],
        why: "Primary và secondary đều hỏng thì Route 53 trả primary. Secondary không gắn health check thì luôn được trả khi primary hỏng, kể cả khi nó cũng hỏng (https://docs.aws.amazon.com/Route53/latest/DeveloperGuide/health-checks-how-route-53-chooses-records.html).",
      },
      {
        cells: ["Weighted", "Tỉ lệ trọng số của record trên tổng trọng số nhóm.", "Chuyển dần traffic, canary giữa hai stack."],
        why: "Trọng số 1 và 255 cho record đầu 1/256 traffic; đặt 0 để ngừng gửi. Khi mọi record trong nhóm có health check, record trọng số 0 vẫn được trả lúc mọi record trọng số dương đều hỏng (https://docs.aws.amazon.com/Route53/latest/DeveloperGuide/routing-policy-weighted.html).",
      },
      {
        cells: ["Latency-based", "Region có latency tới user thấp nhất theo số đo của AWS.", "Active-active nhiều region, cần nhanh nhất."],
        why: "Số đo là latency giữa vị trí user và từng region AWS, lấy trong một khoảng thời gian, nên user tuần này vào Oregon tuần sau có thể vào Singapore (https://docs.aws.amazon.com/Route53/latest/DeveloperGuide/routing-policy-latency.html).",
      },
      {
        cells: ["Geolocation", "Vị trí nguồn query: châu lục, quốc gia, bang ở Mỹ.", "Nội dung theo nước, giới hạn vùng phân phối."],
        why: "Vùng nhỏ hơn được ưu tiên khi chồng nhau. IP không định vị được và vùng chưa có record sẽ nhận \"no answer\" nếu thiếu record mặc định (https://docs.aws.amazon.com/Route53/latest/DeveloperGuide/routing-policy-geo.html).",
      },
      {
        cells: ["Geoproximity", "Resource gần user nhất, khoảng cách chỉnh bằng bias.", "Dời bớt traffic từ region này sang region kia."],
        why: "Khoảng cách tính lại bằng `actual distance * (1 - bias/100)`, bias từ -99 tới 99: bias dương nới vùng phục vụ của resource, bias âm thu hẹp. AWS khuyên đổi bias từng bước nhỏ vì user ở vùng giáp ranh có thể dồn sang một phía (https://docs.aws.amazon.com/Route53/latest/DeveloperGuide/routing-policy-geoproximity.html).",
      },
      {
        cells: ["Multivalue answer", "Tối đa 8 record khoẻ chọn ngẫu nhiên.", "Client tự thử IP khác khi IP đầu lỗi."],
        why: "Giữ câu trả lời dưới 512 byte để resolver không phải thử lại qua TCP (https://docs.aws.amazon.com/Route53/latest/DeveloperGuide/best-practices-dns.html).",
      },
    ],
  },
  sections: [
    {
      title: "Failover qua DNS từ lúc region hỏng",
      intro: "Với mặc định của Route 53, traffic rời region hỏng qua bốn bước; mỗi bước cộng thêm thời gian.",
      flow: true,
      points: [
        {
          t: "**Health checker phát hiện lỗi** — mỗi checker gửi request định kỳ, mặc định 30 giây một lần.",
          why: "`RequestInterval` là 10 hoặc 30 giây, mặc định 30 (https://docs.aws.amazon.com/Route53/latest/APIReference/API_HealthCheckConfig.html). HTTP được coi là khoẻ khi nối TCP trong 4 giây và nhận 2xx hoặc 3xx trong 2 giây sau đó (https://docs.aws.amazon.com/Route53/latest/DeveloperGuide/dns-failover-determining-health-of-endpoints.html).",
        },
        {
          t: "**Đủ ngưỡng thì đổi trạng thái** — endpoint unhealthy sau `FailureThreshold` lần lỗi liên tiếp, mặc định 3.",
          why: "Ngưỡng nhận từ 1 đến 10. Route 53 coi endpoint khoẻ khi hơn 18% checker báo khoẻ, để vài nơi bị cô lập mạng không làm failover nhầm (https://docs.aws.amazon.com/Route53/latest/DeveloperGuide/dns-failover-determining-health-of-endpoints.html).",
        },
        {
          t: "**Route 53 ngừng trả record hỏng** — query mới nhận IP của record khoẻ, không cần ai sửa record.",
          why: "Health check và routing chạy trên data plane, AWS khuyên dùng chúng cho failover thay vì sửa record qua control plane lúc sự cố (https://docs.aws.amazon.com/Route53/latest/DeveloperGuide/best-practices-dns.html).",
        },
        {
          t: "**Cache hết hạn** — resolver đã cache IP cũ chỉ hỏi lại sau TTL.",
          why: "Ước tính với mặc định: 30 giây × 3 lần cộng TTL 60 giây là khoảng 2,5 phút tệ nhất; đây là phép cộng, không phải số AWS công bố. Kết nối keep-alive mở sẵn không resolve lại, nên client còn bám IP cũ tới khi kết nối lỗi.",
        },
      ],
    },
    {
      title: "Cần nhớ",
      points: [
        {
          t: "**TTL cho record failover** — 60 hoặc 120 giây là lựa chọn phổ biến; record ít đổi để 1 giờ tới 1 ngày.",
          why: "AWS khuyên TTL trong khoảng 60 tới 172.800 giây. TTL ngắn thấy thay đổi nhanh hơn nhưng tăng số query và phụ thuộc DNS hơn (https://docs.aws.amazon.com/Route53/latest/DeveloperGuide/best-practices-dns.html).",
        },
        {
          t: "**Hết record khoẻ thì fail open** — Route 53 coi mọi record khoẻ, trả lời theo policy thay vì trả rỗng.",
          why: "DNS phải trả một câu trả lời mà không có căn cứ chọn record nào. Record không gắn health check luôn được coi là khoẻ (https://docs.aws.amazon.com/Route53/latest/DeveloperGuide/health-checks-how-route-53-chooses-records.html).",
        },
        {
          t: "**Geolocation đoán vị trí từ resolver** — chỉ chính xác hơn khi resolver gửi EDNS Client Subnet.",
          why: "Resolver không hỗ trợ ECS thì Route 53 dùng IP của resolver; có ECS thì dùng IP user đã cắt ngắn (https://docs.aws.amazon.com/Route53/latest/DeveloperGuide/routing-policy-edns0.html, https://www.rfc-editor.org/rfc/rfc7871). User dùng resolver công cộng ở nước khác có thể bị định tuyến sai.",
        },
        {
          t: "**Cần ổn định thì dùng geolocation** — latency-based có thể đưa cùng một user sang region khác theo thời gian.",
          why: "AWS khuyên geolocation hoặc geoproximity khi cần định tuyến ổn định (https://docs.aws.amazon.com/Route53/latest/DeveloperGuide/best-practices-dns.html). Dữ liệu có home region: xem Geo-partitioning & Data Residency.",
        },
        {
          t: "**Health check nông báo khoẻ sai** — trả 200 từ web server không chứng minh region phục vụ được.",
          why: "Calculated health check gộp tối đa 256 health check con theo AND, OR hoặc ngưỡng x trên y (https://docs.aws.amazon.com/Route53/latest/DeveloperGuide/health-checks-creating-values.html). Endpoint `/health` nên kiểm phụ thuộc chính, cân nhắc kỹ để một dependency phụ hỏng không kéo cả region ra.",
        },
        {
          t: "**Anycast không chờ TTL** — Global Accelerator giữ IP tĩnh, đổi endpoint cho kết nối mới khi endpoint hỏng.",
          why: "IP tĩnh được anycast từ edge AWS; client không cần resolve lại nên cache DNS không làm chậm failover. Kết nối đang mở vẫn đi tới endpoint cũ tới idle timeout, 340 giây với TCP (https://docs.aws.amazon.com/global-accelerator/latest/dg/introduction-how-it-works.html).",
        },
        {
          t: "**Runtime và pool giữ IP cũ** — đặt TTL cache DNS của runtime và tuổi tối đa cho kết nối để app resolve lại sau failover.",
          why: "JVM cache kết quả lookup ngay trong process theo `networkaddress.cache.ttl`. Mặc định JVM giữ trong một khoảng do bản cài đặt quyết định, giữ mãi mãi nếu có security manager, còn lookup lỗi được giữ 10 giây (https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/net/InetAddress.html). Pool HTTP hay DB chỉ resolve khi mở kết nối mới, nên kết nối cũ vẫn đi tới IP cũ. Giới hạn tuổi kết nối như Go `SetConnMaxLifetime` buộc pool đóng kết nối quá tuổi và mở kết nối mới, nhờ đó resolve lại DNS (https://pkg.go.dev/database/sql#DB.SetConnMaxLifetime). Cách cấu hình pool nằm ở bài Connection Pool.",
        },
      ],
    },
  ],
  tips: [
    "Nói thời gian failover bằng công thức: chu kỳ check × ngưỡng lỗi + TTL, rồi mới chọn TTL.",
    {
      t: "Active-active thì ghép latency record ở trên, weighted record mỗi region ở dưới, bật Evaluate Target Health.",
      why: "Region có mọi weighted record hỏng thì Route 53 lùi khỏi nhánh đó và chọn region có latency tốt kế tiếp (https://docs.aws.amazon.com/Route53/latest/DeveloperGuide/dns-failover-complex-configs.html).",
    },
  ],
  cards: [
    ["Đổi DNS sang region dự phòng rồi mà user vẫn lỗi, vì sao?", "Resolver và cache DNS trong runtime còn giữ IP cũ, và kết nối keep-alive trong pool không resolve lại cho tới khi bị đóng."],
    ["Mọi endpoint đều unhealthy thì Route 53 trả gì?", "Coi mọi record là khoẻ và chọn theo routing policy, không trả rỗng."],
    ["Khi nào chọn geolocation thay latency-based?", "Khi cần user luôn về cùng region, như dữ liệu theo nước hoặc quyền phân phối nội dung."],
  ],
});
