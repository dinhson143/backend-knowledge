BK.sim({
  id: "seat",
  title: "Hai người tranh ghế cuối cùng",
  topics: ["pattern-contention", "patterns", "db-locking", "conc-race-condition", "lld-movie-booking"],
  scenario: "Alice và Bob cùng bấm đặt ghế A1 trong cùng một mili-giây.",
  context: "Hai request đặt A1 cùng lúc; nếu cả hai đọc \"trống\" rồi cùng ghi, ghế bị **bán hai lần** (lost update). So **optimistic lock** (kiểm tra `version` lúc ghi) với **pessimistic lock** (`SELECT … FOR UPDATE`) qua dòng A1 dưới DB: người giữ ghế, `v` và khoá.",
  nodes: [
    { id: "alice", x: 90, y: 65, label: "Alice" },
    { id: "bob", x: 90, y: 225, label: "Bob" },
    { id: "api", x: 350, y: 145, label: "Booking API" },
    { id: "db", x: 640, y: 145, label: "DB", s: "A1: free · v=1" },
  ],
  variants: [
    {
      name: "Optimistic lock",
      steps: [
        {
          note: "Hai request tới cùng lúc.",
          msgs: [{ par: [["alice", "api", "book A1"], ["bob", "api", "book A1"]] }],
          detail: "Hai transaction chạy đồng thời, không có thứ tự nào được đảm bảo.",
        },
        {
          note: "Cả hai đọc thấy ghế trống `v=1` mà không bị khoá.",
          msgs: [
            { par: [["api", "db", "SELECT (Alice)"], ["api", "db", "SELECT (Bob)"]] },
            { par: [["db", "api", "free · v=1", "ok"], ["db", "api", "free · v=1", "ok"]] },
          ],
          detail: "Cả hai nhận `free · v=1` vì đọc thường không lấy lock. Nếu bước sau chỉ là `UPDATE … SET owner=?`, người ghi sau âm thầm đè người trước và cả hai cùng nhận vé.",
        },
        {
          note: "Alice ghi trước bằng `UPDATE … SET v=2 WHERE v=1` và cập nhật được 1 row.",
          msgs: [["api", "db", "UPDATE WHERE v=1 (Alice)"], ["db", "api", "1 row ✓", "ok"]],
          set: { db: "A1: Alice · v=2" },
          detail: "Điều kiện `v=1` khớp nên DB cập nhật **1 row** và tăng version lên 2. UPDATE vẫn khoá dòng tới hết transaction, nên hai UPDATE trên cùng dòng luôn chạy tuần tự.",
        },
        {
          note: "Bob ghi `WHERE v=1` nhưng cập nhật **0 row** vì version đã là 2.",
          msgs: [["api", "db", "UPDATE WHERE v=1 (Bob)"], ["db", "api", "0 rows", "err"]],
          detail: "Không có lỗi SQL nên API phải **kiểm tra số row bị ảnh hưởng**; quên kiểm tra thì Bob nhận vé ảo. Đó là Read Committed (mặc định PostgreSQL); ở Repeatable Read, PostgreSQL báo `could not serialize access due to concurrent update` thay vì 0 row (https://www.postgresql.org/docs/current/transaction-iso.html).",
        },
        {
          note: "Bob nhận 409, client báo “ghế đã có người đặt”.",
          msgs: [{ par: [["api", "alice", "200 Booked", "ok"], ["api", "bob", "409 Conflict", "err"]] }],
          set: { alice: "✓ có ghế", bob: "409" },
          lesson: "Optimistic: không khoá, kiểm tra version khi ghi, hợp khi xung đột hiếm.",
          detail: "Không giữ lock lúc chờ nên throughput cao. Khi contention cao (10k người giành ghế hot), phần lớn request thất bại và retry vô ích.",
        },
      ],
    },
    {
      name: "Pessimistic lock",
      steps: [
        {
          note: "Hai request tới cùng lúc.",
          msgs: [{ par: [["alice", "api", "book A1"], ["bob", "api", "book A1"]] }],
          detail: "Giống variant trước.",
        },
        {
          note: "Alice tới trước: `SELECT … FOR UPDATE` **khoá dòng** A1.",
          msgs: [["api", "db", "FOR UPDATE (Alice)"], ["db", "api", "free 🔒", "ok"]],
          set: { db: "A1: free · 🔒 Alice" },
          detail: "`FOR UPDATE` đặt **row lock độc quyền** lên A1 tới khi transaction kết thúc. Không ai đổi được ghế trong lúc Alice xử lý.",
        },
        {
          note: "Bob cũng `FOR UPDATE` nên bị **block** và phải chờ.",
          msgs: [["api", "db", "FOR UPDATE (Bob)", "warn"]],
          set: { bob: "⏳ chờ lock" },
          detail: "Bob giữ nguyên connection DB và thread API trong lúc chờ; Alice giữ lock lâu (ví dụ gọi payment trong transaction) thì cả hàng phía sau chờ theo. MySQL chờ tới `innodb_lock_wait_timeout` mặc định 50s (https://dev.mysql.com/doc/refman/8.4/en/innodb-parameters.html), PostgreSQL mặc định `lock_timeout = 0` là chờ mãi (https://www.postgresql.org/docs/current/runtime-config-client.html).",
        },
        {
          note: "Alice UPDATE rồi COMMIT, lock được nhả.",
          msgs: [["api", "db", "UPDATE; COMMIT"], ["api", "alice", "200 Booked", "ok"]],
          set: { db: "A1: Alice", alice: "✓ có ghế" },
          detail: "Commit nhả lock, API trả `200 Booked` cho Alice.",
        },
        {
          note: "Bob chạy tiếp, thấy ghế đã bán.",
          msgs: [["db", "api", "sold (Bob)", "err"], ["api", "bob", "409 Conflict", "err"]],
          set: { bob: "409" },
          lesson: "Pessimistic: luôn đúng nhưng request phải xếp hàng, dễ nghẽn khi contention cao.",
          detail: "Locking read đọc **bản commit mới nhất**, không dùng snapshot cũ, nên Bob thấy ghế đã bán và nhận `409`. Request tranh cùng dòng chạy tuần tự nên dễ cạn connection pool; khoá nhiều dòng theo thứ tự khác nhau còn có thể gây deadlock.",
        },
      ],
    },
  ],
});
