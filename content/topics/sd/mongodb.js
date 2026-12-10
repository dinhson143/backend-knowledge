BK.topic({
  id: "mongodb",
  track: "sd",
  section: "sd-deep",
  title: "MongoDB Deep Dive",
  goal: "Chọn write concern, read concern và shard key cho MongoDB, biết khi nào cần transaction",
  needs: ["nosql-data-modeling", "replication", "sharding"],
  tldr: {
    t: "MongoDB lưu **document** BSON; mỗi shard là một **replica set** có một primary nhận mọi lệnh ghi. Client chọn độ bền và độ mới cho từng request bằng **write concern** và read concern.",
    why: "BSON là dạng biểu diễn nhị phân của document JSON (https://www.mongodb.com/docs/manual/reference/glossary/). Write concern mặc định là `w: \"majority\"`, nên lệnh ghi đã ack không bị rollback khi primary chết (https://www.mongodb.com/docs/manual/reference/write-concern/).",
  },
  diagrams: [
    {
      src: "content/svg/mongodb.svg",
      caption: "Một lệnh ghi w: majority đi qua mongos tới primary của đúng shard, được chép oplog sang secondary và chỉ ack khi đa số member có data đã ghi bền.",
      source: "https://www.mongodb.com/docs/manual/reference/write-concern/",
    },
  ],
  story: {
    problem: "App ghi `w: 1` cho nhanh; primary chết trước khi secondary kịp chép, và đơn hàng đã báo thành công biến mất.",
    idea: "Chọn đúng write concern, read concern và shard key cho từng loại dữ liệu thay vì dùng một cấu hình chung.",
    tradeoff: "Chờ đa số làm lệnh ghi chậm hơn; shard key chọn sai thì sau này phải reshard cả collection.",
  },
  sections: [
    {
      title: "Đường ghi w: \"majority\" qua sharded cluster",
      intro: "Sáu bước dưới đây khớp với số trong hình. Ba bước đầu chọn nơi ghi; ba bước sau quyết định khi nào lệnh ghi được coi là bền.",
      flow: true,
      points: [
        {
          t: "**Gửi tới mongos** — app gửi lệnh ghi kèm write concern tới `mongos`, router mà app phải đi qua để tới mọi collection trong sharded cluster.",
          why: "App không được kết nối thẳng tới một shard để đọc ghi; từ 8.0 node của shard trả lỗi cho mọi lệnh gửi thẳng tới nó, trừ một danh sách lệnh được phép (https://www.mongodb.com/docs/manual/sharding/). `mongos` không giữ state lâu dài nên chạy được nhiều bản, thường đặt cạnh app server.",
        },
        {
          t: "**Chọn shard theo shard key** — `mongos` tra metadata cache từ config server để biết chunk chứa giá trị shard key nằm ở shard nào.",
          why: "Chunk là một khoảng giá trị shard key, gồm chặn dưới nhưng không gồm chặn trên. Config server là một replica set ghi lại chunk nào nằm ở shard nào (https://www.mongodb.com/docs/manual/core/sharded-cluster-query-router/). Lệnh `insertOne` luôn đi tới đúng một shard.",
        },
        {
          t: "**Primary ghi và thêm oplog entry** — primary của shard áp lệnh ghi, rồi ghi một entry vào **oplog**, log thao tác mà secondary chép theo.",
          why: "Mỗi replica set chỉ có một primary xác nhận được lệnh ghi `w: \"majority\"` (https://www.mongodb.com/docs/manual/replication/). Thêm `j: true` thì phải chờ ghi xong journal, tức write-ahead log trên đĩa; `j: true` một mình vẫn không chống được rollback khi failover.",
        },
        {
          t: "**Secondary chép oplog** — mỗi secondary nhận oplog từ một sync source, ghi bền vào oplog của mình, rồi apply bất đồng bộ.",
          why: "Sync source thường là primary, nhưng khi bật chaining (mặc định) có thể là một secondary khác. Source đẩy liên tục các entry mới thay vì chờ secondary hỏi, nên lag chép thấp hơn khi tải cao hoặc mạng trễ (https://www.mongodb.com/docs/manual/core/replica-set-sync/).",
        },
        {
          t: "**Đạt đa số** — khi đa số member có data và có quyền bầu đã ghi bền entry vào oplog, lệnh ghi đạt `majority`.",
          why: "Đa số là số nhỏ hơn trong hai số: đa số của mọi member có quyền bầu (tính cả arbiter, member chỉ bỏ phiếu) và số member có quyền bầu có data. Bộ primary, secondary, arbiter có đa số là 2, nên lệnh ghi phải tới cả primary lẫn secondary, vì arbiter không giữ data (https://www.mongodb.com/docs/manual/reference/write-concern/).",
        },
        {
          t: "**Ack về app** — primary trả kết quả qua `mongos`; từ 8.0 ack đến trước khi secondary apply xong lệnh ghi.",
          why: "Trước 8.0 MongoDB chờ secondary apply xong rồi mới ack. Từ 8.0, đọc secondary ngay sau ack vẫn có thể chưa thấy lệnh ghi; cần causal session để đọc thấy chính lệnh ghi của mình (https://www.mongodb.com/docs/manual/reference/write-concern/).",
        },
      ],
    },
    {
      title: "Write concern: chờ ai xác nhận",
      table: {
        head: ["Tuỳ chọn", "Ack khi", "Rủi ro"],
        rows: [
          {
            cells: ["`w: 1`", "Primary đã ghi xong.", "Primary chết trước khi chép thì lệnh ghi bị rollback."],
            why: "Rollback xảy ra khi primary cũ nhận lệnh ghi mà secondary chưa chép, rồi quay lại cluster làm secondary (https://www.mongodb.com/docs/manual/core/replica-set-rollbacks/).",
          },
          {
            cells: ["`w: \"majority\"` (mặc định)", "Đa số member có data đã ghi bền oplog.", "Chậm hơn `w: 1` một vòng chép sang secondary."],
            why: "Mặc định chuyển thành `w: 1` khi có arbiter và số member có data không vượt đa số, ví dụ bộ primary, secondary, arbiter. `writeConcernMajorityJournalDefault` mặc định true nên majority ngầm hiểu là đã ghi journal.",
          },
          {
            cells: ["`j: true`", "Các member theo `w` đã ghi journal trên đĩa.", "Không chống rollback nếu chỉ đi với `w: 1`."],
            why: "Write concern có hoặc ngầm có `j: true` buộc đồng bộ journal ngay, nên mỗi lệnh ghi chờ thêm thao tác ghi đĩa (https://www.mongodb.com/docs/manual/reference/write-concern/).",
          },
          {
            cells: ["`wtimeout`", "Báo lỗi khi chờ quá số mili giây.", "Lỗi không huỷ lệnh ghi đã thành công trên primary."],
            why: "Không đặt `wtimeout` mà write concern không đạt được thì lệnh ghi treo mãi. Vì vậy nếu retry sau lỗi timeout thì lệnh ghi phải idempotent, vì dữ liệu có thể đã được ghi rồi.",
          },
        ],
      },
    },
    {
      title: "Read concern và read preference",
      intro: "Read concern chọn dữ liệu đã bền tới đâu; read preference chọn đọc ở member nào. Hai thứ độc lập, nên đặt cả hai.",
      table: {
        head: ["Read concern", "Trả về", "Dùng khi"],
        rows: [
          {
            cells: ["`local` (mặc định)", "Dữ liệu mới nhất trên node, có thể bị rollback.", "Đọc thường, chấp nhận thấy lệnh ghi chưa bền."],
            why: "Client khác đọc `local` có thể thấy lệnh ghi trước khi người ghi nhận ack, rồi lệnh ghi đó bị rollback khi failover (https://www.mongodb.com/docs/manual/reference/read-concern/).",
          },
          {
            cells: ["`majority`", "Dữ liệu đa số đã xác nhận, không bị rollback.", "Đọc số dư, trạng thái đơn, quyết định nghiệp vụ."],
            why: "Node trả dữ liệu tại majority-commit point trong bộ nhớ của nó. Với transaction, bảo đảm này chỉ đúng khi transaction commit bằng `w: \"majority\"`.",
          },
          {
            cells: ["`linearizable`", "Phản ánh mọi lệnh ghi majority xong trước lúc đọc.", "Đọc một document trên primary, cần chắc là mới nhất."],
            why: "Chỉ dùng trên primary và filter phải xác định đúng một document. Docs khuyên luôn kèm `maxTimeMS`, vì mất đa số thì lệnh đọc chờ mãi.",
          },
          {
            cells: ["`snapshot`", "Dữ liệu majority tại một thời điểm, nhất quán qua các shard.", "Đọc trong multi-document transaction."],
            why: "Ngoài transaction, từ 5.0 dùng được cho `find`, `aggregate`, và `distinct` trên collection không shard (https://www.mongodb.com/docs/manual/reference/read-concern-snapshot/).",
          },
        ],
      },
      points: [
        {
          t: "**Read preference** mặc định là `primary`; mọi mode khác có thể trả dữ liệu cũ vì secondary chép bất đồng bộ.",
          why: "Các mode gồm `primaryPreferred`, `secondary`, `secondaryPreferred`, `nearest` (https://www.mongodb.com/docs/manual/core/read-preference/). Giới hạn độ cũ bằng `maxStalenessSeconds`: xem Follower Read & Bounded Staleness.",
        },
        {
          t: "**Causal session** với read concern và write concern đều `majority` cho đủ bốn bảo đảm, kể cả đọc thấy lệnh ghi của mình trên secondary.",
          why: "Bốn bảo đảm là read-your-writes, monotonic reads, monotonic writes, writes-follow-reads. Ghép `local` với `w: 1` không bảo đảm cái nào khi có hai primary tạm thời lúc network partition (https://www.mongodb.com/docs/manual/core/causal-consistency-read-write-concerns/).",
        },
      ],
    },
    {
      title: "Code: đặt write concern và read concern",
      code: {
        lang: "js",
        lines: [
          "db.orders.insertOne(",
          "  { _id: \"o-1001\", userId: \"u42\", total: 120 },",
          ["  { writeConcern: { w: \"majority\", wtimeout: 5000 } }", "Quá 5 giây thì báo lỗi, nhưng lệnh ghi trên primary không bị huỷ."],
          ")",
          "",
          ["db.orders.find({ userId: \"u42\" }).readConcern(\"majority\")", "Chỉ đọc dữ liệu đa số đã xác nhận, không bị rollback."],
          ["db.orders.find({ _id: \"o-1001\" }).readPref(\"secondaryPreferred\")", "Đọc secondary: có thể chưa thấy lệnh ghi vừa ack."],
        ],
      },
    },
    {
      title: "Primary chết: election và rollback",
      intro: "Phần chung về failover và split brain nằm ở Replication & Failover. Đây là năm bước cụ thể của MongoDB và mặc định của nó.",
      flow: true,
      points: [
        {
          t: "**Phát hiện mất primary** — member gửi heartbeat cho nhau mỗi 2 giây; quá `electionTimeoutMillis` (10 giây) không liên lạc được primary thì secondary gọi bầu.",
          why: "Hạ timeout thì phát hiện nhanh hơn nhưng dễ bầu nhầm khi mạng chậm, kéo theo nhiều rollback cho lệnh ghi `w: 1` (https://www.mongodb.com/docs/manual/replication/).",
        },
        {
          t: "**Bầu primary mới** — member đầu tiên nhận phiếu của đa số thành primary.",
          why: "Member chỉ bỏ phiếu cho ứng viên có optime mới ít nhất bằng của mình; optime là một vị trí trong oplog, gồm timestamp và term (https://www.mongodb.com/docs/manual/reference/glossary/). Một replica set có tối đa 50 member nhưng chỉ 7 member bầu; member `priority: 0` không bao giờ thành primary (https://www.mongodb.com/docs/manual/core/replica-set-elections/).",
        },
        {
          t: "**Tạm ngừng ghi** — replica set không nhận lệnh ghi khi đang bầu, thường không quá 12 giây.",
          why: "Với cấu hình mặc định, thời gian trung vị tới lúc có primary mới thường không quá 12 giây (https://www.mongodb.com/docs/manual/core/replica-set-elections/). Đọc vẫn chạy nếu read preference cho phép đọc secondary. Primary chỉ thấy thiểu số member bầu thì tự step down, nên phía thiểu số không ghi tiếp được.",
        },
        {
          t: "**Driver retry một lần** — driver phát hiện mất primary và tự gửi lại một số lệnh ghi đúng một lần tới primary mới.",
          why: "Retryable writes bật mặc định trên driver tương thích (https://www.mongodb.com/docs/manual/core/replica-set-elections/). App vẫn phải chịu được lỗi khi election lâu hơn một lần retry.",
        },
        {
          t: "**Primary cũ rollback** — khi quay lại làm secondary, primary cũ huỷ các lệnh ghi chưa chép tới đa số, rồi chép tiếp theo primary mới.",
          why: "Dữ liệu bị huỷ được ghi ra file BSON trong `<dbpath>/rollback/` để người vận hành xem lại. Lệnh ghi đã đạt `w: \"majority\"` thì không bị rollback (https://www.mongodb.com/docs/manual/core/replica-set-rollbacks/).",
        },
      ],
    },
    {
      title: "Chọn shard key",
      table: {
        head: ["", "Hashed", "Ranged"],
        rows: [
          {
            cells: ["Key tăng dần (ObjectId, thời gian)", "Rải đều lệnh ghi ra các shard.", "Mọi lệnh ghi mới dồn vào chunk chứa `MaxKey`."],
            why: "Chunk cuối có chặn trên là `MaxKey`, lớn hơn mọi giá trị, nên shard giữ chunk đó thành nút thắt (https://www.mongodb.com/docs/manual/core/sharding-choose-a-shard-key/). Đánh đổi hash và range nói chung: xem Sharding & Partitioning.",
          },
          {
            cells: ["Query theo khoảng", "Thường phải broadcast tới mọi shard.", "Chỉ chạm các shard giữ khoảng đó."],
            why: "Sau hash, hai giá trị gần nhau gần như không nằm cùng chunk. Query bằng đúng một giá trị thì cả hai kiểu đều đi tới một shard (https://www.mongodb.com/docs/manual/core/hashed-sharding/).",
          },
        ],
      },
      points: [
        {
          t: "**Cardinality** cao — mỗi giá trị shard key chỉ nằm trong một chunk, nên số giá trị khác nhau là trần số chunk.",
          why: "Shard theo `continent` chỉ có 7 giá trị, tức tối đa 7 chunk; thêm shard thứ tám không giúp gì. Key ít giá trị thì ghép thêm field thành compound key.",
        },
        {
          t: "**Frequency** thấp — một giá trị quá phổ biến tạo **jumbo chunk**, chunk vượt range size mà không tách được.",
          why: "Nguyên nhân hay gặp nhất là chunk chỉ chứa một giá trị shard key (https://www.mongodb.com/docs/manual/core/sharding-data-partitioning/). Balancer dời chunk thế nào: xem Partition Rebalancing & Request Routing.",
        },
        {
          t: "**Khớp query chính** — query có shard key hoặc prefix của nó thì `mongos` gửi đúng shard; thiếu thì broadcast tới mọi shard.",
          why: "Query broadcast (scatter-gather) chờ mọi shard trả lời và không scale tuyến tính khi thêm shard. `updateMany`, `deleteMany` cũng broadcast khi filter không có shard key (https://www.mongodb.com/docs/manual/core/sharded-cluster-query-router/).",
        },
        {
          t: "**Đổi shard key** — từ 5.0 dùng `reshardCollection` để đổi hẳn; `refineCollectionShardKey` chỉ thêm field vào cuối key cũ.",
          why: "Refine gỡ được jumbo chunk do shard key có ít giá trị (https://www.mongodb.com/docs/manual/core/sharding-data-partitioning/). Từ 7.0 `analyzeShardKey` đo cardinality, frequency và độ tăng dần từ query mẫu trước khi chọn (https://www.mongodb.com/docs/manual/core/sharding-choose-a-shard-key/).",
        },
      ],
    },
    {
      title: "Embed hay reference",
      intro: "Nguyên tắc của MongoDB: dữ liệu đọc cùng nhau thì lưu cùng nhau. Phương pháp chung đi từ access pattern nằm ở NoSQL Data Modeling.",
      table: {
        head: ["", "Embed (nhúng)", "Reference (tham chiếu)"],
        rows: [
          ["Đọc", "Một lần đọc lấy đủ dữ liệu liên quan.", "Cần thêm query hoặc `$lookup`."],
          {
            cells: ["Ghi nguyên tử", "Sửa cả document trong một lệnh ghi.", "Nhiều document thì cần transaction."],
            why: "Một thao tác trên một document luôn nguyên tử, nên embed giảm nhu cầu transaction (https://www.mongodb.com/docs/manual/core/transactions/).",
          },
          ["Hợp khi", "Quan hệ chứa, hoặc một-nhiều mà con chỉ đọc kèm cha.", "Nhiều-nhiều, dữ liệu đổi thường, hoặc cần query riêng."],
          {
            cells: ["Giới hạn", "Document phải nhỏ hơn 16 MiB.", "Dữ liệu lặp ít, nhưng đọc chậm hơn."],
            why: "File nhị phân lớn thì dùng GridFS hoặc object storage (https://www.mongodb.com/docs/manual/data-modeling/embedding/).",
          },
        ],
      },
      points: [
        {
          t: "**Tránh mảng không giới hạn** — mảng lớn dần (review, comment) làm document chạm 16 MiB và index chậm đi.",
          why: "Cách sửa là subset pattern: nhúng vài phần tử hay đọc, phần còn lại để collection riêng; hoặc chuyển hẳn sang reference (https://www.mongodb.com/docs/manual/data-modeling/design-antipatterns/unbounded-arrays/).",
        },
      ],
    },
    {
      title: "Multi-document transaction",
      points: [
        {
          t: "**Chỉ dùng khi cần** — transaction nhiều document tốn hơn ghi một document và không thay được thiết kế schema tốt.",
          why: "Docs nói thẳng: với nhiều trường hợp, document nhúng vẫn là mô hình tốt nhất (https://www.mongodb.com/docs/manual/core/transactions/). Cần một replica set nhiều node; standalone không có transaction.",
        },
        {
          t: "**Ngắn dưới một phút** — chạy quá `transactionLifetimeLimitSeconds` (mặc định 60 giây) thì transaction bị huỷ; chờ lock quá 5 ms cũng bị huỷ.",
          why: "Transaction chưa commit chiếm cache WiredTiger; gây áp lực quá mức thì bị huỷ với write conflict, quá lớn thì lỗi `TransactionTooLargeForCache` (https://www.mongodb.com/docs/manual/core/transactions-production-consideration/).",
        },
        {
          t: "**Write conflict** — lệnh ghi ngoài transaction sửa document trước thì transaction bị huỷ; app phải retry cả transaction.",
          why: "Ngược lại, transaction đã giữ lock thì lệnh ghi ngoài phải chờ tới khi transaction kết thúc. Callback API của driver tự chạy lại transaction khi gặp `TransientTransactionError` (https://www.mongodb.com/docs/manual/core/transactions/).",
        },
        {
          t: "**Qua nhiều shard** — lệnh đọc `local` ngoài transaction có thể thấy phần đã commit ở shard A trước phần ở shard B.",
          why: "Transaction chạm nhiều shard tốn hơn transaction một shard, và lỗi nếu một shard có arbiter (https://www.mongodb.com/docs/manual/core/transactions-sharded-clusters/). Lý thuyết commit qua nhiều node: xem Distributed Transactions & 2PC.",
        },
      ],
    },
  ],
  tips: [
    "Vẽ MongoDB thì nói ngay shard key, write concern và read concern cho từng loại dữ liệu, không chỉ nói \"dùng MongoDB\".",
    {
      t: "Bị hỏi \"MongoDB có mất dữ liệu không\" thì trả lời theo write concern: `w: \"majority\"` không mất khi failover, `w: 1` có thể mất.",
      why: "Từ 5.0 `w: \"majority\"` là mặc định với hầu hết deployment, nên mất lệnh ghi đã ack thường do cấu hình `w: 1` hoặc có arbiter (https://www.mongodb.com/docs/manual/core/replica-set-rollbacks/).",
    },
  ],
  cards: [
    [
      "Lệnh ghi `w: 1` đã ack, vì sao vẫn có thể mất?",
      "Primary chết trước khi secondary chép; primary mới không có lệnh ghi đó, primary cũ quay lại thì rollback nó.",
    ],
    [
      "Vì sao shard theo `createdAt` với ranged sharding là sai?",
      "Giá trị tăng dần nên mọi insert dồn vào chunk chứa `MaxKey` trên một shard. Dùng hashed hoặc ghép key khác lên trước.",
    ],
    [
      "Đọc secondary ngay sau lệnh ghi `w: \"majority\"` có chắc thấy không?",
      "Không chắc: từ 8.0 ack đến trước khi secondary apply. Dùng causal session với read concern `majority`.",
    ],
  ],
});
