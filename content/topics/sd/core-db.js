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
        cells: ["Scale", "Dọc trước; rồi read replica, sharding", "Ngang tự nhiên qua consistent hashing"],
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
            cells: ["Atomicity", "Lỗi một câu lệnh thì rollback cả transaction."],
            why: "DB ghi log và chỉ áp khi COMMIT. Chuyển tiền chỉ chạy được bước trừ A thì tiền biến mất.",
          },
          {
            cells: ["Consistency", "Sau transaction, dữ liệu vẫn thoả mọi constraint (PK, FK, unique)."],
            why: "Constraint áp cho mọi client, kể cả script chạy tay.",
          },
          {
            cells: ["Isolation", "Transaction đồng thời không thấy dữ liệu tạm của nhau."],
            why: "DB dùng lock hoặc MVCC. Thiếu isolation, B đọc số dư A vừa trừ rồi A rollback: B quyết định trên dữ liệu không bao giờ tồn tại.",
          },
          {
            cells: ["Durability", "Đã commit thì mất điện vẫn không mất dữ liệu."],
            why: "DB ghi WAL và `fsync` trước khi báo commit, nên mất điện vẫn replay được. Mỗi commit chờ một lần flush đĩa, nên group commit giúp tăng throughput.",
          },
        ],
      },
    },
    {
      title: "Isolation levels",
      table: {
        head: ["Isolation level", "Cho phép", "Ngăn được", "Mặc định ở"],
        rows: [
          {
            cells: ["Read Uncommitted", "Đọc dữ liệu chưa commit", "—", ""],
            why: "Đọc được dữ liệu sắp rollback (dirty read). PostgreSQL coi mức này như Read Committed.",
          },
          {
            cells: ["Read Committed", "Non-repeatable read, phantom", "Dirty read", "PostgreSQL, Oracle, SQL Server"],
            why: "Mỗi **câu lệnh** đọc snapshot mới nhất đã commit, nên hai SELECT trong cùng transaction có thể khác nhau.",
          },
          {
            cells: ["Repeatable Read", "Phantom (theo chuẩn SQL)", "Dirty + non-repeatable read", "MySQL InnoDB"],
            why: "Cả **transaction** đọc một snapshot; InnoDB dùng next-key lock chặn phần lớn phantom. PostgreSQL ở mức này vẫn có write skew (https://www.postgresql.org/docs/current/transaction-iso.html).",
          },
          {
            cells: ["Serializable", "—", "Mọi anomaly, như chạy tuần tự", "Hiếm khi mặc định (chậm nhất)"],
            why: "DB khoá range hoặc phát hiện xung đột rồi abort (SSI ở PostgreSQL). Dùng cho chỗ cần tuyệt đối đúng như chống bán trùng.",
          },
        ],
      },
    },
    {
      title: "SQL join",
      table: {
        head: ["Join", "Giữ gì"],
        rows: [
          { cells: ["INNER", "Chỉ các dòng khớp ở cả hai bảng."] },
          { cells: ["LEFT / RIGHT", "Mọi dòng của một bên; bên kia là NULL nếu không khớp."] },
          { cells: ["FULL", "Mọi dòng của cả hai bảng."] },
          {
            cells: ["CROSS", "Mọi cặp dòng giữa hai bảng."],
            why: "1000 dòng × 1000 dòng ra 1 triệu dòng.",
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
      "A: tất cả hoặc không gì. C: không vi phạm constraint. I: không thấy dữ liệu tạm của nhau. D: commit rồi thì bền.",
    ],
    [
      "4 isolation level từ thấp đến cao? Mặc định PostgreSQL và MySQL?",
      "Read Uncommitted, Read Committed (PostgreSQL), Repeatable Read (MySQL InnoDB), Serializable.",
    ],
    [
      "LEFT JOIN khác INNER JOIN?",
      "INNER chỉ giữ dòng khớp cả hai bảng. LEFT giữ mọi dòng bảng trái, cột bảng phải NULL nếu không khớp.",
    ],
  ],
});
