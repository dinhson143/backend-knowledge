BK.topic({
  id: "db-locking",
  track: "sd",
  section: "sd-core",
  title: "Database Locking",
  goal: "Chọn optimistic hay pessimistic lock và tránh deadlock trong DB",
  needs: ["db-isolation-anomalies"],
  tldr: {
    t: "**Pessimistic** (`SELECT … FOR UPDATE`): khoá trước, người sau chờ. **Optimistic**: ghi `UPDATE … WHERE version = ?`, 0 dòng nghĩa là có người sửa trước, thử lại.",
    why: "Giữa đọc và ghi, transaction khác có thể ghi đè. Pessimistic chặn người khác; optimistic phát hiện xung đột lúc ghi.",
  },
  story: {
    problem: "Hai nhân viên cùng thấy tồn kho 10, người cộng 5, người trừ 3: ra 15 hoặc 7, không phải 12.",
    idea: "Để DB làm trọng tài vì nó thấy mọi transaction: khoá dòng, hoặc điều kiện `version` trong `UPDATE`.",
    tradeoff: "Pessimistic giữ khoá lâu thì xếp hàng và deadlock; optimistic khi contention cao thì retry liên tục.",
  },
  diagrams: [
    {
      src: "content/svg/db-locking-optimistic-deadlock.svg",
      caption: "Optimistic lock: UPDATE có điều kiện version khiến người ghi sau nhận 0 dòng và đọc lại; deadlock là vòng chờ khi hai transaction khoá A và B ngược thứ tự.",
      source: "https://www.postgresql.org/docs/current/explicit-locking.html",
    },
  ],
  table: {
    head: ["", "Pessimistic (`FOR UPDATE`)", "Optimistic (`version`)", "Atomic update (`SET x = x - 1 WHERE x > 0`)"],
    rows: [
      {
        cells: ["Cơ chế", "Khoá khi đọc, nhả khi commit", "Ghi có điều kiện version", "Một câu đọc-kiểm-ghi"],
        why: "Cả ba dựa vào row lock lúc ghi; khác nhau ở **thời gian giữ khoá**.",
      },
      {
        cells: ["Hợp khi", "Xung đột thường xuyên, transaction ngắn", "Xung đột hiếm, user sửa lâu", "Logic gói được trong một câu SQL"],
        why: "Form sửa 5 phút không thể giữ khoá DB 5 phút, nên optimistic là lựa chọn hợp lý duy nhất.",
      },
      {
        cells: ["Khi có contention", "Chờ, hoặc lỗi ngay với `NOWAIT`", "Nhận 0 dòng, đọc lại, thử lại", "Chờ row lock ngắn, chạy trên giá trị mới"],
        why: "Câu atomic rẻ nhất cho bộ đếm và tồn kho: không có khe giữa đọc và ghi.",
      },
      {
        cells: ["Rủi ro chính", "Deadlock, khoá lâu, cạn connection", "Retry storm khi cùng sửa một dòng", "Điều kiện phải gọn trong một dòng"],
        why: "Điều kiện nhiều dòng là write skew, cần khoá các dòng tạo điều kiện hoặc Serializable (xem Transaction & Isolation Level).",
      },
    ],
  },
  points: [
    {
      t: "**Row lock không chặn `SELECT` thường** (PostgreSQL). Bốn mức: `FOR UPDATE`, `FOR NO KEY UPDATE`, `FOR SHARE`, `FOR KEY SHARE`.",
      why: "Muốn vào hàng chờ khoá thì chính bạn cũng phải đọc bằng `FOR UPDATE` (https://www.postgresql.org/docs/current/explicit-locking.html). `UPDATE` thường chỉ lấy `FOR NO KEY UPDATE`, nên tự viết `FOR UPDATE` là khoá chặt hơn cần.",
    },
    {
      t: "**Deadlock** — hai transaction chờ khoá của nhau, DB huỷ một bên. Phòng: **khoá theo thứ tự cố định** và retry.",
      why: "T1 khoá A chờ B, T2 khoá B chờ A thì không bên nào tiến được. Ai cũng khoá A trước B thì vòng chờ không hình thành. Chuyển tiền: luôn khoá tài khoản id nhỏ trước.",
    },
    {
      t: "**PostgreSQL kiểm deadlock sau `deadlock_timeout`** (mặc định `1s`). `lock_timeout`, `statement_timeout` mặc định `0`, tức chờ vô hạn.",
      why: "Transaction giữ khoá rồi treo làm mọi request cùng dòng chờ mãi, cạn connection pool. Đặt `lock_timeout` cho request online (https://www.postgresql.org/docs/current/runtime-config-locks.html, https://www.postgresql.org/docs/current/runtime-config-client.html).",
    },
    {
      t: "**`NOWAIT` và `SKIP LOCKED`** — `NOWAIT` lỗi ngay nếu dòng bị khoá; `SKIP LOCKED` bỏ qua nó, hợp nhiều worker lấy việc từ bảng queue.",
      why: "Mười worker cùng `LIMIT 1 FOR UPDATE` thì xếp hàng sau một dòng. `SKIP LOCKED` cho chạy song song, nhưng kết quả thiếu dòng nên không dùng cho báo cáo (https://www.postgresql.org/docs/current/sql-select.html).",
    },
    {
      t: "**Optimistic lock** — `UPDATE t SET …, version = version + 1 WHERE id = ? AND version = ?` rồi kiểm số dòng. HTTP: `ETag` + `If-Match`, sai thì `412`.",
      why: "Kiểm và ghi trong một câu dưới row lock, không có khe để chen vào. `ETag` bắt được xung đột giữa hai tab trình duyệt (https://www.rfc-editor.org/rfc/rfc9110#section-13.1.1).",
    },
    {
      t: "**Advisory lock** (`pg_advisory_lock`, `pg_advisory_xact_lock`) — khoá theo số nguyên app tự đặt nghĩa. Mức session giữ **cả sau rollback**; mức transaction tự nhả.",
      why: "Khoá một khái niệm không có dòng tương ứng mà khỏi thêm Redis. Mức session qua connection pool có thể bị giữ lại, nên ưu tiên mức transaction.",
    },
    {
      t: "**InnoDB khoá cả khoảng trống** — ở Repeatable Read dùng **next-key lock** chặn phantom; Read Committed tắt gap lock cho tìm kiếm.",
      why: "`WHERE c BETWEEN 10 AND 20 FOR UPDATE` chặn cả chèn giá trị 15, nên hai transaction chèn cùng khoảng có thể deadlock (https://dev.mysql.com/doc/refman/8.4/en/innodb-locking.html).",
    },
  ],
  sections: [
    {
      title: "Bẫy hay gặp",
      points: [
        {
          t: "Gọi API ngoài (PSP, email) khi đang giữ `FOR UPDATE`.",
          why: "Mọi request cùng dòng xếp hàng suốt thời gian gọi mạng. Ghi trạng thái “đang xử lý”, commit, gọi API, rồi transaction mới ghi kết quả.",
        },
        {
          t: "`FOR UPDATE` trên truy vấn không có index phù hợp.",
          why: "InnoDB khoá mọi bản ghi index đã quét. Không có index phù hợp thì quét cả bảng nên mọi dòng bị khoá, chặn luôn insert của người khác (https://dev.mysql.com/doc/refman/8.4/en/innodb-locks-set.html).",
        },
        {
          t: "Optimistic lock không xử lý trường hợp 0 dòng.",
          why: "ORM báo thành công vì `UPDATE` không lỗi, nên thay đổi của user mất im lặng.",
        },
      ],
    },
  ],
  tips: [
    {
      t: "Hai người đặt ghế cuối: câu atomic `UPDATE … WHERE status = 'available'`, rồi `FOR UPDATE` trong transaction ngắn, giữ chỗ nhiều phút thì dùng trạng thái “held” có hạn.",
      why: "Chọn cơ chế hẹp nhất đủ dùng, và không giữ khoá DB qua thời gian suy nghĩ của user.",
    },
    "Lock trong một DB trước; distributed lock chỉ khi tài nguyên không nằm trong một DB.",
  ],
  cards: [
    [
      "Optimistic và pessimistic: chọn khi nào?",
      "Xung đột hiếm hoặc sửa lâu: optimistic. Xung đột thường xuyên, transaction ngắn: `FOR UPDATE`. Gói được trong một câu SQL: atomic update.",
    ],
    [
      "Vì sao request online cần đặt `lock_timeout`?",
      "Mặc định 0 là chờ vô hạn: một transaction treo giữ khoá làm mọi request cùng dòng chờ theo, cạn connection pool.",
    ],
    [
      "`SKIP LOCKED` dùng làm gì?",
      "Nhiều worker lấy việc từ bảng queue không chờ nhau. Kết quả bỏ sót dòng bị khoá nên không dùng cho báo cáo hay đếm.",
    ],
  ],
  related: ["isolation", "deadlock"],
});
