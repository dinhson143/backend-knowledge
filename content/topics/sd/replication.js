BK.topic({
  id: "replication",
  track: "sd",
  section: "sd-core",
  title: "Replication & Failover",
  goal: "Chọn leader–follower, multi-leader hay quorum và xử lý replica lag",
  needs: ["core-db", "cap"],
  tldr: {
    t: "Replication giữ nhiều bản sao để **chịu lỗi** và **scale đọc**. Đồng bộ: an toàn, ghi chậm. Bất đồng bộ (mặc định PostgreSQL): nhanh, nhưng failover có thể mất commit cuối.",
    why: "Mọi đánh đổi đến từ một câu hỏi: leader trả \"ok\" **trước** hay **sau** khi bản sao có thay đổi. Trả trước thì leader chết đúng lúc đó là mất.",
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
  table: {
    head: ["Mô hình", "Ai nhận ghi", "Hợp khi", "Cái giá"],
    rows: [
      {
        cells: ["Single-leader (primary–replica)", "Một leader; follower chỉ đọc", "Mặc định PostgreSQL, MySQL", "Ghi giới hạn một máy; failover rủi ro"],
        why: "Một leader nên mọi ghi có một thứ tự duy nhất, không bao giờ xung đột. Scale ghi thì phải shard, không phải thêm replica.",
      },
      {
        cells: ["Multi-leader", "Mỗi region một leader", "Ghi nhiều region, app offline-first", "Hai nơi sửa cùng bản ghi: xung đột"],
        why: "PostgreSQL logical replication hai chiều (`origin = none`) hiện **luôn áp** thay đổi đến, chỉ ghi nhận `update_origin_differs`; trùng unique key thì dừng replication tới khi sửa tay (https://www.postgresql.org/docs/current/logical-replication-conflicts.html).",
      },
      {
        cells: ["Leaderless (kiểu Dynamo)", "Client ghi vào nhiều node", "Luôn ghi được (Dynamo, Cassandra)", "Đọc hỏi nhiều node; giải bằng version, LWW"],
        why: "Không có leader nên không có failover. Dynamo nhắm \"always writeable\", đẩy giải xung đột sang lúc đọc (https://www.allthingsdistributed.com/2007/10/amazons_dynamo.html).",
      },
    ],
  },
  points: [
    {
      t: "**PostgreSQL** mặc định **bất đồng bộ**, trễ thường dưới 1 giây. Bật đồng bộ bằng `synchronous_standby_names`; `synchronous_commit` chọn mức chờ: `remote_write`, `on` (flush đĩa), `remote_apply` (áp xong).",
      why: "`remote_apply` cho đọc standby thấy ngay nhưng commit chậm hơn nhiều; đặt được theo từng transaction (https://www.postgresql.org/docs/current/runtime-config-wal.html, https://www.postgresql.org/docs/current/warm-standby.html).",
    },
    {
      t: "**Replica lag gây bất thường khi đọc**: sửa xong reload không thấy (vi phạm **read-your-writes**); hai lần đọc rơi vào hai replica làm dữ liệu quay ngược (vi phạm **monotonic reads**).",
      why: "Mỗi replica áp log tới một vị trí khác nhau. Lỗi chỉ hiện khi lag tăng lúc tải cao, nên khó tái hiện (https://jepsen.io/consistency/models/monotonic-reads).",
    },
    {
      t: "**Chữa**: đọc từ leader vài giây sau khi ghi, hoặc chờ replica áp tới LSN của lần ghi. PostgreSQL 19: `pg_current_wal_insert_lsn()` rồi `WAIT FOR LSN '…'` trên standby. Monotonic reads: gắn user vào một replica.",
      why: "Route theo thời gian là đoán, lag vượt ngưỡng là lỗi quay lại. So LSN thì chắc chắn.",
    },
    {
      t: "**Failover**: phát hiện leader chết (timeout heartbeat), chọn follower log mới nhất, chuyển client. PostgreSQL cần công cụ ngoài để làm việc này.",
      why: "Timeout ngắn thì GC pause cũng gây failover; dài thì downtime dài. Bất đồng bộ thì follower mới có thể thiếu commit cuối.",
    },
    {
      t: "**Split brain**: leader cũ bị cô lập vẫn nhận ghi khi leader mới đã lên. PostgreSQL gọi cơ chế tước quyền leader cũ là **STONITH** (https://www.postgresql.org/docs/current/warm-standby-failover.html).",
      why: "Hai lịch sử khác nhau không gộp tự động được. Chặn bằng tắt máy, rút IP, fencing token, hoặc chỉ leader được đa số công nhận mới ghi.",
    },
    {
      t: "**Quorum R + W > N**: ghi thành công khi W node xác nhận, đọc hỏi R node. Dynamo dùng **sloppy quorum** và **hinted handoff** để luôn ghi được.",
      why: "Tập đọc và tập ghi luôn giao nhau một node. Sloppy quorum ghi vào node thay thế nên phá điều kiện này tới khi handoff xong.",
    },
    {
      t: "**Xung đột**: **LWW** đơn giản nhưng âm thầm bỏ ghi; **vector clock** phát hiện ghi đồng thời và trả cả hai cho app gộp (giỏ hàng Dynamo); **CRDT** tự gộp được.",
      why: "Hai ghi đồng thời không cái nào thật sự \"sau\", timestamp chỉ chọn theo đồng hồ lệch nhau.",
    },
  ],
  table2Title: "Các công nghệ đã học replicate thế nào",
  table2: {
    head: ["Công nghệ", "Cách replicate", "Điều cần nhớ"],
    rows: [
      ["PostgreSQL", "Single-leader, streaming WAL, async", "Standby đọc được; failover cần công cụ ngoài"],
      {
        cells: ["Kafka", "Leader mỗi partition + ISR", "Commit khi **mọi** replica ISR có; cần `acks=all`"],
        why: "ISR chỉ cần f+1 bản để chịu f lỗi, đa số cần 2f+1. Mặc định không bầu replica lệch (`unclean.leader.election.enable`) (https://kafka.apache.org/44/design/design/#replication).",
      },
      {
        cells: ["Redis", "Master–replica bất đồng bộ", "`WAIT` **không** cho strong consistency"],
        why: "Failover chỉ cố chọn replica tốt nhất, vẫn có thể mất ghi đã replicate (https://redis.io/docs/latest/commands/wait/).",
      },
      {
        cells: ["Cassandra (kế thừa Dynamo)", "N bản sao theo consistent hashing", "Chọn `ONE`, `QUORUM`, `ALL` mỗi thao tác; LWW"],
        why: "Ghi luôn gửi tới **mọi** replica, consistency level chỉ quyết định chờ bao nhiêu phản hồi. LWW nên phụ thuộc đồng hồ đồng bộ (https://cassandra.apache.org/doc/latest/cassandra/architecture/dynamo.html).",
      },
    ],
  },
  tips: [
    "Vẽ \"Primary + 2 Read Replica\" thì nói luôn: đồng bộ hay không, failover mất tối đa bao nhiêu, luồng nào cần **read-your-writes**.",
    "Replication để **chịu lỗi và scale đọc**, sharding để **scale ghi và dung lượng**. Hệ lớn dùng cả hai.",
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
