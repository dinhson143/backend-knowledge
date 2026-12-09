// Phần signal, PID 1, handler trong process nằm ở Signal & Graceful Shutdown; chiến lược deploy ở Zero-downtime Deployment.
// Topic này nói đường traffic: từ lúc xoá pod tới SIGKILL, LB, keep-alive và kết nối sống lâu.
BK.topic({
  id: "graceful-shutdown-drain",
  track: "sd",
  section: "sd-core",
  title: "Graceful shutdown: drain traffic",
  goal: "Tắt pod không rớt request: preStop, deregistration, keep-alive, GOAWAY, gRPC, WebSocket",
  needs: ["deployment-safety", "os-signals-shutdown"],
  tldr: {
    t: "Xoá pod thì việc rút endpoint và việc tắt app chạy **song song**. Dùng `preStop` sleep chờ LB ngừng gửi, rồi **drain có deadline**, báo client đổi kết nối, xong trước khi hết grace.",
    why: "Kubelet bắt đầu tắt pod cùng lúc control plane rút pod khỏi EndpointSlice, còn kube-proxy và LB cập nhật trễ hơn (https://kubernetes.io/docs/concepts/workloads/pods/pod-termination/). AWS gọi đây là race condition và khuyên `preStop` sleep (https://docs.aws.amazon.com/eks/latest/best-practices/load-balancing.html).",
  },
  story: {
    problem: "App bắt `SIGTERM` đúng, vẫn có vài chục 502 mỗi lần deploy, và client gRPC dồn hết vào pod cũ.",
    idea: "Cho LB rút pod trước khi app đóng listener, drain có hạn, rồi chủ động bảo client mở kết nối mới nơi khác.",
    tradeoff: "Mỗi pod tắt chậm thêm vài giây tới vài chục giây, nên rollout lâu hơn và cần thêm pod dự phòng.",
  },
  diagrams: [
    {
      src: "content/svg/graceful-shutdown-drain-timeline.svg",
      caption: "Dòng thời gian xoá pod: preStop chạy trong lúc endpoint và load balancer cập nhật trễ, SIGTERM tới sau đó, hết grace thì SIGKILL.",
      source: "https://kubernetes.io/docs/concepts/workloads/pods/pod-termination/",
    },
  ],
  sections: [
    {
      title: "Dòng thời gian khi xoá pod",
      intro: "Sáu bước từ lệnh xoá pod tới `SIGKILL`. Bước 2 và 3 chạy song song: đây là gốc của 502 khi deploy.",
      flow: true,
      points: [
        {
          t: "**Đặt deletionTimestamp** — API server đánh dấu pod đang xoá; đồng hồ `terminationGracePeriodSeconds` (mặc định 30 giây) bắt đầu chạy.",
          why: "Grace tính cho cả `preStop` lẫn thời gian app tự thoát, không phải chỉ phần sau `SIGTERM` (https://kubernetes.io/docs/concepts/containers/container-lifecycle-hooks/).",
        },
        {
          t: "**Kubelet chạy preStop** — `preStop` phải chạy xong thì kubelet mới gửi `SIGTERM` tới PID 1.",
          why: "Hook không chạy song song với signal: TERM chỉ được gửi khi hook kết thúc (https://kubernetes.io/docs/concepts/containers/container-lifecycle-hooks/). Không có `preStop` thì `SIGTERM` tới gần như ngay, đúng lúc LB còn gửi request.",
        },
        {
          t: "**Endpoint chuyển terminating** — cùng lúc bước 2, EndpointSlice đặt `ready=false` cho pod đang xoá.",
          why: "Endpoint chưa bị xoá ngay mà mang điều kiện `terminating`; `serving` vẫn cho biết pod còn phục vụ được (https://kubernetes.io/docs/concepts/services-networking/endpoint-slices/). Nên trong Kubernetes không cần tự làm fail readiness để rút pod khỏi Service.",
        },
        {
          t: "**Proxy và LB cập nhật trễ** — kube-proxy sửa iptables, AWS Load Balancer Controller gọi API ELB; trong lúc đó request mới vẫn tới pod.",
          why: "Cả hai nhận thay đổi qua `watch` rồi mới áp dụng, độ trễ tuỳ tải của API server và API ELB (https://docs.aws.amazon.com/eks/latest/best-practices/load-balancing.html). Vì thế `preStop` sleep vài giây giữ app mở listener trong khoảng này.",
        },
        {
          t: "**SIGTERM và drain** — app đóng listener, chờ request dở với deadline, báo kết nối giữ lâu đóng lại, đóng tài nguyên, thoát mã 0.",
          why: "Cách app bắt signal và đóng tài nguyên: xem Signal & Graceful Shutdown. Với HTTP/2 và gRPC, \"báo đóng\" là gửi GOAWAY; với WebSocket là close frame (bảng dưới mục Kết nối sống lâu).",
        },
        {
          t: "**Hết grace thì SIGKILL** — process còn sống bị giết; request chưa xong thành lỗi phía client.",
          why: "Nếu `preStop` còn chạy khi hết grace, kubelet cho thêm đúng một lần 2 giây (https://kubernetes.io/docs/concepts/workloads/pods/pod-termination/). Không code nào chạy sau `SIGKILL`, nên log, metric chưa flush cũng mất.",
        },
      ],
    },
    {
      title: "Chỉnh thông số cho khớp",
      points: [
        {
          t: "**Ngân sách grace**: `preStop` sleep cộng deadline drain cộng thời gian đóng tài nguyên phải nhỏ hơn `terminationGracePeriodSeconds`.",
          why: "Grace mặc định 30 giây bao gồm cả `preStop` (https://kubernetes.io/docs/concepts/containers/container-lifecycle-hooks/). Ví dụ sleep 10 giây, drain 20 giây, đóng 5 giây thì grace cần ít nhất 35 giây, không phải 30.",
        },
        {
          t: "**Dùng `preStop: sleep`** thay `exec: sleep` khi cluster từ 1.30: kubelet tự ngủ, image không cần binary `sleep`.",
          why: "Sleep action beta bật mặc định từ 1.30, GA ở 1.34 (https://kubernetes.io/docs/reference/command-line-tools-reference/feature-gates/). Image distroless không có shell (https://github.com/GoogleContainerTools/distroless), nên `exec` gọi `sleep` lỗi và pod nhận TERM ngay.",
        },
        {
          t: "**`deregistration_delay` của ALB** (mặc định 300 giây) phải đủ cho request lâu nhất, và pod phải sống tới lúc đó.",
          why: "Trong lúc `draining`, ALB không gửi request mới nhưng chờ request dở. Target đóng kết nối trước khi hết delay thì client nhận lỗi 5xx; target hết request và kết nối thì ALB hoàn tất sớm (https://docs.aws.amazon.com/elasticloadbalancing/latest/application/edit-target-group-attributes.html). Nên grace của pod cũng phải phủ request dài nhất, không chỉ delay của ALB.",
        },
        {
          t: "**Idle timeout của app lớn hơn idle timeout của LB** (ALB mặc định 60 giây), không thì có 502 ngẫu nhiên.",
          why: "App đóng kết nối idle trước, LB có thể gửi request vào đúng kết nối đó trước khi nhận gói FIN và trả 502 (https://docs.aws.amazon.com/elasticloadbalancing/latest/application/edit-load-balancer-attributes.html). Lỗi này xảy ra cả lúc không deploy.",
        },
        {
          t: "**Drain luôn có deadline**, hết hạn thì đóng cứng: Go `Shutdown(ctx)`, gRPC `GracefulStop` rồi `Stop`.",
          why: "Go `Shutdown` chờ vô hạn kết nối về idle nếu context không có hạn, và không chờ kết nối đã hijack như WebSocket (https://pkg.go.dev/net/http#Server.Shutdown). gRPC-Go `GracefulStop` chặn tới khi mọi RPC xong, nên stream không bao giờ xong giữ nó mãi; `Stop` đóng ngay mọi kết nối và huỷ RPC đang chạy (https://github.com/grpc/grpc-go/blob/master/server.go).",
        },
      ],
    },
    {
      title: "Kết nối sống lâu",
      intro: "Đóng listener chỉ chặn kết nối mới. Kết nối đang mở phải được báo đóng theo đúng giao thức của nó.",
      table: {
        head: ["Kết nối", "Báo client rời đi", "Bẫy hay gặp"],
        rows: [
          {
            cells: ["HTTP/1.1 keep-alive", "Gửi `Connection: close` ở response cuối rồi đóng.", "Đóng kết nối idle có thể trùng lúc client vừa gửi request."],
            why: "`close` báo bên gửi sẽ đóng kết nối sau response này (https://www.rfc-editor.org/rfc/rfc9112#section-9.6). RFC 9112 §9.5 nêu đúng race: server thấy kết nối idle, client thấy request đang đi. Điều kiện client được tự retry nằm ở RFC 9110 §9.2.2 (https://www.rfc-editor.org/rfc/rfc9110#section-9.2.2).",
          },
          {
            cells: ["HTTP/2", "GOAWAY hai lần: lần đầu stream ID tối đa, sau một RTT gửi ID thật.", "Stream trên last-stream-id chưa được xử lý, retry an toàn."],
            why: "Quy trình hai bước ở RFC 9113 §6.8 cho stream đang tạo kịp tới (https://www.rfc-editor.org/rfc/rfc9113.html#section-6.8). Go `net/http` gửi GOAWAY khi gọi `Shutdown`: gói http2 đăng ký hàm dừng gọn qua `RegisterOnShutdown` (https://github.com/golang/net/blob/master/http2/server.go).",
          },
          {
            cells: ["gRPC", "`GracefulStop` gửi GOAWAY; `MAX_CONNECTION_AGE` buộc client nối lại định kỳ.", "Không đặt max age thì pod mới scale lên gần như không nhận traffic."],
            why: "Client giữ một kết nối HTTP/2 lâu dài, LB L4 chỉ chia theo kết nối. `MAX_CONNECTION_AGE` có jitter ±10%, `MAX_CONNECTION_AGE_GRACE` giới hạn thời gian chờ RPC dở; cả hai cùng `MAX_CONNECTION_IDLE` đều mặc định vô hạn (https://github.com/grpc/proposal/blob/master/A9-server-side-conn-mgt.md).",
          },
          {
            cells: ["WebSocket", "Gửi close frame mã 1001 (going away) hoặc 1012 (service restart).", "Mọi client nối lại cùng lúc thành thundering herd."],
            why: "1001 nghĩa là endpoint rời đi, như server tắt (https://www.rfc-editor.org/rfc/rfc6455#section-7.4.1); 1012 có trong registry IANA (https://www.iana.org/assignments/websocket/websocket.xml). Client nên nối lại với backoff có jitter (xem Timeout, Retry & Circuit Breaker); đóng dần theo lô phía server là cách làm thực tế, không phải quy định của RFC.",
          },
        ],
      },
    },
    {
      title: "Mẫu cấu hình pod",
      code: {
        lang: "yaml",
        lines: [
          "spec:",
          ["  terminationGracePeriodSeconds: 45", "Lớn hơn 10 (sleep) + 25 (drain) + vài giây đóng tài nguyên."],
          "  containers:",
          "    - name: api",
          "      lifecycle:",
          "        preStop:",
          "          sleep:",
          ["            seconds: 10", "Chờ kube-proxy và LB ngừng gửi request mới; app vẫn phục vụ bình thường."],
          "      readinessProbe:",
          "        httpGet:",
          "          path: /ready",
          "          port: 8080",
          ["      env:", "App đọc biến này làm deadline drain sau khi nhận `SIGTERM`."],
          "        - name: DRAIN_TIMEOUT_SECONDS",
          "          value: \"25\"",
        ],
      },
    },
  ],
  tips: [
    {
      t: "Deploy vẫn 502 thì soát ba chỗ: race rút endpoint, idle timeout của app, kết nối sống lâu chưa báo đóng.",
      why: "Ba nguyên nhân có triệu chứng giống nhau nhưng cách sửa khác: `preStop` sleep, tăng keep-alive timeout của app, GOAWAY hoặc close frame.",
    },
  ],
  cards: [
    ["Vì sao `preStop` sleep giảm 502 khi deploy?", "`SIGTERM` chỉ gửi sau khi `preStop` xong, trong khi LB rút endpoint song song; app còn mở listener tới khi LB ngừng gửi."],
    ["Thêm pod gRPC mà pod mới gần như không nhận traffic. Vì sao?", "Client giữ kết nối HTTP/2 cũ mãi. Đặt `MAX_CONNECTION_AGE` để server gửi GOAWAY, client nối lại và được chia đều."],
    ["`preStop` sleep 10, drain 25 giây, grace để mặc định. Hỏng gì?", "Grace 30 giây tính cả `preStop`, nên drain chỉ còn 20 giây; request dài bị `SIGKILL` cắt ngang."],
  ],
  related: ["eks-flow", "ecs-flow"],
});
