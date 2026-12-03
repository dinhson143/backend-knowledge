BK.topic({
  id: "replication",
  track: "sd",
  section: "sd-core",
  title: "Replication & Failover",
  goal: "Chọn leader–follower, multi-leader hay quorum và xử lý replica lag",
  needs: ["core-db"],
  tldr: {
    t: "Replication giữ nhiều bản sao để **fault tolerance** và **scale đọc**. Đồng bộ: an toàn, ghi chậm. Bất đồng bộ (mặc định PostgreSQL): nhanh, failover dễ mất commit cuối.",
    why: "Fault tolerance là chịu được lỗi máy. Mọi đánh đổi đến từ một câu hỏi: leader trả \"ok\" **trước** hay **sau** khi bản sao có thay đổi. Trả trước thì leader chết đúng lúc đó là mất.",
  },
  story: {
    problem: "Một DB là SPOF: máy hỏng thì dừng, ổ hỏng thì mất, đọc tăng 10 lần thì không gánh nổi.",
    idea: "Leader nhận ghi, gửi log thay đổi (WAL, binlog) cho follower áp lại; leader chết thì đưa follower lên.",
    tradeoff: "Bản sao bất đồng bộ luôn trễ, failover có thể sinh **hai leader**, nhiều nơi ghi thì phải giải xung đột.",
  },
  diagrams: [
    {
      src: "content/svg/replication-three-models.svg",
      caption: "Single-leader trễ ở standby, multi-leader sinh xung đột, leaderless N=3 W=2 R=2 luôn giao nhau một node.",
      source: "https://www.allthingsdistributed.com/2007/10/amazons_dynamo.html",
    },
  ],
  sections: [
    {
      title: "Ba mô hình replication",
      intro: "Ba mô hình khác nhau ở một điểm: ai được nhận ghi.",
      table: {
        head: ["Mô hình", "Ai nhận ghi", "Hợp khi", "Cái giá"],
        rows: [
          {
            cells: [
              "Single-leader (primary–replica)",
              "Một leader nhận mọi ghi; follower chỉ đọc.",
              "Mặc định của PostgreSQL, MySQL; đa số bài system design.",
              "Ghi giới hạn ở một máy; failover có độ trễ và rủi ro.",
            ],
            why: "Một leader thì mọi ghi có một thứ tự duy nhất, follower chỉ cần áp log theo thứ tự đó nên không bao giờ xung đột. Đây là lý do nó là mặc định: đơn giản nhất để đúng. Muốn scale ghi thì phải shard, không phải thêm replica.",
          },
          {
            cells: [
              "Multi-leader",
              "Nhiều leader, thường mỗi region một.",
              "Ghi nhiều region với latency thấp, app offline-first.",
              "Hai nơi sửa cùng bản ghi thì xung đột, phải giải.",
            ],
            why: "Mỗi region ghi vào leader gần nó rồi đồng bộ chéo bất đồng bộ, nên ghi nhanh và một region đứt vẫn ghi được. Nhưng hai leader có thể nhận hai thay đổi trái nhau cho cùng một dòng trước khi thấy nhau, và không có thứ tự chung để biết cái nào \"sau\". PostgreSQL logical replication hai chiều (`origin = none`) luôn áp thay đổi đến khi một `UPDATE` đụng dòng vừa bị node kia sửa, và chỉ ghi `update_origin_differs`. Trùng unique key thì replication dừng tới khi sửa tay (https://www.postgresql.org/docs/current/logical-replication-conflicts.html).",
          },
          {
            cells: [
              "Leaderless (kiểu Dynamo)",
              "Client ghi vào nhiều node cùng lúc.",
              "Cần luôn ghi được, chịu node chết (Dynamo, Cassandra).",
              "Đọc phải hỏi nhiều node; xung đột giải bằng version hoặc LWW.",
            ],
            why: "Không có leader nên không có failover: node chết thì client ghi vào node khác. Bài viết về Dynamo mô tả mục tiêu thiết kế \"always writeable\" và đẩy việc giải xung đột sang lúc đọc (https://www.allthingsdistributed.com/2007/10/amazons_dynamo.html).",
          },
        ],
      },
    },
    {
      title: "Đồng bộ hay bất đồng bộ trong PostgreSQL",
      points: [
        {
          t: "**Mặc định là bất đồng bộ** — streaming replication trả \"ok\" trước khi standby có thay đổi.",
          why: "Bất đồng bộ không làm chậm ghi và standby chết không chặn primary. Độ trễ thường dưới 1 giây nếu standby theo kịp (https://www.postgresql.org/docs/current/warm-standby.html). Giữa commit trên primary và lúc thay đổi hiện trên standby có một khoảng trễ; primary chết trong khoảng đó thì commit chưa sang standby mất khi failover.",
        },
        {
          t: "**Bật đồng bộ** — đặt `synchronous_standby_names` để primary chờ standby xác nhận.",
          why: "Cấu hình này chọn standby nào là đồng bộ; primary chỉ trả \"ok\" cho commit sau khi standby đó xác nhận theo mức `synchronous_commit` ở dưới.",
        },
        {
          t: "**`synchronous_commit` chọn mức chờ** — khi có standby đồng bộ, chọn `remote_write`, `on` (mặc định) hay `remote_apply`.",
          why: "`remote_write` chờ standby ghi vào file system (chưa chắc tới đĩa): sống sót khi process standby chết, không khi OS standby sập. `on` chờ standby flush xuống đĩa, chỉ mất dữ liệu khi primary lẫn mọi standby đồng bộ cùng hỏng ổ. `remote_apply` chờ standby áp xong để query trên standby thấy ngay, đổi lại commit chậm hơn nhiều. Tham số đặt được theo từng transaction, nên chỉ giao dịch tiền cần chạy đồng bộ (https://www.postgresql.org/docs/current/runtime-config-wal.html).",
        },
      ],
    },
    {
      title: "Replica lag làm đọc sai",
      points: [
        {
          t: "**Read-your-writes bị vi phạm** — user sửa xong, reload vẫn thấy bản cũ.",
          why: "Mỗi replica áp log tới một vị trí khác nhau tại cùng thời điểm, nên đọc ở đâu thì thấy trạng thái tại vị trí đó. Lỗi chỉ xuất hiện khi đọc ngay sau ghi hoặc khi lag tăng lúc tải cao, nên rất khó tái hiện khi test.",
        },
        {
          t: "**Monotonic reads bị vi phạm** — hai lần đọc liên tiếp, lần sau thấy bản cũ hơn lần trước.",
          why: "Hai lần đọc rơi vào hai replica trễ khác nhau làm dữ liệu \"quay ngược\". Monotonic reads đòi đọc sau không được thấy trạng thái cũ hơn đọc trước (https://jepsen.io/consistency/models/monotonic-reads).",
        },
        {
          t: "**Chữa read-your-writes đơn giản** — đọc từ leader trong vài giây sau khi user ghi.",
          why: "Route về leader theo thời gian là đoán: lag vượt ngưỡng thì lỗi quay lại. Cách chắc chắn hơn là so vị trí log, như ở mục LSN bên dưới.",
        },
        {
          t: "**Chữa monotonic reads** — gắn mỗi user vào một replica cố định.",
          why: "Một replica chỉ áp log tiến lên, không lùi, nên các lần đọc của cùng một user trên replica đó không bao giờ đi lùi.",
        },
      ],
    },
    {
      title: "Chữa read-your-writes bằng LSN (PostgreSQL 19)",
      intro: "Nhớ vị trí log của lần ghi rồi bắt standby chờ tới đó, thay vì đoán thời gian. PostgreSQL 19 có sẵn cách này.",
      flow: true,
      points: [
        {
          t: "**Ghi và commit trên primary** — user ghi, transaction commit trên primary như bình thường.",
          why: "Mọi ghi vẫn đi qua leader, nên có đúng một vị trí log (LSN) đánh dấu lần ghi này.",
        },
        {
          t: "**Lấy LSN của lần ghi** — chạy `pg_current_wal_insert_lsn()` trên primary sau commit, trả LSN cho phía đọc.",
          why: "LSN là vị trí trong WAL, nên nó là mốc tuyệt đối: standby nào đã áp tới LSN này thì có mọi thay đổi trước đó, kể cả lần ghi của user.",
        },
        {
          t: "**Chờ standby áp tới LSN** — trước khi đọc, chạy `WAIT FOR LSN '…'` trên standby.",
          why: "Lệnh này chặn tới khi standby đã áp xong LSN, nên lần đọc ngay sau không thể thấy trạng thái cũ hơn lần ghi. Chắc chắn hơn route theo thời gian vì không phụ thuộc lag lúc đó là bao nhiêu (https://www.postgresql.org/docs/current/warm-standby.html, mục Read-Your-Writes Consistency).",
        },
        {
          t: "**Đọc trên standby** — lúc này đọc từ standby cho kết quả có lần ghi của user.",
          why: "Người khác không cần chờ, vẫn đọc replica bình thường; chỉ luồng cần read-your-writes mới trả giá chờ LSN.",
        },
      ],
    },
    {
      title: "Read/write splitting ở tầng ứng dụng",
      points: [
        {
          t: "**Một seam mở transaction** — đường đọc đi replica (`readOnly`), đường ghi đi writer.",
          why: "Interface persistence có thêm method đọc-only với mặc định gọi lại method thường, nên test fake và môi trường một node không phải sửa. Môi trường không khai báo reader thì dùng chung writer pool.",
        },
        {
          t: "**Chỉ đọc chịu lag đi replica** — dashboard, search, listing, audit append-only.",
          why: "Mọi luồng ghi và đọc-trước-khi-ghi (kiểm tra trùng tên, `SELECT ... FOR UPDATE`) phải ở writer vì replica có thể chưa thấy bản ghi mới. Response của POST/PUT đọc lại ngay trong cùng write transaction nên luôn mới.",
        },
        {
          t: "**Bảo vệ bằng read-only transaction** — `SET TRANSACTION READ ONLY` làm câu ghi nhầm lỗi ngay.",
          why: "PostgreSQL từ chối `INSERT`/`UPDATE`/`DELETE` trong transaction read-only với lỗi `cannot execute INSERT in a read-only transaction` (https://www.postgresql.org/docs/current/sql-set-transaction.html). Nhờ đó route sai bị phát hiện cả ở môi trường chưa có replica thật.",
        },
      ],
    },
    {
      title: "Failover",
      intro: "Failover là ba việc nối tiếp khi leader chết. PostgreSQL không tự làm: cần công cụ ngoài.",
      flow: true,
      points: [
        {
          t: "**Phát hiện leader chết** — thường bằng timeout heartbeat.",
          why: "Timeout ngắn thì một lần GC pause hay mạng chập chờn cũng gây failover không cần thiết; timeout dài thì downtime dài. Không có giá trị đúng cho mọi hệ, chỉ có giá trị hợp với tải và độ ổn định mạng của bạn.",
        },
        {
          t: "**Chọn follower mới** — thường là follower có log mới nhất.",
          why: "Với replication bất đồng bộ, follower mới có thể thiếu vài commit cuối: các commit đó mất, hoặc xung đột khi leader cũ quay lại. Chọn follower có log mới nhất giảm lượng mất nhưng không loại bỏ nó.",
        },
        {
          t: "**Chuyển client sang leader mới** — đổi địa chỉ ghi để client gửi ghi tới leader mới.",
          why: "Nếu leader cũ chưa chết hẳn mà vẫn nhận ghi từ client cũ thì có hai leader cùng lúc, đó là split brain ở mục kế.",
        },
      ],
    },
    {
      title: "Split brain",
      points: [
        {
          t: "**Hai leader cùng nhận ghi** — leader cũ chỉ bị cô lập, chưa chết, nên vẫn nhận ghi khi leader mới đã lên.",
          why: "Hai leader cùng nhận ghi tạo ra hai lịch sử khác nhau, không có cách gộp tự động.",
        },
        {
          t: "**STONITH** — cơ chế báo cho leader cũ biết nó không còn là leader (Shoot The Other Node In The Head).",
          why: "Tài liệu PostgreSQL cảnh báo hai bên cùng tưởng mình là primary sẽ dẫn tới mất dữ liệu (https://www.postgresql.org/docs/current/warm-standby-failover.html).",
        },
        {
          t: "**Cách chặn** — tước quyền ghi của leader cũ, hoặc chỉ cho leader được đa số node công nhận ghi.",
          why: "Tước quyền có thể là tắt máy, rút IP, hoặc fencing token tăng dần mà storage kiểm tra; cách này loại leader cũ khỏi cuộc chơi. Cách đa số đảm bảo hai phía của một partition không thể cùng có đa số. Xem thêm sim fencing trong Distributed Lock.",
        },
      ],
    },
    {
      title: "Quorum khi không có leader",
      points: [
        {
          t: "**Quorum R + W > N** — mỗi key có N bản sao; ghi cần W node xác nhận, đọc hỏi R node.",
          why: "R + W > N nghĩa là tập node đọc và tập node ghi luôn giao nhau ít nhất một node, nên lần đọc chạm ít nhất một bản có ghi mới nhất. Áp dụng cho kiểu leaderless.",
        },
        {
          t: "**Sloppy quorum** — Dynamo ghi vào N node khoẻ đầu tiên, không nhất thiết N node \"đúng\".",
          why: "Danh sách ưu tiên của key có thể gồm node đang hỏng, nên Dynamo bỏ qua chúng để luôn ghi được. Các node ghi tạm có thể không nằm trong tập R node mà lần đọc sau hỏi, nên đọc vẫn có thể thấy bản cũ cho tới khi handoff xong.",
        },
        {
          t: "**Hinted handoff** — node thay thế giữ bản ghi kèm gợi ý, rồi trả lại khi node gốc sống lại.",
          why: "Gợi ý ghi rõ node gốc của bản ghi, nên node thay thế biết trả về đâu khi node gốc quay lại.",
        },
      ],
    },
    {
      title: "Giải xung đột khi nhiều nơi cùng ghi",
      points: [
        {
          t: "**LWW** (last-writer-wins) — giữ bản có timestamp lớn hơn.",
          why: "LWW gọn nhưng âm thầm bỏ ghi: hai lần ghi đồng thời không có cái nào thật sự \"sau\", timestamp chỉ chọn theo đồng hồ từng máy (vốn lệch nhau).",
        },
        {
          t: "**Vector clock** — phát hiện hai phiên bản ghi đồng thời và trả cả hai cho app gộp.",
          why: "Vector clock là danh sách cặp (node, bộ đếm) nên biết hai bản có quan hệ trước–sau hay đồng thời; đổi lại đẩy việc gộp sang app. Ví dụ là giỏ hàng của Dynamo.",
        },
        {
          t: "**CRDT** — kiểu dữ liệu tự gộp được mà không cần chọn bản thắng.",
          why: "Mọi bản sao áp các thay đổi theo thứ tự bất kỳ vẫn hội tụ về cùng một giá trị, nên không cần app can thiệp.",
        },
      ],
    },
    {
      title: "Replication không thay backup",
      points: [
        {
          t: "**Thay đổi sai cũng được replicate** — lệnh `DELETE` nhầm hay migration hỏng đến mọi bản sao trong vài trăm mili giây.",
          why: "Replication sao chép **mọi** thay đổi, kể cả thay đổi sai, nên nó bảo vệ khỏi hỏng máy chứ không khỏi hỏng dữ liệu. Muốn quay về trạng thái trước sự cố cần backup kèm WAL archive (point-in-time recovery).",
        },
      ],
    },
  ],
  table2Title: "Các công nghệ đã học replicate thế nào",
  table2: {
    head: ["Công nghệ", "Cách replicate", "Điều cần nhớ"],
    rows: [
      {
        cells: [
          "PostgreSQL",
          "Single-leader, streaming WAL, mặc định bất đồng bộ.",
          "`synchronous_commit` chọn mức chờ; failover cần công cụ ngoài.",
        ],
        why: "Standby có thể nhận query đọc (hot standby), nên replica vừa làm bản sao vừa scale đọc.",
      },
      {
        cells: [
          "Kafka",
          "Một leader mỗi partition cùng tập ISR.",
          "Commit khi mọi replica trong ISR đã có; `min.insync.replicas` chỉ tác dụng với `acks=all`.",
        ],
        why: "Kafka không dùng quorum đa số: đa số cần 2f+1 bản để chịu f lỗi, còn ISR chỉ cần f+1 bản. Đổi lại, một replica chậm trong ISR làm chậm commit. Khi mọi replica chết, Kafka mặc định chờ một replica trong ISR quay lại thay vì bầu replica lệch (`unclean.leader.election.enable`). Đó là chọn consistency hơn availability (https://kafka.apache.org/44/design/design/#replication).",
      },
      {
        cells: [
          "Redis",
          "Master–replica bất đồng bộ.",
          "`WAIT n timeout` chờ n replica nhận ghi, nhưng không cho strong consistency.",
        ],
        why: "Tài liệu `WAIT` nói rõ: failover qua Sentinel hay Cluster chỉ cố gắng chọn replica tốt nhất, nên vẫn có thể mất một ghi đã được replicate đồng bộ tới nhiều replica (https://redis.io/docs/latest/commands/wait/).",
      },
      {
        cells: [
          "Cassandra (kế thừa Dynamo)",
          "N bản sao theo consistent hashing; mọi replica nhận ghi cho key nó giữ.",
          "Chọn `ONE`, `QUORUM` hay `ALL` mỗi thao tác; xung đột giải bằng LWW.",
        ],
        why: "Ghi luôn được gửi tới **mọi** replica; consistency level chỉ quyết định coordinator chờ bao nhiêu phản hồi. Tập đọc và tập ghi giao nhau thì mọi ghi đã xác nhận đều thấy được ở lần đọc sau. Mỗi thay đổi mang timestamp và bản mới nhất thắng, nên đúng đắn phụ thuộc đồng hồ các máy được đồng bộ (https://cassandra.apache.org/doc/latest/cassandra/architecture/dynamo.html).",
      },
    ],
  },
  tips: [
    {
      t: "Vẽ \"Primary + 2 Read Replica\" thì nói: đồng bộ hay không, failover mất bao nhiêu dữ liệu, luồng read-your-writes đọc ở đâu.",
      why: "Ba câu này là ba câu interviewer sẽ hỏi tiếp. Trả lời trước cho thấy bạn biết replica không miễn phí: nó đổi độ trễ ghi hoặc độ tươi của dữ liệu.",
    },
    {
      t: "Hệ lớn dùng cả hai: replication cho **fault tolerance và scale đọc**, sharding cho **scale ghi và dung lượng**.",
      why: "Thêm replica không giúp ghi vì mọi ghi vẫn qua một leader. Nhầm hai thứ này là lỗi phổ biến khi interviewer hỏi \"ghi tăng 10 lần thì sao\".",
    },
  ],
  cards: [
    [
      "Bất đồng bộ và leader chết: dữ liệu nào mất?",
      "Commit đã ack nhưng chưa sang follower lên làm leader. Giảm bằng ít nhất một standby đồng bộ.",
    ],
    [
      "Split brain là gì, chặn thế nào?",
      "Leader cũ bị cô lập vẫn nhận ghi. Chặn bằng STONITH/fencing hoặc chỉ leader có đa số công nhận được ghi.",
    ],
    [
      "Có replica ở 3 AZ rồi, cần backup không?",
      "Có. Xoá nhầm hay migration hỏng cũng được replicate. Backup + WAL archive mới quay về trước sự cố.",
    ],
  ],
  related: ["cap", "split-brain", "kafka-acks", "redis-cluster", "redlock"],
});
