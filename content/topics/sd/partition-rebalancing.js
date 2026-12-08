BK.topic({
  id: "partition-rebalancing",
  track: "sd",
  section: "sd-core",
  title: "Partition Rebalancing & Request Routing",
  goal: "Thêm bớt node mà chỉ dời ít dữ liệu và client vẫn tìm đúng partition",
  needs: ["sharding", "consistent-hashing"],
  tldr: {
    t: "**Rebalancing** dời partition sang node khác khi cụm đổi cỡ hoặc dữ liệu lệch. Ba chiến lược: **số partition cố định**, partition động, theo số node. **Request routing** chỉ client tới node đang giữ partition.",
    why: "Cả ba tránh `hash(key) mod N`, nơi N đổi là phần lớn key đổi node; mỗi lần đổi cỡ cụm chỉ một phần dữ liệu phải dời. Chỉ số partition cố định giữ nguyên ánh xạ key → partition, hai cách kia tách partition hoặc cắt lại range. Cách chia ba nhóm theo DDIA chương 6 (Partitioning). Rebalancing ở đây là dời dữ liệu, khác consumer group rebalance của Kafka chỉ chia lại partition cho consumer.",
  },
  story: {
    problem: "Cụm 4 node chia bằng `hash mod N`, thêm node thứ năm thì phần lớn key phải chép sang node khác.",
    idea: "Chia dữ liệu thành nhiều phần nhỏ hơn một node; thêm node thì chỉ dời vài phần và cập nhật bảng partition → node.",
    tradeoff: "Phải chọn số hoặc cỡ partition từ đầu, dời dữ liệu tốn băng thông, và client phải biết bảng định tuyến mới.",
  },
  diagrams: [
    {
      src: "content/svg/partition-rebalancing-slot-move.svg",
      caption: "Redis Cluster dời slot 42 từ A sang B qua bốn bước; client gặp ASK trong lúc chép và MOVED sau khi B nhận quyền.",
      source: "https://redis.io/docs/latest/operate/oss_and_stack/reference/cluster-spec/",
    },
  ],
  table: {
    head: ["Chiến lược", "Cách làm", "Ví dụ", "Trả giá"],
    rows: [
      {
        cells: ["Số partition cố định", "Tạo nhiều partition hơn số node; node mới nhận trọn vài partition.", "Redis Cluster 16384 slot, Elasticsearch `number_of_shards`.", "Chọn sai số lúc đầu thì rất khó đổi."],
        why: "Redis Cluster tính `HASH_SLOT = CRC16(key) mod 16384`, resharding chỉ chuyển slot giữa node (https://redis.io/docs/latest/operate/oss_and_stack/reference/cluster-spec/). Elasticsearch chỉ đặt `index.number_of_shards` lúc tạo index, mặc định 1, tối đa 1024 mỗi index (https://www.elastic.co/guide/en/elasticsearch/reference/current/index-modules.html). Ít partition thì mỗi cái quá lớn để dời, nhiều quá thì tốn chi phí quản lý.",
      },
      {
        cells: ["Partition động", "Partition lệch hoặc đầy thì tách hoặc dời range sang node khác.", "MongoDB balancer, DynamoDB tự thêm partition.", "Dữ liệu mới ít thì ít partition, ghi dồn vào vài node."],
        why: "MongoDB dời range khi chênh lệch giữa hai shard từ ba lần range size trở lên; range size mặc định 128MB nên ngưỡng là 384MB (https://www.mongodb.com/docs/manual/core/sharding-balancer-administration/). DynamoDB thêm partition khi throughput vượt sức partition hiện có hoặc partition đầy, bảng vẫn phục vụ (https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/HowItWorks.Partitions.html).",
      },
      {
        cells: ["Partition theo số node", "Mỗi node giữ một số token; node mới lấy lát nhỏ từ nhiều node.", "Cassandra vnode, `num_tokens` mặc định 16.", "Token gán ngẫu nhiên có thể chia lệch."],
        why: "Node mới nhận lượng dữ liệu gần bằng nhau từ các node khác thay vì một khoảng lớn từ một hàng xóm (https://cassandra.apache.org/doc/latest/cassandra/architecture/dynamo.html). `num_tokens` là số token gán ngẫu nhiên cho mỗi node (https://cassandra.apache.org/doc/latest/cassandra/managing/configuration/cass_yaml_file.html). Ring và vnode: xem Consistent Hashing.",
      },
    ],
  },
  sections: [
    {
      title: "Dời một partition khi vẫn phục vụ",
      intro: "Redis Cluster dời một hash slot từ A sang B qua bốn bước, client không phải dừng.",
      flow: true,
      points: [
        {
          t: "**Đánh dấu hai đầu** — B nhận slot ở trạng thái IMPORTING, A ở trạng thái MIGRATING.",
          why: "Lệnh là `CLUSTER SETSLOT <slot> IMPORTING <A>` gửi B và `CLUSTER SETSLOT <slot> MIGRATING <B>` gửi A. Từ lúc này key mới của slot không còn được tạo ở A (https://redis.io/docs/latest/operate/oss_and_stack/reference/cluster-spec/).",
        },
        {
          t: "**Chép từng lô key** — A chuyển key sang B; key không còn ở A thì A trả `-ASK` trỏ sang B.",
          why: "`MIGRATE` chép key sang B rồi xoá ở A, nên mỗi key chỉ nằm ở một nơi tại mọi thời điểm. `ASK` chỉ áp cho một request: client gửi `ASKING` rồi lệnh sang B, request sau vẫn hỏi A trước.",
        },
        {
          t: "**Chuyển quyền sở hữu** — `CLUSTER SETSLOT <slot> NODE <B>` đưa slot về trạng thái thường, thuộc B.",
          why: "Lệnh gửi cho hai node tham gia và thường gửi luôn cho mọi node khác, khỏi chờ cấu hình lan dần qua gossip.",
        },
        {
          t: "**Client cập nhật bảng** — request tới A nhận `-MOVED`, client ghi slot thuộc B.",
          why: "`MOVED` nghĩa là slot đã đổi chủ hẳn, khác `ASK` chỉ cho một request. Client có thể tải lại cả bảng bằng `CLUSTER SHARDS` vì thường nhiều slot cùng đổi.",
        },
      ],
    },
    {
      title: "Request routing: ai biết partition nằm đâu",
      table: {
        head: ["Cách", "Ai biết partition ở đâu", "Ví dụ"],
        rows: [
          {
            cells: ["Hỏi node bất kỳ", "Node nhận request biết owner và chuyển tiếp tới replica giữ dữ liệu.", "Cassandra coordinator"],
            why: "Coordinator hash partition key ra token range rồi gửi tới replica của range đó; thông tin token lan qua gossip (https://cassandra.apache.org/doc/latest/cassandra/architecture/dynamo.html). Node nhận không giữ dữ liệu thì tốn thêm một hop.",
          },
          {
            cells: ["Routing tier", "Một tầng router cache metadata lấy từ config server.", "MongoDB `mongos`"],
            why: "`mongos` cache metadata của config server rồi gửi query có shard key tới đúng shard; query thiếu shard key thì broadcast tới mọi shard (https://www.mongodb.com/docs/manual/core/sharded-cluster-query-router/).",
          },
          {
            cells: ["Client tự định tuyến", "Client cache bảng partition → node, gửi sai thì được chỉ lại.", "Redis Cluster client"],
            why: "Client gửi thẳng tới đúng node nên không thêm hop và không có router trung gian. Đổi lại mọi client phải dùng driver hiểu cluster và xử lý cả `MOVED` lẫn `ASK`.",
          },
        ],
      },
    },
    {
      title: "Cần nhớ",
      points: [
        {
          t: "**Thêm partition cho Kafka topic** đổi ánh xạ key → partition, message cùng key có thể sang partition khác.",
          why: "Default partitioner dùng `hash(key) % number_of_partitions`, nên thứ tự theo key của dữ liệu cũ không còn giữ. Kafka không hỗ trợ giảm số partition (https://kafka.apache.org/44/operations/basic-kafka-operations/).",
        },
        {
          t: "**Giới hạn tốc độ dời** — dời dữ liệu cạnh tranh băng thông và I/O với traffic thật.",
          why: "MongoDB cho mỗi shard tham gia một migration tại một thời điểm, nên cụm n shard chạy tối đa n/2 migration song song (https://www.mongodb.com/docs/manual/core/sharding-balancer-administration/). DDIA khuyên giữ người duyệt kế hoạch rebalance, vì tự dời đúng lúc một node đang chậm có thể làm cụm quá tải thêm.",
        },
        {
          t: "**Rebalancing không chữa hot key** — partition dời nguyên khối, một key nóng vẫn nằm trên một node.",
          why: "Hot key cần tách ở tầng key như thêm hậu tố hay cache riêng. Xem Scaling Writes.",
        },
      ],
    },
  ],
  tips: [
    "Nói shard key xong thì nói luôn chiến lược rebalancing và cách client tìm partition sau khi dời.",
  ],
  cards: [
    ["Vì sao không dùng `hash(key) mod N` để chọn node?", "N đổi thì phần lớn key đổi node; chia sẵn nhiều partition rồi chỉ dời partition thì key không đổi chỗ."],
    ["`MOVED` khác `ASK` thế nào?", "`MOVED`: slot đổi chủ hẳn, client sửa bảng. `ASK`: slot đang dời, chỉ request này hỏi node mới."],
    ["Ba cách request routing?", "Hỏi node bất kỳ rồi chuyển tiếp, qua routing tier như `mongos`, hoặc client tự cache bảng partition → node."],
  ],
  related: ["redis-cluster", "hash-ring"],
});
