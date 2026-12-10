BK.topic({
  id: "sec-federated-login",
  track: "cs",
  section: "cs-security",
  title: "Đăng nhập liên kết: social login, SSO",
  goal: "Định danh user theo (iss, sub), liên kết tài khoản an toàn và chọn IdP theo domain",
  needs: ["auth", "sec-saml-sso", "sec-account-abuse"],
  tldr: {
    t: "Định danh user từ IdP ngoài bằng cặp **(`iss`, `sub`)**, không bằng email. Chỉ **tự liên kết** tài khoản khi IdP quản lý chính hộp thư đó; SSO chọn IdP theo **domain đã xác minh**.",
    why: "OIDC Core §5.7: chỉ cặp `iss` và `sub` được bảo đảm duy nhất cho một user; `email`, `phone_number`, `preferred_username` MUST NOT dùng làm định danh duy nhất (https://openid.net/specs/openid-connect-core-1_0.html#ClaimStability). Spec còn nói issuer có thể cấp lại một email cho user khác theo thời gian, nên tra user theo email là trao tài khoản cho người đang giữ email lúc này.",
  },
  story: {
    problem: "Thêm nút Sign in with Google rồi gộp tài khoản theo email, ai có token mang email trùng là vào được tài khoản người khác.",
    idea: "Mỗi danh tính ngoài là một dòng (`iss`, `sub`) trỏ về user, và chỉ nối vào user cũ khi có bằng chứng sở hữu.",
    tradeoff: "User trùng email phải qua thêm một bước chứng minh, và mỗi tenant doanh nghiệp cần quy trình xác minh domain.",
  },
  diagrams: [
    {
      src: "content/svg/sec-federated-login.svg",
      caption: "App hỏi email để chọn IdP theo domain đã xác minh, kiểm callback và issuer, rồi tra bảng identities theo cặp (iss, sub) trước khi phân xử và tạo session riêng.",
      source: "https://openid.net/specs/openid-connect-core-1_0.html#ClaimStability",
    },
  ],
  sections: [
    {
      title: "Luồng đăng nhập qua IdP bên ngoài",
      intro: "Bảy bước từ lúc user gõ email tới lúc có session. Email chỉ dùng để chọn IdP ở bước 2; từ bước 5, app chỉ tin cặp (`iss`, `sub`).",
      flow: true,
      points: [
        {
          t: "**Hỏi email trước** — trang đăng nhập chỉ hỏi email, chưa hỏi mật khẩu, để biết user thuộc tenant nào.",
          why: "Kiểu này gọi là identifier-first: Okta thu identifier trước rồi mới đánh giá routing rule để chọn IdP (https://help.okta.com/en-us/content/topics/security/configure-routing-rules.htm). Hỏi mật khẩu ngay thì user của tenant đã bật SSO phải gõ một mật khẩu mà app không được dùng.",
        },
        {
          t: "**Tra domain ra IdP** — app tra domain của email trong bảng domain đã xác minh để tìm IdP của tenant.",
          why: "Cơ chế này gọi là home realm discovery (HRD): Entra ID dựa vào tên đăng nhập user nhập để quyết định chuyển sang IdP nào (https://learn.microsoft.com/en-us/entra/identity/enterprise-apps/home-realm-discovery-policy). Okta làm tương tự bằng routing rule có điều kiện \"Domain list\". Chỉ tra domain đã xác minh; nếu tenant tự khai domain mà không chứng minh, kẻ gian khai domain của công ty khác để kéo nhân viên công ty đó về IdP của mình.",
        },
        {
          t: "**Chuyển sang IdP** — domain có chủ thì redirect sang IdP của tenant; không có thì hiện social login hoặc mật khẩu.",
          why: "IdP xác thực user và áp chính sách MFA của chính nó. Với Entra ID, app gửi `domain_hint=contoso.com` để đi thẳng tới IdP của domain đó; Entra chỉ làm theo khi domain đã xác minh và đã federate (https://learn.microsoft.com/en-us/entra/identity/enterprise-apps/home-realm-discovery-policy).",
        },
        {
          t: "**Kiểm callback** — kiểm token như mọi luồng OIDC, thêm điều kiện `iss` đúng issuer đã cấu hình cho tenant này.",
          why: "Chữ ký, `aud`, `exp`, `nonce` nằm ở bài Authentication & Authorization; với SAML là các điều kiện kiểm assertion tại ACS (endpoint của app nhận assertion), xem SAML và SSO doanh nghiệp. OIDC Core §3.1.3.7 bắt `iss` khớp chính xác issuer mong đợi (https://openid.net/specs/openid-connect-core-1_0.html#IDTokenValidation). Với app multi-tenant trên Entra ID, Microsoft yêu cầu luôn kiểm claim `tid` (ID của tenant) khớp tenant đang giữ dữ liệu (https://learn.microsoft.com/en-us/entra/identity-platform/claims-validation); thiếu bước này, user của tenant B đăng nhập được vào tenant A.",
        },
        {
          t: "**Tra cặp (`iss`, `sub`)** — app tìm dòng trong bảng `identities` có đúng `iss` và `sub` của token.",
          why: "`sub` duy nhất trong một issuer, không bao giờ cấp lại và dài tối đa 255 ký tự ASCII (https://openid.net/specs/openid-connect-core-1_0.html#IDToken). Google nói một tài khoản có thể đổi email nhiều lần nhưng `sub` không đổi (https://developers.google.com/identity/openid-connect/openid-connect). Với token của Entra ID, Microsoft khuyên dùng cặp bất biến `tid` và `oid` làm khoá cho dữ liệu của user (https://learn.microsoft.com/en-us/entra/identity-platform/claims-validation).",
        },
        {
          t: "**Phân xử kết quả** — có dòng thì đăng nhập user đó; trùng email user cũ thì đòi chứng minh; hoàn toàn mới thì tạo user.",
          why: "Liên kết là thao tác cho một danh tính ngoài quyền đăng nhập vào tài khoản sẵn có. AWS cảnh báo API liên kết `AdminLinkProviderForUser` của Cognito chỉ được dùng với IdP và thuộc tính mà chủ app tin cậy, vì nó cho user ngoài đăng nhập như user có sẵn (https://docs.aws.amazon.com/cognito/latest/developerguide/cognito-user-pools-identity-federation-consolidate-users.html). Từng trường hợp nằm trong bảng \"Ba trường hợp khi tra (iss, sub)\".",
        },
        {
          t: "**Tạo session riêng** — app phát session của chính mình; token của IdP không đi kèm các request sau.",
          why: "Session của app có vòng đời riêng, nên khoá user ở IdP không tự cắt session đang mở; xem Vòng đời session: timeout và thu hồi. Muốn khoá ngay khi khách khoá nhân viên thì cần SCIM, chuẩn API để IdP tạo, sửa và vô hiệu hoá user trong app; xem SCIM và User Provisioning.",
        },
      ],
    },
    {
      title: "Ba trường hợp khi tra (iss, sub)",
      intro: "Bước phân xử là chỗ hay sinh lỗ hổng chiếm tài khoản. Trường hợp khó là token mới mang email trùng một user đã có.",
      table: {
        head: ["Trường hợp", "App làm gì"],
        rows: [
          {
            cells: ["Đã có dòng (`iss`, `sub`).", "Đăng nhập đúng user mà dòng đó trỏ tới, cập nhật email hiển thị."],
            why: "Email trong claim có thể đổi theo thời gian, còn cặp (`iss`, `sub`) thì không, nên email chỉ là dữ liệu hiển thị (https://openid.net/specs/openid-connect-core-1_0.html#ClaimStability).",
          },
          {
            cells: ["Chưa có dòng, email trùng user cũ, IdP có thẩm quyền với email.", "Tự liên kết: thêm dòng `identities` trỏ về user cũ."],
            why: "Google có thẩm quyền khi email đuôi `@gmail.com`, hoặc khi `email_verified` đúng và có claim `hd` (tài khoản Google Workspace); khi đó có thể bỏ qua bước hỏi mật khẩu (https://developers.google.com/identity/gsi/web/guides/verify-google-id-token).",
          },
          {
            cells: ["Chưa có dòng, email trùng user cũ, IdP không có thẩm quyền.", "Bắt user chứng minh sở hữu tài khoản cũ rồi mới liên kết."],
            why: "Google: email không đuôi `@gmail.com` và không có `hd` thì Google không có thẩm quyền, nên hỏi mật khẩu hoặc cách thử thách khác. `email_verified` vẫn có thể đúng vì Google xác minh lúc tạo tài khoản, nhưng chủ hộp thư bên ngoài có thể đã đổi. Chứng minh bằng cách đăng nhập theo cách cũ, hoặc bấm link gửi tới email đó; tự liên kết ở đây là đường chiếm tài khoản.",
          },
          {
            cells: ["Chưa có dòng, email chưa có ai dùng.", "Tạo user và dòng `identities` ngay lúc đăng nhập, gán vai trò thấp nhất."],
            why: "Cách này gọi là just-in-time provisioning: Okta tạo và kích hoạt tài khoản cho user lần đầu đăng nhập (https://developer.okta.com/docs/concepts/identity-providers/). Gán vai trò thấp nhất là suy luận theo nguyên tắc quyền tối thiểu: admin của tenant nâng quyền sau, không để claim từ IdP tự cấp quyền admin.",
          },
        ],
      },
    },
    {
      title: "Dữ liệu: tách users và identities",
      intro: "Một user có thể có nhiều danh tính ngoài (Google, IdP công ty), nên danh tính nằm ở bảng riêng với khoá chính (`iss`, `sub`).",
      code: {
        lang: "sql",
        lines: [
          "CREATE TABLE users (",
          "  id          bigint PRIMARY KEY,",
          ["  email       text,", "Chỉ để hiển thị và gửi thư, không dùng để tra danh tính."],
          "  created_at  timestamptz NOT NULL",
          ");",
          "",
          "CREATE TABLE identities (",
          ["  iss         text NOT NULL,", "Issuer chính xác như trong token."],
          ["  sub         text NOT NULL,", "Tối đa 255 ký tự ASCII theo OIDC Core."],
          "  user_id     bigint NOT NULL REFERENCES users(id),",
          ["  email_seen  text,", "Email trong claim lúc đăng nhập gần nhất, để đối soát."],
          "  linked_at   timestamptz NOT NULL,",
          ["  PRIMARY KEY (iss, sub)", "Một danh tính ngoài chỉ trỏ về đúng một user."],
          ");",
        ],
      },
    },
    {
      title: "SSO theo domain cho khách doanh nghiệp",
      points: [
        {
          t: "**Xác minh domain bằng DNS TXT** trước khi tenant được nhận domain đó cho HRD hay bắt buộc SSO.",
          why: "App phát một chuỗi ngẫu nhiên, tenant đặt nó vào bản ghi TXT của domain, rồi app tra DNS để thấy. Entra ID xác minh custom domain bằng bản ghi TXT hoặc MX (https://learn.microsoft.com/en-us/entra/fundamentals/add-custom-domain). Atlassian nhận DNS TXT, file HTML qua HTTPS hoặc kết nối IdP, và khuyên dùng hơn một cách (https://support.atlassian.com/user-management/docs/verify-a-domain-to-manage-accounts/).",
        },
        {
          t: "**Một domain chỉ thuộc một tenant** — tenant thứ hai muốn nhận phải chờ tenant đầu gỡ.",
          why: "Entra ID cũng chỉ cho một domain được xác minh trong một directory. Hai tenant cùng giữ một domain thì bước tra domain không biết chuyển user về IdP nào.",
        },
        {
          t: "**Bắt buộc SSO cho domain, nhưng giữ tài khoản khẩn cấp (break-glass)** không đăng nhập qua IdP của khách.",
          why: "Microsoft liệt kê trường hợp federation không dùng được vì IdP sập, và nói tài khoản khẩn cấp cần cho cả các SaaS đã federate (https://learn.microsoft.com/en-us/entra/identity/role-based-access-control/security-emergency-access). Khuyến nghị: ít nhất hai tài khoản, không federate, cảnh báo mỗi lần đăng nhập, thử lại ít nhất mỗi 90 ngày. Không có nó, IdP của khách cấu hình sai là cả tenant bị khoá ngoài.",
        },
        {
          t: "**Just-in-time (JIT) provisioning không xoá ai**: nhân viên nghỉ việc vẫn còn tài khoản trong app.",
          why: "Microsoft ghi rõ SAML JIT tạo và cập nhật user từ claim nhưng không xoá hay vô hiệu hoá được user (https://learn.microsoft.com/en-us/entra/identity/app-provisioning/isv-automatic-provisioning-multi-tenant-apps). Khách cần khoá user tự động thì thêm SCIM; xem SCIM và User Provisioning.",
        },
      ],
    },
    {
      title: "Bẫy hay gặp",
      points: [
        {
          t: "**Tra user theo claim `email`** thay vì cặp (`iss`, `sub`).",
          why: "Microsoft cảnh báo `email`, `preferred_username`, `unique_name` không duy nhất và admin tenant, đôi khi cả user, sửa được, nên chỉ dùng để hiển thị (https://learn.microsoft.com/en-us/entra/identity-platform/claims-validation). Admin của một tenant bất kỳ đặt email user mình thành email nạn nhân là app tra ra tài khoản nạn nhân.",
        },
        {
          t: "**Tin tham số `hd` trong request** thay vì kiểm claim `hd` trong ID token.",
          why: "Google nói tham số `hd` trong request chỉ là gợi ý giao diện, và client sửa được request. Muốn giới hạn theo domain Workspace thì kiểm claim `hd`, vì claim nằm trong token có chữ ký của Google (https://developers.google.com/identity/openid-connect/openid-connect).",
        },
        {
          t: "**Cho user đổi email sang domain đã có chủ** mà không xác minh email mới.",
          why: "Đây là suy luận từ bước tra domain: email chưa xác minh mà mang domain của công ty khác thì app có thể xếp user đó vào tenant của công ty ấy. Bắt xác minh email mới, và quyết định user thuộc tenant nào bằng Membership chứ không bằng đuôi email; xem Xác thực đa tenant.",
        },
      ],
    },
  ],
  tips: [
    "Được hỏi làm Sign in with Google: nói ngay định danh là cặp (`iss`, `sub`) và khi nào được gộp tài khoản theo email.",
    "Thiết kế SSO cho SaaS: kể đủ xác minh domain, home realm discovery, just-in-time provisioning kèm SCIM, và tài khoản break-glass.",
  ],
  cards: [
    ["Vì sao không dùng email làm định danh user từ IdP?", "OIDC chỉ bảo đảm cặp (`iss`, `sub`) duy nhất và ổn định; email đổi được, và issuer có thể cấp lại email cho người khác."],
    ["Khi nào được tự liên kết tài khoản theo email?", "Khi IdP có thẩm quyền với email đó, như Google với `@gmail.com` hoặc tài khoản Workspace có `hd`. Còn lại bắt user chứng minh sở hữu tài khoản cũ."],
    ["Đã bắt buộc SSO cho domain, IdP của khách hỏng thì sao?", "Dùng tài khoản break-glass không đi qua IdP đó, có cảnh báo mỗi lần đăng nhập và được thử định kỳ."],
  ],
});
