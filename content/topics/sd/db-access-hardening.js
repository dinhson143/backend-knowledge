BK.topic({
  id: "db-access-hardening",
  track: "sd",
  section: "sd-core",
  title: "Bảo mật database: role, TLS, audit",
  goal: "Khoá truy cập database bằng role tối thiểu, xác thực client, TLS và audit log",
  needs: ["secrets-management", "prod-access-control", "multi-tenant-isolation"],
  tldr: {
    t: "Chặn nhiều lớp: chỉ mạng của app tới được port, **TLS có kiểm chứng chỉ**, xác thực `scram-sha-256` hoặc cert, mỗi app một role **quyền tối thiểu**, rồi **audit** mọi thay đổi quyền.",
    why: "Không lớp nào kín tuyệt đối: lỗi SQL injection vượt qua mạng và TLS, mật khẩu lộ vượt qua xác thực. Mỗi lớp sau giới hạn thiệt hại khi lớp trước thủng, và audit cho biết lớp nào đã thủng. OWASP nhấn mạnh không cấp quyền DBA cho tài khoản của ứng dụng (https://cheatsheetseries.owasp.org/cheatsheets/SQL_Injection_Prevention_Cheat_Sheet.html).",
  },
  story: {
    problem: "App kết nối bằng superuser với `sslmode` mặc định; một lỗi SQL injection là đọc và xoá được mọi bảng.",
    idea: "Mỗi lớp chặn một kiểu tấn công: mạng, TLS, `pg_hba.conf`, GRANT, audit; lớp sau đỡ khi lớp trước thủng.",
    tradeoff: "Phải cấp và xoay chứng chỉ, quản lý nhiều role, và audit log tốn đĩa, có thể tăng latency.",
  },
  diagrams: [
    {
      src: "content/svg/db-access-hardening-layers.svg",
      caption: "Một kết nối tới PostgreSQL đi qua sáu lớp chặn: mạng, bắt tay TLS, dòng khớp trong pg_hba.conf, xác thực, kiểm quyền từng câu lệnh và ghi audit ra kho log ngoài máy.",
      source: "https://www.postgresql.org/docs/current/auth-pg-hba-conf.html",
    },
  ],
  sections: [
    {
      title: "Một kết nối đi qua sáu lớp chặn",
      intro: "Thứ tự theo giao thức PostgreSQL: TLS được thương lượng trước, rồi server mới xét `pg_hba.conf`, xác thực, quyền và audit.",
      flow: true,
      points: [
        {
          t: "**Chỉ mạng của app tới được** — database không có IP public; firewall chỉ mở port 5432 cho subnet của app.",
          why: "`listen_addresses` quyết định interface nào nhận kết nối, mặc định là `localhost`; còn `pg_hba.conf` quyết định ai được vào (https://www.postgresql.org/docs/current/runtime-config-connection.html). Chặn ở mạng thì máy lạ không thử mật khẩu hay khai thác lỗi giao thức chưa vá được.",
        },
        {
          t: "**Bắt tay TLS** — client xin mã hoá trước khi gửi tên user và database, nên mật khẩu không đi dạng rõ.",
          why: "Client gửi SSLRequest trước StartupMessage; server trả `S` hoặc `N` (https://www.postgresql.org/docs/current/protocol-flow.html). Giao thức không tự ép mã hoá: server chỉ từ chối phiên không TLS qua dòng `hostssl` trong `pg_hba.conf`. Tham số `ssl` phía server mặc định là `off`.",
        },
        {
          t: "**Khớp dòng pg_hba.conf** — server dùng dòng đầu tiên khớp loại kết nối, địa chỉ, database và user.",
          why: "Không có fall-through: dòng được chọn mà xác thực thất bại thì dừng, không thử dòng sau; không dòng nào khớp thì từ chối (https://www.postgresql.org/docs/current/auth-pg-hba-conf.html). `hostssl` chỉ khớp kết nối đã có TLS. Sửa file phải reload, và view `pg_hba_file_rules` chỉ ra dòng lỗi.",
        },
        {
          t: "**Xác thực client** — app dùng `scram-sha-256` hoặc client certificate, không bao giờ dùng `trust`.",
          why: "`trust` cho bất kỳ ai tới được server đăng nhập thành user bất kỳ. SCRAM là challenge-response nên kẻ nghe lén không lấy được mật khẩu (https://www.postgresql.org/docs/current/auth-password.html). `cert` chỉ chạy trên TLS, so CN của chứng chỉ với tên user và không hỏi mật khẩu (https://www.postgresql.org/docs/current/auth-cert.html).",
        },
        {
          t: "**Kiểm quyền từng câu lệnh** — mỗi câu SQL chỉ chạy khi role có quyền trên object qua GRANT.",
          why: "Object mới chỉ owner dùng được; bảng không cấp gì cho `PUBLIC` mặc định (https://www.postgresql.org/docs/current/ddl-priv.html). Lọc theo dòng bằng RLS là lớp tiếp theo, xem Cô lập multi-tenant. Nếu app chạy bằng owner hay superuser thì lớp này mất tác dụng.",
        },
        {
          t: "**Ghi audit** — pgAudit ghi câu lệnh theo nhóm (đọc, ghi, DDL, ROLE), log được đẩy ra kho ngoài máy database.",
          why: "`log_statement` chỉ ghi chữ client gửi; pgAudit ghi điều thực sự chạy, kể cả lệnh bên trong khối `DO`, kèm tên object đầy đủ (https://github.com/pgaudit/pgaudit). Log nằm trên chính máy database thì ai chiếm được máy có thể xoá nó. Cách giữ log chống sửa: xem Audit log và log bảo mật.",
        },
      ],
    },
    {
      title: "Cấu hình mẫu",
      intro: "Một app đặt hàng: chỉ subnet của app, chỉ qua TLS, role không phải owner và không có quyền DDL.",
      code: {
        lang: "text",
        lines: [
          "# pg_hba.conf: dòng đầu tiên khớp sẽ quyết định",
          "# TYPE   DATABASE  USER        ADDRESS        METHOD",
          ["hostssl  orders    orders_app  10.0.1.0/24    scram-sha-256", "chỉ subnet app, chỉ khi có TLS"],
          ["hostssl  orders    reporting   10.0.2.0/24    cert", "job báo cáo dùng client certificate"],
          ["host     all       all         0.0.0.0/0      reject", "mọi thứ còn lại bị chặn, kể cả không TLS"],
          "",
          "-- SQL chạy bằng role migration (owner)",
          ["REVOKE ALL ON DATABASE orders FROM PUBLIC;", "bỏ CONNECT, TEMPORARY mặc định"],
          "GRANT CONNECT ON DATABASE orders TO orders_app;",
          "GRANT USAGE ON SCHEMA app TO orders_app;",
          ["GRANT SELECT, INSERT, UPDATE ON app.orders TO orders_app;", "không DELETE, không DDL"],
          ["ALTER ROLE orders_app CONNECTION LIMIT 50;", "một app không chiếm hết connection"],
        ],
      },
    },
    {
      title: "Chọn auth-method trong pg_hba.conf",
      table: {
        head: ["Method", "Làm gì", "Dùng khi"],
        rows: [
          {
            cells: ["`trust`", "Cho vào không cần mật khẩu hay chứng chỉ.", "Không dùng cho kết nối qua mạng."],
            why: "Docs ghi rõ `trust` cho phép bất kỳ ai kết nối được tới server đăng nhập thành bất kỳ user nào (https://www.postgresql.org/docs/current/auth-pg-hba-conf.html).",
          },
          {
            cells: ["`password`", "Client gửi mật khẩu dạng rõ.", "Không dùng trên mạng không tin cậy."],
            why: "Mật khẩu đi nguyên văn qua mạng, nên ai nghe được gói tin là có mật khẩu (https://www.postgresql.org/docs/current/auth-pg-hba-conf.html).",
          },
          {
            cells: ["`md5`", "Nhận SCRAM hoặc MD5; MD5 đã bị đánh dấu deprecated.", "Chỉ trong lúc chuyển mật khẩu cũ sang SCRAM."],
            why: "Docs nói MD5 không còn được coi là an toàn trước tấn công có chủ đích, và phương thức `md5` không bảo vệ gì nếu kẻ tấn công lấy được hash trên server. Nếu mật khẩu của user đã lưu dạng SCRAM thì dòng `md5` tự chuyển sang xác thực SCRAM. Chuyển đổi: đặt `password_encryption = 'scram-sha-256'`, cho mọi user đặt lại mật khẩu, rồi đổi `pg_hba.conf` (https://www.postgresql.org/docs/current/auth-password.html).",
          },
          {
            cells: ["`scram-sha-256`", "Kiểm mật khẩu bằng challenge-response, server lưu hash.", "Mặc định cho app dùng mật khẩu."],
            why: "Đây là phương thức mật khẩu an toàn nhất PostgreSQL hiện có, nhưng thư viện client quá cũ chưa hỗ trợ (https://www.postgresql.org/docs/current/auth-password.html). Tham số `password_encryption` mặc định là `scram-sha-256` (https://www.postgresql.org/docs/current/runtime-config-connection.html).",
          },
          {
            cells: ["`cert`", "Client trình chứng chỉ; CN phải khớp tên user.", "Service gọi service khi đã có PKI nội bộ cấp và xoay cert."],
            why: "Không có mật khẩu để lộ, nhưng phải có hạ tầng cấp, thu hồi và xoay chứng chỉ. Tham số `map` cho phép CN khác tên user (https://www.postgresql.org/docs/current/auth-cert.html).",
          },
          {
            cells: ["`reject`", "Từ chối ngay kết nối khớp dòng này.", "Chặn mọi thứ còn lại ở cuối file."],
            why: "Vì không có fall-through, một dòng `reject` đặt trước dòng rộng hơn sẽ loại một dải địa chỉ hay user khỏi dòng đó.",
          },
        ],
      },
    },
    {
      title: "sslmode phía client",
      table: {
        head: ["sslmode", "Chống nghe lén", "Chống MITM", "Ghi chú"],
        rows: [
          ["`disable`", "Không", "Không", "Không bao giờ mã hoá."],
          {
            cells: ["`prefer`", "Có thể", "Không", "Giá trị mặc định; server không hỗ trợ thì chạy không mã hoá."],
            why: "Docs nói mặc định `prefer` vô nghĩa về bảo mật, chỉ giữ để tương thích ngược và không nên dùng trong triển khai cần an toàn (https://www.postgresql.org/docs/current/libpq-ssl.html).",
          },
          {
            cells: ["`require`", "Có", "Không", "Mã hoá nhưng không kiểm server là ai."],
            why: "Kẻ đứng giữa trình một chứng chỉ bất kỳ là client vẫn kết nối. Có file root CA thì `require` hành xử như `verify-ca`, nhưng docs khuyên không dựa vào hành vi đó.",
          },
          ["`verify-ca`", "Có", "Tuỳ chính sách CA", "Kiểm chứng chỉ do CA tin cậy ký; đủ với CA nội bộ."],
          {
            cells: ["`verify-full`", "Có", "Có", "Kiểm cả CA lẫn tên host; nên dùng cho production."],
            why: "Với CA công cộng phải dùng `verify-full`, vì `verify-ca` chấp nhận cả server mà người khác đăng ký với cùng CA (https://www.postgresql.org/docs/current/libpq-ssl.html).",
          },
        ],
      },
    },
    {
      title: "Quyền tối thiểu bằng GRANT",
      points: [
        {
          t: "**Mỗi app một role riêng**, không phải owner của bảng và không phải superuser.",
          why: "Role riêng giới hạn thiệt hại khi một app bị chiếm và cho biết câu lệnh nào đến từ app nào. OWASP khuyên dùng user database khác nhau cho từng ứng dụng (https://cheatsheetseries.owasp.org/cheatsheets/SQL_Injection_Prevention_Cheat_Sheet.html). Tách role migration, app, job: xem Cô lập multi-tenant.",
        },
        {
          t: "**Thu hồi quyền mặc định PUBLIC** — gồm `CONNECT` và `TEMPORARY` trên database, `EXECUTE` trên function.",
          why: "`PUBLIC` là mọi role, kể cả role tạo sau này, và nhận sẵn các quyền đó (https://www.postgresql.org/docs/current/ddl-priv.html). Docs khuyên chạy `REVOKE` trong cùng transaction tạo object để không có khoảng hở.",
        },
        {
          t: "**Schema `public` từ PostgreSQL 15** không còn cho mọi người quyền `CREATE`; database nâng cấp từ bản 14 phải tự thu hồi.",
          why: "Đưa một schema vào `search_path` nghĩa là tin mọi user có quyền `CREATE` trên nó: họ có thể tạo object cùng tên để chặn đường lời gọi của người khác (https://www.postgresql.org/docs/current/ddl-schemas.html). Lệnh sửa: `REVOKE CREATE ON SCHEMA public FROM PUBLIC`.",
        },
        {
          t: "**Owner luôn cấp lại được quyền**, nên `REVOKE` trên chính owner không phải rào chắn.",
          why: "Quyền sửa và xoá object gắn liền với owner, không cấp hay thu hồi được; owner luôn giữ grant option (https://www.postgresql.org/docs/current/ddl-priv.html). Vì vậy app không được chạy bằng role owner.",
        },
        {
          t: "**`CONNECTION LIMIT` cho từng role** để một app hay một kẻ tấn công không chiếm hết connection.",
          why: "Giới hạn chỉ áp gần đúng khi hai phiên mở cùng lúc, và không bao giờ áp cho superuser (https://www.postgresql.org/docs/current/sql-createrole.html). Hết connection là một kiểu denial of service nhắm vào database, nên giới hạn này bảo vệ các app khác dùng chung.",
        },
        {
          t: "**`VALID UNTIL` chỉ làm hết hạn mật khẩu**, không làm hết hạn role.",
          why: "Đăng nhập bằng phương thức không dùng mật khẩu như `cert` thì mốc này không có tác dụng (https://www.postgresql.org/docs/current/sql-createrole.html). Credential database ngắn hạn thật sự: xem Secrets & Key Management.",
        },
      ],
    },
    {
      title: "Audit: ghi gì và soi gì",
      points: [
        {
          t: "**Mọi database bật `log_connections` và pgAudit nhóm `ROLE`, `DDL`**; nhóm đọc, ghi chỉ bật cho bảng nhạy cảm.",
          why: "Lần xác thực thất bại luôn được ghi; `log_connections` thêm lần nhận kết nối, danh tính dùng để xác thực và lần cấp quyền thành công kèm tên user, database (https://www.postgresql.org/docs/current/runtime-config-logging.html). Object audit qua `pgaudit.role` chỉ ghi `SELECT`, `INSERT`, `UPDATE`, `DELETE` trên các bảng được chọn, nên log nhỏ hơn nhiều (https://github.com/pgaudit/pgaudit).",
        },
        {
          t: "**Đối chiếu thay đổi role và DDL với migration đã merge**; lệch nhau là dấu hiệu cửa hậu.",
          why: "`GRANT`, `REVOKE`, tạo role hay function mới chỉ nên đến từ pipeline migration. Một thay đổi quyền không có commit tương ứng nghĩa là có người đã vào thẳng database, cố ý hay nhầm.",
        },
        {
          t: "**Host lạ là bất thường** — app chỉ vào từ pool hoặc proxy đã biết.",
          why: "Lưu lượng của database có dạng dự đoán được, nên một phiên từ laptop hay máy chưa đăng ký đáng được cảnh báo ngay. Người cần vào production đi qua đường riêng có duyệt: xem Production Access & Break-glass.",
        },
        {
          t: "**Lỗi cú pháp SQL tăng đột biến** ở app đã test là dấu hiệu có người đang dò SQL injection.",
          why: "App ổn định hầu như không sinh câu SQL sai cú pháp; kẻ tấn công thử chèn `UNION` hay dấu `;` thì sinh ra nhiều lỗi như vậy. Chặn từ gốc bằng parameterized query: xem Secure Coding căn bản.",
        },
      ],
    },
    {
      title: "Bẫy hay gặp",
      points: [
        {
          t: "**Dòng `host` rộng đặt trên dòng `hostssl`** vẫn nhận kết nối không TLS.",
          why: "`host` khớp cả kết nối có và không có TLS, và server dùng dòng khớp đầu tiên (https://www.postgresql.org/docs/current/auth-pg-hba-conf.html). Đặt `hostssl` cho các dòng cho phép, kết thúc bằng `host ... reject`.",
        },
        {
          t: "**pgAudit không audit tin cậy được superuser**, và log chỉ là best-effort.",
          why: "Superuser tắt được cấu hình audit; log đi qua cơ chế log thường nên có thể mất khi crash, và câu lệnh đã rollback vẫn có thể bị ghi (https://github.com/pgaudit/pgaudit). Hạn chế số tài khoản superuser là điều kiện để audit có ý nghĩa.",
        },
        {
          t: "**Bật `pgaudit.log = 'all'` trên bảng ghi nhiều** làm log lớn gấp nhiều lần dữ liệu và đầy đĩa.",
          why: "pgAudit cảnh báo bulk insert vào bảng lớn sinh log rất lớn và latency cũng tăng ở hệ OLTP (https://github.com/pgaudit/pgaudit). Giới hạn phạm vi, đo hiệu năng trước, và cấp đủ chỗ cho log.",
        },
        {
          t: "**Mã hoá đĩa không thay quyền** — ai đăng nhập được thì vẫn đọc dữ liệu rõ.",
          why: "Mã hoá đĩa chỉ chống người lấy file, ổ đĩa hay backup ra ngoài database. Muốn cả người có quyền SQL cũng không đọc được một cột, phải mã hoá ở app: xem Field-Level Encryption & Tokenization.",
        },
      ],
    },
  ],
  tips: [
    "Hỏi \"bảo vệ database thế nào\": kể theo lớp, mạng, TLS `verify-full`, `pg_hba.conf`, role tối thiểu, rồi audit gửi ra ngoài.",
    {
      t: "Nói rõ app không chạy bằng owner hay superuser; đó là lỗi hay gặp nhất và vô hiệu cả GRANT lẫn RLS.",
      why: "Owner luôn có mọi quyền trên object của mình và mặc định bỏ qua RLS; superuser bỏ qua mọi kiểm quyền.",
    },
  ],
  cards: [
    ["Vì sao `sslmode=require` chưa đủ?", "Nó mã hoá nhưng không kiểm chứng chỉ server, nên kẻ đứng giữa vẫn chen vào được. Production dùng `verify-full`."],
    ["Xác thực thất bại ở dòng đầu khớp trong `pg_hba.conf` thì sao?", "Kết nối bị từ chối; server không thử dòng sau vì `pg_hba.conf` không có fall-through."],
    ["pgAudit khác `log_statement` ở đâu?", "`log_statement` ghi chữ client gửi; pgAudit ghi điều thực sự chạy theo nhóm, kể cả lệnh trong `DO`, kèm tên object đầy đủ."],
  ],
});
