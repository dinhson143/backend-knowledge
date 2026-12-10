BK.topic({
  id: "kafka-multi-cluster-replication",
  track: "sd",
  section: "sd-deep",
  title: "Kafka nhiều cluster: MirrorMaker 2",
  goal: "Chép topic giữa hai cluster Kafka, dịch offset consumer và chạy failover, failback",
  needs: ["kafka", "multi-region"],
  tldr: {
    t: "**MirrorMaker 2** chép topic, config, ACL và offset consumer group sang cluster khác, **bất đồng bộ**. Topic chép mang tên `A.orders` để chặn vòng lặp; offset được dịch để consumer đọc tiếp ở cluster mới.",
    why: "MirrorMaker 2 chạy trên Kafka Connect: connector đọc cluster nguồn rồi ghi cluster đích, giữ nguyên số partition (https://kafka.apache.org/44/operations/geo-replication-cross-cluster-data-mirroring/). Vì chép bất đồng bộ, khi region nguồn chết thì các record chưa kịp chép bị kẹt lại ở đó, và offset dịch chỉ gần đúng nên consumer có thể đọc lại vài record.",
  },
  story: {
    problem: "Replication trong một cluster (ISR, `acks=all`) không cứu được khi cả region chứa cluster đó mất.",
    idea: "Chép liên tục sang cluster ở region khác, kèm bảng dịch offset để consumer nối tiếp ở đó.",
    tradeoff: "Mất phần chưa chép kịp (RPO lớn hơn 0), consumer phải xử lý được record trùng, và có thêm một hệ thống phải vận hành.",
  },
  diagrams: [
    {
      src: "content/svg/kafka-multi-cluster-replication.svg",
      caption: "Failover active-passive từ cluster A sang B: chép orders, dịch offset group, chuyển producer, rồi cho consumer đọc A.orders từ offset đã dịch.",
      source: "https://kafka.apache.org/44/operations/geo-replication-cross-cluster-data-mirroring/",
    },
  ],
  sections: [
    {
      title: "Failover active-passive A → B",
      intro: "Bốn bước khớp với sơ đồ. Hai bước đầu chạy liên tục lúc bình thường; hai bước sau là runbook khi region A mất.",
      flow: true,
      points: [
        {
          t: "**Chép dữ liệu** — `MirrorSourceConnector` đọc `orders` ở A và ghi sang `A.orders` ở B, giữ số partition.",
          why: "Luồng chép khai báo dạng `A->B.enabled = true` và chỉ đi một chiều (https://kafka.apache.org/44/operations/geo-replication-cross-cluster-data-mirroring/). Partition giữ nguyên nên thứ tự theo key vẫn đúng trong `A.orders`. Topic mới và partition mới được phát hiện tự động, mặc định mỗi 600 giây (`refresh.topics.interval.seconds`, https://kafka.apache.org/44/configuration/mirrormaker-configs/).",
        },
        {
          t: "**Dịch offset** — `MirrorCheckpointConnector` đổi offset group đã commit ở A thành offset tương ứng trong `A.orders`.",
          why: "Offset hai bên lệch nhau, nên khi chép MirrorMaker 2 ghi các cặp offset nguồn và đích vào topic offset-sync; checkpoint connector dùng chúng để dịch, mặc định mỗi 60 giây (`emit.checkpoints.interval.seconds`). Bật `sync.group.offsets.enabled` (mặc định `false`) thì offset dịch được ghi thẳng vào `__consumer_offsets` của B, chỉ khi group chưa có consumer nào chạy ở B (https://kafka.apache.org/44/configuration/mirrormaker-configs/).",
        },
        {
          t: "**Chuyển producer** — thử dừng producer và consumer ở A, rồi cho producer ghi `orders` local ở B.",
          why: "Region đang lỗi nên lệnh dừng ở A có thể không thành; AWS ghi rõ unplanned failover có thể mất dữ liệu vì chép bất đồng bộ (https://docs.aws.amazon.com/msk/latest/developerguide/msk-replicator-unplanned-failover.html). Dừng hết client ở A để tránh hai nơi cùng ghi khi A sống lại giữa chừng.",
        },
        {
          t: "**Chuyển consumer** — group g ở B đọc `A.orders` từ offset đã dịch; hết lag mới chuyển sang `orders` local.",
          why: "Cần thứ tự thì đọc xong phần chép rồi mới đọc phần mới; không cần thứ tự thì subscribe cả hai bằng wildcard như `.*orders` (https://docs.aws.amazon.com/msk/latest/developerguide/msk-replicator-planned-failover.html). Không bật sync offset thì app tự gọi `RemoteClusterUtils.translateOffsets` rồi `seek()` (https://kafka.apache.org/44/javadoc/org/apache/kafka/connect/mirror/RemoteClusterUtils.html). Nếu consumer khởi động trước khi offset kịp sync, nó dùng `auto.offset.reset` để chọn điểm bắt đầu (https://docs.aws.amazon.com/msk/latest/developerguide/msk-replicator-bidirectional-offset-sync.html).",
        },
      ],
    },
    {
      title: "Cấu hình tối thiểu",
      intro: "File cho chế độ dedicated (MirrorMaker 2 tự chạy cụm Connect riêng), khởi động bằng `bin/connect-mirror-maker.sh`.",
      code: {
        lang: "properties",
        lines: [
          ["clusters = A, B", "alias của cluster, cũng là tiền tố tên topic chép"],
          "A.bootstrap.servers = a1.example:9092",
          "B.bootstrap.servers = b1.example:9092",
          ["A->B.enabled = true", "chỉ một chiều: active-passive"],
          ["A->B.topics = orders.*", "regex chọn topic"],
          ["replication.factor = 3", "mặc định 2 cho topic chép"],
          ["sync.group.offsets.enabled = true", "ghi offset đã dịch vào group ở B"],
          ["tasks.max = 4", "≥ 2 để chia việc cho nhiều instance"],
        ],
      },
      points: [
        {
          t: "**Chạy gần cluster đích** — đọc từ xa, ghi gần; dùng `--clusters B` để instance chỉ ghi vào B.",
          why: "Tài liệu Kafka khuyên đặt MirrorMaker gần cluster đích để giảm độ trễ phía producer (https://kafka.apache.org/44/operations/geo-replication-cross-cluster-data-mirroring/). `--clusters B` báo cho instance rằng B ở gần, nên nó không chép dữ liệu hay gửi cấu hình sang cluster ở xa. Thay đổi cấu hình chỉ có hiệu lực sau khi restart instance.",
        },
        {
          t: "**Topic chép kém bền hơn** — `replication.factor` mặc định 2, và `min.insync.replicas` của topic gốc không được chép.",
          why: "`min.insync.replicas` và `unclean.leader.election.enable` nằm trong `config.properties.exclude` mặc định (https://kafka.apache.org/44/configuration/mirrormaker-configs/). Cluster dự phòng sẽ thành nơi ghi chính sau failover, nên đặt lại hai tham số này ở B cho bằng A.",
        },
      ],
    },
    {
      title: "Đặt tên topic và chặn vòng lặp",
      table: {
        head: ["Cách đặt tên", "Topic `orders` từ A thành", "Chặn vòng lặp", "Chọn khi"],
        rows: [
          {
            cells: ["`DefaultReplicationPolicy` (mặc định)", "`A.orders`", "Có: không chép topic mang tên cluster đích về cluster đó.", "Active-active, hoặc muốn tách dữ liệu chép khỏi dữ liệu local."],
            why: "KIP-382 chặn vòng lặp bằng tiền tố: topic đã có `us-west` trong tên không được chép về `us-west`, nên một alias không xuất hiện hai lần (https://cwiki.apache.org/confluence/display/KAFKA/KIP-382%3A+MirrorMaker+2.0). Dấu tách đổi bằng `replication.policy.separator`, mặc định là dấu chấm.",
          },
          {
            cells: ["`IdentityReplicationPolicy`", "`orders`", "Không: topology phải không có vòng.", "Chép một chiều, di chuyển sang cluster mới."],
            why: "Javadoc ghi MirrorMaker không chặn được vòng lặp với policy này, người vận hành phải tự đảm bảo topology không có chu trình (https://kafka.apache.org/44/javadoc/org/apache/kafka/connect/mirror/IdentityReplicationPolicy.html). Lợi ích là client không phải đổi tên topic khi chuyển cluster.",
          },
          {
            cells: ["MSK Replicator, chế độ Identical", "`orders`", "Có: đánh dấu nguồn trong header `__mskmr` của record.", "Dùng Amazon MSK, muốn giữ tên và cần chép hai chiều."],
            why: "MSK Replicator ghi id cluster và topic nguồn vào header của từng record để không chép ngược về nơi xuất phát (https://docs.aws.amazon.com/msk/latest/developerguide/msk-replicator-topic-naming.html). Chế độ mặc định của nó là Prefixed, giống `DefaultReplicationPolicy`.",
          },
        ],
      },
    },
    {
      title: "Active-passive hay active-active",
      table: {
        head: ["Mô hình", "Luồng chép", "Producer ghi ở", "Consumer đọc"],
        rows: [
          {
            cells: ["Active-passive", "`A->B`", "Chỉ A; B nhận ghi sau failover.", "Ở A; sau failover đọc `A.orders` rồi `orders` ở B."],
            why: "Đơn giản nhất: một nơi ghi nên không có xung đột thứ tự giữa hai region. Active-passive khai báo một luồng `A->B` (https://kafka.apache.org/44/operations/geo-replication-cross-cluster-data-mirroring/). Giá phải trả là B chỉ nằm chờ lúc bình thường và RTO gồm cả thời gian chạy runbook failover.",
          },
          {
            cells: ["Active-active", "`A->B` và `B->A`", "Region gần nhất, vào topic local.", "Topic local cộng topic chép, ví dụ `orders` và `B.orders`."],
            why: "Mỗi bản ghi xuất hiện ở cả hai cluster, nên consumer ở mỗi region thấy toàn bộ dữ liệu (https://cwiki.apache.org/confluence/display/KAFKA/KIP-382%3A+MirrorMaker+2.0). Hai topic là hai log riêng, nên không có thứ tự chung giữa record ghi ở A và ở B. Nghiệp vụ cần thứ tự theo key thì cho mỗi key một region ghi, xem Multi-region & DR.",
          },
        ],
      },
    },
    {
      title: "Failback về A",
      intro: "Các bước theo runbook failback của MSK Replicator cho topic có tiền tố; với MirrorMaker 2, phần chép ngược là luồng `B->A`.",
      flow: true,
      points: [
        {
          t: "**Chép ngược về A** — khi A sống lại, bật luồng `B->A` để đưa dữ liệu ghi ở B trong lúc sự cố về A.",
          why: "Với MSK Replicator, replicator chiều về phải đặt starting position là earliest, nếu không dữ liệu ghi trong thời gian sự cố không được chép về (https://docs.aws.amazon.com/msk/latest/developerguide/msk-replicator-unplanned-failover.html). Luồng chép chỉ đi một chiều, nên chép hai chiều phải khai báo cả hai luồng (https://kafka.apache.org/44/operations/geo-replication-cross-cluster-data-mirroring/).",
        },
        {
          t: "**Chờ lag về 0** — đợi luồng `B->A` chép kịp rồi mới chuyển client.",
          why: "Failback có kế hoạch chỉ không mất dữ liệu khi phần chép ngược đã đuổi kịp; AWS theo dõi bằng metric `MessageLag` (https://docs.aws.amazon.com/msk/latest/developerguide/msk-replicator-failback.html). Với MirrorMaker 2 thì xem `replication-latency-ms` và `record-age-ms` trong nhóm metric `kafka.connect.mirror` (https://kafka.apache.org/44/operations/geo-replication-cross-cluster-data-mirroring/).",
        },
        {
          t: "**Đổi nơi ghi về A** — tắt hết producer và consumer ở B trước, rồi cho producer ghi lại vào A.",
          why: "Dừng trước rồi mới bật để không có lúc hai region cùng nhận ghi cho cùng key; runbook cho topic có tiền tố làm đúng thứ tự này (https://docs.aws.amazon.com/msk/latest/developerguide/msk-replicator-failback.html).",
        },
        {
          t: "**Bật consumer ở A** — đọc `B.orders` (phần ghi lúc sự cố) tới hết lag, rồi mới đọc `orders` local.",
          why: "Cần thứ tự thì đọc hết phần chép trước; không cần thì subscribe cả hai bằng wildcard (https://docs.aws.amazon.com/msk/latest/developerguide/msk-replicator-failback.html). Ở chế độ một chiều (legacy) của MSK Replicator, offset không được dịch chiều về, nên phải tự tính offset hoặc chấp nhận xử lý lại (https://docs.aws.amazon.com/msk/latest/developerguide/msk-replicator-bidirectional-offset-sync.html).",
        },
        {
          t: "**Khôi phục luồng `A->B`** — tắt `B->A` nếu là active-passive, kiểm tra `A->B` vẫn chạy.",
          why: "Active-active thì giữ cả hai luồng. Quên kiểm tra luồng `A->B` thì lần sự cố sau B không có dữ liệu mới (https://docs.aws.amazon.com/msk/latest/developerguide/msk-replicator-failback.html).",
        },
      ],
    },
  ],
  points: [
    {
      t: "**RPO lớn hơn 0** — record đã ack ở A nhưng chưa chép sang B sẽ kẹt ở A tới khi region sống lại.",
      why: "MirrorMaker 2 đọc A và ghi B như một consumer và producer bình thường, nên `acks=all` ở A không chờ B. Theo dõi `replication-latency-ms` để biết RPO thực tế (https://kafka.apache.org/44/operations/geo-replication-cross-cluster-data-mirroring/). Cần RPO bằng 0 thì phải ghi đồng bộ qua region, xem Multi-region & DR.",
    },
    {
      t: "**Consumer phải idempotent** — offset dịch có thể lùi về điểm offset-sync gần nhất, nên một số record được xử lý lại.",
      why: "KIP-382 nói không dịch được mọi offset, chỉ tìm được vị trí an toàn để `seek()` (https://cwiki.apache.org/confluence/display/KAFKA/KIP-382%3A+MirrorMaker+2.0). `offset.lag.max` (mặc định 100) càng lớn thì offset-sync càng thưa và càng nhiều record trùng sau failover (https://kafka.apache.org/44/configuration/mirrormaker-configs/). Cách chống trùng: xem Idempotency.",
    },
    {
      t: "**Exactly-once chỉ cho bước chép** — từ Kafka 3.5, chế độ dedicated bật được `exactly.once.source.support`.",
      why: "Nó chặn record bị ghi hai lần vào `A.orders` khi task chép retry, cần `dedicated.mode.enable.internal.rest = true` và với cụm đang chạy thì bật qua hai vòng restart: `preparing` rồi `enabled` (https://kafka.apache.org/44/operations/geo-replication-cross-cluster-data-mirroring/). Nó không làm offset dịch chính xác hơn, nên consumer vẫn có thể đọc lại sau failover.",
    },
    {
      t: "**Sync bỏ qua group đang chạy** — chạy consumer cùng group ở cả hai cluster thì phải tự dịch offset.",
      why: "`sync.group.offsets.enabled` chỉ ghi khi group không có consumer đang kết nối ở cluster đích, để không ghi đè vị trí của consumer đang chạy (https://kafka.apache.org/44/configuration/mirrormaker-configs/). Lúc đó dùng `RemoteClusterUtils.translateOffsets` đọc checkpoint rồi `seek()`.",
    },
  ],
  tips: [
    "Bị hỏi \"region chết thì Kafka sao\": nói chép bất đồng bộ (RPO lớn hơn 0), dịch offset, consumer idempotent, rồi kể runbook.",
  ],
  cards: [
    [
      "Vì sao `DefaultReplicationPolicy` thêm tiền tố alias vào tên topic chép?",
      "Để tách dữ liệu chép khỏi dữ liệu local và chặn vòng lặp: topic đã mang alias của cluster đích không được chép về đó.",
    ],
    [
      "Sau failover, consumer group g ở B phải subscribe topic nào?",
      "`A.orders` từ offset đã dịch, rồi `orders` local khi hết lag; không cần thứ tự thì subscribe cả hai bằng wildcard.",
    ],
    [
      "Vì sao bật exactly-once cho MirrorMaker 2 vẫn có thể xử lý trùng sau failover?",
      "Exactly-once chỉ áp cho bước chép; offset dịch vẫn có thể lùi về điểm offset-sync gần nhất nên consumer đọc lại vài record.",
    ],
  ],
});
