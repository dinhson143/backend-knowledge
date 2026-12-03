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
      why: "Nhóm lồng nhau làm một check lan ra nhiều bước. Bài báo Zanzibar xem việc đi theo chuỗi nhóm lồng nhau là một trong các thách thức của hệ thống (https://research.google/pubs/zanzibar-googles-consistent-global-authorization-system/).",
    },
    {
      t: "**New enemy problem**: bạn xoá Bob khỏi thư mục rồi chuyển file mới vào, nhưng check đọc ACL cũ nên Bob vẫn xem được.",
      why: "Zanzibar trả một **zookie** (mốc thời gian) khi lưu nội dung và buộc check sau đó đọc ACL không cũ hơn mốc này, nhờ đó tránh được new enemy problem (https://research.google/pubs/zanzibar-googles-consistent-global-authorization-system/).",
    },
    "Quy mô bài báo: hơn hai nghìn tỷ ACL, hàng triệu check/giây, p95 dưới 10 ms. Đó là hệ thống chuyên dụng.",
  ],
  sections: [
    {
      title: "RBAC tại gateway",
      points: [
        {
          t: "**Route → permission là contract**: bảng mà mỗi dòng gồm method, path pattern và permission cần có (hoặc `public`).",
          why: "Authz service chỉ so quyền của user với bảng, nên đổi quyền là sửa dữ liệu, không build lại. Route chưa khai báo thì từ chối (deny by default). Permission không nhét vào JWT vì đổi động và làm token phình. Pattern cụ thể như `/users/me` phải khớp trước `/users/{id}`.",
        },
        {
          t: "**Gateway chỉ forward header danh tính do chính nó gắn** và xoá header cùng tên client gửi. Lỗi authz service thì từ chối (fail closed).",
          why: "Backend tin header tenant và actor, nên client mà tự gửi được header đó là giả mạo được danh tính. Với Envoy ext_authz, `failure_mode_allow: false` là mặc định, bật `true` sẽ cho request qua khi authz service chết (https://www.envoyproxy.io/docs/envoy/latest/configuration/http/http_filters/ext_authz_filter).",
        },
        {
          t: "**Cache quyết định authz với TTL ngắn**, nhưng trạng thái user (bị khoá hay không) vẫn kiểm mỗi request.",
          why: "Cache rút một hop mạng xuống dưới mili-giây, đổi lại quyền thu hồi chậm tối đa bằng TTL. Kiểm cờ khoá user ở store nhanh mỗi request thì khoá tài khoản có hiệu lực ngay dù JWT còn hạn.",
        },
      ],
    },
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
        {
          t: "**Route thiết bị bỏ qua luồng JWT** và backend tự verify; danh sách route bypass phải tường minh.",
          why: "Hai loại client dùng hai cơ chế xác thực trên cùng gateway. Bypass là ngoại lệ có chủ đích; route mới không có trong danh sách thì phải đi đường JWT mặc định.",
        },
      ],
    },
  ],
  tips: [
    {
      t: "Bắt đầu bằng RBAC; chuyển sang ReBAC khi quyền phụ thuộc quan hệ với từng tài nguyên.",
      why: "RBAC đơn giản và đủ khi quyền chỉ phụ thuộc vai trò. Quyền theo quan hệ với từng tài nguyên làm số vai trò bùng nổ. Kiểm quyền ở gateway hay service: xem `auth`.",
    },
  ],
  cards: [
    ["Khi nào RBAC không đủ?", "Khi quyền phụ thuộc quan hệ với từng tài nguyên (chủ sở hữu, người được chia sẻ), số vai trò sẽ bùng nổ."],
    ["Lưu quyền chia sẻ tài liệu thế nào?", "Một bảng tuple (đối tượng, quan hệ, user hoặc nhóm) cùng luật suy diễn; check là một truy vấn đồ thị."],
    ["New enemy problem là gì?", "Check dùng ACL cũ hơn thay đổi nội dung; chặn bằng mốc thời gian (zookie) buộc check đọc ACL không cũ hơn."],
  ],
});
