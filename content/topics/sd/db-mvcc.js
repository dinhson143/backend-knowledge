BK.topic({
  id: "db-mvcc",
  track: "sd",
  section: "sd-core",
  title: "MVCC & Snapshot",
  goal: "Giải thích đọc không chặn ghi và vì sao transaction dài làm phình bảng",
  needs: ["db-isolation-anomalies", "storage-engines"],
  tldr: {
    t: "**MVCC** giữ nhiều phiên bản của một dòng. Câu lệnh đọc một **snapshot**, nên đọc không chờ ghi, ghi không chờ đọc. Giá phải trả: dọn phiên bản cũ.",
    why: "Lock để đọc không xung đột với lock để ghi (https://www.postgresql.org/docs/current/mvcc-intro.html). Người đọc lấy bản cũ thay vì chờ.",
  },
  story: {
    problem: "Một transaction mở quên đóng cả đêm, sáng ra bảng phình gấp đôi, query chậm dần.",
    idea: "Phiên bản cũ chỉ được dọn khi không snapshot nào còn cần nó.",
    tradeoff: "Snapshot cũ nhất giữ rác cho cả hệ thống; phải canh transaction dài và chạy dọn dẹp.",
  },
  diagrams: [
    {
      src: "content/svg/db-mvcc.svg",
      caption: "UPDATE của B tạo bản mới và đặt xmax cho bản cũ, nên snapshot của A vẫn thấy 100 còn transaction bắt đầu sau khi B commit thấy 50.",
      source: "https://www.postgresql.org/docs/current/ddl-system-columns.html",
    },
  ],
  table: {
    head: ["", "PostgreSQL", "InnoDB (MySQL)"],
    rows: [
      {
        cells: ["Bản cũ nằm ở", "Ngay trong bảng (dead tuple)", "Undo log"],
        why: "PostgreSQL không xoá bản cũ khi UPDATE, DELETE (https://www.postgresql.org/docs/current/routine-vacuuming.html). InnoDB sửa dòng tại chỗ và dựng lại bản cũ từ undo log (https://dev.mysql.com/doc/refman/8.4/en/innodb-multi-versioning.html).",
      },
      ["Đánh dấu phiên bản", "`xmin`, `xmax` trong header dòng", "`DB_TRX_ID`, `DB_ROLL_PTR`"],
      ["Ai dọn", "VACUUM, autovacuum", "Purge thread"],
      ["Transaction dài gây", "Bảng và index phình (bloat)", "History list dài, undo phình"],
    ],
  },
  points: [
    {
      t: "**Snapshot** quyết định thấy phiên bản nào: dòng do transaction đã commit trước snapshot thì thấy, còn lại thì không.",
      why: "Read Committed lấy snapshot mới mỗi câu lệnh; Repeatable Read giữ một snapshot cho cả transaction (https://www.postgresql.org/docs/current/transaction-iso.html).",
    },
    "**Ghi vẫn chặn ghi** trên cùng một dòng; MVCC chỉ gỡ xung đột đọc-ghi.",
    {
      t: "**VACUUM** đánh dấu chỗ của dead tuple để dùng lại, thường không trả đĩa cho OS. **VACUUM FULL** viết lại bảng, giữ lock `ACCESS EXCLUSIVE`.",
      why: "VACUUM FULL chặn cả đọc lẫn ghi trên bảng trong lúc chạy, nên không dùng làm việc định kỳ (https://www.postgresql.org/docs/current/routine-vacuuming.html).",
    },
    {
      t: "Transaction **idle in transaction** vẫn giữ snapshot. `idle_in_transaction_session_timeout` cắt các session đó; mặc định 0 là tắt.",
      why: "Dead tuple còn có thể thấy được với snapshot cũ thì VACUUM không được xoá (https://www.postgresql.org/docs/current/runtime-config-client.html).",
    },
    {
      t: "**XID wraparound**: XID 32 bit, quay vòng sau khoảng 4 tỷ. Mỗi bảng phải được VACUUM ít nhất một lần mỗi 2 tỷ transaction.",
      why: "VACUUM \"freeze\" dòng cũ để chúng luôn được coi là quá khứ. Còn dưới 3 triệu XID thì server từ chối cấp XID mới (https://www.postgresql.org/docs/current/routine-vacuuming.html).",
    },
    {
      t: "**HOT update**: không sửa cột có index và page còn chỗ thì bản mới nằm cùng page, không cần thêm index entry.",
      why: "Giảm `fillfactor` để chừa chỗ trống trong page, tăng tỷ lệ HOT cho bảng update nhiều (https://www.postgresql.org/docs/current/storage-hot.html).",
    },
  ],
  sections: [
    {
      title: "Ví dụ: đọc không chờ ghi (PostgreSQL, hai session)",
      code: {
        lang: "sql",
        lines: [
          "-- Session A",
          "BEGIN ISOLATION LEVEL REPEATABLE READ;",
          ["SELECT balance FROM accounts WHERE id = 1;", "100"],
          "",
          "-- Session B (autocommit)",
          ["UPDATE accounts SET balance = 50 WHERE id = 1;", "Xong ngay, không chờ A."],
          "",
          "-- Session A",
          ["SELECT balance FROM accounts WHERE id = 1;", "Vẫn 100: cùng snapshot."],
          ["COMMIT;", "Không snapshot nào cần bản 100 nữa, VACUUM mới được dọn nó."],
        ],
      },
    },
  ],
  tips: [
    "Hỏi bảng phình: tìm transaction dài trong `pg_stat_activity`, replication slot cũ, rồi mới nói tới VACUUM.",
  ],
  cards: [
    ["MVCC giúp đọc không chặn ghi thế nào?", "Người ghi tạo phiên bản mới; người đọc đọc phiên bản thuộc snapshot của mình, không cần chờ lock."],
    ["Transaction dài làm phình bảng vì sao?", "Snapshot của nó còn có thể cần các bản cũ, nên VACUUM không xoá được dead tuple sinh ra từ lúc nó bắt đầu."],
    ["Postgres và InnoDB giữ bản cũ ở đâu?", "Postgres: ngay trong bảng, VACUUM dọn. InnoDB: undo log, purge thread dọn."],
  ],
  related: ["isolation"],
});
