BK.sim({
  id: "isolation",
  title: "Isolation levels: dirty read, lost update, write skew",
  topics: ["core-db", "db-isolation-anomalies"],
  scenario: "Hai transaction cùng đụng vào số dư tài khoản 100.",
  context: "Isolation level quyết định một transaction thấy gì từ transaction khác: dữ liệu chưa commit, đã commit giữa chừng, hay một snapshot cố định. So dòng dưới T1 (T1 đã đọc gì) với dòng dưới Database (giá trị thật).",
  nodes: [
    { id: "T1", x: 120, y: 65, label: "Transaction T1" },
    { id: "db", x: 470, y: 145, label: "Database", s: "balance=100" },
    { id: "T2", x: 120, y: 225, label: "Transaction T2" },
  ],
  variants: [
    {
      name: "Read Uncommitted",
      steps: [
        {
          note: "T2 trừ hết tiền nhưng **chưa COMMIT**.",
          msgs: [["T2", "db", "UPDATE balance=0"]],
          set: { db: "balance=0 (chưa commit)" },
          detail: "Row đang mang giá trị 0 **tạm**: chỉ thành thật khi T2 commit và có thể bị huỷ bất cứ lúc nào.",
        },
        {
          note: "T1 đọc được giá trị chưa commit: **dirty read**.",
          msgs: [["T1", "db", "SELECT balance"], ["db", "T1", "0", "warn"]],
          set: { T1: "thấy 0" },
          detail: "Ở Read Uncommitted, DB trả thẳng giá trị đang nằm trên row thay vì bản đã commit. T1 có thể dựa vào số 0 để từ chối lệnh rút tiền hoặc ghi số đó sang bảng khác.",
        },
        {
          note: "T2 lỗi và **ROLLBACK**.",
          msgs: [["T2", "db", "ROLLBACK", "err"]],
          set: { db: "balance=100" },
          detail: "DB khôi phục `balance=100` (InnoDB dùng undo log; PostgreSQL đánh dấu transaction aborted nên phiên bản mới bị bỏ qua). Với DB, số 0 **chưa bao giờ tồn tại**.",
        },
        {
          note: "T1 đã ra quyết định dựa trên số 0 **chưa từng tồn tại**.",
          bad: ["T1"],
          lesson: "Dirty read chỉ xảy ra ở Read Uncommitted: transaction quyết định theo một giá trị chưa commit và có thể bị rollback.",
          detail: "Không cơ chế nào báo cho T1 rằng dữ liệu đã bị huỷ, nên lỗi **im lặng** và lan sang dữ liệu khác. PostgreSQL không hỗ trợ RU (chạy như Read Committed); dirty read chỉ gặp ở MySQL/SQL Server khi chủ động hạ level.",
        },
      ],
    },
    {
      name: "Read Committed",
      steps: [
        {
          note: "T1 đọc số dư lần 1.",
          msgs: [["T1", "db", "SELECT balance"], ["db", "T1", "100", "ok"]],
          set: { T1: "lần 1: 100" },
          detail: "Ở Read Committed, **mỗi câu lệnh** lấy snapshot mới của dữ liệu đã commit, không phải một snapshot cho cả transaction.",
        },
        {
          note: "T2 trừ 50 và COMMIT.",
          msgs: [["T2", "db", "UPDATE −50; COMMIT"]],
          set: { db: "balance=50" },
          detail: "DB giờ `balance=50`; T1 chỉ đọc, không giữ lock, nên không chặn T2.",
        },
        {
          note: "T1 đọc lại trong **cùng transaction** và ra số khác.",
          msgs: [["T1", "db", "SELECT balance"], ["db", "T1", "50", "warn"]],
          set: { T1: "lần 1: 100 · lần 2: 50" },
          bad: ["T1"],
          lesson: "Read Committed (mặc định PostgreSQL) vẫn cho phép non-repeatable read.",
          detail: "Cùng row cho hai số 100 rồi 50: **non-repeatable read**, ví dụ báo cáo cộng tổng sai vì các dòng đọc ở thời điểm khác nhau. Read Committed là mặc định của PostgreSQL, Oracle, SQL Server.",
        },
      ],
    },
    {
      name: "Repeatable Read",
      steps: [
        {
          note: "T1 đọc số dư lần 1 và giữ **snapshot**.",
          msgs: [["T1", "db", "SELECT balance"], ["db", "T1", "100", "ok"]],
          set: { T1: "lần 1: 100" },
          detail: "DB tạo **một snapshot cho cả transaction**: PostgreSQL chốt ở câu lệnh đầu sau BEGIN, InnoDB chốt ở câu đọc nhất quán đầu tiên. Mọi lần đọc sau của T1 nhìn qua snapshot này.",
        },
        {
          note: "T2 trừ 50 và COMMIT.",
          msgs: [["T2", "db", "UPDATE −50; COMMIT"]],
          set: { db: "balance=50 (bản mới)" },
          detail: "Nhờ **MVCC**, DB tạo phiên bản mới `balance=50` thay vì ghi đè; bản 100 vẫn giữ cho transaction còn cần.",
        },
        {
          note: "T1 đọc lại từ snapshot, vẫn thấy 100.",
          msgs: [["T1", "db", "SELECT balance"], ["db", "T1", "100 (snapshot)", "ok"]],
          set: { T1: "lần 1: 100 · lần 2: 100" },
          good: ["T1"],
          lesson: "Repeatable Read (mặc định MySQL) chặn non-repeatable read nhờ MVCC snapshot.",
          detail: "100 đã là dữ liệu cũ: nếu T1 `UPDATE` dựa trên nó, PostgreSQL báo lỗi serialization, còn MySQL ghi lên bản mới nhất. Tính toán ở tầng app vẫn có thể gây **lost update** nếu không dùng `SELECT … FOR UPDATE`.",
        },
      ],
    },
    {
      name: "Lost update",
      steps: [
        {
          note: "Read Committed: T1 và T2 cùng **đọc** số dư 100 để trừ tiền ở tầng app.",
          msgs: [["T1", "db", "SELECT balance"], ["db", "T1", "100", "ok"], ["T2", "db", "SELECT balance"], ["db", "T2", "100", "ok"]],
          set: { T1: "đọc 100", T2: "đọc 100" },
          detail: "Hai request rút tiền cùng lúc đều thấy 100, rồi tính số dư mới **trong bộ nhớ**: T1 rút 30, T2 rút 50.",
        },
        {
          note: "T1 ghi `balance = 70` (100 − 30) và COMMIT.",
          msgs: [["T1", "db", "UPDATE balance=70; COMMIT"]],
          set: { db: "balance=70" },
          detail: "T1 ghi **giá trị tuyệt đối** 70 tính từ lần đọc của nó.",
        },
        {
          note: "T2 ghi `balance = 50` (100 − 50) và COMMIT, đè mất lần trừ của T1.",
          msgs: [["T2", "db", "UPDATE balance=50; COMMIT", "warn"]],
          set: { db: "balance=50 ❌ (đúng phải là 20)" },
          bad: ["db"],
          lesson: "Lost update: hai transaction đọc, sửa, ghi ở tầng app và ghi đè nhau; Read Committed không chặn.",
          detail: "Kết quả 50 thay vì 20, lần rút 30 **biến mất** không lỗi. Chữa bằng `SET balance = balance - 50`, `SELECT … FOR UPDATE`, optimistic lock `WHERE version = …`, hoặc Repeatable Read trên PostgreSQL (T2 nhận lỗi và retry).",
        },
      ],
    },
    {
      name: "Write skew",
      nodes: [
        { id: "T1", x: 120, y: 65, label: "T1: Alice nghỉ" },
        { id: "db", x: 470, y: 145, label: "Database", w: 190, s: "trực: Alice, Bob" },
        { id: "T2", x: 120, y: 225, label: "T2: Bob nghỉ" },
      ],
      steps: [
        {
          note: "Repeatable Read, luật luôn phải có ít nhất 1 bác sĩ trực; cả hai cùng kiểm tra.",
          msgs: [["T1", "db", "SELECT count(*) trực"], ["db", "T1", "2", "ok"], ["T2", "db", "SELECT count(*) trực"], ["db", "T2", "2", "ok"]],
          set: { T1: "thấy 2 người trực", T2: "thấy 2 người trực" },
          detail: "Alice và Bob xin nghỉ gần như cùng lúc; mỗi snapshot đếm thấy 2 người nên đều được phép.",
        },
        {
          note: "T1 bỏ Alice khỏi ca, T2 bỏ Bob khỏi ca: **hai dòng khác nhau**.",
          msgs: [["T1", "db", "UPDATE Alice off; COMMIT"], ["T2", "db", "UPDATE Bob off; COMMIT", "warn"]],
          set: { db: "trực: (không ai) ❌" },
          bad: ["db"],
          detail: "Không ai ghi đè dòng của ai nên Repeatable Read không thấy xung đột và cho cả hai commit. Khác lost update, vốn là hai ghi trên **cùng** một dòng.",
        },
        {
          note: "Mỗi transaction đúng khi chạy riêng, chạy đồng thời thì vi phạm luật.",
          bad: ["T1", "T2"],
          lesson: "Write skew: hai transaction đọc chung điều kiện rồi ghi hai dòng khác nhau; cần Serializable hoặc khoá tường minh.",
          detail: "Chạy lần lượt thì người thứ hai đếm thấy 1 và bị từ chối; chỉ **Serializable** chặn được bằng cách huỷ một transaction (SQLSTATE `40001`) để app retry. Ở level thấp hơn, khoá các dòng điều kiện bằng `SELECT … FOR UPDATE` hoặc biến điều kiện thành constraint.",
        },
      ],
    },
  ],
});
