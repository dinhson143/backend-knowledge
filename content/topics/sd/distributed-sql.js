BK.topic({
  id: "distributed-sql",
  track: "sd",
  section: "sd-deep",
  title: "Distributed SQL: Spanner, CockroachDB",
  goal: "Giải thích cách distributed SQL chia range, nhân bản và commit, và biết khi nào chọn nó",
  needs: ["sharding", "replication"],
  tldr: {
    t: "**Distributed SQL** tự chia bảng thành các **range** theo khoá chính, mỗi range nhân bản bằng Raft hoặc Paxos. App thấy một database SQL, có transaction nhiều range, đổi lại phải **retry** khi xung đột.",
    why: "CockroachDB gọi mỗi đoạn key liên tục là một range, nhân bản ít nhất 3 bản và ghi qua Raft (https://docs.cockroachlabs.com/docs/stable/architecture/overview). Spanner gọi đơn vị tương tự là split, mỗi split nhân bản bằng Paxos (https://docs.cloud.google.com/spanner/docs/replication). Việc chia và dời dữ liệu do database làm, nên app không phải tự viết routing như khi sharding ở tầng app.",
  },
  story: {
    problem: "PostgreSQL một node đã hết chỗ; tự shard ở tầng app thì mất join, transaction và unique xuyên shard.",
    idea: "Để database tự chia range, nhân bản bằng consensus và chạy transaction qua nhiều range.",
    tradeoff: "Mỗi lần ghi tốn thêm vòng mạng cho consensus; khoá chính tăng dần tạo hot range; app phải retry transaction.",
  },
  diagrams: [
    {
      src: "content/svg/distributed-sql.svg",
      caption: "Một transaction ghi trong CockroachDB, đánh số như mục Một lần ghi đi qua cụm: gateway nhận SQL, tra meta range, leaseholder ghi write intent, Raft lấy đa số, Parallel Commits trả kết quả, rồi intent được dọn bất đồng bộ.",
      source: "https://docs.cockroachlabs.com/docs/stable/architecture/transaction-layer",
    },
  ],
  sections: [
    {
      title: "Mô hình tư duy",
      intro: "Hai sản phẩm dùng tên khác nhau cho cùng một ý. Bảng đặt tên của CockroachDB và Spanner cạnh nhau.",
      table: {
        head: ["Khái niệm", "Là gì", "CockroachDB", "Spanner"],
        rows: [
          {
            cells: ["Đơn vị chia dữ liệu", "Một đoạn key liên tục, sắp theo khoá chính.", "Range, tối đa 512 MiB mặc định.", "Split."],
            why: "CockroachDB mặc định `range_max_bytes` là 512 MiB và `range_min_bytes` là 128 MiB (https://docs.cockroachlabs.com/docs/stable/configure-replication-zones). Bảng và index mới bắt đầu là một range rồi tự tách khi lớn lên.",
          },
          {
            cells: ["Nhóm nhân bản", "Các bản sao của một đơn vị, ghi phải được đa số chấp nhận.", "Raft group, mặc định 3 replica.", "Paxos group, regional mặc định 3 replica đọc-ghi."],
            why: "CockroachDB dùng 5 replica cho range hệ thống và cho database multi-region chịu được mất một region (https://docs.cockroachlabs.com/docs/stable/configure-replication-zones). Spanner regional đặt 3 replica đọc-ghi ở 3 zone, mất một zone thì hai bản còn lại vẫn đủ đa số (https://docs.cloud.google.com/spanner/docs/replication).",
          },
          {
            cells: ["Người điều phối", "Replica duy nhất nhận đọc và ghi nhất quán của đơn vị.", "Leaseholder, thường trùng Raft leader.", "Leader của Paxos group."],
            why: "Leaseholder đọc nhất quán mà không cần đi qua Raft, vì nó đang giữ lease; ở chế độ leader lease mặc định, Raft leader chính là leaseholder trừ lúc chuyển lease (https://docs.cockroachlabs.com/docs/stable/architecture/replication-layer).",
          },
          {
            cells: ["Bản đồ định tuyến", "Chỉ mục cho biết key nằm ở range nào, trên node nào.", "Meta range hai tầng `meta1`, `meta2`.", "Do Spanner quản lý, app không thấy."],
            why: "Vị trí `meta1` được gossip tới mọi node; node cache các mục `meta2` đã dùng nên đa số request không phải tra lại (https://docs.cockroachlabs.com/docs/stable/architecture/distribution-layer).",
          },
          {
            cells: ["Tách và gộp", "Database tự đổi ranh giới khi dữ liệu hoặc tải thay đổi.", "Tách theo kích thước và tải; gộp range nhỏ.", "Tự thêm, bỏ ranh giới theo kích thước và tải."],
            why: "CockroachDB gộp một range nhỏ với range bên phải khi tổng nhỏ hơn kích thước tối đa, để bớt chi phí điều phối (https://docs.cockroachlabs.com/docs/stable/architecture/distribution-layer). Spanner nói rõ split có thể dời độc lập sang server khác (https://docs.cloud.google.com/spanner/docs/schema-and-data-model).",
          },
        ],
      },
    },
    {
      title: "Một lần ghi đi qua cụm",
      intro: "Ví dụ là CockroachDB, sáu bước khớp với số trên hình. Bước 3 và 4 lặp lại cho mỗi range mà transaction chạm tới.",
      flow: true,
      points: [
        {
          t: "**Gateway nhận SQL** — client nối vào node bất kỳ; tầng SQL của node đó đổi câu lệnh thành các thao tác key-value.",
          why: "Mọi node đều nhận được SQL và chuyển tiếp phần nó không tự phục vụ (https://docs.cockroachlabs.com/docs/stable/architecture/overview). Vì vậy load balancer phía trước chỉ cần rải kết nối đều, không cần biết dữ liệu nằm đâu.",
        },
        {
          t: "**Tìm range và leaseholder** — gateway tra cache `meta2`, rồi range `meta2`, rồi `meta1` để biết key thuộc range nào.",
          why: "`DistSender` chia batch theo range và gửi tới leaseholder trước (https://docs.cockroachlabs.com/docs/stable/architecture/distribution-layer). Cache cũ thì replica trả lỗi kèm leaseholder mới, gateway tự gửi lại nên client không thấy lỗi.",
        },
        {
          t: "**Leaseholder ghi write intent** — mỗi dòng mới là một write intent: giá trị tạm kèm lock, trỏ về transaction record.",
          why: "Intent vừa là lock vừa là giá trị chưa commit, và được nhân bản như dữ liệu thường (https://docs.cockroachlabs.com/docs/stable/architecture/transaction-layer). Leaseholder còn kiểm tra timestamp cache: nếu một transaction khác đã đọc key này ở timestamp muộn hơn, lần ghi bị đẩy lên timestamp sau lần đọc đó.",
        },
        {
          t: "**Raft lấy đa số** — leaseholder đề xuất lệnh ghi; lệnh commit khi đa số replica của range đã ghi vào Raft log.",
          why: "Ba replica chịu được mất một bản, vì số bản được phép mất là (số replica − 1)/2 (https://docs.cockroachlabs.com/docs/stable/architecture/replication-layer). Cơ chế bầu leader và log thì xem topic Consensus & Leader Election.",
        },
        {
          t: "**Parallel Commits trả kết quả** — record chuyển `STAGING`; mọi intent đã nhân bản xong thì gateway báo client thành công.",
          why: "Transaction record nằm ở range của key đầu tiên. Gửi record và intent cùng lúc thì commit chỉ tốn một vòng consensus thay vì hai (https://docs.cockroachlabs.com/docs/stable/architecture/transaction-layer). Nếu thiếu một intent, transaction chưa được tính là commit.",
        },
        {
          t: "**Dọn intent bất đồng bộ** — sau khi trả lời, record thành `COMMITTED` và intent được đổi thành giá trị thường.",
          why: "Bước dọn chỉ là tối ưu: request khác gặp intent cũ có thể tự xem record để quyết định (https://docs.cockroachlabs.com/docs/stable/architecture/transaction-layer). Client không phải chờ bước này.",
        },
      ],
    },
    {
      title: "Ba sản phẩm, ba cách xử lý xung đột",
      intro: "Cùng là SQL phân tán, nhưng isolation mặc định và người phải retry khác nhau. Đây là câu hay bị hỏi khi chọn sản phẩm.",
      table: {
        head: ["Sản phẩm", "Isolation mặc định", "Cách xử lý xung đột", "Ai retry"],
        rows: [
          {
            cells: ["Spanner", "Serializable, kèm external consistency (thứ tự commit khớp thời gian thực).", "Pessimistic locking; deadlock xử lý bằng wound-wait.", "Client library tự retry khi `ABORTED`."],
            why: "Wound-wait nghĩa là transaction cũ hơn được abort transaction trẻ hơn đang giữ lock nó cần. Spanner có thêm mức repeatable read, cài bằng snapshot isolation; transaction chỉ đọc không giữ lock và không bị abort (https://docs.cloud.google.com/spanner/docs/transactions). Cách Spanner dùng TrueTime và commit wait để có external consistency nằm ở topic Distributed Transactions & 2PC.",
          },
          {
            cells: ["CockroachDB", "Serializable; chọn được read committed.", "Write intent, timestamp cache, read refresh khi bị đẩy timestamp.", "Server tự retry nếu được, còn lại app retry."],
            why: "Read refresh: khi timestamp bị đẩy lên, CockroachDB kiểm tra lại các lần đọc ở timestamp mới; nếu không ai ghi đè thì commit tiếp mà không phải retry. Read committed bớt abort và không cần retry ở client, đổi lại cho phép một số anomaly (https://docs.cockroachlabs.com/docs/stable/architecture/transaction-layer). CockroachDB dùng hybrid logical clock thay cho TrueTime, xem topic Clocks & Event Ordering.",
          },
          {
            cells: ["Aurora DSQL", "Snapshot isolation, tương thích PostgreSQL 16.", "Optimistic concurrency, không lock, xét xung đột lúc commit.", "App retry khi nhận `40001`."],
            why: "Hai transaction sửa cùng dòng thì bên commit trước thắng, bên sau nhận lỗi SQLSTATE `40001` kèm mã OC000; schema bị đổi giữa chừng thì nhận mã OC001 (https://docs.aws.amazon.com/aurora-dsql/latest/userguide/working-with-concurrency-control.html). Không có lock nên không có deadlock, nhưng retry xảy ra thường hơn PostgreSQL thường. Tầng compute tương thích PostgreSQL 16 (https://docs.aws.amazon.com/aurora-dsql/latest/userguide/what-is-aurora-dsql.html).",
          },
        ],
      },
    },
    {
      title: "Tự sharding PostgreSQL hay dùng distributed SQL",
      table: {
        head: ["Tiêu chí", "Sharding ở tầng app", "Distributed SQL"],
        rows: [
          ["Ai định tuyến", "App hoặc proxy giữ bảng key → shard.", "Database tự tra meta range, app nối node nào cũng được."],
          {
            cells: ["Transaction nhiều shard", "Phải tự làm 2PC hoặc saga.", "Có sẵn, ACID qua nhiều range."],
            why: "Đây là khác biệt lớn nhất: viết 2PC hay saga đúng rất khó, xem topic Distributed Transactions & 2PC. Distributed SQL làm sẵn phần này nhưng mỗi transaction nhiều range trả thêm vòng mạng.",
          },
          ["Thêm node, chia lại", "Resharding online là một dự án riêng.", "Range tự tách, gộp và dời sang node mới."],
          {
            cells: ["Latency một lần ghi", "Một round-trip tới primary của shard.", "Thêm vòng consensus tới đa số replica."],
            why: "Replica đặt ở nhiều region thì mỗi lần ghi chờ region xa nhất trong nhóm đa số. Muốn ghi nhanh theo vùng thì đặt dữ liệu gần người dùng, xem topic Geo-partitioning & Data Residency.",
          },
          ["Chọn khi", "Dữ liệu chia sạch theo tenant, ít truy vấn xuyên shard.", "Cần SQL, transaction và unique toàn cục khi vượt một node."],
        ],
      },
    },
    {
      title: "Bẫy khi vận hành",
      points: [
        {
          t: "**Khoá chính tăng dần** — mọi lần chèn rơi vào cuối keyspace, tức một range trên một node: đó là hot range.",
          why: "Load-based splitting không tìm được điểm tách vì tải luôn dồn vào key mới nhất (https://docs.cockroachlabs.com/docs/stable/hash-sharded-indexes). Spanner gặp đúng vấn đề này và khuyên UUID version 4 hoặc đảo bit giá trị tuần tự (https://docs.cloud.google.com/spanner/docs/schema-and-data-model).",
        },
        {
          t: "**Hash-sharded index** — CockroachDB thêm cột ẩn là hash của key, rải dòng tuần tự ra nhiều bucket.",
          why: "Đổi lại, quét theo khoảng phải đọc mọi bucket rồi gộp, vì giá trị gần nhau không còn nằm chung node (https://docs.cockroachlabs.com/docs/stable/hash-sharded-indexes). Chỉ dùng khi thật sự cần cột tuần tự trong khoá chính hoặc index.",
        },
        {
          t: "**Tách theo tải có giới hạn** — range vượt 2500 QPS thì đủ điều kiện tách, nhưng tách riêng một key nóng duy nhất thì không đỡ.",
          why: "Bộ tách chỉ tách khi hai nửa cân tải và ít query phải chạy qua ranh giới mới (https://docs.cockroachlabs.com/docs/stable/load-based-splitting). Một key duy nhất nhận phần lớn tải vẫn nằm ở một range; xem topic Hot Key & Data Skew.",
        },
        {
          t: "**Luôn viết vòng retry** — app retry mọi transaction, vì lỗi `40001` như `RETRY_WRITE_TOO_OLD` hay `RETRY_SERIALIZABLE` là chuyện thường.",
          why: "Server chỉ tự retry khi chưa gửi kết quả cho client; kết quả vượt `sql.defaults.results_buffer.size` thì app phải retry (https://docs.cockroachlabs.com/docs/stable/transaction-retry-error-reference). Retry an toàn khi thân transaction idempotent; xem topic Idempotency.",
        },
        {
          t: "**Giảm xung đột trước khi retry** — giữ transaction ngắn, gửi các câu lệnh thành một batch, khoá sớm bằng `SELECT FOR UPDATE`.",
          why: "Đọc lịch sử bằng `AS OF SYSTEM TIME` không đụng ghi mới nên không gây xung đột (https://docs.cockroachlabs.com/docs/stable/transaction-retry-error-reference). Đọc cũ có giới hạn ở replica gần thì xem topic Follower Read & Bounded Staleness.",
        },
      ],
    },
  ],
  tips: [
    {
      t: "Được hỏi \"shard PostgreSQL hay Spanner/CockroachDB\" thì hỏi lại: có cần transaction và unique xuyên shard không.",
      why: "Dữ liệu chia sạch theo tenant thì sharding ở tầng app đơn giản và mỗi lần ghi bớt vòng consensus; cần ACID toàn cục thì distributed SQL tiết kiệm công tự viết 2PC.",
    },
    "Vẽ distributed SQL thì nói khoá chính chọn thế nào để tránh hot range, và app retry lỗi `40001` ra sao.",
  ],
  cards: [
    [
      "Leaseholder trong CockroachDB làm gì?",
      "Replica giữ lease của range: nhận mọi đọc và ghi nhất quán, đề xuất ghi qua Raft, và đọc nhất quán mà không cần vòng Raft.",
    ],
    [
      "Vì sao khoá chính tăng dần gây hại trong distributed SQL?",
      "Mọi lần chèn rơi vào range cuối keyspace trên một node; tách theo tải không giúp được. Dùng UUID v4 hoặc hash-sharded index.",
    ],
    [
      "Parallel Commits giảm latency commit thế nào?",
      "Ghi record `STAGING` cùng lúc với intent; mọi intent nhân bản xong là commit, nên chỉ tốn một vòng consensus thay vì hai.",
    ],
  ],
});
