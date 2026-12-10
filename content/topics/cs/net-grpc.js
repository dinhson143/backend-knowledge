BK.topic({
  id: "net-grpc",
  track: "cs",
  section: "cs-net",
  title: "gRPC: deadline, status, retry",
  goal: "Đặt deadline, chọn status code và cấu hình retry cho lời gọi gRPC",
  needs: ["net-http-versions"],
  tldr: {
    t: "gRPC **không có deadline mặc định**: client phải tự đặt. Deadline đi theo chuỗi lời gọi, status code quyết định có retry không, retry khai trong service config.",
    why: "Thiếu deadline thì một service chậm giữ mọi caller đứng chờ vô hạn (https://grpc.io/docs/guides/deadlines/).",
  },
  story: {
    problem: "Service C treo, B và A chờ mãi, thread pool của cả chuỗi cạn và toàn hệ thống đứng.",
    idea: "Mỗi lời gọi có deadline, deadline còn lại truyền xuống service sau, hết giờ thì mọi tầng dừng việc.",
    tradeoff: "Deadline quá ngắn gây lỗi giả; retry kèm timeout dài có thể nhân tải lên service đang yếu.",
  },
  diagrams: [
    {
      src: "content/svg/net-grpc-deadline-propagation.svg",
      caption: "A đặt deadline 300 ms, B truyền tiếp 200 ms còn lại cho C, hết hạn thì A nhận `DEADLINE_EXCEEDED` còn call ở B và C bị huỷ.",
      source: "https://grpc.io/docs/guides/deadlines/",
    },
  ],
  table: {
    head: ["Loại RPC", "Client gửi", "Server trả", "Ví dụ"],
    rows: [
      ["Unary", "1 message", "1 message", "Lấy thông tin một user"],
      ["Server streaming", "1 message", "Chuỗi message", "Đẩy cập nhật giá"],
      ["Client streaming", "Chuỗi message", "1 message", "Upload theo từng mảnh"],
      {
        cells: ["Bidirectional streaming", "Chuỗi message", "Chuỗi message", "Chat, đồng bộ hai chiều"],
        why: "Hai chiều độc lập nhau nên mỗi bên đọc và ghi theo thứ tự tuỳ ý. Thứ tự message chỉ được giữ trong từng chiều (https://grpc.io/docs/what-is-grpc/core-concepts/).",
      },
    ],
  },
  points: [
    {
      t: "**`UNAVAILABLE`** retry với backoff; **`FAILED_PRECONDITION`** và **`INVALID_ARGUMENT`** không retry khi chưa sửa gì.",
      why: "`INVALID_ARGUMENT` do chính input, không phụ thuộc trạng thái hệ thống. `FAILED_PRECONDITION` do trạng thái hiện tại, nên sửa trạng thái rồi mới gọi lại. `UNAVAILABLE` thường tạm thời, nhưng retry thao tác không idempotent vẫn có thể không an toàn (https://grpc.io/docs/guides/status-codes/).",
    },
    {
      t: "**Retry policy** đặt theo method trong service config: `maxAttempts`, backoff, `retryableStatusCodes`.",
      why: "Không có policy thì gRPC chỉ retry trong suốt (transparent) khi RPC hỏng do race mức thấp, chưa tới logic ứng dụng. Backoff có jitter ±20%, và sau khi nhận header response thì RPC coi như đã chốt, không retry nữa (https://grpc.io/docs/guides/retry/).",
    },
    {
      t: "**Retry throttling** cắt retry khi tỉ lệ lỗi cao, tránh retry storm.",
      why: "Mỗi RPC lỗi trừ 1 token, mỗi RPC thành công cộng `tokenRatio`; token dưới nửa `maxTokens` thì dừng retry (https://grpc.io/docs/guides/retry/).",
    },
    {
      t: "**Keepalive** (HTTP/2 PING) phát hiện kết nối chết; đặt khoảng cách PING quá ngắn thì server đóng bằng `too_many_pings`.",
      why: "Client mặc định tắt keepalive, server cho phép PING cách nhau tối thiểu 5 phút. Không nên đặt dưới khoảng một phút khi chưa thoả thuận với chủ service (https://grpc.io/docs/guides/keepalive/).",
    },
  ],
  sections: [
    {
      title: "Deadline đi qua chuỗi lời gọi",
      flow: true,
      points: [
        {
          t: "**A đặt deadline** cho cả RPC, ví dụ 300 ms.",
          why: "Deadline là mốc thời gian tuyệt đối cho cả RPC, không phải timeout của từng bước. Quá mốc này thì client nhận `DEADLINE_EXCEEDED` (https://grpc.io/docs/guides/deadlines/).",
        },
        {
          t: "**B lan truyền deadline** khi gọi C, gửi thời gian còn lại 200 ms.",
          why: "Gửi thời gian còn lại thay vì giờ tuyệt đối nên không lệ thuộc đồng hồ lệch giữa các máy. Java và Go bật sẵn, C++ phải bật tay (https://grpc.io/docs/guides/deadlines/).",
        },
        {
          t: "**Hết hạn**, A nhận `DEADLINE_EXCEEDED` dù C chưa trả lời.",
          why: "Lỗi này chưa chắc là thất bại: response chỉ đến muộn, thao tác ghi có thể đã chạy xong, nên retry ghi cần idempotency key (https://grpc.io/docs/guides/status-codes/).",
        },
        {
          t: "**Call ở B và C thành `CANCELLED`**; code phải tự kiểm tra cancellation.",
          why: "gRPC huỷ call, nhưng việc server đã tách ra chạy riêng (thread, goroutine) vẫn chạy tiếp nếu code không kiểm tra trạng thái huỷ (https://grpc.io/docs/guides/deadlines/). Không dừng thì C tốn tài nguyên cho một kết quả không ai còn chờ.",
        },
      ],
    },
    {
      title: "Health check và gọi từ browser",
      intro: "Đưa gRPC lên production thường gặp hai câu hỏi: load balancer và Kubernetes kiểm tra sức khoẻ backend gRPC bằng cách nào, và browser gọi được gRPC ra sao.",
      points: [
        {
          t: "**`grpc.health.v1.Health`** là service health check chuẩn: `Check` là lời gọi unary, `Watch` là stream báo trạng thái mỗi khi nó thay đổi.",
          why: "Trạng thái là `SERVING` (nhận request được) hoặc `NOT_SERVING` (tạm không nhận), đặt riêng cho từng tên service; tên rỗng `\"\"` là sức khoẻ của cả server. Thư viện gRPC có sẵn service này, nhưng ứng dụng phải tự cập nhật trạng thái. `Check` hợp với hệ thống monitor tập trung hoặc load balancer; tên service chưa đăng ký thì server trả status `NOT_FOUND` (https://grpc.io/docs/guides/health-checking/, https://github.com/grpc/grpc/blob/master/doc/health-checking.md).",
        },
        {
          t: "**Client-side health check** bật bằng `healthCheckConfig` trong service config: client gọi `Watch` trên mỗi kết nối và chỉ gửi request tới backend đang `SERVING`.",
          why: "Backend chuyển sang `NOT_SERVING` thì client ngừng gửi tới nó cho tới khi nó báo `SERVING` trở lại; backend mới kết nối cũng chưa nhận request cho tới khi báo `SERVING`. Nhờ vậy client biết thay đổi ngay qua stream mà không phải gọi `Check` liên tục (https://grpc.io/docs/guides/health-checking/).",
        },
        {
          t: "**Kubernetes có probe `grpc:`** (stable từ Kubernetes v1.27): kubelet gọi thẳng health service, không cần mở thêm cổng HTTP `/healthz` hay đóng gói kèm `grpc-health-probe`.",
          why: "Probe chỉ dùng được khi app đã cài gRPC Health Checking Protocol. Mặc định probe kết nối tới IP của pod bằng plaintext (không TLS), nên server gRPC phải lắng nghe trên IP đó. Probe không nhận named port, và mọi lỗi đều tính là probe thất bại. Chế độ TLS (`mode: TLS`) còn ở mức alpha và chỉ chạy khi bật feature gate `GRPCContainerProbeTLS` (https://kubernetes.io/docs/tasks/configure-pod-container/configure-liveness-readiness-startup-probes/). Cách chọn liveness, readiness hay startup probe xem bài Chạy ổn định trên Kubernetes.",
        },
        {
          t: "**Khi tắt server**, báo cho health service trước để nó gửi `NOT_SERVING` tới các client đang `Watch`, rồi mới đóng kết nối.",
          why: "Tài liệu gRPC yêu cầu báo cho thư viện health check khi server shutdown để nó thông báo tới mọi client đang kết nối (https://grpc.io/docs/guides/health-checking/). Trình tự drain đầy đủ xem bài Graceful shutdown: drain traffic.",
        },
        {
          t: "**Browser cần gRPC-Web**: client gọi qua một proxy, proxy chuyển tiếp sang gRPC thường tới backend.",
          why: "Proxy mặc định là Envoy với filter `envoy.grpc_web`. gRPC-Web chỉ hỗ trợ unary và server streaming (server streaming chỉ chạy ở chế độ `grpcwebtext`); client streaming và bidirectional streaming chưa được hỗ trợ (https://github.com/grpc/grpc-web). Frontend thường ở origin khác proxy nên còn phải cấu hình CORS (https://grpc.io/docs/platforms/web/basics/).",
        },
        {
          t: "**JSON transcoding** cho client bên ngoài gọi bằng REST/JSON mà backend vẫn chỉ có một service gRPC.",
          why: "Mỗi method khai báo đường dẫn HTTP bằng annotation `google.api.http`. Filter `grpc_json_transcoder` của Envoy nhận request JSON qua HTTP rồi chuyển thành lời gọi gRPC. Envoy cần proto descriptor của service, sinh bằng `protoc`, để biết cách ánh xạ JSON sang message gRPC (https://www.envoyproxy.io/docs/envoy/latest/configuration/http/http_filters/grpc_json_transcoder_filter). So sánh REST và gRPC khi thiết kế API xem bài API Design.",
        },
      ],
    },
  ],
  tips: [
    "Hỏi \"retry thế nào cho an toàn\": nêu deadline tổng, backoff có jitter, chỉ retry mã tạm thời và thao tác idempotent.",
  ],
  cards: [
    ["Deadline mặc định của gRPC là bao lâu?", "Không có. Client không đặt thì chờ vô hạn, nên mọi lời gọi phải có deadline."],
    ["`FAILED_PRECONDITION` khác `INVALID_ARGUMENT` ở đâu?", "`INVALID_ARGUMENT` do input sai bất kể trạng thái; `FAILED_PRECONDITION` do hệ thống chưa ở trạng thái cần thiết."],
    ["Vì sao cần retry throttling?", "Để khi service đang lỗi, retry của mọi client không nhân tải lên thêm; token cạn thì dừng retry."],
  ],
});
