BK.sim({
  id: "grpc-deadline",
  title: "gRPC deadline lan truyền: C có dừng việc khi call bị huỷ không",
  topics: ["net-grpc"],
  scenario: "Client gọi A, A gọi B với deadline 300 ms, B gọi C, còn DB của C treo; so C có kiểm cancellation với C không kiểm.",
  context: "gRPC không có deadline mặc định; deadline lan truyền xuống call con dưới dạng timeout đã trừ thời gian trôi qua, bật sẵn ở Java và Go, C++ phải bật tay (https://grpc.io/docs/guides/deadlines/). Hết hạn thì client nhận `DEADLINE_EXCEEDED`, server tự huỷ call với trạng thái `CANCELLED`, nhưng việc server đã tách ra chạy thì code phải tự kiểm để dừng.",
  nodes: [
    { id: "cl", x: 80, y: 60, label: "Client" },
    { id: "a", x: 80, y: 220, label: "Service A" },
    { id: "b", x: 400, y: 220, label: "Service B" },
    { id: "c", x: 720, y: 220, label: "Service C" },
    { id: "db", x: 720, y: 60, label: "DB của C" },
  ],
  links: [["cl", "a"], ["a", "b"], ["b", "c"], ["c", "db"]],
  h: 300,
  variants: [
    {
      name: "C kiểm cancellation",
      steps: [
        {
          note: "Client gọi A, A gọi B `GetOrder` với **deadline 300 ms** cho cả RPC.",
          msgs: [["cl", "a", "xem đơn hàng"], ["a", "b", "GetOrder, deadline 300 ms"]],
          set: { a: "t=0 · deadline 300 ms" },
          detail: "Thiếu deadline thì service chậm giữ mọi caller đứng chờ vô hạn, và thread pool của cả chuỗi cạn dần (https://grpc.io/docs/guides/deadlines/).",
        },
        {
          note: "B xử lý 100 ms rồi gọi C `GetStock`, gRPC gửi kèm **200 ms còn lại**.",
          msgs: [["b", "c", "GetStock, còn 200 ms"]],
          set: { b: "t=100 · còn 200 ms", c: "deadline còn 200 ms" },
          detail: "gRPC đổi deadline thành timeout đã trừ thời gian trôi qua, nên đồng hồ lệch giữa các máy không làm sai hạn (https://grpc.io/docs/guides/deadlines/).",
        },
        {
          note: "C truy vấn DB thì DB treo, không trả lời.",
          msgs: [["c", "db", "đọc tồn kho"]],
          set: { db: "treo" },
          bad: ["db"],
        },
        {
          note: "Tới t=300, A nhận `DEADLINE_EXCEEDED` và báo lỗi cho client, còn call ở B và C thành `CANCELLED`.",
          msgs: [["a", "cl", "lỗi: hết hạn", "err"]],
          set: { a: "DEADLINE_EXCEEDED", b: "call: CANCELLED", c: "call: CANCELLED" },
          bad: ["a"],
          detail: "`DEADLINE_EXCEEDED` chưa chắc là thất bại: thao tác ghi có thể đã chạy xong, nên retry ghi cần idempotency key (https://grpc.io/docs/guides/status-codes/).",
        },
        {
          note: "Code của C định kỳ kiểm call đã bị huỷ chưa, thấy huỷ nên bỏ việc chờ DB và nhả tài nguyên.",
          set: { c: "dừng, nhả tài nguyên" },
          good: ["c"],
          detail: "Tài liệu gRPC giao cho ứng dụng server việc dừng mọi hoạt động nó đã tách ra để phục vụ RPC, và khuyên các tác vụ chạy lâu kiểm định kỳ xem RPC đã bị huỷ chưa (https://grpc.io/docs/guides/deadlines/).",
          lesson: "Deadline lan truyền cho mọi tầng biết lúc nào kết quả hết giá trị, nhưng chỉ code chịu kiểm cancellation mới thật sự dừng việc.",
        },
      ],
    },
    {
      name: "C không kiểm cancellation",
      steps: [
        {
          note: "A gọi B với deadline 300 ms, B dùng 100 ms rồi gọi C với 200 ms còn lại.",
          msgs: [["cl", "a", "xem đơn hàng"], ["a", "b", "GetOrder, deadline 300 ms"], ["b", "c", "GetStock, còn 200 ms"]],
          set: { a: "t=0 · deadline 300 ms", b: "t=100 · còn 200 ms", c: "deadline còn 200 ms" },
        },
        {
          note: "C truy vấn DB thì DB treo.",
          msgs: [["c", "db", "đọc tồn kho"]],
          set: { db: "treo" },
          bad: ["db"],
        },
        {
          note: "Tới t=300, A nhận `DEADLINE_EXCEEDED` và báo lỗi cho client, call ở B và C thành `CANCELLED`.",
          msgs: [["a", "cl", "lỗi: hết hạn", "err"]],
          set: { a: "DEADLINE_EXCEEDED", b: "call: CANCELLED", c: "call: CANCELLED" },
          bad: ["a"],
        },
        {
          note: "Code của C không kiểm cancellation nên vẫn chờ DB, tính kết quả rồi trả về một call không còn ai nhận.",
          msgs: [["db", "c", "kết quả (muộn)", "warn"], ["c", "b", "GetStock xong", "err"]],
          set: { c: "vẫn chạy vô ích", db: "giữ kết nối cho C" },
          bad: ["c", "db"],
          detail: "gRPC huỷ call nhưng không dừng hộ việc server đã tách ra chạy riêng (https://grpc.io/docs/guides/deadlines/). Việc vô ích này vẫn giữ thread và kết nối DB của C.",
          lesson: "Service không kiểm cancellation vẫn đốt tài nguyên cho kết quả mà caller đã bỏ, dù deadline đã lan truyền đúng.",
        },
      ],
    },
  ],
});
