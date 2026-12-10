BK.topic({
  id: "distributed-transactions",
  track: "sd",
  section: "sd-core",
  title: "Distributed Transactions & 2PC",
  goal: "Giải thích 2PC, vì sao nó kẹt khi coordinator chết và khi nào chuyển sang saga",
  needs: ["db-isolation-anomalies", "replication"],
  tldr: {
    t: "**Two-phase commit (2PC)** làm atomic commit trên nhiều node: coordinator hỏi mọi participant prepare, tất cả đồng ý mới commit. Đúng nhưng chậm, và kẹt khi coordinator chết.",
    why: "Participant đã vote YES không được tự commit hay abort, vì coordinator có thể đã quyết định. Nó phải giữ lock và chờ.",
  },
  diagrams: [
    {
      src: "content/svg/distributed-transactions-2pc-blocking.svg",
      caption: "Ba bước của 2PC: prepare, ghi quyết định, commit; coordinator chết sau khi participant vote YES làm cả hai kẹt giữ lock.",
      source: "https://pdos.csail.mit.edu/6.824/notes/l-2pc.txt",
    },
  ],
  story: {
    problem: "Chuyển tiền giữa hai shard: trừ bên A xong thì crash, bên B chưa cộng, tiền biến mất.",
    idea: "Tách commit làm hai pha: mọi bên ghi bền trạng thái “sẵn sàng” trước, rồi mới cùng commit.",
    tradeoff: "Thêm round trip và lần ghi đĩa bắt buộc, giữ lock suốt hai pha, coordinator chết thì mọi bên chờ.",
  },
  sections: [
    {
      title: "2PC chạy thế nào",
      flow: true,
      points: [
        {
          t: "**Prepare** — coordinator gửi PREPARE cho mọi bên. Mỗi participant ghi bền, giữ lock rồi vote YES hoặc NO.",
          why: "Vote YES là hứa commit được dù crash sau đó, nên trạng thái phải nằm trên đĩa trước khi trả lời.",
        },
        {
          t: "**Quyết định** — coordinator ghi COMMIT hoặc ABORT xuống đĩa; participant chờ quyết định này.",
          why: "Coordinator phải ghi quyết định trước khi gửi đi, để sau crash vẫn nhắc lại đúng quyết định (https://pdos.csail.mit.edu/6.824/notes/l-2pc.txt).",
        },
        "**Commit** — coordinator gửi COMMIT (hoặc ABORT). Participant commit, nhả lock rồi ack.",
      ],
    },
    {
      title: "Giới hạn của 2PC",
      points: [
        {
          t: "**Kẹt (blocking)** — coordinator chết sau khi participant vote YES thì participant chờ vô hạn, **lock vẫn giữ**.",
          why: "Commit một mình có thể sai nếu bên khác vote NO; abort có thể sai nếu coordinator đã quyết commit.",
        },
        {
          t: "**Vì sao không dùng 3PC** — three-phase commit (3PC) thêm một pha để participant không bị kẹt, nhưng chỉ đúng khi biết chính xác node nào đã chết.",
          why: "Pha thêm nằm giữa vote và commit: mọi participant vào trạng thái \"prepare to commit\" trước khi ai commit. Bài gốc của Skeen (1981) đặt hai giả định: mạng không bao giờ hỏng, và node chết luôn bị phát hiện (https://web.eecs.umich.edu/~manosk/assets/papers/Ske81.pdf). Cụ thể, mạng nhận ra node chết (ví dụ bằng timeout) rồi báo tin cậy cho node còn sống. Trên mạng thật, độ trễ không có giới hạn trên, nên timeout không phân biệt được node đã chết với node chỉ đang chậm (xem topic Partial Failure & Failure Models). Vì vậy hệ thật không dùng 3PC mà nhân bản coordinator bằng consensus (Paxos, Raft), như Spanner ở mục bên dưới.",
        },
        {
          t: "**Chậm** — nhiều vòng message và nhiều lần ghi đĩa bắt buộc; lock giữ suốt hai pha chặn transaction khác.",
          why: "Latency của transaction bằng participant chậm nhất cộng hai round trip.",
        },
        {
          t: "Ghi chú MIT 6.5840: 2PC thường chỉ dùng trong một miền nhỏ, không giữa các ngân hàng, hãng bay hay qua WAN.",
          why: "Bên ngoài không chịu để lock của mình phụ thuộc vào coordinator của người khác.",
        },
      ],
    },
    {
      title: "XA ngoài thực tế: in-doubt và heuristic",
      intro: "XA đưa 2PC qua nhiều database và broker khác hãng. Khi chạy thật, cái giá lớn nhất là transaction kẹt giữa hai pha.",
      points: [
        {
          t: "**Coordinator nằm trong app** — transaction manager của XA thường chạy cùng process app và ghi log quyết định lên đĩa máy app.",
          why: "Docs MySQL ghi chương trình client nối vào server đóng vai Transaction Manager (https://dev.mysql.com/doc/refman/8.0/en/xa.html). Máy app chết thì participant đã prepare rơi vào **in-doubt**: không biết nên commit hay abort cho tới khi app khởi động lại và đọc log. Log đó cần cho phục hồi, nên app server không còn stateless.",
        },
        {
          t: "**Prepare mồ côi** — log coordinator mất hoặc hỏng thì transaction in-doubt không tự giải được và giữ lock mãi, kể cả qua restart database.",
          why: "Database buộc phải giữ transaction đã prepare qua cả crash, nếu không sẽ phá lời hứa atomic; PostgreSQL ghi toàn bộ trạng thái xuống đĩa và vẫn giữ lock (https://www.postgresql.org/docs/current/sql-prepare-transaction.html). Lối ra duy nhất là người vận hành xem participant nào đã commit hay abort, rồi áp cùng kết quả cho các bên còn lại.",
        },
        {
          t: "**Heuristic decision** — participant tự commit hoặc rollback transaction in-doubt mà không chờ coordinator; đây là lối thoát khẩn cấp, có thể phá atomic.",
          why: "Oracle cho `COMMIT FORCE` và `ROLLBACK FORCE`; chọn ngược với node khác thì bị đánh dấu `MIXED=yes` và phải sửa dữ liệu bằng tay (https://docs.oracle.com/en/database/oracle/oracle-database/19/admin/managing-distributed-transactions.html). JTA báo `HeuristicMixedException` khi một phần đã commit còn phần khác đã rollback (https://docs.oracle.com/javaee/7/api/javax/transaction/HeuristicMixedException.html).",
        },
      ],
    },
    {
      title: "2PC trong PostgreSQL",
      code: {
        lang: "sql",
        lines: [
          "BEGIN;",
          "UPDATE accounts SET balance = balance - 100 WHERE id = 1;",
          ["PREPARE TRANSACTION 'tx-42';", "Trạng thái ghi hết xuống đĩa, tách khỏi session; lock vẫn giữ."],
          "",
          ["COMMIT PREPARED 'tx-42';", "Coordinator gọi từ session bất kỳ sau khi mọi bên đã prepare."],
          ["-- ROLLBACK PREPARED 'tx-42';", "Hoặc huỷ nếu có bên vote NO."],
          "",
          ["SELECT gid, prepared FROM pg_prepared_xacts;", "Tìm prepared transaction bị bỏ quên."],
        ],
      },
      points: [
        {
          t: "`PREPARE TRANSACTION` dành cho transaction manager bên ngoài, không cho code app.",
          why: "Docs PostgreSQL ghi rõ điều này (https://www.postgresql.org/docs/current/sql-prepare-transaction.html). Không dùng thì để `max_prepared_transactions = 0` để không ai lỡ tạo rồi quên.",
        },
        {
          t: "Prepared transaction bị quên giữ lock, chặn VACUUM, cực đoan thì dẫn tới XID wraparound.",
          why: "Nó vẫn là transaction đang mở, nên mọi dead tuple mới hơn nó không dọn được.",
        },
      ],
    },
    {
      title: "Spanner: 2PC trên nhóm Paxos và TrueTime",
      points: [
        {
          t: "Spanner là hệ đầu tiên chia dữ liệu toàn cầu mà vẫn có **externally-consistent** distributed transaction.",
          why: "External consistency: transaction commit sau thì có timestamp lớn hơn, khớp thời gian thật như strict serializable (https://research.google/pubs/spanner-googles-globally-distributed-database-2/).",
        },
        {
          t: "Mỗi shard là một nhóm Paxos; coordinator của 2PC cũng được nhân bản bằng Paxos, nên coordinator chết không làm kẹt.",
          why: "Nhóm Paxos còn đa số thì có leader mới mang đúng quyết định cũ (https://pdos.csail.mit.edu/6.824/notes/l-spanner.txt).",
        },
        {
          t: "**TrueTime** trả một khoảng `[earliest, latest]` chứa thời gian thật. **Commit wait**: chờ tới khi timestamp commit chắc chắn đã qua rồi mới trả kết quả.",
          why: "Khoảng sai số đồng hồ càng nhỏ thì chờ càng ngắn; đổi thời gian chờ lấy thứ tự khớp thời gian thật.",
        },
        "Transaction chỉ đọc lấy snapshot theo timestamp, nên đọc serializable mà **không cần lock**.",
      ],
    },
    {
      title: "Giữa các service: saga, TCC thay 2PC",
      intro: "**TCC (Try-Confirm-Cancel)** nằm giữa 2PC và saga. Try giữ chỗ tài nguyên, Confirm dùng phần đã giữ, Cancel nhả nó ra; mỗi service tự viết cả ba thao tác.",
      table: {
        head: ["", "2PC / XA", "TCC", "Saga"],
        rows: [
          ["Atomic", "Có, all-or-nothing", "Không ở mức database; code app tự gọi Confirm hoặc Cancel", "Không; bù bằng compensation"],
          {
            cells: ["Lock", "Giữ suốt hai pha", "Không giữ lock database; Try giữ chỗ bằng dữ liệu nghiệp vụ", "Mỗi bước commit cục bộ ngay"],
            why: "Trong TCC, Try là pha một, kiểm tra và giữ chỗ tài nguyên; Cancel là pha hai, huỷ phần đã giữ (https://seata.apache.org/docs/user/mode/tcc/). Ví dụ: Try chuyển 100 từ số dư khả dụng sang cột tạm giữ rồi commit cục bộ ngay, nên không có lock nào kéo dài qua hai pha.",
          },
          {
            cells: ["Một bên chết", "Mọi bên chờ", "Phần đã giữ chỗ nằm yên tới khi Confirm hoặc Cancel chạy lại", "Bước khác vẫn chạy, retry sau"],
            why: "Service khác team, khác database thường không hỗ trợ XA, và không chịu giữ lock vì service khác.",
          },
          ["Thấy trạng thái dở", "Không", "Có, nhưng chỉ thấy phần đang bị giữ chỗ, chưa thấy kết quả cuối", "Có; cần thiết kế trạng thái trung gian"],
          ["Hợp với", "Nhiều shard một database", "Tài nguyên đếm được (tiền, tồn kho), service tự viết được ba API", "Quy trình dài, service cũ hoặc bên ngoài"],
        ],
      },
      points: [
        "**XA** là chuẩn giao diện để một transaction manager điều phối 2PC trên nhiều database hoặc broker.",
        {
          t: "**Chọn TCC** khi tiền hay hàng phải giữ chắc tới lúc chốt; **chọn saga** khi quy trình dài hoặc service không viết được ba API.",
          why: "Saga commit thật từng bước rồi mới bù, nên không bảo đảm isolation: tiền đã cộng có thể bị tiêu trước khi bước bù chạy, lúc đó không bù được nữa. Docs Seata ghi saga hợp với quy trình dài, nhiều bước và với service cũ hay của công ty khác không cung cấp được ba API mà TCC cần (https://seata.apache.org/docs/user/mode/saga/). TCC tránh được chuyện đó vì Try chỉ giữ chỗ, chưa ai dùng được phần đó, nhưng đổi lại mỗi service phải viết và vận hành ba thao tác.",
        },
        "Saga, orchestration và compensation chi tiết ở bài Bản đồ Multi-step Processes; ghi event cùng transaction cục bộ thì dùng outbox.",
      ],
    },
  ],
  tips: [
    "Nghe “cập nhật hai database cùng lúc” thì hỏi lại: cùng một hệ (2PC nội bộ được) hay hai service (saga + outbox)?",
    "Bắt buộc dùng 2PC thì nói coordinator được nhân bản (Paxos/Raft) như Spanner; coordinator đơn lẻ chết sau prepare là kẹt lock.",
  ],
  cards: [
    [
      "2PC bị kẹt khi nào?",
      "Coordinator chết sau khi participant vote YES: participant giữ lock chờ. 3PC cần biết chính xác node nào chết nên không dùng; hệ thật nhân bản coordinator bằng consensus.",
    ],
    [
      "Vì sao ít dùng XA giữa các service?",
      "Mỗi service phải hỗ trợ XA và giữ lock theo coordinator của bên khác; một bên chậm hay chết làm cả chuỗi chờ.",
    ],
    [
      "Spanner đạt external consistency bằng gì?",
      "TrueTime cho khoảng sai số đồng hồ và commit wait chờ qua khoảng đó; coordinator 2PC nhân bản bằng Paxos.",
    ],
  ],
});
