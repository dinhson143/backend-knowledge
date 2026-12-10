// Ranh giới: cơ chế TLS nằm ở "TLS & mTLS"; mã hoá payload ở "Field-Level Encryption & Tokenization";
// quyền SQS/SNS ở "AWS IAM: Policy, Role & Least Privilege"; quota theo tenant ở tầng API ở "Noisy Neighbor & Tenant Quota".
// Bài này: xác thực, phân quyền, quota và chia tenant trên Kafka và RabbitMQ tự vận hành.
BK.topic({
  id: "messaging-security",
  track: "sd",
  section: "sd-deep",
  title: "Bảo mật & multi-tenant cho broker",
  goal: "Bật TLS, xác thực, ACL và quota trên broker để tenant không đọc trộm hay làm nghẽn nhau",
  needs: ["kafka", "rabbitmq", "sqs-sns"],
  tldr: {
    t: "Broker tự vận hành cần bốn lớp: **TLS** mã hoá kênh, xác thực gắn danh tính cho kết nối, **ACL** quyết định ai đọc ghi topic hay queue, **quota** giới hạn tải của từng client.",
    why: "Kafka hỗ trợ cluster không bảo mật (https://kafka.apache.org/42/security/security-overview/). Nếu không đặt `inter.broker.listener.name` thì kết nối giữa broker theo `security.inter.broker.protocol`, mặc định `PLAINTEXT` (https://kafka.apache.org/42/security/listener-configuration/). RabbitMQ chia tenant bằng vhost, nhưng vhost chỉ tách logic, mọi vhost dùng chung CPU, RAM và đĩa của node (https://www.rabbitmq.com/docs/vhosts).",
  },
  story: {
    problem: "Cả công ty dùng chung cluster không xác thực: team nào cũng đọc được topic của team khác, một job backfill làm mọi client chậm.",
    idea: "Mỗi service có danh tính riêng, chỉ có quyền trên tài nguyên mang prefix tenant của mình, và bị giới hạn tốc độ.",
    tradeoff: "Bật TLS tốn thêm CPU, phải xoay vòng (rotate) mật khẩu và chứng chỉ, và mỗi service mới cần thêm ACL.",
  },
  diagrams: [
    {
      src: "content/svg/messaging-security.svg",
      caption: "Produce request trên Kafka phải qua TLS, SASL và ACL mới được ghi vào partition; quota chỉ làm chậm client khi trả response, còn credential, ACL và quota lưu trong KRaft metadata log.",
      source: "https://kafka.apache.org/42/security/authorization-and-acls/",
    },
  ],
  sections: [
    {
      title: "Một produce request qua các lớp bảo mật",
      intro: "Năm bước khớp với sơ đồ. Ba bước đầu có thể chặn request; quota ở bước cuối chỉ làm chậm client.",
      flow: true,
      points: [
        {
          t: "**Mở TLS tới listener** — mỗi listener có một security protocol: `PLAINTEXT`, `SSL`, `SASL_PLAINTEXT` hoặc `SASL_SSL`.",
          why: "`listeners` khai báo listener, `listener.security.protocol.map` gán protocol cho từng listener (https://kafka.apache.org/42/security/listener-configuration/). Client mặc định kiểm tra hostname trong chứng chỉ broker, kể cả kết nối giữa các broker (https://kafka.apache.org/42/security/encryption-and-authentication-using-ssl/). Docs cảnh báo bật SSL làm giảm hiệu năng, mức giảm tuỳ CPU và JVM (https://kafka.apache.org/42/security/security-overview/). Chi tiết handshake xem bài TLS & mTLS.",
        },
        {
          t: "**Xác thực, gắn principal** — SASL hoặc chứng chỉ client gắn cho kết nối một principal dạng `User:tên`.",
          why: "Principal là danh tính mà broker dùng cho mọi lần kiểm quyền và tính quota sau đó; nó có dạng `PrincipalType:name`, ví dụ `User:Bob` (https://kafka.apache.org/42/security/authorization-and-acls/). Kafka hỗ trợ SASL GSSAPI, PLAIN, SCRAM-SHA-256, SCRAM-SHA-512 và OAUTHBEARER (https://kafka.apache.org/42/security/authentication-using-sasl/).",
        },
        {
          t: "**Authorizer kiểm ACL** — không có ACL nào khớp resource thì chỉ super user được truy cập.",
          why: "ACL (access control list) đọc là: principal P được phép hoặc bị cấm operation O từ host H trên resource khớp pattern RP. Với KRaft, đặt `authorizer.class.name=org.apache.kafka.metadata.authorizer.StandardAuthorizer` trên mọi node; muốn mở cho mọi người khi không có ACL thì phải đặt `allow.everyone.if.no.acl.found=true` (https://kafka.apache.org/42/security/authorization-and-acls/).",
        },
        {
          t: "**Ghi vào partition** — chỉ request qua đủ ba lớp trên mới chạm tới log.",
          why: "Bảng quyền của PRODUCE yêu cầu Write trên Topic; producer transactional (có `transactional.id`) cần thêm Write trên TransactionalId (https://kafka.apache.org/42/security/authorization-and-acls/). Cơ chế transaction xem bài Kafka Transactions.",
        },
        {
          t: "**Đo quota, trả response** — vượt quota thì response mang thời gian chờ (throttle time) và broker tạm ngừng đọc kết nối (mute) trong khoảng đó.",
          why: "Broker tính delay cần để client về dưới quota rồi trả ngay response mang delay đó; fetch vượt quota nhận response không có data. Vì broker mute channel, client nào phớt lờ delay vẫn bị làm chậm (https://kafka.apache.org/42/design/design/). Cách trả response ngay rồi mute có từ Kafka 2.0, KIP-219 (https://cwiki.apache.org/confluence/display/KAFKA/KIP-219+-+Improve+quota+communication).",
        },
      ],
    },
    {
      title: "Chọn cách xác thực client Kafka",
      table: {
        head: ["Cách", "Danh tính lấy từ", "Hợp khi", "Cần chú ý"],
        rows: [
          {
            cells: ["mTLS: `SSL` + `ssl.client.auth=required`", "Distinguished name (DN) trong chứng chỉ client.", "Đã có hạ tầng cấp chứng chỉ cho từng service.", "Không dùng `requested`: client thiếu chứng chỉ vẫn vào được."],
            why: "`ssl.client.auth` mặc định là `none`; docs khuyên tránh `requested` vì nó tạo cảm giác an toàn giả (https://kafka.apache.org/42/security/encryption-and-authentication-using-ssl/). Principal mặc định là cả DN, ví dụ `CN=writeuser,OU=Unknown,...`; `ssl.principal.mapping.rules` đổi DN thành tên ngắn, luật đầu tiên khớp được dùng (https://kafka.apache.org/42/security/authorization-and-acls/).",
          },
          {
            cells: ["SASL/SCRAM-SHA-512", "Username và mật khẩu; credential lưu trong metadata log.", "Cần tài khoản riêng từng service mà chưa có hạ tầng chứng chỉ.", "Credential cho kết nối giữa broker phải tạo trước khi broker khởi động."],
            why: "Credential đầu tiên tạo bằng `kafka-storage.sh format --add-scram`, về sau bằng `kafka-configs.sh --alter --add-config`. Docs ghi rằng kho credential mặc định chỉ phù hợp production khi controller KRaft được bảo vệ và nằm trong mạng riêng (https://kafka.apache.org/42/security/authentication-using-sasl/).",
          },
          {
            cells: ["SASL/OAUTHBEARER", "Token do identity provider OAuth 2.0 cấp.", "Công ty đã có identity provider tập trung.", "Bản mặc định dùng JWT không ký, chỉ để thử."],
            why: "Bản cài sẵn tạo và kiểm tra Unsecured JSON Web Token (token không ký); docs ghi chỉ dùng bản này ngoài production. Production cần callback handler làm việc với identity provider chuẩn OAuth 2.0; broker kiểm chữ ký token qua JWKS endpoint đặt ở `sasl.oauthbearer.jwks.endpoint.url` (https://kafka.apache.org/42/security/authentication-using-sasl/).",
          },
          {
            cells: ["SASL/PLAIN", "Username và mật khẩu trong file JAAS của broker.", "Có callback handler kiểm mật khẩu với hệ xác thực ngoài.", "Docs yêu cầu chỉ chạy PLAIN trên SSL."],
            why: "Bản mặc định giữ mật khẩu trong file JAAS; production nên viết callback handler lấy mật khẩu từ nguồn ngoài (https://kafka.apache.org/42/security/authentication-using-sasl/).",
          },
          {
            cells: ["SASL/GSSAPI (Kerberos)", "Ticket Kerberos của service.", "Công ty đã vận hành Kerberos.", "Là cơ chế duy nhất bật sẵn trong `sasl.enabled.mechanisms`."],
            why: "`sasl.enabled.mechanisms` mặc định là `GSSAPI`; dùng cơ chế khác phải thêm vào danh sách này (https://kafka.apache.org/42/configuration/broker-configs/).",
          },
        ],
      },
    },
    {
      title: "ACL tối thiểu cho từng vai trò",
      table: {
        head: ["Vai trò", "ACL cần", "Cách cấp"],
        rows: [
          {
            cells: ["Producer", "Write và Describe trên Topic.", "`kafka-acls.sh --add --allow-principal User:orders-svc --producer --topic ...`"],
            why: "Tuỳ chọn `--producer` sinh ACL Write, Describe và Create trên topic (https://kafka.apache.org/42/security/authorization-and-acls/). Không muốn service tự tạo topic thì cấp tay Write và Describe thay vì dùng tuỳ chọn này.",
          },
          {
            cells: ["Consumer", "Read trên Topic và Read trên Group.", "`kafka-acls.sh --add ... --consumer --topic ... --group ...`"],
            why: "Tuỳ chọn `--consumer` sinh Read, Describe trên topic và Read trên consumer group. Commit offset cần Read trên group và topic; đọc offset cần Describe trên cả hai (https://kafka.apache.org/42/security/authorization-and-acls/).",
          },
          {
            cells: ["Producer transactional", "Thêm Write trên TransactionalId.", "Cấp riêng ACL Write trên resource TransactionalId."],
            why: "Bảng quyền ghi PRODUCE, INIT_PRODUCER_ID và ADD_PARTITIONS_TO_TXN đều cần Write trên TransactionalId (https://kafka.apache.org/42/security/authorization-and-acls/).",
          },
          {
            cells: ["Mọi topic của một tenant", "ACL với pattern prefixed thay vì tên đầy đủ.", "`--topic tenant-a. --resource-pattern-type prefixed`"],
            why: "Pattern prefixed khớp mọi resource có tên bắt đầu bằng prefix (https://kafka.apache.org/42/security/authorization-and-acls/). Đặt tên topic theo `<tenant>.<tên>` thì một ACL phủ cả topic tenant tạo sau này.",
          },
          {
            cells: ["Quản trị cluster", "Principal nằm trong `super.users` thì bỏ qua mọi ACL.", "`super.users=User:admin;User:ops`"],
            why: "Danh sách tách bằng dấu chấm phẩy vì tên lấy từ chứng chỉ SSL có thể chứa dấu phẩy (https://kafka.apache.org/42/security/authorization-and-acls/). Giữ danh sách này ngắn, vì mỗi tên trong đó đọc được dữ liệu của mọi tenant.",
          },
        ],
      },
    },
    {
      title: "Quota client trên Kafka",
      intro: "Quota gắn theo user, client-id hoặc cặp (user, client-id). Mọi kết nối trong cùng nhóm dùng chung một hạn mức.",
      table: {
        head: ["Quota", "Giới hạn gì"],
        rows: [
          {
            cells: ["`producer_byte_rate`", "Số byte mỗi giây mà nhóm client được ghi vào một broker."],
            why: "Quota băng thông có từ Kafka 0.9 và tính theo từng broker, không theo cả cluster, vì chia hạn mức giữa các broker cần cơ chế chia sẻ mức dùng (usage) giữa chúng (https://kafka.apache.org/42/design/design/).",
          },
          {
            cells: ["`consumer_byte_rate`", "Số byte mỗi giây mà nhóm client được đọc từ một broker."],
            why: "Broker đo mức dùng trên nhiều cửa sổ ngắn, ví dụ 30 cửa sổ 1 giây, để phát hiện vượt quota sớm (https://kafka.apache.org/42/design/design/).",
          },
          {
            cells: ["`request_percentage`", "Phần trăm thời gian network thread và I/O thread mà nhóm client được chiếm."],
            why: "Quota request rate có từ Kafka 0.11; nó tính phần thời gian thread mà nhóm client chiếm trong mỗi cửa sổ quota (https://kafka.apache.org/42/design/design/).",
          },
        ],
      },
      code: {
        lang: "bash",
        lines: [
          ["kafka-configs.sh --bootstrap-server localhost:9092 --alter \\", "ghi override vào metadata log"],
          "  --add-config 'producer_byte_rate=1024,consumer_byte_rate=2048,request_percentage=200' \\",
          ["  --entity-type users --entity-name user1 --entity-type clients --entity-name clientA", "thay --entity-name bằng --entity-default để đặt mặc định"],
        ],
      },
      points: [
        {
          t: "**Quota cụ thể nhất thắng** — override cho cặp (user, client-id) đè quota của user, quota của user đè mặc định.",
          why: "Docs liệt kê tám mức ưu tiên, từ override của cặp (user, client-id) xuống mặc định của client-id. Override nằm trong metadata log, mọi broker đọc và áp dụng ngay, không cần restart (https://kafka.apache.org/42/design/design/). Lệnh mẫu lấy từ https://kafka.apache.org/42/operations/basic-kafka-operations/.",
        },
        {
          t: "**Gắn quota theo user** — đặt quota cho principal đã xác thực, không chỉ cho client-id.",
          why: "Docs gọi (user, client-id) là nhóm client an toàn (secure logical group); user đến từ xác thực, còn client-id do client tự khai nên tenant khác dùng lại được (https://kafka.apache.org/42/design/design/). Quota theo tenant ở tầng API xem Noisy Neighbor & Tenant Quota.",
        },
      ],
    },
    {
      title: "RabbitMQ: vhost, permission và limit",
      table: {
        head: ["Cấu hình", "Làm gì"],
        rows: [
          {
            cells: ["Virtual host (vhost)", "Nhóm logic chứa connection, exchange, queue, binding, permission và policy; mỗi connection vào một vhost."],
            why: "Connection chỉ thao tác được trên tài nguyên trong vhost của nó; nối hai vhost phải có ứng dụng kết nối cả hai, ví dụ plugin Shovel (https://www.rabbitmq.com/docs/vhosts).",
          },
          {
            cells: ["Permission configure, write, read", "Ba regex trên mỗi vhost: tạo xoá tài nguyên, đẩy message vào, lấy message ra."],
            why: "Ví dụ `rabbitmqctl set_permissions -p tenant-a orders-svc '^tenant-a\\..*' '^tenant-a\\..*' '^tenant-a\\..*'`; regex `'^$'` không khớp gì nên cấm mọi thao tác. Bind queue vào exchange cần write trên queue và read trên exchange (https://www.rabbitmq.com/docs/access-control).",
          },
          {
            cells: ["Topic permission", "Giới hạn routing key mà user được publish vào topic exchange."],
            why: "Với backend mặc định, nếu chưa khai báo topic permission nào thì mọi kiểm tra đều qua, nên phải chủ động khai báo (https://www.rabbitmq.com/docs/access-control).",
          },
          {
            cells: ["User `guest`", "Chỉ kết nối được từ localhost; nên xoá hoặc đổi mật khẩu."],
            why: "Danh sách user chỉ được vào qua loopback nằm ở `loopback_users`; docs khuyên tạo user mới với credential sinh ngẫu nhiên (https://www.rabbitmq.com/docs/access-control).",
          },
          {
            cells: ["`auth_mechanisms`", "Mặc định bật PLAIN, AMQPLAIN và ANONYMOUS; production phải bỏ ANONYMOUS."],
            why: "Dùng EXTERNAL (qua plugin) thì danh tính lấy từ chứng chỉ x.509 và mật khẩu client gửi bị bỏ qua. Ngoài database nội bộ còn có backend LDAP, HTTP và OAuth 2 qua plugin (https://www.rabbitmq.com/docs/access-control).",
          },
          {
            cells: ["TLS", "`listeners.ssl.default = 5671` và `listeners.tcp = none` để chỉ nhận kết nối TLS."],
            why: "Muốn mTLS thì đặt `ssl_options.verify = verify_peer` và `ssl_options.fail_if_no_peer_cert = true`; docs nhấn mạnh client cũng phải kiểm chứng chỉ server, bật một phía là chưa đủ (https://www.rabbitmq.com/docs/ssl).",
          },
          {
            cells: ["Vhost limit và user limit", "`set_vhost_limits` giới hạn connection, queue; `set_user_limits` giới hạn connection, channel của một user."],
            why: "Ví dụ `rabbitmqctl set_vhost_limits -p tenant-a '{\"max-connections\": 256}'` (https://www.rabbitmq.com/docs/vhosts). User limit là rào chắn khi không giám sát được từng ứng dụng; `max-channels` phải lớn hơn hoặc bằng `max-connections` (https://www.rabbitmq.com/docs/user-limits).",
          },
        ],
      },
    },
    {
      title: "Chia tenant: chung cluster hay tách cluster",
      table: {
        head: ["Cách", "Cách ly được", "Vẫn dùng chung", "Chọn khi"],
        rows: [
          {
            cells: ["Chung Kafka cluster, prefix topic theo tenant", "Quyền đọc ghi qua ACL prefixed; tốc độ qua quota.", "Broker, đĩa, network thread và controller.", "Nhiều tenant nội bộ, tải mỗi tenant vừa phải."],
            why: "Quota giới hạn byte-rate và thời gian thread, nhưng tính trên từng broker (https://kafka.apache.org/42/design/design/).",
          },
          {
            cells: ["Mỗi tenant một vhost RabbitMQ", "Tên tài nguyên, permission, policy, số connection và queue.", "CPU, RAM và đĩa của các node.", "Tenant cần namespace riêng nhưng không cần tách hiệu năng."],
            why: "Docs ghi tách tài nguyên vật lý không phải mục tiêu của vhost; muốn cách ly cứng thì dùng cluster riêng (https://www.rabbitmq.com/docs/vhosts).",
          },
          {
            cells: ["Mỗi tenant một cluster", "Mọi tài nguyên, kể cả sự cố và lịch nâng cấp.", "Không dùng chung gì; số cluster tăng theo tenant.", "Tenant lớn, ràng buộc tuân thủ, hoặc cần hiệu năng ổn định."],
            why: "Đây là mô hình silo trong bài Cô lập multi-tenant; dạng lai (bridge) cho tenant lớn chạy cluster riêng, tenant nhỏ dùng chung.",
          },
        ],
      },
    },
    {
      title: "Bật bảo mật cho Kafka đang chạy",
      intro: "Bốn bước theo thứ tự docs đề xuất; mỗi bước restart cuốn chiếu (rolling bounce) từng broker một.",
      flow: true,
      points: [
        {
          t: "**Mở thêm listener bảo mật** — mỗi broker chạy cả listener `PLAINTEXT` cũ lẫn listener `SSL` hoặc `SASL_SSL` mới.",
          why: "Cổng PLAINTEXT phải mở suốt quá trình để broker và client cũ vẫn nói chuyện được (https://kafka.apache.org/42/security/incorporating-security-features-in-a-running-cluster/).",
        },
        {
          t: "**Chuyển client sang cổng mới** — restart client với `bootstrap.servers` và `security.protocol` mới.",
          why: "Client trỏ `bootstrap.servers` vào cổng bảo mật và đặt `security.protocol` tương ứng (https://kafka.apache.org/42/security/incorporating-security-features-in-a-running-cluster/). Credential và ACL của service phải có sẵn trước khi client chuyển.",
        },
        {
          t: "**Bảo mật kết nối giữa broker** — nếu cần, một lượt restart riêng đổi `security.inter.broker.protocol` sang protocol bảo mật.",
          why: "Docs yêu cầu bật ở các lượt restart tách nhau. Mỗi lượt dừng broker bằng SIGTERM và chờ replica vào lại ISR rồi mới sang node kế (https://kafka.apache.org/42/security/incorporating-security-features-in-a-running-cluster/).",
        },
        {
          t: "**Đóng cổng PLAINTEXT** — lượt cuối chỉ giữ listener bảo mật.",
        },
      ],
    },
  ],
  points: [
    {
      t: "**Mã hoá payload ở producer** — với dữ liệu nhạy cảm, TLS chỉ bảo vệ dữ liệu trên đường truyền, không bảo vệ dữ liệu nằm trong log.",
      why: "Tính năng bảo mật Kafka liệt kê gồm xác thực, mã hoá dữ liệu truyền giữa client và broker, và phân quyền; danh sách không có mã hoá dữ liệu lưu (https://kafka.apache.org/42/security/security-overview/). Cách mã hoá từng field xem Field-Level Encryption & Tokenization; quản lý key xem Secrets & Key Management.",
    },
    {
      t: "**SQS, SNS dùng IAM** — thay cho ACL của broker, quyền nằm ở identity policy và resource policy của queue hay topic.",
      why: "SQS và SNS là dịch vụ managed nên không có user, vhost hay listener để tự cấu hình. Policy, điều kiện `aws:SourceArn` và confused deputy xem AWS IAM: Policy, Role & Least Privilege.",
    },
  ],
  tips: [
    "Hỏi \"ai được đọc topic này\" thì trả lời ba tầng: danh tính (SASL hoặc mTLS), ACL theo prefix tenant, quota theo principal.",
    "Nói rõ giới hạn của chung cluster: ACL và quota không tách đĩa hay CPU; tenant cần cách ly cứng thì có cluster riêng.",
  ],
  cards: [
    [
      "Client Kafka vượt `producer_byte_rate` thì broker làm gì?",
      "Broker trả response mang throttle time rồi mute kết nối tới hết khoảng đó, nên client bị làm chậm.",
    ],
    [
      "Vhost RabbitMQ có ngăn tenant này chiếm hết RAM của tenant khác không?",
      "Không. Vhost chỉ tách logic; vhost limit giới hạn connection và queue, còn cách ly tài nguyên vật lý cần cluster riêng.",
    ],
    [
      "Không có ACL nào khớp một topic thì ai đọc được nó?",
      "Chỉ principal trong `super.users`, trừ khi bật `allow.everyone.if.no.acl.found=true`.",
    ],
  ],
});
