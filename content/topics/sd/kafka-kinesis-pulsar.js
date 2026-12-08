BK.topic({
  id: "kafka-kinesis-pulsar",
  track: "sd",
  section: "sd-deep",
  title: "Kafka, Kinesis hay Pulsar?",
  goal: "So sánh cách lưu, đơn vị song song, giữ dữ liệu của ba log bền để chọn đúng",
  needs: ["kafka"],
  tldr: {
    t: "Cả ba là **log bền chia nhỏ** để đọc ghi song song. Kafka giữ log trên đĩa broker, Kinesis là shard do AWS vận hành, Pulsar **tách broker khỏi lưu trữ** BookKeeper.",
    why: "Kafka chia topic thành partition rải trên broker, không xoá event sau khi đọc mà giữ theo retention của topic (https://kafka.apache.org/43/getting-started/introduction/). Kinesis Data Streams là tập shard, mỗi shard là một chuỗi record có sequence number (https://docs.aws.amazon.com/streams/latest/dev/key-concepts.html). Pulsar broker là thành phần stateless; message lưu bền trên bookie của Apache BookKeeper (https://pulsar.apache.org/docs/next/concepts-architecture-overview/).",
  },
  story: {
    problem: "Team chọn stream theo thói quen, rồi vấp giới hạn throughput mỗi shard hoặc retention quá ngắn để replay.",
    idea: "So ba hệ theo cùng tiêu chí: đơn vị song song, nơi lưu, thứ tự, retention, kiểu consumer.",
    tradeoff: "Managed thì bớt vận hành nhưng chịu quota cố định; tự chạy thì linh hoạt nhưng phải nuôi cluster.",
  },
  diagrams: [
    {
      src: "content/svg/kafka-kinesis-pulsar-storage.svg",
      caption: "Kafka giữ partition trên đĩa broker, Kinesis chia stream thành shard có quota cứng do AWS vận hành, Pulsar tách broker phục vụ khỏi bookie giữ dữ liệu.",
      source: "https://pulsar.apache.org/docs/next/concepts-architecture-overview/",
    },
  ],
  table: {
    head: ["Tiêu chí", "Kafka", "Kinesis Data Streams", "Pulsar"],
    rows: [
      {
        cells: ["Đơn vị song song", "Partition của topic.", "Shard của stream.", "Partition; partitioned topic là N topic nội bộ."],
        why: "Pulsar cài partitioned topic thành N topic nội bộ, N là số partition, và nhiều broker cùng phục vụ (https://pulsar.apache.org/docs/next/concepts-messaging/). Kinesis băm partition key bằng MD5 thành số 128 bit rồi gán vào shard theo dải hash key (https://docs.aws.amazon.com/streams/latest/dev/key-concepts.html).",
      },
      {
        cells: ["Nơi lưu", "Log segment trên đĩa broker, replicate sang follower.", "AWS quản lý, bạn không thấy server.", "Bookie của BookKeeper; broker không giữ dữ liệu."],
        why: "Kafka replicate theo từng topic-partition, RF=3 là cấu hình production phổ biến (https://kafka.apache.org/43/getting-started/introduction/). Pulsar lưu mỗi topic thành một managed ledger gồm nhiều ledger BookKeeper; mỗi ledger chỉ có một writer và entry được replicate sang nhiều bookie (https://pulsar.apache.org/docs/next/concepts-architecture-overview/).",
      },
      {
        cells: ["Thứ tự", "Trong một partition.", "Trong một shard.", "Trong một partition; Key_Shared giữ theo key."],
        why: "Kinesis: mỗi shard chỉ có một stream consumer instance đọc tại một thời điểm, nhờ đó giữ thứ tự record trong shard (https://docs.aws.amazon.com/streams/latest/dev/key-concepts.html). Pulsar Key_Shared cho nhiều consumer cùng subscription nhưng message cùng key luôn tới cùng consumer (https://pulsar.apache.org/docs/next/concepts-messaging/).",
      },
      {
        cells: ["Giữ dữ liệu", "Theo retention của topic, đọc xong không xoá.", "Mặc định 24 giờ, tối đa 365 ngày.", "Xoá khi mọi subscription đã ack, trừ khi đặt retention."],
        why: "Kinesis đổi retention bằng `IncreaseStreamRetentionPeriod` tới 8760 giờ (https://docs.aws.amazon.com/streams/latest/dev/kinesis-extended-retention.html). Pulsar mặc định xoá message đã được mọi subscription ack; message chưa ack nằm trong backlog; retention policy giữ lại cả message đã ack (https://pulsar.apache.org/docs/next/concepts-messaging/).",
      },
      {
        cells: ["Throughput một đơn vị", "Tuỳ phần cứng broker, không có quota cố định.", "Ghi 1 MB/s hoặc 1.000 record/s; đọc 2 MB/s.", "Tuỳ phần cứng broker và bookie."],
        why: "Quota Kinesis tính trên mỗi shard ở provisioned mode; đọc còn bị giới hạn 5 lần `GetRecords` mỗi giây mỗi shard (https://docs.aws.amazon.com/streams/latest/dev/key-concepts.html). On-demand mode tự scale số shard; trần throughput của stream khác nhau theo Region (https://docs.aws.amazon.com/streams/latest/dev/service-sizes-and-limits.html).",
      },
      {
        cells: ["Nhiều consumer đọc", "Consumer group pull, mỗi group đọc độc lập.", "Shared fan-out chia 2 MB/s; enhanced fan-out riêng; queue ack từng record.", "Subscription: Exclusive, Failover, Shared, Key_Shared."],
        why: "Kinesis enhanced fan-out đẩy record qua HTTP/2 bằng `SubscribeToShard`, mỗi consumer đăng ký nhận tới 2 MB/s mỗi shard; trễ trung bình khoảng 70 ms so với khoảng 200 ms khi pull một consumer (https://docs.aws.amazon.com/streams/latest/dev/enhanced-consumers.html). Kinesis queue (chỉ ở On-demand) giao từng record cho queue consumer, giao lại record chưa ack, quá `MaxReceiveCount` thì chuyển dead-letter (https://docs.aws.amazon.com/streams/latest/dev/key-concepts.html). Pulsar Shared chia message round-robin cho nhiều consumer, tức là hành vi queue (https://pulsar.apache.org/docs/next/concepts-messaging/).",
      },
      {
        cells: ["Tiered storage", "Có: segment cũ lên remote storage; không hỗ trợ compacted topic.", "Không có tier; muốn giữ lâu thì giao sang S3.", "Offload segment đã sealed sang S3, GCS, Azure, filesystem."],
        why: "Kafka bật bằng `remote.log.storage.system.enable` ở broker và `remote.storage.enable` ở topic; `local.retention.ms` là thời gian log nằm ở đĩa local (https://kafka.apache.org/43/operations/tiered-storage/). Kinesis có data delivery sang S3 cho lưu lâu dài và replay, chỉ ở On-demand (https://docs.aws.amazon.com/streams/latest/dev/service-sizes-and-limits.html). Pulsar chỉ ghi vào segment cuối, segment trước đã sealed nên copy được; client đọc backlog như cũ (https://pulsar.apache.org/docs/next/tiered-storage-overview/).",
      },
    ],
  },
  sections: [
    {
      title: "Khác biệt cần nói được khi phỏng vấn",
      points: [
        {
          t: "**Kafka gắn dữ liệu với broker**: partition nằm trên đĩa của broker leader và các follower.",
          why: "Partition rải topic qua nhiều broker để client đọc ghi song song (https://kafka.apache.org/43/getting-started/introduction/). Vì dữ liệu nằm trên đĩa broker, thêm broker mới cần dời partition sang thì mới chia tải; đây là suy luận từ mô hình lưu, chi tiết xem Kafka chuyên sâu.",
        },
        {
          t: "**Broker Pulsar không giữ dữ liệu**: tầng phục vụ tách khỏi tầng lưu, bookie giữ ledger.",
          why: "Broker phục vụ producer, consumer và lookup topic; dữ liệu và cả cursor của subscription nằm trong BookKeeper (https://pulsar.apache.org/docs/next/concepts-architecture-overview/). Cái giá là thêm một hệ phải vận hành bên cạnh broker và metadata store.",
        },
        {
          t: "**Kinesis đặt quota cứng mỗi shard**: tính số shard từ throughput ghi và đọc, không từ số máy.",
          why: "Ví dụ ghi 5 MB/s cần ít nhất 5 shard ở provisioned mode vì mỗi shard nhận 1 MB/s (https://docs.aws.amazon.com/streams/latest/dev/key-concepts.html). Đổi số shard bằng `UpdateShardCount`, `SplitShard`, `MergeShards`, chỉ áp cho provisioned (https://docs.aws.amazon.com/streams/latest/dev/service-sizes-and-limits.html).",
        },
        {
          t: "**Pulsar có sẵn multi-tenancy và geo-replication**: topic đặt tên `persistent://tenant/namespace/topic`.",
          why: "Tenant là đơn vị cấp capacity và áp authn/authz; policy đặt ở namespace áp cho mọi topic trong đó (https://pulsar.apache.org/docs/next/concepts-multi-tenancy/). Geo-replication chạy bất đồng bộ: message lưu ở cluster local trước, broker đẩy sang cluster khác sau (https://pulsar.apache.org/docs/next/concepts-replication/).",
        },
        {
          t: "**Kinesis giới hạn consumer đăng ký**: 20 mỗi stream ở provisioned và On-demand Standard.",
          why: "On-demand Advantage cho tới 50; enhanced fan-out consumer và queue (lớp giao từng record có ack, chỉ ở On-demand) cùng tính vào giới hạn này (https://docs.aws.amazon.com/streams/latest/dev/service-sizes-and-limits.html). Thiết kế có hàng chục team cùng đọc một stream thì phải tính trước con số này.",
        },
      ],
    },
    {
      title: "Khi nào chọn",
      intro: "Cột \"Chọn khi\" là suy luận từ các thuộc tính ở bảng trên, không phải khuyến nghị của nhà cung cấp.",
      table: {
        head: ["Hệ", "Chọn khi", "Tránh khi"],
        rows: [
          {
            cells: ["Kafka", "Cần Kafka Connect, Kafka Streams, compaction, hoặc chạy ngoài AWS.", "Team không muốn vận hành cluster và không có bản managed."],
            why: "Kafka có năm API lõi: Admin, Producer, Consumer, Kafka Streams, Kafka Connect (https://kafka.apache.org/43/getting-started/introduction/). Log compaction và tiered storage chưa dùng chung được cho một topic (https://kafka.apache.org/43/operations/tiered-storage/).",
          },
          {
            cells: ["Kinesis", "Đã chạy trên AWS, tải ước lượng được theo shard, không muốn vận hành.", "Cần retention quá 365 ngày ngay trong stream, hoặc nhiều consumer đăng ký."],
            why: "Kinesis tự scale ở on-demand mode và tính capacity theo shard ở provisioned mode (https://docs.aws.amazon.com/streams/latest/dev/key-concepts.html). Retention tối đa 8760 giờ và số consumer đăng ký có trần (https://docs.aws.amazon.com/streams/latest/dev/service-sizes-and-limits.html).",
          },
          {
            cells: ["Pulsar", "Nhiều tenant cần cách ly, cần geo-replication sẵn có giữa cluster.", "Team nhỏ, không đủ người vận hành broker, bookie và metadata store."],
            why: "Tenant là đơn vị cấp capacity và áp authn/authz (https://pulsar.apache.org/docs/next/concepts-multi-tenancy/); geo-replication là cơ chế có sẵn (https://pulsar.apache.org/docs/next/concepts-replication/). Queue lẫn stream trên một hệ không còn là khác biệt riêng, vì Kinesis On-demand cũng có queue. Kiến trúc gồm broker, BookKeeper và metadata store, nên nhiều thành phần hơn (https://pulsar.apache.org/docs/next/concepts-architecture-overview/).",
          },
        ],
      },
    },
  ],
  tips: [
    { t: "Phỏng vấn: chọn Kafka là mặc định an toàn, nhưng nói rõ một lý do có thể đổi sang Kinesis hoặc Pulsar.", why: "Ví dụ: hệ đã nằm trọn trên AWS và team không muốn vận hành cluster thì Kinesis; nhiều tenant cần cách ly và geo-replication thì Pulsar." },
  ],
  cards: [
    ["Pulsar lưu message ở đâu, broker giữ gì?", "Message và cursor của subscription lưu trên bookie của BookKeeper; broker stateless, chỉ phục vụ producer, consumer và lookup topic."],
    ["Stream Kinesis cần ghi 5 MB/s ở provisioned mode thì cần bao nhiêu shard?", "Ít nhất 5 shard, vì mỗi shard nhận tối đa 1 MB/s hoặc 1.000 record/s khi ghi."],
    ["Bật Kafka tiered storage cho compacted topic được không?", "Không. Tài liệu Kafka liệt kê compacted topic là giới hạn của tiered storage."],
  ],
});
