BK.topic({
  id: "core-db",
  track: "sd",
  section: "sd-tech",
  title: "SQL hay NoSQL?",
  goal: "Chọn loại database theo access pattern và nhu cầu transaction",
  needs: ["data-modeling"],
  tldr: {
    t: "**SQL** cho quan hệ phức tạp và transaction ACID. **NoSQL** cho scale ngang, schema linh hoạt, write cực lớn.",
    why: "ACID và JOIN cần dữ liệu liên quan nằm chung chỗ, nên SQL khó chia máy. NoSQL phân tán theo key, mỗi item tự đủ.",
  },
  story: {
    problem: "Chọn sai thì trả giá lâu: NoSQL cho đơn hàng nhiều bản ghi, hoặc một Postgres cho 1 triệu write/s.",
    idea: "SQL đặt tính đúng lên trước; NoSQL nới đảm bảo để chia dữ liệu ra nhiều máy dễ dàng.",
    tradeoff: "NoSQL đẩy nhất quán và JOIN lên code ứng dụng, và buộc thiết kế schema theo query từ đầu.",
  },
  table: {
    head: ["", "Relational (SQL)", "NoSQL"],
    rows: [
      {
        cells: ["Data model", "Bảng, schema cố định, FK", "Key-value, document, column-family, graph"],
        why: "SQL chuẩn hoá để mỗi thông tin lưu một chỗ. NoSQL lưu theo hình dạng query, đọc một lần là đủ nhưng dữ liệu có thể lặp.",
      },
      {
        cells: ["Transaction", "ACID, nhiều bảng tuỳ ý", "Có nhưng giới hạn; đọc thường eventual"],
        why: "DynamoDB `TransactWriteItems` tối đa 100 item, 4 MB, một account và region (https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/transaction-apis.html). MongoDB có transaction nhiều document nhưng tốn hơn (https://www.mongodb.com/docs/manual/core/transactions/).",
      },
      {
        cells: ["Scale", "Dọc trước; rồi read replica, sharding", "Ngang tự nhiên theo partition key"],
        why: "Chia bảng SQL ra nhiều máy biến JOIN và transaction thành distributed. NoSQL thiết kế quanh partition key, mỗi item thuộc một node.",
      },
      {
        cells: ["Index", "B-Tree, Hash", "Hash table, B-Tree, LSM-Tree"],
        why: "B-Tree ghi tại chỗ, đọc nhanh nhưng ghi ngẫu nhiên. LSM-Tree gom ghi rồi flush tuần tự, đổi lại đọc nhiều file và tốn compaction.",
      },
      {
        cells: ["Chọn khi", "Quan hệ phức tạp, cần JOIN, ACID", "Big data, write cực lớn, schema hay đổi"],
        why: "Đơn hàng, thanh toán, đặt vé cần thứ SQL làm sẵn. Thêm field trong NoSQL không cần migration.",
      },
    ],
  },
  sections: [
    {
      title: "ACID",
      table: {
        head: ["Tính chất", "Nghĩa"],
        rows: [
          {
            cells: ["Atomicity", "Transaction áp dụng trọn vẹn, hoặc rollback không để lại gì."],
            why: "DB ghi log để hoàn tác phần đã làm khi transaction bị huỷ. Thiếu nó, chuyển tiền chỉ chạy bước trừ A thì tiền biến mất.",
          },
          {
            cells: ["Consistency", "Sau transaction, dữ liệu vẫn thoả mọi constraint (PK, FK, unique)."],
            why: "Constraint áp cho mọi client, kể cả script chạy tay. Quy tắc nghiệp vụ không khai báo được thành constraint thì code của transaction phải tự giữ. Chữ C này khác C trong CAP. C của CAP là linearizability: hệ thống trông như chỉ có một bản sao và mọi lần đọc đều thấy giá trị ghi mới nhất, không liên quan gì tới constraint (https://martin.kleppmann.com/2015/05/11/please-stop-calling-databases-cp-or-ap.html). Chi tiết ở topic CAP & Consistency Models và Linearizability & Consistency Models.",
          },
          {
            cells: ["Isolation", "Transaction đồng thời không thấy dữ liệu tạm của nhau."],
            why: "DB dùng lock hoặc MVCC. Thiếu isolation, B đọc số dư A vừa trừ rồi A rollback: B quyết định trên dữ liệu không bao giờ tồn tại.",
          },
          {
            cells: ["Durability", "Đã commit thì mất điện vẫn không mất dữ liệu."],
            why: "DB ghi WAL và `fsync` trước khi báo commit, nên mất điện vẫn replay được. Mỗi commit chờ một lần flush đĩa; group commit gộp nhiều commit vào một lần flush.",
          },
        ],
      },
    },
    {
      title: "Một object hay nhiều object",
      points: [
        {
          t: "**Một object** — Hầu hết DB ghi nguyên tử (atomic) trên một object, ví dụ tăng bộ đếm hoặc compare-and-set (CAS).",
          why: "Nguyên tử nghĩa là không ai thấy object ở trạng thái sửa dở. MongoDB ghi nguyên tử ở mức một document, kể cả khi sửa nhiều field (https://www.mongodb.com/docs/manual/core/write-operations-atomicity/). CAS chỉ ghi khi giá trị hiện tại còn đúng như lúc đọc, nên hai client không ghi đè lên nhau. DynamoDB có atomic counter qua `UpdateItem` và conditional write chỉ thành công khi điều kiện đúng (https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/WorkingWithItems.html). Các thao tác này chưa phải transaction, vì chúng không gom được nhiều object thành một đơn vị chạy trọn hoặc không chạy gì.",
        },
        {
          t: "**Nhiều object** — Một thay đổi chạm nhiều chỗ thì cần transaction, ví dụ chuyển tiền giữa hai tài khoản.",
          why: "Các trường hợp khác là bản sao của dữ liệu do denormalize và dòng tham chiếu qua khoá ngoại. Lệnh `updateMany` của MongoDB nguyên tử với từng document nhưng không nguyên tử với cả lệnh, nên thao tác khác có thể chen vào giữa (https://www.mongodb.com/docs/manual/core/write-operations-atomicity/). Không có transaction, lỗi xảy ra giữa chừng sẽ để lại chỗ đã đổi và chỗ còn giá trị cũ.",
        },
        {
          t: "**Retry khi bị abort** — Transaction bị abort thì chỉ retry khi lỗi là tạm thời, như deadlock.",
          why: "Cách retry an toàn có ở topic Transaction & Isolation Level và Idempotency.",
        },
      ],
    },
    {
      title: "Isolation levels",
      intro: "Bốn mức theo chuẩn SQL và mặc định của từng DB. Anomaly cụ thể và cách chặn ở topic Transaction & Isolation Level.",
      table: {
        head: ["Isolation level", "Cho phép", "Ngăn được", "Mặc định ở"],
        rows: [
          {
            cells: ["Read Uncommitted", "Đọc dữ liệu chưa commit", "—", ""],
            why: "PostgreSQL nhận tên mức này nhưng chạy như Read Committed.",
          },
          {
            cells: ["Read Committed", "Non-repeatable read, phantom", "Dirty read", "PostgreSQL, Oracle, SQL Server"],
          },
          {
            cells: ["Repeatable Read", "Phantom (theo chuẩn SQL)", "Dirty + non-repeatable read", "MySQL InnoDB"],
          },
          {
            cells: ["Serializable", "—", "Mọi anomaly, như chạy tuần tự", "Hiếm khi mặc định (chậm nhất)"],
          },
        ],
      },
    },
    {
      title: "Ví dụ theo loại DB",
      table: {
        head: ["Database", "Hợp với"],
        rows: [
          { cells: ["PostgreSQL, MySQL", "SQL: quan hệ phức tạp và transaction."] },
          { cells: ["DynamoDB, Cassandra", "NoSQL cho write lớn."] },
          { cells: ["MongoDB", "Document, schema linh hoạt."] },
        ],
      },
    },
  ],
  diagrams: [
    {
      src: "content/svg/core-db-btree-vs-lsm.svg",
      caption: "B-Tree ghi đè page tại chỗ; LSM-Tree gom ghi vào memtable, flush thành SSTable rồi compaction ở nền.",
      source: "https://cassandra.apache.org/doc/latest/cassandra/architecture/storage-engine.html",
    },
  ],
  cards: [
    [
      "Giải thích ACID trong 4 câu.",
      "A: tất cả hoặc không gì. C: không vi phạm constraint (khác C của CAP). I: không thấy dữ liệu tạm của nhau. D: commit rồi thì bền.",
    ],
    [
      "4 isolation level từ thấp đến cao? Mặc định PostgreSQL và MySQL?",
      "Read Uncommitted, Read Committed (PostgreSQL), Repeatable Read (MySQL InnoDB), Serializable.",
    ],
    [
      "Vì sao NoSQL scale ngang dễ hơn SQL?",
      "Mỗi item thuộc một partition theo key, không cần JOIN hay transaction xuyên node. Chia bảng SQL thì JOIN và transaction thành distributed.",
    ],
  ],
});
