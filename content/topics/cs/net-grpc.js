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
      t: "**Deadline** là thời hạn tuyệt đối của cả RPC; hết hạn client nhận `DEADLINE_EXCEEDED`.",
      why: "Server tự huỷ call và call có trạng thái `CANCELLED`, nhưng việc server đã tách ra vẫn phải tự kiểm tra cancellation để dừng (https://grpc.io/docs/guides/deadlines/).",
    },
    {
      t: "**Deadline lan truyền** qua các lời gọi lồng nhau, gửi dưới dạng thời gian còn lại.",
      why: "Java và Go bật sẵn, C++ phải bật tay. Gửi thời gian còn lại thay vì giờ tuyệt đối nên không lệ thuộc đồng hồ lệch giữa các máy (https://grpc.io/docs/guides/deadlines/).",
    },
    {
      t: "**`DEADLINE_EXCEEDED` chưa là thất bại**: thao tác ghi có thể đã chạy xong.",
      why: "Response chỉ đến muộn. Retry thao tác ghi sau lỗi này cần idempotency key (https://grpc.io/docs/guides/status-codes/).",
    },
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
          why: "gRPC không có deadline mặc định; thiếu nó thì service chậm giữ mọi caller chờ vô hạn (https://grpc.io/docs/guides/deadlines/).",
        },
        {
          t: "**B lan truyền deadline** khi gọi C, gửi thời gian còn lại 200 ms.",
          why: "Gửi thời gian còn lại thay vì giờ tuyệt đối nên không lệ thuộc đồng hồ lệch. Java và Go bật sẵn, C++ phải bật tay.",
        },
        {
          t: "**Hết hạn**, A nhận `DEADLINE_EXCEEDED` dù C chưa trả lời.",
          why: "Lỗi này chưa chắc là thất bại: thao tác ghi có thể đã chạy xong, nên retry ghi cần idempotency key (https://grpc.io/docs/guides/status-codes/).",
        },
        {
          t: "**Call ở B và C thành `CANCELLED`**; code phải tự kiểm cancellation.",
          why: "gRPC huỷ call, nhưng việc server đã tách ra chạy riêng vẫn chạy tiếp nếu không kiểm. Không dừng thì C tốn tài nguyên cho kết quả không ai nhận.",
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
