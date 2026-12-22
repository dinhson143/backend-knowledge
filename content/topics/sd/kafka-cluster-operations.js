BK.topic({
  id: "kafka-cluster-operations",
  track: "sd",
  section: "sd-deep",
  title: "Vận hành cluster Kafka",
  goal: "Thêm broker, cân leader và rolling restart Kafka mà partition không thiếu replica",
  needs: ["kafka", "replication"],
  tldr: {
    t: "Broker mới **không tự nhận partition**: phải chạy `kafka-reassign-partitions.sh` có throttle rồi cân lại leader. Rolling restart đi **từng broker một** và chờ `UnderReplicatedPartitions` về 0 mới sang broker kế.",
    why: "Kafka chỉ chuyển dữ liệu khi người vận hành ra lệnh, nên thêm broker vào cluster đang nóng không giảm tải chút nào cho tới khi reassign xong (https://kafka.apache.org/44/operations/basic-kafka-operations/). Restart broker kế trong lúc partition còn thiếu replica làm ISR co thêm, có thể xuống dưới `min.insync.replicas` và producer `acks=all` bị từ chối ghi.",
  },
  story: {
    problem: "Cluster quá tải, đội thêm hai broker nhưng CPU broker cũ vẫn cao vì broker mới không giữ partition nào.",
    idea: "Chuyển replica sang broker mới theo plan có giới hạn băng thông, rồi trả leader về preferred replica.",
    tradeoff: "Chuyển dữ liệu tốn băng thông mạng và đĩa; throttle thấp thì an toàn hơn nhưng reassign kéo dài.",
  },
  diagrams: [
    {
      src: "content/svg/kafka-cluster-operations.svg",
      caption: "Thêm Broker 4 vào cluster: sáu bước từ lúc broker rỗng đăng ký, qua plan reassign có throttle và replica mới bắt kịp, tới lúc cân lại leader; khớp sáu bước của mục “Thêm broker và chuyển partition”.",
      source: "https://kafka.apache.org/44/operations/basic-kafka-operations/",
    },
  ],
  sections: [
    {
      title: "Thêm broker và chuyển partition",
      intro: "Sáu bước để broker mới thật sự gánh tải. Hai bước đầu chỉ chuẩn bị, dữ liệu bắt đầu chạy từ bước ba.",
      flow: true,
      points: [
        {
          t: "**Thêm broker rỗng** — broker mới đăng ký với controller nhưng chưa giữ partition nào.",
          why: "Tài liệu Kafka nói server mới không tự được gán partition, nên nó không nhận ghi hay đọc cho tới khi có partition chuyển sang (https://kafka.apache.org/44/operations/basic-kafka-operations/). Topic tạo sau đó mới có thể đặt replica lên nó.",
        },
        {
          t: "**Tạo plan và lưu bản cũ** — `--generate` đề xuất assignment mới; lưu assignment hiện tại để rollback.",
          why: "`--generate` nhận danh sách topic (`--topics-to-move-json-file`) và broker đích (`--broker-list`), chỉ in ra plan chứ chưa chuyển gì (https://kafka.apache.org/44/operations/basic-kafka-operations/). Assignment là danh sách broker giữ replica của từng partition. Plan có thể sửa tay trước khi chạy.",
        },
        {
          t: "**Chạy plan có throttle** — `--execute --throttle` bắt đầu chuyển, giới hạn băng thông replication tính theo byte/giây.",
          why: "Không throttle thì việc copy replica tranh băng thông với replication thường và làm follower tụt khỏi ISR. Ví dụ trong tài liệu dùng `--throttle 50000000` (50 MB/s); throttle đặt qua `leader.replication.throttled.rate` và `follower.replication.throttled.rate`, tăng giữa chừng được bằng `--additional` (https://kafka.apache.org/44/operations/basic-kafka-operations/).",
        },
        {
          t: "**Replica mới bắt kịp** — broker mới làm follower, copy hết partition rồi vào ISR; replica cũ bị gỡ và xoá dữ liệu.",
          why: "Đây chính là cơ chế follower kéo log từ leader (xem Kafka chuyên sâu), nên client không bị gián đoạn trong lúc chuyển (https://kafka.apache.org/44/operations/basic-kafka-operations/). Throttle quá thấp thì replica mới có thể không đuổi kịp leader; khi đó tăng throttle.",
        },
        {
          t: "**Verify để gỡ throttle** — `--verify` báo từng partition xong, lỗi hay đang chạy, và gỡ throttle khi xong.",
          why: "Quên chạy `--verify` thì throttle vẫn nằm đó và bóp cả replication thường về sau (https://kafka.apache.org/44/operations/basic-kafka-operations/). Follower bị bóp thì tụt khỏi ISR, và `acks=all` chờ lâu hơn.",
        },
        {
          t: "**Cân lại leader** — preferred leader election đưa leader về broker đứng đầu danh sách replica.",
          why: "Broker đầu danh sách replica là preferred replica, ví dụ replica 1,5,9 thì broker 1 là preferred (https://kafka.apache.org/44/operations/basic-kafka-operations/). Plan đặt broker mới lên đầu mà leader chưa đổi thì broker mới vẫn chỉ nhận replication, chưa nhận request của client.",
        },
      ],
    },
    {
      title: "Rolling restart và nâng cấp",
      intro: "Restart hay nâng cấp phiên bản đều đi lần lượt từng broker để mọi partition luôn còn leader.",
      flow: true,
      points: [
        {
          t: "**Kiểm tra trước** — `UnderReplicatedPartitions` phải bằng 0; khác 0 thì tìm nguyên nhân trước.",
          why: "Confluent yêu cầu cluster khoẻ, không có partition thiếu replica, trước khi rolling restart (https://docs.confluent.io/platform/current/kafka/post-deployment.html). Restart thêm một broker khi ISR đã thiếu có thể làm partition xuống dưới `min.insync.replicas`.",
        },
        {
          t: "**Dừng êm một broker** — controlled shutdown chuyển hết leader đi rồi mới tắt.",
          why: "`controlled.shutdown.enable` mặc định `true` (https://kafka.apache.org/44/configuration/broker-configs/). Dừng êm còn sync log xuống đĩa để lần khởi động sau khỏi phải log recovery; nó chỉ thành công khi mọi partition trên broker còn replica sống ở nơi khác (https://kafka.apache.org/44/operations/basic-kafka-operations/). Không dùng `kill -9`.",
        },
        {
          t: "**Cập nhật rồi khởi động lại** — đổi code hoặc config; broker quay về chỉ làm follower cho mọi partition của nó.",
          why: "Leader đã chuyển sang replica khác lúc tắt, nên broker vừa lên không phục vụ client cho tới khi leader được trả về (https://kafka.apache.org/44/operations/basic-kafka-operations/).",
        },
        {
          t: "**Chờ bắt kịp** — `UnderReplicatedPartitions` quay về 0 rồi mới sang broker kế.",
          why: "Chờ như vậy để lần chuyển leader kế tiếp diễn ra trơn tru: số partition thiếu replica phải về đúng giá trị trước khi restart, tức 0 ở cluster khoẻ (https://docs.confluent.io/platform/current/kafka/post-deployment.html). Bỏ bước này thì hai broker cùng thiếu dữ liệu, và partition có replica trên cả hai có thể không còn đủ ISR để nhận ghi.",
        },
        {
          t: "**Cân leader và lặp lại** — preferred leader election trả leader về, rồi làm broker kế.",
          why: "`auto.leader.rebalance.enable` mặc định `true`, controller kiểm tra phân bố leader mỗi `leader.imbalance.check.interval.seconds`, mặc định 300 giây (https://kafka.apache.org/44/configuration/broker-configs/). Muốn ngay thì chạy `kafka-leader-election.sh --election-type preferred --all-topic-partitions`. Confluent khuyên restart active controller sau cùng để nó không bị chuyển sau mỗi lần restart.",
        },
        {
          t: "**Chốt phiên bản** — khi mọi broker chạy bản mới và ổn, chạy `kafka-features.sh upgrade --release-version`.",
          why: "Đây là bước đổi metadata version của cluster, tách khỏi việc đổi binary (https://kafka.apache.org/44/getting-started/upgrade/). Với 4.3, tài liệu ghi không downgrade được metadata sau bước này, nên chỉ chạy khi đã kiểm chứng hành vi và hiệu năng.",
        },
      ],
    },
    {
      title: "Metric phải theo dõi",
      intro: "Các metric này cho biết partition có đủ replica và leader có chia đều hay không.",
      table: {
        head: ["Metric", "Bình thường", "Lệch nghĩa là"],
        rows: [
          {
            cells: ["`UnderReplicatedPartitions`", "0", "Có partition mà ISR ít hơn số replica."],
            why: "MBean `kafka.server:type=ReplicaManager,name=UnderReplicatedPartitions` (https://kafka.apache.org/44/operations/monitoring/). Khác 0 lúc reassign là bình thường; khác 0 kéo dài lúc bình thường là broker chậm, đĩa đầy hoặc mạng nghẽn.",
          },
          {
            cells: ["`UnderMinIsrPartitionCount`", "0", "Có partition mà ISR ít hơn `min.insync.replicas`; producer `acks=all` bị từ chối."],
            why: "MBean `kafka.server:type=ReplicaManager,name=UnderMinIsrPartitionCount` (https://kafka.apache.org/44/operations/monitoring/). Đây là lúc lỗi đã chạm tới client, nên cảnh báo mức cao hơn `UnderReplicatedPartitions`.",
          },
          {
            cells: ["`OfflinePartitionsCount`", "Không có ngưỡng ghi trong tài liệu", "Số partition offline mà controller thấy."],
            why: "MBean `kafka.controller:type=KafkaController,name=OfflinePartitionsCount` (https://kafka.apache.org/44/operations/monitoring/). Partition offline thì không đọc ghi được; `unclean.leader.election.enable` mặc định `false`, nên Kafka chờ replica trong ISR quay lại thay vì bầu replica có thể thiếu dữ liệu.",
          },
          {
            cells: ["`ActiveControllerCount`", "Tổng cả cluster bằng 1", "Hai controller cùng active hoặc không controller nào active."],
            why: "MBean `kafka.controller:type=KafkaController,name=ActiveControllerCount` (https://kafka.apache.org/44/operations/monitoring/). Mỗi broker báo 1 nếu đang là active controller, ngược lại báo 0; tổng khác 1 nghĩa là quorum metadata có vấn đề, xem Consensus & Leader Election.",
          },
          {
            cells: ["`LeaderCount`, `PartitionCount`", "Gần đều giữa các broker", "Broker gánh nhiều leader hơn sẽ nóng hơn."],
            why: "Hai MBean thuộc `kafka.server:type=ReplicaManager` (https://kafka.apache.org/44/operations/monitoring/). Producer và consumer chỉ nói chuyện với leader, nên lệch leader là lệch tải dù replica chia đều.",
          },
          {
            cells: ["`PreferredReplicaImbalanceCount`", "Không có ngưỡng ghi trong tài liệu", "Số partition có leader không phải preferred replica."],
            why: "MBean `kafka.controller:type=KafkaController,name=PreferredReplicaImbalanceCount` (https://kafka.apache.org/44/operations/monitoring/). Số này tăng sau restart và giảm khi preferred leader election chạy.",
          },
          {
            cells: ["`IsrShrinksPerSec`", "0", "Follower đang tụt khỏi ISR."],
            why: "MBean `kafka.server:type=ReplicaManager,name=IsrShrinksPerSec`; tài liệu chấp nhận tăng khi broker chết, ngoài ra mong đợi 0 (https://kafka.apache.org/44/operations/monitoring/). Follower bị loại khi không bắt kịp leader trong `replica.lag.time.max.ms`, mặc định 30 giây.",
          },
        ],
      },
    },
    {
      title: "Điều dễ làm sai",
      points: [
        {
          t: "**Thêm partition làm key đổi partition** — message cùng key có thể sang partition khác, dữ liệu cũ không chuyển theo.",
          why: "Khi partition được chọn theo `hash(key) % số partition` như partitioner mặc định, đổi số partition là đổi kết quả (https://kafka.apache.org/44/operations/basic-kafka-operations/). Consumer cần thứ tự theo key sẽ thấy message mới đi trước message cũ ở partition khác. Kafka không cho giảm số partition, nên ước lượng đủ từ đầu.",
        },
        {
          t: "**Đặt `broker.rack`** — replica của một partition trải ra `min(số rack, replication factor)` rack.",
          why: "Có rack thì mất một rack hoặc một AZ không mất cả ba replica (https://kafka.apache.org/44/operations/basic-kafka-operations/). Tài liệu khuyên số broker mỗi rack bằng nhau, vì broker ở rack ít broker hơn phải giữ nhiều replica hơn.",
        },
        {
          t: "**KRaft cần đa số controller sống** — chạy 3 hoặc 5 controller, chịu được 1 hoặc 2 controller hỏng.",
          why: "Kafka 4.0 chỉ chạy KRaft, ZooKeeper đã bị bỏ (https://kafka.apache.org/44/getting-started/upgrade/). Quorum 2N + 1 controller chịu N lỗi; combined mode, một process vừa broker vừa controller, không khuyên dùng cho môi trường quan trọng (https://kafka.apache.org/44/operations/kraft/). Thêm controller bằng `kafka-metadata-quorum.sh add-controller`, bớt thì `remove-controller` trước khi tắt.",
        },
        {
          t: "**Cruise Control tự lập plan** — công cụ của LinkedIn đề xuất reassign theo goal và tự chữa lỗi khi bật.",
          why: "Goal gồm rack awareness, giới hạn CPU, đĩa, mạng và độ đều của replica, leader; có thao tác add, remove, demote broker (https://github.com/cruise-control-for-kafka/cruise-control). Tự chữa lỗi (self-healing), ví dụ chuyển replica khỏi broker chết, phải bật riêng cho từng loại anomaly.",
        },
      ],
    },
  ],
  tips: [
    "Bị hỏi “cluster nóng, thêm broker có đỡ không”: chưa, phải reassign có throttle rồi cân leader thì broker vừa thêm mới gánh tải.",
    {
      t: "Rolling restart: từng broker một, controlled shutdown, chờ `UnderReplicatedPartitions` về 0 rồi mới làm broker kế.",
      why: "Mỗi bước giữ cho mọi partition luôn còn leader và đủ ISR để producer `acks=all` ghi được (https://docs.confluent.io/platform/current/kafka/post-deployment.html).",
    },
  ],
  cards: [
    [
      "Reassign xong một tuần, replication giữa các broker vẫn chậm bất thường. Nghi gì đầu tiên?",
      "Throttle chưa được gỡ vì chưa chạy `--verify`. Chạy `--verify` với cùng file plan để xoá throttle.",
    ],
    [
      "Sau rolling restart, một broker giữ phần lớn leader. Vì sao và sửa thế nào?",
      "Leader dồn sang broker còn sống khi từng broker tắt. Chạy preferred leader election hoặc chờ `auto.leader.rebalance.enable` cân lại.",
    ],
    [
      "Topic 6 partition tăng lên 12. Consumer cần thứ tự theo `orderId` gặp gì?",
      "Một số `orderId` sang partition mới, message mới có thể được xử lý trước message cũ còn ở partition cũ.",
    ],
  ],
});
