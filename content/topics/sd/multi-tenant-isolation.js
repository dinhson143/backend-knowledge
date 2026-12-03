BK.topic({
  id: "multi-tenant-isolation",
  track: "sd",
  section: "sd-core",
  title: "Cô lập multi-tenant",
  goal: "Chọn mô hình cô lập tenant và chặn rò dữ liệu chéo tenant ở gateway, app và database",
  needs: ["authz-models", "sharding", "postgresql"],
  tldr: {
    t: "**Multi-tenant** là nhiều khách hàng (tenant) dùng chung một hệ thống. Cô lập nhiều lớp: gateway xác định tenant, app lấy tenant từ token đã xác thực, database ép bằng **Row-Level Security** (RLS).",
    why: "Một lớp duy nhất sẽ có lúc sai: quên một `WHERE tenant_id`, tin nhầm một header. Mỗi lớp thêm vào là một lần nữa mà lỗi của lớp trước không thành rò dữ liệu.",
  },
  story: {
    problem: "Dữ liệu của mọi tenant nằm chung bảng; chỉ cần một câu SQL quên lọc `tenant_id` là tenant A đọc được dữ liệu tenant B.",
    idea: "Gắn tenant vào mọi lớp: host đối chiếu token, database tự lọc theo tenant, quyền xuyên tenant giao role riêng.",
    tradeoff: "Cô lập mạnh hơn nghĩa là tốn thêm: chi phí hạ tầng (silo), chi phí planner và index (RLS), hoặc thêm một hop ở gateway.",
  },
  table: {
    head: ["Mô hình", "Cách chia dữ liệu", "Cô lập", "Chi phí và vận hành", "Chọn khi"],
    rows: [
      {
        cells: ["Silo", "Mỗi tenant một database (hoặc cả stack) riêng", "Mạnh nhất; noisy neighbor gần như không có", "Đắt; migration phải chạy N lần", "Tenant lớn, yêu cầu tuân thủ hoặc SLA riêng"],
        why: "Silo cho từng tenant tài nguyên riêng nên tải của tenant này không chiếm tài nguyên tenant khác. Đổi lại số database tăng theo số tenant (https://docs.aws.amazon.com/whitepapers/latest/saas-architecture-fundamentals/saas-architecture-fundamentals.html).",
      },
      {
        cells: ["Pool", "Mọi tenant chung bảng, phân biệt bằng cột `tenant_id`", "Yếu nhất nếu không có RLS; noisy neighbor là rủi ro", "Rẻ nhất; một schema, một lần migration", "Nhiều tenant nhỏ, chi phí trên mỗi tenant phải thấp"],
        why: "Pool tối đa hóa dùng chung tài nguyên. Cô lập chỉ nằm ở cột `tenant_id`, nên phải có RLS và index bắt đầu bằng `tenant_id` để cô lập đủ mạnh và truy vấn vẫn nhanh.",
      },
      {
        cells: ["Bridge", "Lai: schema riêng mỗi tenant, hoặc tenant lớn ra silo, phần còn lại ở pool", "Trung bình; tách được tenant đặc biệt", "Vừa; vẫn phải migrate nhiều schema", "Tenant không đồng đều, có vài tenant cần cô lập hơn"],
        why: "Bridge là chỗ chuyển tiếp thực tế: bắt đầu bằng pool, thấy tenant nào cần cô lập thì chuyển riêng tenant đó sang silo.",
      },
    ],
  },
  sections: [
    {
      title: "Một request đi qua các lớp chặn chéo tenant",
      intro: "Mỗi bước giả định bước trước có thể sai. Đảo thứ tự thì lớp sau nhận tenant chưa được kiểm.",
      flow: true,
      points: [
        {
          t: "**Gateway xác định tenant từ host** — Tenant suy ra từ subdomain hoặc custom domain đã đăng ký, tra qua registry.",
          why: "Host do hạ tầng của bạn kiểm soát (DNS, TLS), còn header như `X-Tenant-Id` do client tự gõ nên không đáng tin. Host không có trong registry thì từ chối ngay.",
        },
        {
          t: "**So claim tenant với host** — Xác thực token rồi so claim; lệch thì trả 403.",
          why: "Token hợp lệ của tenant A gửi tới host của tenant B vẫn là token hợp lệ. Chỉ phép so khớp mới phát hiện được việc dùng chéo (https://www.rfc-editor.org/rfc/rfc9110#field.host).",
        },
        {
          t: "**App lấy tenant từ token** — Không đọc tenant từ body, query hay header.",
          why: "Input trong request là dữ liệu kẻ tấn công điều khiển được. Tenant chỉ được sinh ra từ hai nguồn đã kiểm: host đã đăng ký và claim đã ký.",
        },
        {
          t: "**Đặt tenant theo transaction** — Đầu transaction gọi `set_config('app.tenant_id', ..., true)`.",
          why: "Đối số cuối `true` làm giá trị chỉ sống đến hết transaction, như `SET LOCAL`. Nhờ vậy connection trả về pool không mang tenant cũ sang request sau (https://www.postgresql.org/docs/current/functions-admin.html).",
        },
        {
          t: "**Database lọc bằng policy RLS** — Policy so `tenant_id` với giá trị vừa đặt.",
          why: "Policy chạy cho mọi câu SQL trên bảng, kể cả câu quên `WHERE`. Biến thiếu cho NULL, so sánh với NULL không khớp dòng nào nên truy vấn trả 0 dòng thay vì lộ dữ liệu (https://www.postgresql.org/docs/current/ddl-rowsecurity.html).",
        },
      ],
    },
    {
      title: "RLS trong PostgreSQL và các bẫy",
      points: [
        {
          t: "**Policy** dạng `USING (tenant_id = current_setting('app.tenant_id', true)::uuid)`, bật bằng `ENABLE ROW LEVEL SECURITY`.",
          why: "Tham số thứ hai `true` của `current_setting` trả NULL khi biến chưa đặt thay vì báo lỗi. Bật RLS mà chưa có policy nào thì mặc định từ chối mọi dòng (https://www.postgresql.org/docs/current/ddl-rowsecurity.html).",
        },
        {
          t: "**Owner, superuser và role `BYPASSRLS` bỏ qua RLS**, nên app không được kết nối bằng các role này.",
          why: "Chủ bảng mặc định không chịu policy, trừ khi bảng dùng `FORCE ROW LEVEL SECURITY`. Superuser và `BYPASSRLS` luôn bỏ qua (https://www.postgresql.org/docs/current/ddl-rowsecurity.html).",
        },
        {
          t: "**Connection pool nhớ session**: biến đặt bằng `SET` thường còn lại sau khi trả connection, request sau thừa hưởng tenant sai.",
          why: "Pool tái dùng connection giữa các client. PgBouncer ở chế độ transaction pooling không giữ ổn định tính năng cấp session, nên chỉ đặt biến cục bộ transaction (https://www.pgbouncer.org/features.html).",
        },
        {
          t: "**Hàm không `LEAKPROOF` mất index**: điều kiện như `ILIKE` chỉ chạy sau khi policy đã lọc.",
          why: "Hàm không leakproof có thể làm lộ giá trị qua thông báo lỗi nên planner không cho nó chạy trước policy. Kết quả là không dùng được index cho điều kiện đó. Chỉ superuser mới đánh dấu hàm `LEAKPROOF` (https://www.postgresql.org/docs/current/sql-createfunction.html).",
        },
        {
          t: "**`SECURITY DEFINER` chạy bằng quyền chủ hàm**, nên có thể bỏ qua RLS nếu chủ là owner của bảng.",
          why: "Dùng nó để vượt chặn leakproof thì hàm phải tự khóa `tenant_id` thật chặt. Một lỗi trong hàm là lỗ hổng chéo tenant, vì không còn policy đỡ phía sau.",
        },
        "RLS không miễn phí: thêm điều kiện vào mọi truy vấn, nên mọi index nên bắt đầu bằng `tenant_id`.",
      ],
    },
    {
      title: "Tách role database theo trách nhiệm",
      table: {
        head: ["Role", "Dùng cho", "Quyền", "Chịu RLS?"],
        rows: [
          {
            cells: ["Migration (owner)", "Tạo bảng, đổi schema, tạo policy", "DDL trên schema", "Không (là chủ bảng)"],
            why: "Chỉ chạy lúc deploy, không dùng từ ứng dụng. Nếu app dùng chính role này thì RLS vô hiệu vì owner không chịu policy.",
          },
          {
            cells: ["App (runtime)", "Phục vụ request của người dùng", "`SELECT/INSERT/UPDATE/DELETE`, không phải chủ bảng", "Có"],
            why: "Đây là role duy nhất request người dùng chạm vào, nên mọi sai sót của app đều bị policy chặn.",
          },
          {
            cells: ["System (job)", "Worker quét xuyên tenant, ví dụ relay outbox", "Chỉ bảng cần thiết, thường có `BYPASSRLS`", "Không"],
            why: "Job không thuộc một tenant nên không có tenant để đặt. Cấp riêng role và pool cho nó để quyền xuyên tenant không rơi vào đường phục vụ người dùng.",
          },
        ],
      },
    },
    {
      title: "Control plane và data plane",
      points: [
        {
          t: "**Control plane** giữ thông tin về tenant: danh sách tenant, domain, shard, cấu hình. Nhỏ, đọc nhiều, cần luôn sẵn sàng.",
          why: "Một registry khóa-giá trị có độ trễ ổn định là đủ. Gateway và app cache bản sao trong RAM để mỗi request không phải hỏi lại.",
        },
        {
          t: "**Data plane** giữ dữ liệu nghiệp vụ của tenant. Nặng, lớn dần, scale ngang bằng thêm shard.",
          why: "Hai phần tách nhau nên scale và hỏng độc lập: registry chậm không làm chậm truy vấn dữ liệu, thêm shard không đụng tới logic định tuyến.",
        },
        "Định tuyến tenant tới shard là việc của control plane; xem `sharding` về directory-based routing.",
        "Tenant mới không nên cần restart: app thấy tenant lạ thì tải lại từ registry theo yêu cầu.",
      ],
    },
  ],
  points: [
    "Tenant resolution lấy từ host đã đăng ký, không từ header do client gửi.",
    "Token hợp lệ chưa đủ: claim tenant phải khớp tenant của host.",
    "Tenant context đặt theo transaction, không theo session.",
    "App và job xuyên tenant dùng hai role và hai pool riêng.",
    "Mỗi lớp giả định lớp trước đã sai (defense in depth).",
  ],
  tips: [
    {
      t: "Nói rõ: pool + RLS cho tenant nhỏ, silo cho tenant lớn hoặc cần tuân thủ, bridge để chuyển dần.",
      why: "Người phỏng vấn thường hỏi \"nếu một tenant đòi dữ liệu tách riêng thì sao\". Bridge cho phép trả lời mà không đổi toàn hệ thống.",
    },
    {
      t: "Nhắc hai bẫy của RLS: owner bypass và connection pool.",
      why: "Hai bẫy này làm RLS trông đã bật nhưng thực tế không chặn gì, nên người biết chúng cho thấy đã vận hành thật.",
    },
  ],
  cards: [
    ["Vì sao không tin header tenant do client gửi?", "Client tự đặt được giá trị đó. Tenant phải đến từ host đã đăng ký và claim đã ký, rồi so khớp nhau."],
    ["RLS bật rồi nhưng app vẫn thấy dữ liệu mọi tenant. Nguyên nhân thường gặp?", "App kết nối bằng role là owner/superuser/`BYPASSRLS`, hoặc bảng chưa `FORCE ROW LEVEL SECURITY` với owner."],
    ["Vì sao dùng `SET LOCAL` thay vì `SET` với connection pool?", "`SET` thường còn lại trên connection khi trả về pool và request sau thừa hưởng tenant sai; `SET LOCAL` hết hiệu lực khi transaction kết thúc."],
  ],
  related: [],
});
