// Ranh giới: cách lưu idempotency key, TTL, so payload nằm ở idempotency; ghi DB và phát event chung transaction
// nằm ở outbox-cdc; sổ cái kép và đối soát với PSP nằm ở money-ledger; scrubbing đĩa nằm ở silent-data-corruption;
// 2PC nằm ở distributed-transactions. Bài này: vì sao chống trùng và kiểm tra phải làm ở hai đầu, tách timeliness
// khỏi integrity, và dùng log + request id thay atomic commit nhiều partition.
BK.topic({
  id: "end-to-end-integrity",
  track: "sd",
  section: "sd-core",
  title: "End-to-end: integrity trước timeliness",
  goal: "Giữ đúng dữ liệu bằng request id xuyên suốt, ràng buộc qua log và kiểm toán",
  needs: ["idempotency"],
  tldr: {
    t: "TCP, transaction của DB hay exactly-once của Kafka chỉ bảo vệ **một chặng**. Muốn không trùng, không mất thì **request id phải đi từ client tới chỗ ghi cuối**, rồi kiểm lại bằng đối soát.",
    why: "Đây là end-to-end argument của Saltzer, Reed và Clark (ACM TOCS, 1984): chống trùng hay kiểm lỗi chỉ làm trọn vẹn được ở hai đầu (https://web.mit.edu/Saltzer/www/publications/endtoend/endtoend.pdf). Lý do: chỉ ứng dụng biết hai request có phải cùng một thao tác. Cơ chế ở tầng thấp vẫn hữu ích nhưng chỉ là tối ưu hiệu năng.",
  },
  story: {
    problem: "Người dùng bấm chuyển 11 triệu, mạng di động rớt trước khi nhận response, bấm lại; server thấy hai request mới và chuyển 22 triệu.",
    idea: "Client sinh request id một lần, mang nó qua API, DB, log và từng consumer; mỗi chặng bỏ id đã thấy.",
    tradeoff: "Kết quả hiện ra chậm hơn và phải viết thêm dedupe, đối soát; đổi lại không cần 2PC giữa nhiều partition.",
  },
  diagrams: [
    {
      src: "content/svg/end-to-end-integrity-request-id.svg",
      caption: "Một request_id đi từ client qua DB, log, processor tới hai tài khoản; mỗi chặng bỏ id trùng, và job đối soát tính lại từ log để bắt lỗi còn sót.",
      source: "https://web.mit.edu/Saltzer/www/publications/endtoend/endtoend.pdf",
    },
  ],
  table: {
    head: ["Tiêu chí", "Timeliness (kịp thời)", "Integrity (toàn vẹn)"],
    rows: [
      {
        cells: ["Nghĩa là", "Người dùng thấy trạng thái mới nhất.", "Không mất, không trùng, không có dữ liệu mâu thuẫn."],
        why: "Chữ \"consistency\" thường gộp cả hai. Linearizability và read-your-writes là các mức timeliness; atomicity và durability là công cụ giữ integrity. Tách hai thứ ra giúp thấy chỗ nào thật sự cần chờ đồng bộ.",
      },
      {
        cells: ["Khi vi phạm", "Đọc bản cũ, đợi rồi đọc lại thì đúng.", "Sai vĩnh viễn cho tới khi có người phát hiện và sửa."],
        why: "Replica chậm tự đuổi kịp, nên lỗi timeliness là \"eventual consistency\". Số dư lệch do trừ tiền hai lần không tự hết; phải có kiểm tra và bút toán sửa.",
      },
      {
        cells: ["Ví dụ sao kê thẻ", "Giao dịch hôm nay chưa hiện là bình thường.", "Số dư khác tổng các giao dịch là lỗi nghiêm trọng."],
        why: "Ngân hàng đối soát và quyết toán bất đồng bộ, khách chấp nhận độ trễ vài giờ hay một ngày. Không ai chấp nhận tiền bị trừ mà người bán không nhận.",
      },
      {
        cells: ["Cơ chế giữ", "Chờ đồng bộ, đọc từ leader, chờ output stream.", "Request id, dedupe, log bất biến, đối soát."],
        why: "Dataflow bất đồng bộ (log, stream) bỏ timeliness mặc định nhưng vẫn giữ được integrity nếu mỗi event được áp đúng một lần. Muốn timeliness thì client chủ động chờ kết quả.",
      },
    ],
  },
  points: [
    {
      t: "**TCP chống trùng trong một connection** — rớt mạng rồi kết nối lại thì request gửi lại là request mới.",
      why: "TCP dùng sequence number để bỏ gói trùng, nhưng phạm vi chỉ là một connection. Client gửi `COMMIT`, connection timeout trước khi nhận trả lời, kết nối lại và chạy lại transaction: DB không có cách nào biết đó là lần hai.",
    },
    {
      t: "**DB không thấy chặng trình duyệt** — form gửi lại sau timeout trở thành một transaction mới.",
      why: "Người dùng thấy lỗi mạng rồi bấm gửi lại vì họ thật sự muốn thao tác xảy ra. Với web server đó là request khác, với DB là transaction khác. Chỉ một id sinh ở client (trường ẩn trong form hoặc hash các trường) mới nối hai lần gửi lại với nhau.",
    },
    {
      t: "**Exactly-once của Kafka có phạm vi** — chỉ phủ trong Kafka; ghi ra DB ngoài vẫn cần dedupe hoặc lưu offset cùng output.",
      why: "Tài liệu Kafka nói exactly-once tới hệ thống khác cần hệ thống đó hợp tác, và cách đơn giản là consumer lưu offset cùng chỗ với output (https://kafka.apache.org/44/design/design/#message-delivery-semantics). Cách dựng key và bảng dedupe xem Idempotency.",
    },
    {
      t: "**Checksum cũng phải end-to-end** — checksum của Ethernet, TCP, TLS không bắt lỗi do bug ở hai đầu hay do đĩa.",
      why: "Bài báo gốc dùng ví dụ chép file: host nhận đọc lại file từ đĩa, tính checksum, gửi về so với bản gốc, khớp mới coi là xong (https://web.mit.edu/Saltzer/www/publications/endtoend/endtoend.pdf). Cách phát hiện bit hỏng trên đĩa xem Silent Data Corruption & Scrubbing.",
    },
    {
      t: "**Cơ chế tầng thấp vẫn đáng giữ** vì nó giảm số lần chặng trên phải sửa, nhưng không thay được kiểm tra ở hai đầu.",
      why: "Không có TCP sắp xếp lại gói thì HTTP gần như không chạy được. Saltzer gọi cơ chế tầng thấp là \"performance enhancement\": làm lỗi hiếm đi, còn việc đảm bảo đúng vẫn thuộc ứng dụng.",
    },
  ],
  sections: [
    {
      title: "Request id đi suốt đường ghi",
      intro: "Bốn bước nối id từ lúc người dùng mở form tới lúc mọi chỗ ghi đều biết thao tác đã xảy ra chưa.",
      flow: true,
      points: [
        {
          t: "**Sinh id ở client** — UUID tạo khi hiển thị form hoặc khi bắt đầu thao tác, không tạo lại khi retry.",
          why: "Id sinh ở server sau khi nhận request thì hai lần gửi lại có hai id, mất tác dụng. Id phải gắn với ý định của người dùng, không gắn với lần gửi.",
        },
        {
          t: "**Ghi request với `UNIQUE(request_id)`** cùng transaction với thay đổi đầu tiên; trùng id thì trả kết quả cũ.",
          why: "Tài liệu PostgreSQL mô tả: khi một transaction khác vừa chèn cùng key mà chưa commit, lệnh chèn sau phải chờ; bên kia commit thì lệnh sau báo vi phạm unique (https://www.postgresql.org/docs/current/index-unique-checks.html). Trang này không gắn quy tắc đó với mức isolation nào, nên suy ra unique constraint vẫn chặn trùng cả ở mức yếu như Read Committed. Ngược lại, kiểu SELECT xem có chưa rồi mới INSERT ở tầng ứng dụng thì hai request có thể cùng thấy key chưa tồn tại và cùng chèn. Chính tài liệu PostgreSQL cũng lưu ý: ở Read Committed và Repeatable Read, muốn giữ luật nghiệp vụ thường phải khoá tường minh hoặc dùng `SELECT FOR UPDATE` (https://www.postgresql.org/docs/current/transaction-iso.html). PostgreSQL có `INSERT … ON CONFLICT` cho đúng việc này (https://www.postgresql.org/docs/current/sql-insert.html).",
        },
        {
          t: "**Đưa request vào log** — request thành đúng một message; mọi thay đổi khác dẫn xuất từ message đó, mang theo id.",
          why: "Ghi một message là nguyên tử ở hầu hết hệ thống: nó có trong log hoặc không. Bảng requests lúc này đóng vai event log. Cách ghi DB và phát event cùng lúc mà không mất event xem Outbox & CDC.",
        },
        {
          t: "**Mọi consumer dedupe theo id** trước khi áp thay đổi vào state của mình.",
          why: "Consumer crash rồi đọc lại từ checkpoint sẽ thấy lại message. Lưu id đã xử lý cùng transaction với state thì lần đọc lại không làm gì.",
        },
      ],
    },
    {
      title: "Chuyển tiền giữa hai partition không cần 2PC",
      intro: "Tài khoản A và B nằm ở hai partition. Thay vì atomic commit qua hai nơi, tách thao tác thành các bước, mỗi bước chỉ ghi một partition.",
      flow: true,
      points: [
        {
          t: "**Ghi lệnh chuyển vào log** theo partition của request id, thành đúng một message.",
          why: "Nếu client tự gửi lệnh debit A và credit B riêng thì cần atomic commit để hai lệnh cùng xảy ra hoặc cùng không. Một message duy nhất né được việc đó. Chi phí và rủi ro của 2PC xem Distributed Transactions & 2PC.",
        },
        {
          t: "**Processor đọc log, phát lệnh debit A và credit B**, mỗi lệnh vào partition của tài khoản, kèm request id gốc.",
          why: "Processor phải deterministic (cùng input cho cùng output) để lần chạy lại sinh đúng các lệnh như lần đầu. Có vậy bước sau mới nhận ra bản trùng.",
        },
        {
          t: "**Processor crash thì chạy lại từ checkpoint**, có thể phát trùng lệnh nhưng không bỏ sót.",
          why: "Đây là at-least-once: thà lặp còn hơn mất. Lặp được xử lý ở bước sau, mất thì không cứu được.",
        },
        {
          t: "**Consumer của từng tài khoản bỏ id đã thấy** rồi mới cộng hoặc trừ số dư.",
          why: "Kết quả cuối: mỗi lệnh chuyển áp đúng một lần lên cả A lẫn B, dù có lỗi giữa chừng. Đây là cùng tính chất mà 2PC hứa, nhưng không partition nào phải chờ partition khác.",
        },
        {
          t: "**Chặn số dư âm trước** — một processor theo partition tài khoản người trả duyệt lệnh trước khi lệnh vào log.",
          why: "Ràng buộc \"số dư ≥ 0\" khi trừ tiền cần một nơi quyết định theo thứ tự. Bailis và cộng sự chứng minh ràng buộc \"lớn hơn\" với phép trừ không giữ được nếu các replica xử lý độc lập (https://arxiv.org/abs/1402.2237).",
        },
      ],
    },
    {
      title: "Ràng buộc: chặn trước hay xin lỗi sau",
      intro: "Chặn ngay lúc ghi cần điều phối đồng bộ. Nhiều nghiệp vụ chấp nhận vi phạm tạm thời rồi bù, miễn integrity không mất.",
      table: {
        head: ["Ràng buộc", "Cần điều phối?", "Cách làm thường gặp"],
        rows: [
          {
            cells: ["Username do người dùng chọn phải duy nhất", "Có, nếu muốn từ chối ngay", "Partition log theo hash username, một processor xét tuần tự."],
            why: "Hai node nhận cùng tên đồng thời thì phải có một nơi quyết định ai trước, tức cần consensus. Partition theo giá trị cần duy nhất giữ việc quyết định trong một luồng, mở rộng bằng cách thêm partition. Multi-leader bất đồng bộ không làm được.",
          },
          {
            cells: ["Id do hệ thống cấp phải duy nhất", "Không", "Mỗi node cấp id trong vùng riêng, ví dụ tiền tố node."],
            why: "Bailis và cộng sự phân biệt \"cấp đúng id này\" (cần điều phối) với \"cấp một id duy nhất nào đó\" (không cần, nếu mỗi replica có vùng id riêng) (https://arxiv.org/abs/1402.2237).",
          },
          {
            cells: ["Không bán quá tồn kho", "Thường không", "Nhận đơn, nếu thiếu thì nhập thêm hoặc xin lỗi và giảm giá."],
            why: "Kho vẫn có thể thiếu vì hàng hỏng, nên quy trình xin lỗi đã phải có sẵn. Thêm khoá đồng bộ chỉ giảm số lần xin lỗi, không xoá được nó.",
          },
          {
            cells: ["Không rút quá số dư ở ATM", "Có, trước khi nhả tiền", "Kiểm đồng bộ trước bước không đảo ngược, kèm hạn mức rút mỗi ngày."],
            why: "Tiền đã ra khỏi máy thì không thu hồi bằng phần mềm. Quy tắc chung: chỉ trả giá điều phối ở bước không đảo ngược được, các bước khác cho chạy lạc quan rồi kiểm sau.",
          },
        ],
      },
    },
    {
      title: "Trust, but verify: kiểm toán",
      points: [
        {
          t: "**Bug ứng dụng phá dữ liệu** mà serializable transaction không chặn được; cần cách phát hiện sau khi ghi.",
          why: "Transaction đảm bảo các bước chạy nguyên tử, không đảm bảo các bước đó đúng. Code ghi sai số tiền vẫn commit thành công.",
        },
        {
          t: "**Tính lại state từ log** rồi so với state đang chạy; lệch là có lỗi ở đâu đó trên đường.",
          why: "Khi state dẫn xuất deterministic từ log bất biến, chạy lại cùng code trên cùng log phải ra cùng kết quả. Băm (hash) từng đoạn log giúp phát hiện chính log bị hỏng.",
        },
        {
          t: "**Đối soát hai đầu** — tổng debit bằng tổng credit, mỗi request có đúng một cặp lệnh.",
          why: "Kiểm càng nhiều chặng trong một lần so thì càng ít chỗ cho lỗi lọt qua mà không ai thấy. Đối soát với PSP và sổ cái kép xem Money, Ledger & Reconciliation.",
        },
        {
          t: "**Thử restore backup định kỳ** thay vì tin backup đang chạy tốt.",
          why: "Backup hỏng thường chỉ lộ ra đúng lúc cần dùng. Đọc lại và kiểm là cách duy nhất biết dữ liệu còn đó.",
        },
      ],
    },
    {
      title: "Khi nào không cần làm đủ",
      points: [
        {
          t: "**Service chỉ đọc, không có state**: lỗi thì sửa bug rồi restart, không có gì để đối soát.",
          why: "Hệ thống có state nhớ lỗi mãi, nên mới cần đầu tư. Service stateless trả sai một lần thì lần sau đúng.",
        },
        {
          t: "**Thao tác vốn idempotent** như ghi đè giá trị theo khoá: gửi lại không hại, không cần bảng id.",
          why: "`SET status = 'shipped'` hai lần vẫn ra một kết quả. Request id chỉ đáng tiền khi thao tác phụ thuộc trạng thái trước, như cộng trừ số dư.",
        },
        {
          t: "**Dữ liệu chấp nhận sai số** như đếm lượt xem: trùng vài lần không ai bị thiệt.",
          why: "Chi phí lưu id cho mỗi event có thể lớn hơn giá trị của con số chính xác. Ghi rõ đánh đổi này trong thiết kế.",
        },
      ],
    },
  ],
  tips: [
    {
      t: "Khi nói \"exactly-once\", nói rõ phạm vi: chặng nào, và id nào nối chặng client với chặng ghi cuối.",
      why: "Người phỏng vấn hay hỏi tiếp \"client retry thì sao\". Trả lời bằng request id sinh ở client và unique constraint ở chỗ ghi cho thấy bạn hiểu end-to-end argument.",
    },
    {
      t: "Với tiền và tồn kho, nói thẳng: chấp nhận số liệu hiện chậm, không chấp nhận sai; rồi nêu job đối soát.",
      why: "Câu này tách timeliness khỏi integrity và mở đường cho thiết kế bất đồng bộ không cần 2PC.",
    },
  ],
  cards: [
    [
      "Vì sao transaction serializable của DB không đủ chống chuyển tiền hai lần?",
      "Người dùng gửi lại sau timeout tạo transaction mới; DB không biết hai lần là một ý định. Cần request id sinh ở client và unique ở chỗ ghi.",
    ],
    [
      "Timeliness và integrity khác nhau thế nào khi bị vi phạm?",
      "Timeliness sai thì đợi rồi đọc lại là đúng. Integrity sai thì sai mãi, phải phát hiện bằng kiểm tra rồi sửa.",
    ],
    [
      "Chuyển tiền giữa hai partition mà không dùng 2PC thế nào?",
      "Ghi lệnh thành một message trong log; processor phát debit và credit kèm request id; consumer từng tài khoản bỏ id trùng.",
    ],
  ],
  related: ["idem-retry", "outbox"],
});
