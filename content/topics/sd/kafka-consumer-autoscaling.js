BK.topic({
  id: "kafka-consumer-autoscaling",
  track: "sd",
  section: "sd-deep",
  title: "Consumer Autoscaling theo Lag",
  goal: "Scale consumer Kafka theo lag bằng KEDA, biết trần số partition và chống scale dao động",
  needs: ["kafka", "eks"],
  tldr: {
    t: "Scale consumer theo **consumer lag**, không theo CPU. **KEDA** đọc lag rồi để HPA chỉnh số pod; số pod bị chặn ở **số partition**, và scale down cần cửa sổ chờ.",
    why: "Lag là số message đang chờ nên báo tải trước khi CPU tăng (xem Kafka chuyên sâu). KEDA tạo một HPA cho workload; KEDA lo 0↔1, HPA lo 1↔N (https://keda.sh/docs/2.18/reference/scaledobject-spec/).",
  },
  story: {
    problem: "Consumer gọi API ngoài nên CPU thấp trong khi lag tăng hàng triệu; HPA theo CPU không thêm pod nào.",
    idea: "Lấy tổng lag của group làm metric, mỗi pod gánh một mức lag mục tiêu, thêm pod khi lag vượt mức.",
    tradeoff: "Mỗi lần thêm hay bớt pod gây rebalance, và vượt số partition thì pod mới ngồi chơi.",
  },
  diagrams: [
    {
      src: "content/svg/kafka-consumer-autoscaling-keda.svg",
      caption: "KEDA đọc tổng lag 4.500 của group, HPA tính ra 15 pod với `lagThreshold` 300, rồi số pod bị cắt ở 12 partition; khớp bốn bước một vòng scale.",
      source: "https://keda.sh/docs/2.18/scalers/apache-kafka/",
    },
  ],
  sections: [
    {
      title: "Một vòng scale bằng KEDA",
      intro: "Bốn bước lặp lại mỗi `pollingInterval`, mặc định 30 giây.",
      flow: true,
      points: [
        {
          t: "**Đọc lag** — KEDA hỏi Kafka tổng lag của consumer group trên topic.",
          why: "`lagThreshold` là mục tiêu cho tổng lag, tức tổng lag mọi partition (https://keda.sh/docs/2.18/scalers/apache-kafka/). `consumerGroup` phải đúng group mà pod đang dùng.",
        },
        {
          t: "**Kích hoạt từ 0** — lag vượt `activationLagThreshold` thì KEDA đưa workload từ 0 lên 1.",
          why: "`activationLagThreshold` mặc định 0 (https://keda.sh/docs/2.18/scalers/apache-kafka/). `minReplicaCount` mặc định 0, nên không đặt thì workload được scale về 0 khi hết lag (https://keda.sh/docs/2.18/reference/scaledobject-spec/).",
        },
        {
          t: "**HPA tính số pod** — số pod bằng tổng lag chia `lagThreshold`, làm tròn lên.",
          why: "`metricType` mặc định `AverageValue` (https://keda.sh/docs/2.18/reference/scaledobject-spec/), là mục tiêu cho trung bình metric trên mọi pod (https://kubernetes.io/docs/reference/kubernetes-api/autoscaling/horizontal-pod-autoscaler-v2/). Vậy tổng lag 1000 với ngưỡng 50 cho 20 pod, trước khi chạm trần.",
        },
        {
          t: "**Cắt ở trần** — số pod không vượt số partition của topic, cũng không vượt `maxReplicaCount`.",
          why: "Đó là mặc định của scaler Kafka; `maxReplicaCount` mặc định 100 (https://keda.sh/docs/2.18/scalers/apache-kafka/, https://keda.sh/docs/2.18/reference/scaledobject-spec/). Mỗi partition chỉ một consumer trong group đọc, nên pod dư không có việc.",
        },
      ],
    },
    {
      title: "Tham số của scaler Kafka",
      table: {
        head: ["Tham số", "Mặc định", "Dùng khi"],
        rows: [
          {
            cells: ["`lagThreshold`", "10", "Đặt bằng số message một pod xử lý kịp trong khoảng chấp nhận được."],
            why: "Ngưỡng quá nhỏ làm mỗi đợt lag nhỏ cũng thêm pod và gây rebalance. Ví dụ trong tài liệu dùng `\"50\"` (https://keda.sh/docs/2.18/scalers/apache-kafka/).",
          },
          {
            cells: ["`allowIdleConsumers`", "`false`", "Đặt `true` khi muốn số pod vượt số partition."],
            why: "Mặc định scaler cắt số pod ở số partition (https://keda.sh/docs/2.18/scalers/apache-kafka/). Trong consumer group thường, pod vượt số partition không nhận partition nào, chỉ chờ sẵn.",
          },
          {
            cells: ["`limitToPartitionsWithLag`", "`false`", "Đặt `true` để số pod không vượt số partition đang có lag."],
            why: "Lag dồn vào vài partition nóng thì thêm pod cho partition không lag là phí (https://keda.sh/docs/2.18/scalers/apache-kafka/).",
          },
          {
            cells: ["`excludePersistentLag`", "`false`", "Đặt `true` để bỏ lag của partition đứng yên giữa hai lần poll."],
            why: "Partition kẹt vì message không xử lý được làm lag tăng mãi, scale thêm pod không giúp gì (https://keda.sh/docs/2.18/scalers/apache-kafka/). Message đó cần retry topic hoặc DLQ, xem Kafka chuyên sâu.",
          },
          {
            cells: ["`offsetResetPolicy`", "`latest`", "Khớp với `auto.offset.reset` của consumer để lag tính đúng."],
            why: "Giá trị nhận `latest` hoặc `earliest` (https://keda.sh/docs/2.18/scalers/apache-kafka/). Partition chưa có offset hợp lệ thì mặc định scaler giữ một consumer cho nó (`scaleToZeroOnInvalidOffset=false`).",
          },
        ],
      },
    },
    {
      title: "Chống scale dao động",
      points: [
        {
          t: "**`cooldownPeriod` chỉ cho về 0** — mặc định 300 giây; scale 1↔N theo `behavior` của HPA.",
          why: "Tài liệu KEDA nói rõ `cooldownPeriod` chỉ áp khi scale về 0 (https://keda.sh/docs/2.18/reference/scaledobject-spec/). Muốn đổi nhịp 1↔N thì đặt `advanced.horizontalPodAutoscalerConfig.behavior`, KEDA chép thẳng vào HPA.",
        },
        {
          t: "**Scale down chờ 300 giây** — HPA lấy số pod cao nhất đã tính trong cửa sổ ổn định.",
          why: "Cửa sổ mặc định 300 giây xấp xỉ rolling maximum, tránh xoá pod rồi tạo lại ngay (https://kubernetes.io/docs/concepts/workloads/autoscaling/horizontal-pod-autoscale/). Mỗi lần bớt pod là một lần rebalance, nên consumer càng cần cửa sổ này.",
        },
        {
          t: "**Scale up ngay** — mặc định không có cửa sổ, mỗi 15 giây tăng gấp đôi hoặc thêm 4 pod.",
          why: "Policy mặc định là 100% hoặc 4 pod mỗi 15 giây, chọn mức lớn hơn (https://kubernetes.io/docs/concepts/workloads/autoscaling/horizontal-pod-autoscale/). Lag tăng vọt thì pod lên nhanh, nhưng mỗi pod mới vẫn kéo theo rebalance.",
        },
        {
          t: "**Giảm giá rebalance** — dùng cooperative rebalancing hoặc protocol KIP-848 để pod cũ không dừng hết.",
          why: "Protocol eager bắt mọi consumer nhả partition mỗi lần group đổi thành viên, nên scale liên tục làm cả group đứng. Protocol mới GA từ Kafka 4.0, thiết kế tăng dần, không còn rào đồng bộ chung cho cả group; client phải đặt `group.protocol=consumer` vì mặc định chưa bật (https://kafka.apache.org/44/operations/consumer-rebalance-protocol/). Chi tiết xem Kafka chuyên sâu.",
        },
      ],
    },
    {
      title: "ScaledObject mẫu",
      code: {
        lang: "yaml",
        lines: [
          "apiVersion: keda.sh/v1alpha1",
          "kind: ScaledObject",
          "metadata:",
          "  name: order-consumer",
          "spec:",
          ["  scaleTargetRef:", "Deployment chạy consumer"],
          "    name: order-consumer",
          "  minReplicaCount: 1",
          ["  maxReplicaCount: 12", "đặt bằng số partition"],
          "  advanced:",
          "    horizontalPodAutoscalerConfig:",
          "      behavior:",
          "        scaleDown:",
          ["          stabilizationWindowSeconds: 600", "chờ lâu hơn mặc định 300"],
          "  triggers:",
          "  - type: kafka",
          "    metadata:",
          "      bootstrapServers: kafka:9092",
          ["      consumerGroup: order-consumer", "đúng group của pod"],
          "      topic: orders",
          ["      lagThreshold: \"500\"", "lag mục tiêu mỗi pod"],
          "      offsetResetPolicy: earliest",
        ],
      },
    },
  ],
  tips: [
    "Bị hỏi scale consumer: nói metric là lag, trần là số partition, scale down có cửa sổ chờ vì mỗi lần đổi gây rebalance.",
  ],
  cards: [
    [
      "Topic 8 partition, lag 10000, ngưỡng 100: KEDA cho bao nhiêu pod?",
      "Tính ra 100 pod nhưng bị cắt còn 8, bằng số partition, nếu không bật `allowIdleConsumers`.",
    ],
    [
      "Vì sao đặt `cooldownPeriod` mà pod vẫn giảm nhanh từ 10 xuống 2?",
      "`cooldownPeriod` chỉ áp khi về 0; giảm 10 xuống 2 do `behavior` của HPA quyết định.",
    ],
    [
      "Vì sao lag một partition tăng mãi mà thêm pod không giảm?",
      "Partition kẹt ở một message lỗi; chỉ một consumer đọc partition đó. Bật `excludePersistentLag` và đẩy message sang DLQ.",
    ],
  ],
});
