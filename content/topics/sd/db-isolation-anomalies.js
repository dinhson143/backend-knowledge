BK.topic({
  id: "db-isolation-anomalies",
  track: "sd",
  section: "sd-core",
  title: "Transaction & Isolation Level",
  goal: "Nhận ra lost update, write skew và chọn isolation level chặn được nó",
  needs: ["core-db"],
  tldr: {
    t: "Level càng cao càng ít anomaly nhưng càng nhiều chờ hoặc retry. PostgreSQL mặc định Read Committed vẫn lọt **lost update** và **write skew**; chỉ Serializable chặn hết.",
    why: "Mặc định chọn cho hiệu năng. App phải tự biết đoạn nào là đọc–kiểm tra–ghi rồi chọn công cụ cho riêng đoạn đó.",
  },
  story: {
    problem: "Hai request rút tiền cùng đọc số dư 100, trừ trong code rồi ghi: một lần rút biến mất, không báo lỗi.",
    idea: "Gọi đúng tên anomaly rồi chọn biện pháp rẻ nhất chặn được nó.",
    tradeoff: "Level cao hoặc khoá nhiều thì giảm concurrency, thêm deadlock hoặc lỗi serialization phải retry.",
  },
  diagrams: [
    {
      src: "content/svg/db-isolation-anomalies-matrix.svg",
      caption: "PostgreSQL: bốn level nhân năm anomaly; Repeatable Read chặn lost update bằng lỗi phải retry nhưng vẫn lọt write skew, chỉ Serializable chặn hết.",
      source: "https://www.postgresql.org/docs/current/transaction-iso.html",
    },
  ],
  table: {
    head: ["Level (PostgreSQL)", "Dirty read", "Non-repeatable read", "Phantom", "Serialization anomaly"],
    rows: [
      {
        cells: ["Read Uncommitted", "Không (chạy như Read Committed)", "Có thể", "Có thể", "Có thể"],
        why: "PostgreSQL nhận bốn tên level nhưng chỉ cài ba (https://www.postgresql.org/docs/current/transaction-iso.html).",
      },
      {
        cells: ["Read Committed (mặc định)", "Không", "Có thể", "Có thể", "Có thể"],
        why: "Mỗi **câu lệnh** thấy dữ liệu đã commit lúc nó bắt đầu, nên hai `SELECT` có thể ra hai giá trị.",
      },
      {
        cells: ["Repeatable Read", "Không", "Không", "Không (PostgreSQL chặn, chuẩn cho phép)", "Có thể"],
        why: "Cả transaction nhìn một snapshot; ghi vào dòng đã bị sửa sau snapshot thì lỗi và phải retry. Write skew vẫn lọt.",
      },
      {
        cells: ["Serializable", "Không", "Không", "Không", "Không"],
        why: "Thêm theo dõi phụ thuộc đọc–ghi, thấy nguy cơ thì huỷ một bên với SQLSTATE `40001`. Không thêm chờ, nhưng tốn retry.",
      },
    ],
  },
  points: [
    {
      t: "**Bốn hiện tượng PostgreSQL liệt kê**: dirty read, non-repeatable read, phantom, serialization anomaly (kết quả không khớp thứ tự lần lượt nào).",
      why: "Chuẩn SQL chỉ định nghĩa ba hiện tượng đầu, không đủ mô tả level thực tế (https://arxiv.org/abs/cs/0701157). Vì thế lost update và write skew không có tên trong bảng chuẩn. Bài báo này còn thêm **dirty write** (ghi đè dữ liệu chưa commit); mọi level thực tế đều chặn hiện tượng này.",
    },
    {
      t: "**Lost update** — hai transaction đọc cùng giá trị, tính trong code, rồi ghi đè **cùng một dòng**.",
      why: "DB chỉ thấy hai `UPDATE` hợp lệ, không biết cả hai tính từ cùng số 100 đã cũ.",
    },
    {
      t: "**Chữa lost update**, rẻ tới đắt: `SET balance = balance - 50`; `SELECT … FOR UPDATE`; version (`WHERE version = ?`); Repeatable Read + retry.",
      why: "Ghi tương đối gộp đọc và ghi thành một câu atomic. Version không giữ khoá, hợp khi xung đột hiếm.",
    },
    {
      t: "**Write skew** — hai transaction đọc cùng điều kiện (≥ 2 bác sĩ trực), rồi mỗi bên ghi một **dòng khác nhau**.",
      why: "Snapshot isolation chỉ phát hiện hai bên ghi cùng một dòng. Ở đây không ai ghi đè ai.",
    },
    {
      t: "**Chữa write skew**: **Serializable** + retry; khoá các dòng tạo điều kiện (`FOR UPDATE`); hoặc biến điều kiện thành constraint.",
      why: "Điều kiện “chưa có dòng nào” (đặt phòng trùng giờ) không có dòng để khoá, khi đó cần constraint hoặc Serializable. Cách cuối cùng là **materializing conflicts** (biến xung đột thành một dòng có thật): tạo sẵn một dòng cho mỗi phòng × khung giờ (slot). Trước khi đặt, transaction `FOR UPDATE` dòng đó, nên hai transaction phải tranh nhau cùng một dòng (https://dsf.berkeley.edu/cs286/papers/ssi-tods2005.pdf). Cách này để cuối vì nó đưa chuyện khoá vào mô hình dữ liệu, và bảng slot phải được tạo trước rồi giữ khớp với lịch đặt phòng thật.",
    },
    {
      t: "**Retry nguyên transaction** khi lỗi serialization, không chỉ câu lệnh lỗi.",
      why: "Giá trị đã đọc thuộc snapshot cũ. Thiếu vòng retry thì xung đột bình thường thành lỗi `500`.",
    },
    {
      t: "**MySQL InnoDB khác PostgreSQL dù cùng tên.** Mặc định Repeatable Read; `UPDATE` và `FOR UPDATE` làm trên bản mới nhất, dùng next-key lock.",
      why: "Cơ chế này mô tả ở https://dev.mysql.com/doc/refman/8.4/en/innodb-transaction-isolation-levels.html. Đọc snapshot rồi ghi giá trị tuyệt đối không báo lỗi, nên vẫn mất cập nhật (https://dev.mysql.com/doc/refman/8.4/en/innodb-consistent-read.html). Serializable của InnoDB chặn bằng khoá.",
    },
  ],
  table2Title: "Anomaly nào, chặn bằng gì",
  table2: {
    head: ["Anomaly", "Ví dụ", "Chặn được bằng"],
    rows: [
      {
        cells: ["Dirty write", "Hai người mua cùng xe: tin rao ghi tên A, hoá đơn ghi tên B", "Mọi level: dòng đang ghi bị khoá tới khi commit"],
        why: "Dirty write là khi transaction sau ghi đè dòng mà transaction trước đã ghi nhưng chưa commit. Nếu DB cho phép, hai transaction ghi xen kẽ vào hai bảng có thể để bảng tin rao giữ bản của A, còn bảng hoá đơn giữ bản của B. Khi một bên rollback, DB cũng không biết phải khôi phục về giá trị nào (https://arxiv.org/abs/cs/0701157). Ở Read Committed, PostgreSQL bắt `UPDATE` thứ hai chờ bên kia commit hoặc rollback (https://www.postgresql.org/docs/current/transaction-iso.html).",
      },
      ["Dirty read", "Đọc số dư rồi bị rollback", "Read Committed trở lên (mặc định đã chặn)"],
      ["Non-repeatable read", "Đọc một dòng hai lần ra hai số", "Repeatable Read (snapshot)"],
      ["Phantom", "Đếm đơn lần hai thấy thêm đơn", "PostgreSQL Repeatable Read; InnoDB next-key lock"],
      { cells: ["Lost update", "Hai lần rút tiền cùng số dư", "Ghi tương đối, `FOR UPDATE`, version"], why: "Ghi tương đối và version chạy trên mọi DB, mọi level, nên là lựa chọn đầu tiên. PostgreSQL Repeatable Read + retry cũng chặn được." },
      { cells: ["Write skew", "Hai bác sĩ cùng nghỉ; đặt trùng phòng", "Serializable + retry, khoá điều kiện, constraint, tạo sẵn dòng slot"], why: "Chỉ chặn được khi DB biết phụ thuộc đọc–ghi, hoặc app khoá chính tập dòng đã đọc. Tạo sẵn dòng slot (materializing conflicts) là cách cuối cùng, dùng khi không có dòng nào để khoá." },
    ],
  },
  tips: [
    "Luồng “kiểm tra rồi ghi” (còn hàng, còn chỗ, đủ tiền): nói rõ anomaly nào và chặn bằng gì, đừng chỉ nói “dùng transaction”.",
    {
      t: "Ưu tiên biện pháp hẹp nhất: `UPDATE … WHERE stock >= 1` atomic tốt hơn nâng cả hệ lên Serializable.",
      why: "Kiểm tra và ghi trong một bước, không retry, không giảm concurrency của transaction khác.",
    },
  ],
  cards: [
    [
      "Read Committed có chặn lost update không?",
      "Không. Chặn bằng ghi tương đối, `FOR UPDATE`, version, hoặc Repeatable Read của PostgreSQL + retry.",
    ],
    [
      "Vì sao snapshot isolation không chặn write skew?",
      "Nó chỉ phát hiện hai transaction ghi cùng một dòng. Write skew ghi hai dòng khác nhau.",
    ],
    [
      "Nhận SQLSTATE `40001` thì làm gì?",
      "Rollback và chạy lại **toàn bộ** transaction, có giới hạn số lần retry.",
    ],
  ],
  related: ["seat", "deadlock", "redis-atomic"],
});
