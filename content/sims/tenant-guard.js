BK.sim({
  id: "tenant-guard",
  title: "Request đi qua các lớp chặn chéo tenant",
  topics: ["multi-tenant-isolation"],
  scenario: "Một request vào hệ thống pool dùng chung bảng; xem từng lớp (host, gateway, app, RLS) chặn rò dữ liệu chéo tenant ra sao.",
  context: "Mọi tenant chung bảng `orders`, phân biệt bằng cột `tenant_id`. Mỗi lớp giả định lớp trước có thể sai. Theo dõi dòng chữ dưới Gateway (tenant của host và của token), App (tenant lấy từ đâu) và Database (số dòng trả về).",
  nodes: [
    { id: "client", x: 80, y: 130, label: "Client" },
    { id: "gw", x: 270, y: 130, label: "Gateway", w: 150, s: "host: —" },
    { id: "app", x: 470, y: 130, label: "App", w: 150, s: "tenant: —" },
    { id: "db", x: 660, y: 130, label: "Database + RLS", w: 170, s: "policy: tenant_id" },
  ],
  h: 260,
  variants: [
    {
      name: "Request hợp lệ",
      steps: [
        {
          note: "Client gọi `acme.app.com` kèm token của tenant A.",
          msgs: [["client", "gw", "GET /orders · Host: acme.app.com · token(A)"]],
          set: { gw: "host: acme → tenant A" },
          detail: "Gateway suy tenant từ host đã đăng ký trong registry, không đọc header do client gõ. Host không có trong registry thì bị từ chối ngay.",
        },
        {
          note: "Gateway xác thực token và so claim tenant với tenant của host: khớp nên cho qua.",
          msgs: [["gw", "app", "forward · claim tenant=A", "ok"]],
          set: { gw: "claim A = host A ✓" },
          good: ["gw"],
          detail: "Token hợp lệ chưa đủ, claim còn phải khớp tenant của host. Khớp thì request được chuyển tiếp.",
        },
        {
          note: "App lấy tenant từ claim đã ký, đặt vào transaction bằng `set_config(..., true)`.",
          msgs: [["app", "db", "BEGIN; set_config('app.tenant_id', A, true)"]],
          set: { app: "tenant A (từ token)" },
          detail: "App không đọc tenant từ body, query hay header. Đối số `true` làm giá trị chỉ sống đến hết transaction nên connection trả về pool không mang tenant cũ.",
        },
        {
          note: "Policy RLS lọc theo tenant đã đặt: chỉ dòng của A được trả về.",
          msgs: [["app", "db", "SELECT * FROM orders WHERE ..."], ["db", "app", "3 dòng của A", "ok"], ["app", "client", "200 OK", "ok"]],
          set: { db: "trả 3 dòng (tenant A)" },
          good: ["db", "app"],
          lesson: "Tenant chỉ đến từ hai nguồn đã kiểm (host đã đăng ký và claim đã ký), rồi đi xuống tận database bằng biến theo transaction.",
          detail: "Policy chạy với mọi câu SQL trên bảng. Mỗi lớp thêm vào là một lần nữa mà lỗi của lớp trước không thành rò dữ liệu.",
        },
      ],
    },
    {
      name: "Token tenant B gọi host tenant A",
      steps: [
        {
          note: "Kẻ tấn công cầm token **hợp lệ** của tenant B, gọi `acme.app.com` (tenant A).",
          msgs: [["client", "gw", "GET /orders · Host: acme.app.com · token(B)", "warn"]],
          set: { gw: "host: acme → tenant A" },
          detail: "Token ký đúng, chưa hết hạn, nên bước xác thực chữ ký vẫn qua. Gateway còn một phép so khớp nữa trước khi chuyển tiếp.",
        },
        {
          note: "Gateway so claim tenant (B) với tenant của host (A): lệch nên trả `403`.",
          msgs: [["gw", "client", "403 Forbidden", "err"]],
          set: { gw: "claim B ≠ host A ❌" },
          bad: ["gw"],
          cut: [["gw", "app"]],
          lesson: "Token hợp lệ của tenant này gửi tới host tenant khác vẫn là token hợp lệ; chỉ phép so claim với host mới phát hiện việc dùng chéo.",
          detail: "Request dừng ở gateway, App và Database không nhận được gì. Không cần đợi tới lớp dữ liệu mới biết có chéo tenant.",
        },
      ],
    },
    {
      name: "App quên lọc, RLS vẫn chặn",
      steps: [
        {
          note: "Request của tenant A qua gateway hợp lệ, App đặt tenant A cho transaction.",
          msgs: [["client", "gw", "GET /orders/search · tenant A", "ok"], ["gw", "app", "claim A = host A", "ok"], ["app", "db", "BEGIN; set_config('app.tenant_id', A, true)"]],
          set: { gw: "claim A = host A ✓", app: "tenant A (từ token)" },
          detail: "Hai lớp đầu hoạt động đúng. Lỗi nằm ở câu SQL của một endpoint mới.",
        },
        {
          note: "Bug: câu SQL của endpoint mới **quên** `WHERE tenant_id`.",
          msgs: [["app", "db", "SELECT * FROM orders WHERE status='paid'", "warn"]],
          set: { app: "bug: không lọc tenant" },
          bad: ["app"],
          detail: "Review bỏ sót hoặc lỗi ORM làm câu truy vấn chạy trên cả bảng. Nếu chỉ có lớp app thì đây là rò dữ liệu của mọi tenant.",
        },
        {
          note: "Policy RLS vẫn thêm điều kiện `tenant_id` nên chỉ dòng của A trả về.",
          msgs: [["db", "app", "chỉ dòng của A", "ok"], ["app", "client", "200 OK (đúng dữ liệu A)", "ok"]],
          set: { db: "policy lọc: chỉ tenant A" },
          good: ["db"],
          lesson: "Defense in depth: lỗi ở lớp app bị lớp database chặn, miễn là app kết nối bằng role không phải owner hay `BYPASSRLS`.",
          detail: "Policy chạy cho mọi câu SQL kể cả câu quên `WHERE`. Điều kiện: app dùng role runtime chịu RLS, và tenant được đặt cục bộ theo transaction.",
        },
      ],
    },
  ],
});
