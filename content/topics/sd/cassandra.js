BK.topic({
  id: "cassandra",
  track: "sd",
  section: "sd-deep",
  title: "Cassandra Deep Dive",
  goal: "Chọn consistency level, thiết kế bảng theo query và tránh tombstone trong Cassandra",
  needs: ["nosql-data-modeling", "consistent-hashing", "replication"],
  tldr: {
    t: "Cassandra là wide-column store **leaderless**: key hash lên token ring, mỗi node nhận ghi. Chọn **consistency level** cho từng request. Ghi kiểu LSM nên rất nhanh; xoá để lại tombstone.",
    why: "Không có leader nên mất vài node vẫn ghi được. Đổi lại xung đột giải bằng timestamp, và lần xoá cũng phải được chép như lần ghi.",
  },
  diagrams: [
    {
      src: "content/svg/cassandra-ring-write-path.svg",
      caption: "Key hash lên token ring chép tới RF=3 node, consistency level quyết định chờ bao nhiêu; ghi đi qua commit log, memtable rồi SSTable.",
      source: "https://cassandra.apache.org/doc/latest/cassandra/architecture/dynamo.html",
    },
  ],
  story: {
    problem: "Hệ ghi hàng trăm nghìn event mỗi giây trên nhiều datacenter; một primary SQL không chịu nổi, failover làm gián đoạn ghi.",
    idea: "Chia dữ liệu theo hash lên ring, chép RF bản, để client chọn chờ bao nhiêu replica xác nhận.",
    tradeoff: "Không join, không transaction nhiều dòng như SQL; bảng thiết kế theo query, xoá nhiều thì đọc chậm.",
  },
  sections: [
    {
      title: "Ring, replication, consistency level",
      points: [
        {
          t: "**Token ring** — hash partition key ra token, đi theo chiều kim đồng hồ để tìm đủ RF node giữ bản sao.",
          why: "Mỗi node giữ nhiều token (vnode), nên thêm bớt node thì dữ liệu dời đều (https://cassandra.apache.org/doc/latest/cassandra/architecture/dynamo.html). `num_tokens` mặc định 16 (https://cassandra.apache.org/doc/latest/cassandra/managing/configuration/cass_yaml_file.html).",
        },
        {
          t: "**NetworkTopologyStrategy** đặt RF riêng cho từng datacenter và cố rải replica khác rack. `SimpleStrategy` chỉ để thử.",
          why: "Mất một rack hay một datacenter vẫn còn bản sao ở chỗ khác.",
        },
        {
          t: "**Ghi luôn gửi tới mọi replica**; consistency level chỉ quyết định coordinator chờ bao nhiêu replica trả lời.",
          why: "Replica chậm vẫn nhận ghi sau; client chỉ quyết định mình chờ tới đâu.",
        },
        {
          t: "**R + W > RF** thì tập đọc và tập ghi giao nhau, đọc thấy bản đã ack. RF=3 thì QUORUM hai chiều là đủ.",
          why: "QUORUM của 3 là 2; hai lần chọn 2 trong 3 node luôn trùng ít nhất 1 node có bản mới.",
        },
        {
          t: "**Last-write-wins** — mỗi mutation có timestamp, bản mới nhất thắng. Đồng hồ lệch thì lần ghi sau có thể thua.",
          why: "Docs yêu cầu đồng bộ đồng hồ bằng NTP vì tính đúng phụ thuộc vào nó.",
        },
      ],
      table: {
        head: ["Consistency level", "Chờ", "Dùng khi"],
        rows: [
          ["ONE / LOCAL_ONE", "1 replica", "Log, metric; cần nhanh nhất"],
          {
            cells: ["QUORUM", "Đa số tổng replica (n/2 + 1)", "Cần đọc thấy ghi đã ack"],
            why: "Tổng replica gồm cả datacenter khác, nên request có thể phải chờ qua WAN.",
          },
          ["LOCAL_QUORUM", "Đa số trong DC hiện tại", "Mặc định tốt cho multi-DC"],
          ["ALL", "Mọi replica", "Hiếm; một node chết là lỗi"],
        ],
      },
    },
    {
      title: "Đường ghi, đường đọc, sửa lệch",
      points: [
        {
          t: "**Ghi**: append commit log, ghi vào memtable, đầy thì flush ra **SSTable** bất biến.",
          why: "Chỉ append tuần tự, không sửa tại chỗ, nên ghi rất nhanh (https://cassandra.apache.org/doc/latest/cassandra/architecture/storage-engine.html). Cơ chế LSM: xem Storage Engine: B-Tree, LSM, WAL.",
        },
        {
          t: "**Đọc** phải gộp memtable với nhiều SSTable; **Bloom filter** của mỗi SSTable cho bỏ qua file chắc chắn không có key.",
          why: "Một partition có thể nằm rải trên nhiều SSTable cho tới khi compaction gộp lại.",
        },
        {
          t: "**Compaction** gộp SSTable và bỏ bản cũ. Chọn strategy theo tải: size-tiered, leveled, time-window, unified.",
          why: "Time-window hợp dữ liệu time-series có TTL vì cả SSTable hết hạn cùng lúc và bị bỏ nguyên file.",
        },
        {
          t: "Hinted handoff, read repair và **anti-entropy repair** (so Merkle tree) đưa replica lệch về cùng dữ liệu.",
          why: "Hint và read repair chỉ là best-effort; chạy repair định kỳ mới bảo đảm hội tụ. Cơ chế từng lớp: xem Anti-entropy & read repair.",
        },
      ],
    },
    {
      title: "Thiết kế bảng theo query",
      points: [
        {
          t: "**Bắt đầu từ query**, không từ data model: logical model có một bảng cho mỗi query.",
          why: "Cassandra không join được (https://cassandra.apache.org/doc/latest/cassandra/developing/data-modeling/data-modeling_rdbms.html), nên chạy tốt nhất khi denormalize: cùng dữ liệu chép vào nhiều bảng theo từng cách đọc (https://cassandra.apache.org/doc/latest/cassandra/developing/data-modeling/data-modeling_logical.html).",
        },
        {
          t: "**Partition key** quyết định node; **clustering column** quyết định thứ tự trong partition.",
          why: "Query hiệu quả là query chỉ đọc một partition và lấy một dải liên tục theo clustering column.",
        },
        {
          t: "**Bucket** — thêm tháng hay ngày vào partition key để partition không lớn mãi.",
          why: "Giới hạn cứng 2 tỷ cell mỗi partition, nhưng hiệu năng tụt từ rất sớm (https://cassandra.apache.org/doc/latest/cassandra/developing/data-modeling/data-modeling_refining.html).",
        },
      ],
    },
    {
      title: "Ví dụ CQL: tin nhắn của một cuộc chat, chia theo tháng",
      code: {
        lang: "sql",
        lines: [
          "CREATE TABLE messages_by_chat (",
          "  chat_id    uuid,",
          ["  month      text,", "Bucket: mỗi tháng một partition, partition không lớn mãi."],
          "  sent_at    timeuuid,",
          "  sender_id  uuid,",
          "  body       text,",
          ["  PRIMARY KEY ((chat_id, month), sent_at)", "Partition key ghép (chat_id, month); sent_at là clustering column."],
          [") WITH CLUSTERING ORDER BY (sent_at DESC);", "Lưu sẵn mới nhất trước, đọc trang đầu không phải sort."],
          "",
          "SELECT sender_id, body FROM messages_by_chat",
          ["WHERE chat_id = ? AND month = '2026-11'", "Đủ partition key: chỉ chạm một partition."],
          "LIMIT 50;",
        ],
      },
    },
    {
      title: "Tombstone",
      points: [
        {
          t: "**Xoá ghi ra tombstone**, không xoá giá trị ngay; TTL hết hạn cũng thành tombstone.",
          why: "Replica đang chết không nhận được lệnh xoá. Tombstone là bản ghi “đã xoá” để chép sang nó sau (https://cassandra.apache.org/doc/latest/cassandra/managing/operating/compaction/tombstones.html).",
        },
        {
          t: "**`gc_grace_seconds`** mặc định 864000 (10 ngày); hết hạn thì compaction mới được bỏ tombstone.",
          why: "Repair phải chạy trong khoảng này. Node chết lâu hơn mà quay lại thì dữ liệu đã xoá sống lại (zombie) (https://cassandra.apache.org/doc/latest/cassandra/managing/operating/compaction/overview.html). Chu kỳ repair khuyên dùng: xem Anti-entropy & read repair.",
        },
        {
          t: "**Đọc chậm** — query phải quét qua tombstone giữ trong memory. Mặc định cảnh báo ở 1.000, huỷ query ở 100.000 tombstone.",
          why: "Đó là `tombstone_warn_threshold` và `tombstone_failure_threshold` trong `cassandra.yaml`, đặt ra để tránh cạn heap (https://cassandra.apache.org/doc/latest/cassandra/managing/configuration/cass_yaml_file.html).",
        },
        "**Tránh** dùng bảng như queue hoặc xoá lẻ từng dòng trong partition lớn. Thay bằng TTL, time-window compaction hoặc xoá cả partition.",
      ],
    },
  ],
  tips: [
    "Nói consistency level cho từng đường: ghi event `LOCAL_QUORUM`, đọc dashboard `LOCAL_ONE`.",
    "Bị hỏi dùng Cassandra làm queue thì trả lời không: tombstone làm đọc chậm dần, chọn Kafka hoặc SQS.",
  ],
  cards: [
    [
      "Chọn QUORUM hay ONE?",
      "Cần đọc thấy lần ghi đã ack thì QUORUM (R + W > RF). Chấp nhận đọc cũ để nhanh thì ONE.",
    ],
    [
      "Tombstone làm đọc chậm vì sao?",
      "Query phải quét qua mọi tombstone trong dải đọc cho tới khi compaction bỏ chúng sau `gc_grace_seconds`.",
    ],
    [
      "Thiết kế bảng theo query nghĩa là gì?",
      "Liệt kê query trước, mỗi query một bảng có partition key và clustering column khớp nó; chấp nhận chép dữ liệu.",
    ],
  ],
});
