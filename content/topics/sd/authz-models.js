BK.topic({
  id: "authz-models",
  track: "sd",
  section: "sd-core",
  title: "RBAC, ABAC & ReBAC",
  goal: "Chọn mô hình phân quyền theo vai trò, thuộc tính hay quan hệ cho một hệ thống",
  needs: ["auth"],
  tldr: {
    t: "**Authorization** (phân quyền) trả lời \"user này được làm gì với tài nguyên này\". RBAC theo vai trò, ABAC theo thuộc tính, **ReBAC** theo quan hệ giữa các đối tượng.",
    why: "Vai trò chỉ đủ khi quyền gắn với chức danh. Quyền kiểu \"người được chia sẻ tài liệu này\" phụ thuộc từng tài nguyên nên cần quan hệ.",
  },
  story: {
    problem: "Thêm mỗi kiểu chia sẻ là thêm một vai trò mới, tới lúc số vai trò gần bằng số tài liệu.",
    idea: "Lưu quyền thành dữ liệu quan hệ (ai có quan hệ gì với đối tượng nào) và suy ra quyền bằng luật.",
    tradeoff: "Kiểm quyền trở thành một lời gọi tới kho quyền, phải nhanh, nhất quán và luôn sẵn sàng.",
  },
  diagrams: [
    {
      src: "content/svg/authz-models-compare.svg",
      caption: "Cùng câu hỏi Bob có xem được doc:readme không: RBAC tra vai trò, ABAC chạy luật trên thuộc tính, ReBAC đi theo chuỗi relation tuple qua group eng.",
      source: "https://research.google/pubs/zanzibar-googles-consistent-global-authorization-system/",
    },
    {
      src: "content/svg/authz-models-gateway.svg",
      caption: "Gateway kiểm năm bước theo thứ tự: route public thì cho qua, token thiếu hoặc sai thì trả 401, token của tenant khác, user bị khoá hay thiếu permission thì trả 403.",
      source: "https://www.rfc-editor.org/rfc/rfc9110#section-15.5.2",
    },
  ],
  table: {
    head: ["Mô hình", "Quyết định dựa vào", "Hợp khi", "Giới hạn"],
    rows: [
      {
        cells: ["RBAC", "Vai trò của user", "Quyền theo chức danh", "Bùng nổ vai trò"],
        why: "Mỗi user có một hay nhiều vai trò, mỗi vai trò có một hay nhiều quyền. Quản trị theo cơ cấu tổ chức thay vì ACL từng user (https://csrc.nist.gov/projects/role-based-access-control).",
      },
      {
        cells: ["ABAC", "Thuộc tính user, tài nguyên, môi trường", "Luật theo ngữ cảnh", "Khó đọc, khó kiểm toán"],
        why: "NIST SP 800-162 định nghĩa ABAC là quyết định dựa trên thuộc tính của chủ thể, đối tượng, thao tác, đôi khi cả môi trường (https://csrc.nist.gov/pubs/sp/800/162/upd2/final).",
      },
      {
        cells: ["ReBAC", "Quan hệ user và đối tượng", "Chia sẻ, thư mục lồng nhau", "Cần kho quan hệ riêng"],
        why: "Zanzibar lưu ACL thành relation tuple và cho ACL trỏ tới ACL khác (https://research.google/pubs/zanzibar-googles-consistent-global-authorization-system/).",
      },
    ],
  },
  points: [
    {
      t: "**RBAC** gán vai trò cho user, quyền gắn vào vai trò. Nó không nói được \"chỉ sửa tài liệu do mình tạo\".",
      why: "Muốn diễn đạt điều đó phải thêm một vai trò cho mỗi tài nguyên hoặc thêm kiểm tra riêng trong code.",
    },
    {
      t: "**ABAC** viết luật trên thuộc tính, ví dụ \"phòng ban của user bằng phòng ban của tài liệu\".",
      why: "Một luật thay cho hàng trăm vai trò, nhưng trả lời \"ai truy cập được gì\" nghĩa là chạy luật trên mọi cặp.",
    },
    "**ReBAC** lưu quyền dạng tuple `object#relation@user`. Ví dụ `doc:readme#viewer@group:eng#member` nghĩa là thành viên group `eng` xem được `readme`.",
    {
      t: "**Userset rewrite** suy ra quyền từ quyền khác: owner kéo theo editor, editor kéo theo viewer, viewer thư mục cha là viewer file con.",
      why: "Namespace config của Zanzibar dùng `computed_userset` và `tuple_to_userset` cho hai kiểu suy diễn này (https://research.google/pubs/zanzibar-googles-consistent-global-authorization-system/).",
    },
    {
      t: "**Kiểm quyền đi qua nhiều bước**: group chứa group khác thì một check phải đi qua cả chuỗi.",
      why: "Bài báo Zanzibar xem đi theo chuỗi nhóm lồng nhau là một trong các thách thức của hệ thống (https://research.google/pubs/zanzibar-googles-consistent-global-authorization-system/).",
    },
    {
      t: "**New enemy problem**: bạn xoá Bob khỏi thư mục rồi chuyển file mới vào, nhưng check đọc ACL cũ nên Bob vẫn xem được.",
      why: "Zanzibar trả một **zookie** (mốc thời gian) khi lưu nội dung và buộc check sau đó đọc ACL không cũ hơn mốc này, nhờ đó tránh được new enemy problem (https://research.google/pubs/zanzibar-googles-consistent-global-authorization-system/).",
    },
    {
      t: "**Quy mô Zanzibar**: hàng nghìn tỷ ACL, hàng triệu check/giây, p95 dưới 10 ms.",
      why: "Đó là hệ thống chuyên dụng Google dựng riêng cho bài toán này; số liệu lấy từ bài báo Zanzibar (https://research.google/pubs/zanzibar-googles-consistent-global-authorization-system/).",
    },
  ],
  sections: [
    {
      title: "Thứ tự quyết định tại gateway",
      flow: true,
      points: [
        "**Route public** — cho qua, không cần token.",
        "**Token thiếu hoặc sai** — trả `401` cho client.",
        "**Tenant lệch host** — trả `403` vì token thuộc tenant khác.",
        "**User bị khoá** — trả `403` dù token còn hạn.",
        "**Permission của route** — thiếu thì `403`, đủ thì forward kèm header danh tính.",
      ],
    },
    {
      title: "RBAC tại gateway",
      intro: "Cơ chế ext_authz, xoá header client tự gửi và fail closed: xem API Gateway, BFF & API Composition.",
      points: [
        {
          t: "**Route → permission là contract**: bảng mà mỗi dòng gồm method, path pattern và permission cần có (hoặc `public`).",
          why: "Authz service chỉ so quyền của user với bảng, nên đổi quyền là sửa dữ liệu, không build lại. User nhiều role thì lấy hợp (union) các permission. Route chưa khai báo thì từ chối (deny by default). Permission không nhét vào JWT vì đổi động và làm token phình. Pattern cụ thể như `/users/me` phải khớp trước `/users/{id}`.",
        },
        {
          t: "**Cache quyết định authz với TTL ngắn**, nhưng trạng thái user (bị khoá hay không) vẫn kiểm mỗi request.",
          why: "Cache rút một hop mạng xuống dưới mili-giây, đổi lại quyền thu hồi chậm tối đa bằng TTL, trừ khi xoá cache lúc quyền đổi. Kiểm cờ khoá user ở store nhanh mỗi request thì khoá tài khoản có hiệu lực ngay dù JWT còn hạn.",
        },
      ],
    },
    {
      title: "Tách quyết định quyền ra khỏi code: PEP và PDP",
      intro: "Mục này nói về quyền trong code của service. PEP, PDP ở mức truy cập mạng: xem Zero Trust Architecture; OPA trên cluster: xem Admission Policy trên Kubernetes.",
      points: [
        {
          t: "**PEP hỏi, PDP quyết định**: chỗ chặn trong service (PEP) gửi subject, action, resource, context cho PDP và nhận lại allow hoặc deny.",
          why: "Luật nằm một chỗ nên đổi luật không phải sửa và deploy lại từng service. OpenID AuthZEN chuẩn hoá lời gọi này trong Authorization API 1.0 (bản Final duyệt tháng 1/2026): `POST /access/v1/evaluation` trả `decision` kiểu boolean, kèm các API search để hỏi ngược \"subject nào\" hay \"resource nào\" (https://openid.net/specs/authorization-api-1_0.html, https://openid.net/wg/authzen/).",
        },
        {
          t: "**Chọn engine theo mô hình**: OPA (luật viết bằng Rego) và Cedar hợp RBAC, ABAC; OpenFGA và SpiceDB là kho quan hệ ReBAC theo kiểu Zanzibar.",
          why: "Cedar mặc định từ chối khi không có `permit` nào khớp, và một `forbid` khớp luôn thắng `permit` (https://docs.cedarpolicy.com/auth/authorization.html); Amazon Verified Permissions là dịch vụ do AWS vận hành (managed) dùng Cedar (https://docs.cedarpolicy.com/). OPA nhận dữ liệu của request qua `input` và giữ dữ liệu phụ trong bộ nhớ (https://www.openpolicyagent.org/docs/philosophy).",
        },
        {
          t: "**PDP gần service, fail closed**: PDP chạy như thư viện, sidecar hay service chung; gọi không được thì coi là deny.",
          why: "OPA tích hợp được dạng sidecar, daemon trên host hoặc thư viện (https://www.openpolicyagent.org/docs/philosophy). Chạy dạng thư viện hay sidecar thì lần check không phải đi qua mạng xa, nhưng phải đẩy luật và dữ liệu tới mọi instance. Service chung giữ dữ liệu một chỗ, đổi lại mỗi lần check tốn thêm một lượt gọi mạng (hop) và PDP thành một phụ thuộc phải luôn chạy. Nếu cho qua khi PDP lỗi, một sự cố hạ tầng sẽ biến thành lỗ hổng phân quyền.",
        },
      ],
    },
    {
      title: "Lọc danh sách theo quyền",
      intro: "Lấy danh sách tài liệu user được xem khó hơn check một tài liệu: check từng dòng tốn N+1 lời gọi, lọc sau khi cắt trang thì trang thiếu dòng.",
      table: {
        head: ["Cách", "Làm gì", "Hợp khi"],
        rows: [
          {
            cells: ["Query rồi check theo lô", "Truy vấn DB, gửi các ID cho batch check, bỏ dòng bị từ chối.", "Kết quả truy vấn nhỏ, hoặc user xem được phần lớn đối tượng."],
            why: "Tài liệu OpenFGA mô tả cách này: lọc trước bằng truy vấn DB (pre-filter) rồi gọi Batch Check; SpiceDB gợi ý post-filter bằng CheckBulk khi tập kết quả quá lớn cho LookupResources (https://openfga.dev/docs/interacting/search-with-permissions, https://authzed.com/docs/spicedb/concepts/querying-data).",
          },
          {
            cells: ["Hỏi kho quyền danh sách ID", "Gọi ListObjects (OpenFGA) hay LookupResources (SpiceDB) rồi truy vấn `WHERE id IN (...)`.", "User xem được ít đối tượng, cỡ vài nghìn trở xuống."],
            why: "ListObjects của OpenFGA chỉ trả những gì tìm được trong hạn mặc định 3 giây và tối đa 1000 kết quả (https://openfga.dev/docs/interacting/relationship-queries). LookupResources của SpiceDB có cursor nhưng là request nặng, gây vấn đề hiệu năng khi vượt khoảng 10 nghìn kết quả (https://authzed.com/docs/spicedb/concepts/querying-data).",
          },
          {
            cells: ["Dịch luật thành điều kiện SQL", "Partial evaluation của OPA biến luật thành điều kiện `WHERE` cho DB.", "Quyền theo thuộc tính (ABAC) mà các thuộc tính đó là cột trong bảng."],
            why: "OPA điền các giá trị đã biết của request (như phòng ban của user) và để các cột DB là ẩn số (unknowns). Ví dụ trong tài liệu OPA: luật \"giám đốc xem lương phòng mình\" thành `WHERE employees.department = 'engineering'`, DB lọc và phân trang như truy vấn thường (https://www.openpolicyagent.org/docs/filtering).",
          },
          {
            cells: ["Đưa quyền vào index tìm kiếm", "Ghi danh sách người được xem vào index, lọc ngay khi search.", "User xem được nhiều đối tượng nhưng chỉ là phần nhỏ của tổng."],
            why: "Index được cập nhật từ luồng thay đổi quan hệ: OpenFGA khuyên đọc `GET /changes` để dựng index cục bộ cho trường hợp này (https://openfga.dev/docs/interacting/search-with-permissions). Index cập nhật trễ nên user vừa bị thu hồi quyền vẫn có thể thấy tên tài liệu trong kết quả tìm kiếm; vì vậy phải check lại quyền khi mở tài liệu.",
          },
        ],
      },
    },
    {
      title: "Xác thực thiết bị bằng chữ ký",
      points: [
        {
          t: "**Thiết bị ký từng request bằng private key** (method, path, timestamp, nonce, hash body); server verify bằng public key đã đăng ký.",
          why: "Không có bearer secret nào đi qua mạng để bị trộm và dùng lại. Timestamp và nonce chống replay. Khuôn mẫu chuẩn hoá là HTTP Message Signatures (https://www.rfc-editor.org/rfc/rfc9421).",
        },
        {
          t: "**Cache kết quả verify chữ ký**, nhưng kiểm trạng thái thu hồi của thiết bị ở mỗi request.",
          why: "Verify chữ ký bất đối xứng tốn CPU nên cache được; key cache phải gồm toàn bộ nội dung được ký. Cache luôn cả \"thiết bị hợp lệ\" thì thiết bị đã thu hồi vẫn gọi được tới hết TTL.",
        },
      ],
    },
  ],
  tips: [
    {
      t: "Bắt đầu bằng RBAC; chuyển sang ReBAC khi quyền phụ thuộc quan hệ với từng tài nguyên.",
      why: "RBAC đơn giản và đủ khi quyền chỉ phụ thuộc vai trò. Quyền theo quan hệ với từng tài nguyên làm số vai trò bùng nổ. Kiểm quyền ở gateway hay service: xem Authentication & Authorization.",
    },
  ],
  cards: [
    ["Khi nào RBAC không đủ?", "Khi quyền phụ thuộc quan hệ với từng tài nguyên (chủ sở hữu, người được chia sẻ), số vai trò sẽ bùng nổ."],
    ["Lưu quyền chia sẻ tài liệu thế nào?", "Một bảng tuple (đối tượng, quan hệ, user hoặc nhóm) cùng luật suy diễn; check là một truy vấn đồ thị."],
    ["New enemy problem là gì?", "Check dùng ACL cũ hơn thay đổi nội dung; chặn bằng mốc thời gian (zookie) buộc check đọc ACL không cũ hơn."],
  ],
});
