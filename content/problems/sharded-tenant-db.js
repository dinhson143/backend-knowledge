BK.problem({
  id: "sharded-tenant-db",
  level: 3,
  title: "Database đa tenant có shard registry",
  summary: "Nhiều shard Postgres, tenant gắn với một shard qua registry động, thêm shard không restart, và một định danh phải duy nhất xuyên mọi shard.",
  topics: ["sharding", "id-generation", "idempotency", "replication", "multi-tenant-isolation", "outbox-cdc"],
  fr: [
    "Tạo tenant và gán vào một shard",
    "Mọi request tới shard đúng của tenant, thêm shard không restart",
    "Đăng ký thiết bị với mã định danh duy nhất toàn cục",
    "Đọc từ replica của shard",
    "Chuyển tenant lớn sang shard khác",
  ],
  nfr: [
    {
      t: "**Định danh không bao giờ trùng** xuyên shard, kể cả khi race",
      why: "Unique index của Postgres chỉ có tác dụng trong một shard, nên cần một nơi duy nhất có ghi có điều kiện làm trọng tài.",
    },
    {
      t: "**Thêm tenant/shard không downtime**",
      why: "Connection string hardcode buộc phải deploy lại. Registry động cộng cache cho phép shard mới có hiệu lực ngay khi gặp lần đầu.",
    },
    {
      t: "**Shard độc lập lỗi**: một shard chết chỉ ảnh hưởng tenant của nó",
      why: "Lý do chính để shard là thu hẹp phạm vi ảnh hưởng khi lỗi (blast radius). Vì vậy đường đi chung như registry và directory phải nhẹ và có fallback, nếu không chúng thành điểm chết của cả 10 shard.",
    },
    {
      t: "Đọc replica nhưng **không đọc lại dữ liệu cũ** của chính mình",
      why: "Replication bất đồng bộ nên replica luôn chậm hơn primary một chút. Người vừa ghi mà đọc ra bản cũ sẽ tưởng mất dữ liệu và thử lại.",
    },
  ],
  capacity: "Giả định: 2.000 tenant, 10 shard, 20 pod API. Mỗi pod mở 10 kết nối/shard thì tổng 2.000 kết nối, mỗi shard nhận 200, vượt `max_connections` mặc định (thường 100), nên cần proxy. Đăng ký định danh khoảng 50/giây, directory chịu thoải mái. Đọc gấp 20 lần ghi nên replica đáng giá.",
  entities: ["Tenant", "Shard", "TenantRegistry (tenant → shard)", "IdentifierClaim (PENDING/ACTIVE)", "Device"],
  api: [
    "POST /tenants { name } → gán shard, ghi registry",
    "POST /devices { identifier } (header Idempotency-Key, header tenant)",
    "GET /devices/{id}?consistency=strong|eventual",
    "POST /admin/shards { dsn } → registry, không restart",
    "POST /admin/tenants/{id}/move { toShard }",
  ],
  hldWhy: [
    "**Tenant registry** tách ánh xạ tenant → shard khỏi code để thêm shard hay chuyển tenant không cần deploy.",
    "**Router + cache trong RAM** tránh một lần tra registry mỗi request và cho phép chạy tiếp khi registry chậm.",
    "**Pool theo shard** qua proxy giữ tổng kết nối dưới giới hạn của từng Postgres.",
    "**Global identifier directory** là nơi duy nhất có conditional write nên chỉ một tenant claim được mỗi định danh.",
    "**Replica** gánh đọc, còn read-your-own-writes dựa vào mốc LSN của lần ghi gần nhất.",
  ],
  hld: {
    id: "hld-sharded-tenant-db",
    title: "HLD — Database đa tenant có shard registry",
    h: 400,
    scenario: "API tra registry (có cache) để chọn shard; định danh toàn cục claim ở directory trước khi ghi shard.",
    context: "Registry chỉ lưu tenant → shard. Directory toàn cục lưu định danh → tenant, trạng thái `PENDING`/`ACTIVE`. Shard giữ dữ liệu thật.",
    nodes: [
      { id: "client", x: 70, y: 200, label: "Client" },
      { id: "api", x: 270, y: 200, label: "API + Router", s: "cache registry" },
      { id: "reg", x: 270, y: 60, label: "Tenant Registry" },
      { id: "dir", x: 270, y: 340, label: "Identifier Directory", s: "conditional write", w: 150 },
      { id: "s1", x: 520, y: 100, label: "Shard 1", s: "primary" },
      { id: "s2", x: 520, y: 260, label: "Shard 2", s: "primary" },
      { id: "r2", x: 700, y: 260, label: "Replica 2" },
    ],
    links: [
      ["client", "api"],
      ["api", "reg"],
      ["api", "dir"],
      ["api", "s1"],
      ["api", "s2"],
      ["s2", "r2"],
      ["api", "r2"],
    ],
    variants: [
      {
        name: "Tenant mới, shard mới",
        steps: [
          {
            note: "Admin thêm shard 2 vào **registry**; API **không restart**.",
            msgs: [["api", "reg", "shard 2 dsn"]],
            set: { reg: "tenant A → shard 1" },
            detail: "Registry là key-value nhỏ, đọc nhiều ghi ít. Shard 2 chỉ là một dòng mới; chưa pod nào mở kết nối tới nó.",
          },
          {
            note: "Request của tenant B: cache miss, router **tra registry** rồi tạo pool cho shard 2 tại chỗ.",
            msgs: [
              ["client", "api", "GET · tenant B"],
              ["api", "reg", "B → ?"],
              ["reg", "api", "shard 2", "ok"],
              ["api", "s2", "query", "ok"],
            ],
            set: { reg: "A → s1 · B → s2" },
            lesson: "Cache miss lười thay cho danh sách shard khai báo lúc khởi động.",
            detail: "Lần sau tenant B trúng cache trong RAM. Registry chậm hay chết thì pod vẫn phục vụ tenant đã biết bằng bản cache cũ.",
          },
        ],
      },
      {
        name: "Đăng ký định danh trùng",
        steps: [
          {
            note: "Hai tenant cùng đăng ký định danh `X1` một lúc; mỗi shard một unique index riêng nên **không thấy nhau**.",
            msgs: [
              ["api", "s1", "INSERT X1 (tenant A)"],
              ["api", "s2", "INSERT X1 (tenant B)", "warn"],
            ],
            bad: ["s1", "s2"],
            detail: "Cả hai INSERT đều thành công vì unique index chỉ phủ trong một shard. Cùng một thiết bị bị đăng ký hai lần.",
          },
          {
            note: "Cách đúng: **claim trước** ở directory bằng ghi có điều kiện; chỉ tenant A thắng.",
            msgs: [
              ["api", "dir", "claim X1 · A · PENDING"],
              ["dir", "api", "ok", "ok"],
              ["api", "dir", "claim X1 · B", "warn"],
              ["dir", "api", "đã bị giữ", "err"],
            ],
            set: { dir: "X1 → A · PENDING" },
            detail: "Ghi có điều kiện (`attribute_not_exists`) là nguyên tử nên đúng một bên thắng. Bên thua trả 409, không chạm shard.",
          },
          {
            note: "Thắng claim thì ghi shard, rồi **confirm** thành `ACTIVE`.",
            msgs: [
              ["api", "s1", "INSERT X1", "ok"],
              ["api", "dir", "confirm → ACTIVE", "ok"],
            ],
            set: { dir: "X1 → A · ACTIVE" },
            lesson: "Claim → ghi shard → confirm; crash giữa chừng thì claim PENDING hết TTL.",
            detail: "Claim PENDING có TTL nên crash trước khi ghi shard không khoá `X1` mãi. Confirm đi qua outbox để khớp với commit của shard.",
          },
        ],
      },
      {
        name: "Đọc replica sau khi ghi",
        steps: [
          {
            note: "Tenant ghi lên primary shard 2, nhận lại **LSN** của lần ghi.",
            msgs: [["api", "s2", "UPDATE device", "ok"]],
            set: { s2: "LSN 100" },
            detail: "Server đọc `pg_current_wal_lsn()` ngay sau commit và trả cho client (hoặc giữ trong session) làm mốc.",
          },
          {
            note: "Đọc tiếp: replica mới tới LSN 90 nên **chưa đủ mới**, đọc về primary.",
            msgs: [
              ["api", "r2", "replay LSN?"],
              ["r2", "api", "90 < 100", "warn"],
              ["api", "s2", "đọc primary", "ok"],
            ],
            set: { r2: "LSN 90" },
            lesson: "Read-your-own-writes: so mốc LSN của người dùng với replica, thiếu thì về primary.",
            detail: "Replica báo `pg_last_wal_replay_lsn()`. Chỉ yêu cầu người vừa ghi mới phải so; người khác chấp nhận dữ liệu hơi cũ.",
          },
        ],
      },
    ],
  },
  deep: [
    {
      q: "Định danh duy nhất xuyên shard?",
      bad: "Unique index trên bảng của mỗi shard.",
      good: "Một bảng định danh toàn cục trong một DB.",
      great: "Directory có conditional write, claim PENDING → confirm ACTIVE, có TTL và outbox.",
      why: {
        bad: "Unique index chỉ kiểm tra trong một shard nên hai shard cùng nhận một giá trị. Ràng buộc duy nhất không đi xuyên instance.",
        good: "Ứng viên dồn mọi định danh vào một bảng có unique index, nên trùng được chặn. Nhưng DB chung đó là một Postgres đơn lẻ: nó chết thì không tenant nào đăng ký được, trái với mục tiêu cô lập lỗi.",
        great: "`PutItem` với `attribute_not_exists` chỉ ghi khi chưa có item cùng khoá, nên hai claim đồng thời luôn có đúng một bên thắng (https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/Expressions.ConditionExpressions.html). Directory chỉ nằm trên đường đăng ký, khoảng 50 lần/giây, không nằm trên đường đọc ghi dữ liệu thường. Hai pha PENDING rồi ACTIVE cho phép nhả claim treo khi crash, còn outbox giữ confirm khớp với commit của shard.",
      },
    },
    {
      q: "Chuyển tenant sang shard khác (resharding)?",
      bad: "Dừng hệ thống, dump rồi restore, sửa registry.",
      good: "Copy dữ liệu, rồi đổi registry trong một cửa sổ bảo trì ngắn.",
      great: "Sao chép logical, cắt ghi ngắn, kiểm số dòng, đổi registry, giữ shard cũ để rollback.",
      why: {
        bad: "Ứng viên dừng cả hệ thống để chuyển một tenant, nên mọi tenant khác cũng mất dịch vụ suốt thời gian dump và restore. Cách này phá đúng mục tiêu cô lập của sharding.",
        good: "Chỉ tenant đó chịu cửa sổ bảo trì nên đúng hướng. Nhưng ghi đến giữa lúc copy xong và lúc đổi registry sẽ bị mất nếu không chặn ghi, và cửa sổ dài theo cỡ dữ liệu của tenant.",
        great: "Logical replication của PostgreSQL chép snapshot rồi gửi thay đổi liên tục (https://www.postgresql.org/docs/current/logical-replication.html), nên chỉ cần chặn ghi của riêng tenant đó vài giây để bắt kịp, rồi đổi registry. Shard cũ tiếp tục từ chối ghi của tenant này, để pod còn cache ánh xạ cũ không ghi nhầm chỗ. Xem Tenant Onboarding, Move & Offboarding.",
      },
    },
    {
      q: "Kết nối tới nhiều shard?",
      bad: "Mỗi pod mở pool lớn tới mọi shard.",
      good: "Pool nhỏ theo shard.",
      great: "Pool nhỏ theo shard qua proxy, tạo lười, credential ngắn hạn.",
      why: {
        bad: "Số kết nối thật là pod × shard × cỡ pool: 20 pod mỗi pod 10 kết nối đã là 200 trên mỗi shard, vượt `max_connections` mặc định 100 (https://www.postgresql.org/docs/current/runtime-config-connection.html). Khi vượt, shard từ chối kết nối mới của mọi tenant trên nó.",
        good: "Ứng viên giảm cỡ pool để tổng nằm dưới giới hạn, đủ cho quy mô hiện tại. Nhưng mỗi lần autoscale thêm pod, tổng lại tăng theo tích và phải chỉnh lại cỡ pool.",
        great: "Proxy giữ một pool kết nối tới DB và cho các pod dùng chung, nên số kết nối phía DB không còn tăng theo số pod (https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/rds-proxy.html). Tạo pool lười tránh mở kết nối tới shard chưa có tenant. Token IAM sống 15 phút và chỉ dùng để xác thực lúc mở kết nối, nên lộ token cũ ít hại hơn lộ mật khẩu (https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/UsingWithRDS.IAMDBAuth.html).",
      },
    },
    {
      q: "Đọc replica mà không thấy dữ liệu cũ?",
      bad: "Mọi lần đọc đi replica.",
      good: "Người vừa ghi thì đọc primary vài giây.",
      great: "So LSN của lần ghi với LSN replica đã replay, thiếu thì về primary.",
      why: {
        bad: "Ứng viên đẩy mọi lần đọc sang replica để giảm tải primary. Replication bất đồng bộ nên replica có thể chậm, người vừa ghi thấy dữ liệu cũ và ghi lại.",
        good: "Cách này đơn giản và chữa được phần lớn trường hợp. Nhưng nó dựa vào đoán độ trễ: cửa sổ ngắn thì vẫn đọc cũ khi replica chậm bất thường, cửa sổ dài thì đẩy nhiều đọc về primary và mất lợi ích của tỉ lệ đọc gấp 20 lần ghi.",
        great: "LSN (Log Sequence Number) là vị trí trong WAL, nên so LSN là so mốc chính xác thay vì đoán theo thời gian: `pg_current_wal_lsn()` trên primary sau commit, `pg_last_wal_replay_lsn()` trên replica (https://www.postgresql.org/docs/current/functions-admin.html). Replica chỉ bị bỏ qua khi nó thật sự chưa tới mốc, còn người không vừa ghi vẫn đọc replica. Xem Replication & Failover.",
      },
    },
  ],
  sims: ["replica-lag", "outbox", "idem-retry", "hash-ring"],
  tiers: [
    {
      title: "Một registry, vài shard",
      angle: "Thiết kế tối thiểu chạy đúng: mỗi tenant một shard, tra registry.",
      points: [
        {
          t: "**Registry** tenant → shard, tra qua cache trong RAM.",
          why: "Thêm shard chỉ là thêm một dòng registry, pod gặp lần đầu thì tạo pool tại chỗ nên không cần restart. Đổi lại registry thành một điểm phụ thuộc, nên cache phải đủ để phục vụ tenant đã biết khi registry chậm.",
        },
        "Định danh duy nhất: **claim ở directory** trước khi ghi shard.",
        "Đọc ghi đều vào primary của shard.",
      ],
    },
    {
      title: "Tải tăng 100 lần",
      angle: "Cái hẹp nhất chuyển từ logic sang kết nối và đọc.",
      points: [
        {
          t: "**Pool theo shard qua proxy**: tổng kết nối không còn nhân với số pod.",
          why: "Không có proxy, tổng là pod × shard × cỡ pool; ở 20 pod đã là 200 kết nối mỗi shard, gấp đôi `max_connections` mặc định 100 (https://www.postgresql.org/docs/current/runtime-config-connection.html).",
        },
        "**Replica** cho đọc; read-your-own-writes bằng mốc LSN.",
        "Tenant quá lớn tách ra shard riêng thay vì làm shard khác chậm.",
      ],
    },
    {
      title: "Một thành phần chết",
      angle: "Hỏi cái gì còn chạy khi registry, directory hay một shard mất.",
      points: [
        {
          t: "Registry chết: dùng cache cũ; tenant mới chờ tới khi registry sống lại.",
          why: "Ánh xạ hiếm đổi nên bản cũ gần như luôn đúng. Rủi ro chỉ là tenant vừa bị chuyển: cần TTL ngắn hoặc invalidation.",
        },
        {
          t: "Crash giữa claim và confirm: claim `PENDING` **hết TTL tự nhả**.",
          why: "TTL của DynamoDB xoá item hết hạn trong vòng vài ngày chứ không đúng lúc (https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/TTL.html). Vì vậy điều kiện claim phải cho phép ghi đè cả khi item chưa tồn tại lẫn khi item `PENDING` đã quá hạn.",
        },
        {
          t: "Failover replica: primary mới có thể thiếu giao dịch cuối, nên mốc LSN cũ phải bị bỏ.",
          why: "Replication bất đồng bộ nên replica được nâng lên có thể chưa nhận vài giao dịch cuối của primary cũ. Mốc LSN client giữ thuộc lịch sử cũ, nên so với primary mới không còn chứng minh dữ liệu đã có.",
        },
      ],
    },
    {
      title: "Ranh giới tenant và vận hành",
      angle: "Quan sát, quyền và an toàn thay đổi trong lúc chuyển tenant.",
      points: [
        "Mọi truy vấn gắn nhãn shard để thấy shard nóng; không đưa tenant id vào label metric có cardinality cao.",
        "Credential riêng mỗi shard, ngắn hạn; lộ một shard không mở các shard khác.",
        "Chỉ admin được sửa registry; ghi audit mọi lần gán và chuyển tenant.",
      ],
    },
    {
      title: "Chi phí và tiến hoá",
      angle: "Hệ thống chạy lâu: shard hết chỗ, chi phí tăng, yêu cầu đổi.",
      points: [
        {
          t: "**Resharding online** bằng logical replication, đổi registry là bước cuối.",
          why: "Dữ liệu được sao liên tục nên cửa sổ chặn ghi chỉ cỡ giây (https://www.postgresql.org/docs/current/logical-replication.html). Giữ shard cũ một thời gian để rollback.",
        },
        "Gom tenant nhỏ vào ít shard, tenant lớn tách riêng để cân chi phí.",
        "Yêu cầu truy vấn xuyên tenant thì thêm kho phân tích riêng, không scatter-gather trên shard OLTP.",
      ],
    },
  ],
});
