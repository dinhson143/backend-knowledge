BK.topic({
  id: "lb-health-checks",
  track: "sd",
  section: "sd-core",
  title: "LB Health Check & Outlier Detection",
  goal: "Cấu hình health check, outlier detection, draining để loại backend hỏng mà không sập",
  needs: ["lb-algorithms"],
  tldr: {
    t: "Health check của LB chỉ kiểm **chính instance**, không kiểm dependency chung. **Outlier detection** loại backend lỗi theo traffic thật. Fail open và **draining** giữ việc loại backend không gây sập hay rớt request.",
    why: "Dependency chung chết thì mọi instance cùng trượt health check sâu, và tự động hoá rút hết chúng ra là sập toàn bộ (https://builder.aws.com/content/3Ev53O39izHCtWLzp4XU6t8PC1O/implementing-health-checks).",
  },
  story: {
    problem: "Health check gọi cả DB; DB chậm 30 giây, mọi pod cùng trượt, LB rút sạch fleet dù cache vẫn phục vụ được.",
    idea: "LB kiểm nhanh phần cục bộ, lỗi theo traffic thì outlier detection loại dần, dependency để monitoring riêng xử lý.",
    tradeoff: "Health check nông để lọt instance hỏng logic; fail open gửi traffic cả vào instance hỏng thật.",
  },
  diagrams: [
    {
      src: "content/svg/lb-health-checks-target-lifecycle.svg",
      caption: "Vòng đời một target trong ALB qua năm bước, nhánh unhealthy, và phần traffic mới tăng dần khi slow start rồi về 0 lúc draining.",
      source: "https://docs.aws.amazon.com/elasticloadbalancing/latest/application/target-group-health-checks.html",
    },
  ],
  table: {
    head: ["Mức kiểm", "Kiểm gì", "Ai nên hành động"],
    rows: [
      {
        cells: ["Liveness (nông)", "Process nhận kết nối, trả HTTP 200", "LB, hành động nhanh"],
        why: "LB thường chạy loại này; nó không phát hiện instance còn sống nhưng hỏng logic (https://builder.aws.com/content/3Ev53O39izHCtWLzp4XU6t8PC1O/implementing-health-checks). Vì thế deploy vẫn cần canary đo lỗi thật: xem Zero-downtime Deployment.",
      },
      {
        cells: ["Local health", "Tài nguyên riêng: đĩa ghi được, process phụ trợ còn chạy", "LB, hành động nhanh"],
        why: "Tài nguyên không dùng chung với instance khác nên hiếm khi hỏng cùng lúc trên cả fleet. Đây là mức AWS khuyên giới hạn cho health check hành động nhanh của LB (https://builder.aws.com/content/3Ev53O39izHCtWLzp4XU6t8PC1O/implementing-health-checks).",
      },
      {
        cells: ["Dependency health (sâu)", "Gọi được DB, cache, service phía sau", "Hệ thống trung tâm, có ngưỡng và người duyệt"],
        why: "Dependency chung hỏng làm mọi instance trượt cùng lúc. Check sâu còn biến dependency mềm thành dependency cứng: dependency chết kéo service chết theo. AWS đặt check này ở hệ thống trung tâm có rate limit, quá ngưỡng thì dừng và gọi người (https://builder.aws.com/content/3Ev53O39izHCtWLzp4XU6t8PC1O/implementing-health-checks).",
      },
      {
        cells: ["Anomaly / outlier", "So lỗi của một instance với các instance khác", "LB hoặc proxy, theo traffic thật"],
        why: "So với đồng loại bắt được lỗi mà instance không tự thấy, như lệch đồng hồ hay chạy code cũ. Đây là lưới bắt mọi lỗi không lường trước (https://builder.aws.com/content/3Ev53O39izHCtWLzp4XU6t8PC1O/implementing-health-checks). ALB có anomaly detection, cần ít nhất 3 target healthy (https://docs.aws.amazon.com/elasticloadbalancing/latest/application/edit-target-group-attributes.html).",
      },
    ],
  },
  sections: [
    {
      title: "Vòng đời một target trong LB",
      intro: "Một instance đi qua năm bước từ lúc đăng ký tới lúc tắt; số liệu theo ALB.",
      flow: true,
      points: [
        {
          t: "**Đăng ký và check đầu tiên** — ALB gửi traffic ngay khi target qua check đầu, không chờ đủ ngưỡng healthy.",
          why: "Ngưỡng `HealthyThresholdCount` (mặc định 5) không áp cho lần check đầu này (https://docs.aws.amazon.com/elasticloadbalancing/latest/application/load-balancer-target-groups.html). Nên endpoint health check phải chỉ trả 200 khi app đã sẵn sàng thật.",
        },
        {
          t: "**Slow start** — LB tăng dần phần traffic cho target mới trong 30–900 giây.",
          why: "ALB tăng tuyến tính, mặc định tắt (0). Target chỉ vào slow start khi có ít nhất một target healthy khác không ở slow start, nên đăng ký cả loạt vào target group rỗng thì không có slow start (https://docs.aws.amazon.com/elasticloadbalancing/latest/application/edit-target-group-attributes.html). Khác TCP slow start: đây là trọng số của LB.",
        },
        {
          t: "**Kiểm định kỳ khi phục vụ** — mặc định ALB kiểm mỗi 30 giây, trượt 2 lần liên tiếp thì loại.",
          why: "Timeout mặc định 5 giây, path `/`, mã thành công 200; cần 5 lần đạt liên tiếp mới nhận lại. Nghĩa là target hỏng có thể nhận traffic khoảng một phút trước khi bị loại (https://docs.aws.amazon.com/elasticloadbalancing/latest/application/target-group-health-checks.html).",
        },
        {
          t: "**Deregister và draining** — LB ngừng gửi request mới, chờ request đang chạy tối đa `deregistration_delay` (mặc định 300 giây).",
          why: "Khoảng 0–3600 giây; hết request đang chạy thì ALB xong sớm. Target tự đóng kết nối trước hạn thì client nhận lỗi `5xx` (https://docs.aws.amazon.com/elasticloadbalancing/latest/application/edit-target-group-attributes.html). Kubernetes gỡ endpoint song song với `SIGTERM`: xem Signal & Graceful Shutdown.",
        },
        {
          t: "**Unused rồi tắt** — hết delay, target chuyển `unused` và mới được dừng an toàn.",
          why: "Khác ALB, NLB vẫn chuyển traffic trên kết nối cũ không idle suốt lúc draining; AWS khuyên delay tối thiểu 120 giây và bật `deregistration_delay.connection_termination.enabled` nếu muốn LB đóng kết nối khi hết hạn (https://docs.aws.amazon.com/elasticloadbalancing/latest/network/edit-target-group-attributes.html).",
        },
      ],
    },
    {
      title: "Loại backend mà không tự gây sập",
      points: [
        {
          t: "**Outlier detection loại theo traffic thật** — Envoy loại host sau 5 lỗi `5xx` liên tiếp.",
          why: "Thời gian loại = 30 giây × số lần đã bị loại, tối đa 300 giây; mặc định không loại quá 10% cluster. Active health check đạt thì host được nhận lại ngay (https://www.envoyproxy.io/docs/envoy/latest/api-v3/config/cluster/v3/outlier_detection.proto, https://www.envoyproxy.io/docs/envoy/latest/intro/arch_overview/upstream/outlier).",
        },
        {
          t: "**Fail open** — mọi target của ALB cùng unhealthy thì ALB gửi traffic tới tất cả, bất kể health.",
          why: "Ngưỡng chỉnh được qua `target_group_health.unhealthy_state_routing.minimum_healthy_targets.*`, mặc định là 1 target (https://docs.aws.amazon.com/elasticloadbalancing/latest/application/load-balancer-target-groups.html). Fail open cứu khi check sai, nhưng AWS vẫn thận trọng vì chưa kiểm được nó chạy đúng với mọi kiểu quá tải hay lỗi một phần (https://builder.aws.com/content/3Ev53O39izHCtWLzp4XU6t8PC1O/implementing-health-checks).",
        },
        {
          t: "**Panic threshold của Envoy** — dưới 50% host khoẻ thì Envoy bỏ qua health và chia cho mọi host.",
          why: "Đặt 0% để tắt panic. Có thể cấu hình panic thành chặn hết traffic thay vì chia đều: giảm tải cho upstream đang khó, đổi lại chặn cả request lẽ ra thành công (https://www.envoyproxy.io/docs/envoy/latest/intro/arch_overview/upstream/load_balancing/panic_threshold).",
        },
        {
          t: "**Ưu tiên health check** — khi quá tải, chừa worker riêng và cho health check qua concurrency limit.",
          why: "Server chậm làm health check timeout, LB rút instance, phần còn lại gánh thêm rồi cũng trượt. AWS chạy check dependency ở thread nền cập nhật cờ, và phải giám sát thread đó (https://builder.aws.com/content/3Ev53O39izHCtWLzp4XU6t8PC1O/implementing-health-checks).",
        },
        {
          t: "**Chủ động báo sắp tắt** — instance trả health check trượt trước khi dừng để LB rút nó sớm.",
          why: "Google gọi trạng thái này là lame duck: vẫn phục vụ nhưng xin client ngừng gửi request mới (https://sre.google/sre-book/load-balancing-datacenter/). Envoy có `/healthcheck/fail` làm việc này trước khi tắt hay restart (https://www.envoyproxy.io/docs/envoy/latest/operations/admin).",
        },
      ],
    },
  ],
  tips: [
    "Hỏi \"health check nên kiểm DB không\": không cho LB; LB kiểm cục bộ, dependency để monitoring có ngưỡng và người quyết.",
    "Nói được ba con số ALB: kiểm mỗi 30 giây, trượt 2 lần thì loại, draining mặc định 300 giây.",
  ],
  cards: [
    ["Vì sao health check sâu gây sập toàn bộ?", "Dependency chung chết làm mọi instance cùng trượt; LB rút hết, kể cả instance còn phục vụ được một phần."],
    ["Outlier detection khác active health check thế nào?", "Outlier detection suy ra từ lỗi của traffic thật; active health check tự gửi request thăm dò."],
    ["Deploy xong client vẫn gặp 502 vài giây, kiểm gì trước?", "Instance cũ có tắt trước khi draining xong không, và có phục vụ thêm sau `SIGTERM` để LB kịp gỡ không."],
  ],
  related: ["lb", "ecs-flow"],
});
