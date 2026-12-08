BK.topic({
  id: "sec-ldap-kerberos",
  track: "cs",
  section: "cs-security",
  title: "LDAP và Kerberos",
  goal: "Xác thực user qua LDAP bind an toàn và đọc được luồng ticket của Kerberos",
  needs: ["auth", "sec-saml-sso"],
  tldr: {
    t: "**LDAP** là giao thức đọc, ghi directory (cây user, nhóm); app bind để kiểm mật khẩu, search để đọc nhóm. **Kerberos** xác thực bằng ticket do KDC phát, không gửi mật khẩu tới từng service.",
    why: "LDAP: RFC 4511 định nghĩa các thao tác Bind, Search, Modify, Add, Delete, Modify DN, Compare (https://www.rfc-editor.org/rfc/rfc4511.html). Kerberos: RFC 4120 định nghĩa ba lượt trao đổi AS, TGS, AP (https://www.rfc-editor.org/rfc/rfc4120.html). Active Directory là chỗ hay gặp cả hai cùng lúc.",
  },
  story: {
    problem: "App nội bộ tự giữ mật khẩu riêng thì nhân viên thêm một mật khẩu, nghỉ việc vẫn đăng nhập được.",
    idea: "App hỏi directory để kiểm mật khẩu và nhóm, hoặc nhận ticket Kerberos để user không gõ lại mật khẩu.",
    tradeoff: "App phụ thuộc mạng nội bộ, đồng hồ đồng bộ, DNS đúng và cấu hình keytab, khó dùng cho SaaS ngoài Internet.",
  },
  diagrams: [
    {
      src: "content/svg/sec-ldap-kerberos-search-bind.svg",
      caption: "App mở TLS, bind bằng service account để tìm DN của user, rồi bind lại bằng mật khẩu user và đọc nhóm trước khi tạo session.",
      source: "https://www.rfc-editor.org/rfc/rfc4513.html",
    },
    {
      src: "content/svg/sec-ldap-kerberos-ticket-flow.svg",
      caption: "Client lấy TGT một lần, đổi TGT lấy service ticket, rồi service tự kiểm ticket bằng keytab mà không gọi KDC.",
      source: "https://www.rfc-editor.org/rfc/rfc4120.html",
    },
  ],
  sections: [
    {
      title: "Khái niệm LDAP cần biết",
      table: {
        head: ["Khái niệm", "Nghĩa"],
        rows: [
          {
            cells: ["Entry, DN", "Một nút trong cây, định danh bằng DN như `uid=an,ou=people,dc=corp,dc=com`."],
            why: "DN (distinguished name) ghép tên của entry với tên các nút cha tới gốc. Ký tự đặc biệt trong DN như `,`, `+`, `=` phải escape theo RFC 4514 (https://cheatsheetseries.owasp.org/cheatsheets/LDAP_Injection_Prevention_Cheat_Sheet.html).",
          },
          {
            cells: ["Attribute, objectClass", "Entry là tập thuộc tính; `objectClass` quyết định thuộc tính nào được có."],
            why: "Ví dụ entry người có `uid`, `cn`, `mail`; entry nhóm có `member` chứa DN của từng thành viên.",
          },
          {
            cells: ["Bind", "Thao tác xác thực phiên LDAP; thành công nghĩa là credential đúng."],
            why: "RFC 4513 §5.1.3: với name/password, `resultCode` là success nghĩa là credential hợp lệ (https://www.rfc-editor.org/rfc/rfc4513.html). Phiên chưa bind là phiên anonymous.",
          },
          {
            cells: ["Search", "Tìm entry từ base DN, theo scope và filter."],
            why: "Scope là `baseObject`, `singleLevel` hoặc `wholeSubtree` (RFC 4511 §4.5.1). Filter viết tiền tố theo RFC 4515, như `(&(objectClass=Person)(sn=Jensen))`.",
          },
        ],
      },
    },
    {
      title: "App đăng nhập bằng search rồi bind",
      intro: "Mẫu phổ biến khi user không nằm cùng một nhánh của cây: app tìm DN trước, rồi bind bằng mật khẩu user.",
      flow: true,
      points: [
        {
          t: "**Mở TLS** — dùng LDAPS hoặc StartTLS trước khi gửi bất kỳ mật khẩu nào.",
          why: "RFC 4513 §5.1.3: name/password bind không phù hợp khi không có bảo vệ bí mật, vì mật khẩu đi dạng rõ. StartTLS nâng một phiên LDAP đang mở lên TLS (RFC 4513 §3).",
        },
        {
          t: "**Bind bằng service account** — tài khoản chỉ có quyền đọc phần cây cần tìm.",
          why: "OWASP khuyên tài khoản bind ít quyền để giới hạn thiệt hại nếu filter bị injection. PostgreSQL gọi mẫu này là search+bind, giống Apache `mod_authnz_ldap` và `pam_ldap` (https://www.postgresql.org/docs/current/auth-ldap.html).",
        },
        {
          t: "**Search DN của user** — filter theo tên đăng nhập đã escape.",
          why: "RFC 4515 §3 escape `*`, `(`, `)`, `\\`, NUL thành `\\2a`, `\\28`, `\\29`, `\\5c`, `\\00` (https://www.rfc-editor.org/rfc/rfc4515.html). Không ra đúng một entry thì từ chối.",
        },
        {
          t: "**Bind lại bằng mật khẩu user** — từ chối mật khẩu rỗng trước khi gửi.",
          why: "DN có thật kèm mật khẩu rỗng là unauthenticated bind: server có thể trả success nhưng chỉ cho quyền anonymous (RFC 4513 §5.1.2). RFC yêu cầu client không nhận mật khẩu rỗng, và server mặc định nên từ chối.",
        },
        {
          t: "**Đọc nhóm rồi tạo session** — map nhóm sang role của app, sau đó không gọi LDAP mỗi request.",
          why: "Nhóm tìm bằng search entry nhóm có `member` bằng DN user. Session của app có vòng đời riêng, nên khoá user trong directory chỉ có tác dụng khi session hết hạn. Xem Vòng đời session: timeout và thu hồi.",
        },
      ],
    },
    {
      title: "Escape filter trước khi search",
      code: {
        lang: "python",
        lines: [
          ["ESC = {\"\\\\\": r\"\\5c\", \"*\": r\"\\2a\", \"(\": r\"\\28\", \")\": r\"\\29\", \"\\0\": r\"\\00\"}", "Năm ký tự RFC 4515 bắt escape."],
          "",
          "def escape_filter_value(value: str) -> str:",
          "    return \"\".join(ESC.get(ch, ch) for ch in value)",
          "",
          "def user_filter(login: str) -> str:",
          "    return f\"(&(objectClass=person)(uid={escape_filter_value(login)}))\"",
          "",
          ["print(user_filter(\"an\"))", "(&(objectClass=person)(uid=an))"],
          ["print(user_filter(\"*)(uid=*\"))", "(&(objectClass=person)(uid=\\2a\\29\\28uid=\\2a)): dấu ngoặc thành dữ liệu, không mở filter mới."],
        ],
      },
    },
    {
      title: "Kerberos: ba lượt trao đổi",
      intro: "User đăng nhập máy một lần, rồi vào nhiều service mà không gõ lại mật khẩu.",
      flow: true,
      points: [
        {
          t: "**AS exchange** — client xin KDC một TGT (ticket-granting ticket), thường lúc đăng nhập máy.",
          why: "RFC 4120 §3.1: reply của AS được mã hoá bằng key của client, key này có thể sinh từ mật khẩu. Ai không biết mật khẩu thì không giải mã được session key bên trong.",
        },
        {
          t: "**TGS exchange** — client trình TGT để xin service ticket cho một service principal.",
          why: "RFC 4120 §3.3. Service principal có dạng `servicename/hostname@REALM`, ví dụ PostgreSQL mặc định `postgres/<FQDN>` (https://www.postgresql.org/docs/current/gssapi-auth.html).",
        },
        {
          t: "**AP exchange** — client gửi service ticket kèm authenticator; service giải mã bằng key trong keytab.",
          why: "Authenticator chứa giờ hệ thống và tên client, mã hoá bằng session key (RFC 4120 §3.2.2). Service không gọi KDC để kiểm, chỉ cần keytab chứa key của chính nó.",
        },
      ],
    },
    {
      title: "Khi nào backend gặp chúng",
      table: {
        head: ["Tình huống", "Gặp gì"],
        rows: [
          {
            cells: ["App nội bộ ở công ty dùng Active Directory", "Đăng nhập bằng LDAP bind hoặc SSO qua HTTP Negotiate."],
            why: "RFC 4559: server trả 401 với `WWW-Authenticate: Negotiate`, client gửi `Authorization: Negotiate <token>` chứa token SPNEGO (https://www.rfc-editor.org/rfc/rfc4559.html). Principal của web server có dạng `HTTP/hostname`.",
          },
          {
            cells: ["Database, hạ tầng trong mạng doanh nghiệp", "Service đăng nhập database bằng Kerberos qua GSSAPI."],
            why: "PostgreSQL đọc keytab ở `krb_server_keyfile` và khuyên dùng keytab riêng thay vì keytab của hệ thống.",
          },
          {
            cells: ["SaaS bán cho doanh nghiệp", "Thường không nối LDAP trực tiếp; dùng SAML hoặc OIDC và SCIM."],
            why: "Đây là suy luận: LDAP và Kerberos cần đường mạng tới directory, KDC của khách, còn SAML và SCIM đi qua HTTPS. Xem SAML và SSO doanh nghiệp.",
          },
        ],
      },
    },
    {
      title: "Bẫy hay gặp",
      points: [
        {
          t: "**LDAP injection**: ghép chuỗi tên đăng nhập vào filter cho phép đổi điều kiện tìm.",
          why: "OWASP khuyên dùng hàm encode của thư viện thay vì tự viết, cộng allowlist đầu vào. Bind đã xác thực không chặn được injection.",
        },
        {
          t: "**Lệch đồng hồ quá 5 phút**: Kerberos từ chối ticket dù mật khẩu đúng.",
          why: "RFC 4120 bắt mọi máy có đồng hồ đồng bộ lỏng; ngoài mức lệch cho phép thì trả `KRB_AP_ERR_SKEW`. MIT Kerberos mặc định `clockskew` 300 giây (https://web.mit.edu/kerberos/krb5-latest/doc/admin/conf_files/krb5_conf.html).",
        },
        {
          t: "**Sai tên host**: service principal phải khớp FQDN mà client dùng để xin ticket.",
          why: "MIT Kerberos mặc định `dns_canonicalize_hostname = true`, nên client có thể đổi alias hay CNAME thành tên chuẩn trước khi xin ticket. Keytab không có principal cho tên đó thì AP exchange thất bại.",
        },
      ],
    },
  ],
  tips: [
    "Được hỏi đăng nhập bằng tài khoản công ty: nói search rồi bind qua TLS, escape filter, chặn mật khẩu rỗng.",
    "Kể Kerberos bằng ba lượt AS, TGS, AP và nhắc hai lỗi vận hành: đồng hồ lệch và sai tên host.",
  ],
  cards: [
    ["Vì sao phải chặn mật khẩu rỗng trước khi LDAP bind?", "DN kèm mật khẩu rỗng là unauthenticated bind: server có thể trả success với quyền anonymous, app tưởng đăng nhập đúng."],
    ["TGT khác service ticket thế nào?", "TGT chứng minh bạn đã đăng nhập với KDC, dùng để xin ticket; service ticket dành cho một service principal cụ thể."],
    ["Service kiểm ticket Kerberos có cần gọi KDC không?", "Không. Service giải mã ticket bằng key của chính nó trong keytab."],
  ],
});
