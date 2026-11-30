BK.topic({
  id: "pattern-scaling-writes",
  track: "sd",
  section: "sd-patterns",
  title: "Scaling Writes",
  goal: "Chia tải ghi bằng shard key, store hợp ghi, batching và giảm số lần ghi",
  needs: ["core-db", "sharding", "consistent-hashing"],
  tldr: {
    t: "Ghi vượt sức một máy thì làm bốn việc: **chia** (shard key tốt), chọn store hợp ghi (LSM), gom (batch), **ghi ít đi** (pre-aggregate).",
    why: "Mọi ghi phải qua leader của dữ liệu đó, nên thêm replica không tăng sức ghi.",
  },
  story: {
    problem: "Hệ đếm click nhận hàng chục nghìn ghi mỗi giây, primary nghẽn disk dù replica đọc vẫn rảnh.",
    idea: "Trải ghi ra nhiều shard, gom nhiều ghi nhỏ thành ít ghi lớn, và bỏ những ghi không cần lưu từng cái.",
    tradeoff: "Query xuyên shard đắt, batch thêm độ trễ và có thể mất dữ liệu đang nằm trong buffer.",
  },
  diagrams: [
    {
      src: "content/svg/pattern-scaling-writes-suffix.svg",
      caption: "Key nóng thêm hậu tố .1 tới .200 trải ghi ra nhiều partition, còn đọc cả ngày phải query đủ 200 key rồi gộp.",
      source: "https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/bp-partition-key-sharding.html",
    },
  ],
  table: {
    head: ["Cách", "Giải gì", "Trả giá"],
    rows: [
      {
        cells: ["Sharding theo shard key", "Một máy không đủ IOPS", "Query không có key phải hỏi mọi shard"],
        why: "Chọn key theo access pattern ghi chính và độ phân tán, chi tiết ở Sharding & Partitioning.",
      },
      {
        cells: ["Store LSM (Cassandra)", "Ghi ngẫu nhiên chậm trên B-Tree", "Đọc nhiều file, compaction"],
        why: "Ghi vào commit log và memtable rồi flush thành SSTable bất biến, nên disk chỉ ghi tuần tự (https://cassandra.apache.org/doc/latest/cassandra/architecture/storage-engine.html).",
      },
      {
        cells: ["Batching, buffer", "Quá nhiều ghi nhỏ", "Thêm độ trễ, mất buffer khi chết"],
        why: "Chi phí cố định của một request chia cho nhiều bản ghi. Buffer bền thì đặt trong queue (xem Message Queue ở giai đoạn sau).",
      },
      {
        cells: ["Pre-aggregate", "Lưu từng event chỉ để đếm", "Mất chi tiết từng event"],
        why: "Cộng dồn trong RAM rồi ghi một dòng mỗi khoảng thời gian, nên số lần ghi theo số key thay vì số event.",
      },
      {
        cells: ["Write sharding (hậu tố)", "Một key nhận quá nhiều ghi", "Đọc phải gộp mọi hậu tố"],
        why: "Thêm hậu tố `.1` tới `.200` vào key nóng trải ghi ra nhiều partition; đọc cả ngày phải query đủ 200 key rồi gộp (https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/bp-partition-key-sharding.html).",
      },
    ],
  },
  points: [
    {
      t: "Ước lượng trước: tổng ghi mỗi giây chia cho sức một máy ra số shard. Không có con số thì không cần shard.",
      why: "Sharding khó gỡ và làm mọi query xuyên shard đắt hơn. Interviewer muốn thấy lý do định lượng.",
    },
    {
      t: "**Hot partition**: shard key tốt về tổng thể vẫn có một key nóng, như bài viết viral hay ngày hôm nay.",
      why: "Mỗi partition DynamoDB tối đa 1.000 write unit và 3.000 read unit mỗi giây, nên một key nóng chạm trần dù bảng còn dư (https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/bp-partition-key-design.html).",
    },
    {
      t: "Shard key theo thời gian (`created_at`) dồn mọi ghi mới vào shard cuối. Thêm hash hoặc id người dùng vào key.",
      why: "Range theo thời gian giữ thứ tự nhưng chỉ shard mới nhất nhận ghi, các shard cũ đứng yên.",
    },
    {
      t: "Batch ở client hoặc producer: gom theo kích thước hoặc thời gian, cái nào tới trước thì gửi.",
      why: "Producer Kafka mặc định gom tới `batch.size` 16384 byte và chờ `linger.ms` 5 ms (https://kafka.apache.org/44/configuration/producer-configs/).",
    },
    {
      t: "Hỏi lại yêu cầu: số view có cần chính xác từng lần không? Cho phép xấp xỉ thì đếm trong RAM rồi flush định kỳ.",
      why: "Ghi ít đi là cách scale rẻ nhất. Mất vài giây số liệu khi node chết thường chấp nhận được với số đếm.",
    },
    "Ghi đột biến ngắn thì đệm qua queue để DB ghi đều tốc độ; ghi cao liên tục thì phải shard, queue chỉ dời nghẽn.",
  ],
  table2Title: "Chọn theo dạng tải ghi",
  table2: {
    head: ["Dạng tải", "Cách hợp", "Vì sao"],
    rows: [
      ["Đều, cao, vượt một máy", "Sharding", "Cần thêm sức ghi thật"],
      ["Append nhiều, ít sửa", "Store LSM", "Ghi tuần tự, nén về sau"],
      ["Đếm, thống kê", "Pre-aggregate", "Chỉ cần tổng, không cần event"],
      ["Đột biến theo giờ", "Queue + worker ghi đều", "Hấp thụ đỉnh, DB không quá tải"],
      ["Một key cực nóng", "Write sharding hậu tố", "Trải key ra nhiều partition"],
    ],
  },
  tips: [
    "Nói rõ shard key, ví dụ query chính đi trúng một shard, và query nào phải scatter-gather.",
    "Được hỏi thêm replica có giúp ghi không: không, replica chỉ nhận lại mọi ghi của leader.",
  ],
  cards: [
    ["Vì sao read replica không giúp tải ghi?", "Mọi ghi vẫn qua leader, và replica phải áp lại từng ghi đó. Thêm replica còn thêm việc chép."],
    ["Write sharding bằng hậu tố trả giá gì?", "Đọc theo key gốc phải query mọi hậu tố rồi gộp kết quả ở ứng dụng."],
    ["Khi nào queue không giải được tải ghi?", "Khi ghi cao liên tục. Queue chỉ hấp thụ đỉnh ngắn; ghi đều vượt sức DB thì backlog tăng mãi."],
  ],
  related: ["hash-ring", "redis-cluster"],
});
