BK.sim({
  id: "kafka-acks",
  title: "acks=1 vs acks=all khi leader chết",
  topics: ["kafka"],
  scenario: "Partition P0 có 3 replica trên 3 broker; producer ghi `order#42` rồi broker leader chết.",
  context: "Message chỉ an toàn khi đã nằm trên broker **sẽ được bầu leader mới**; `acks` là số xác nhận producer chờ trước khi coi lần ghi thành công. Theo dõi dòng chữ dưới mỗi broker: offset cuối broker đó giữ.",
  nodes: [
    { id: "producer", x: 70, y: 165, label: "Producer" },
    { id: "b1", x: 520, y: 50, label: "Broker 1", s: "P0 leader · offset 41" },
    { id: "b2", x: 360, y: 165, label: "Broker 2", s: "P0 follower · 41" },
    { id: "b3", x: 520, y: 290, label: "Broker 3", s: "P0 follower · 41" },
    { id: "consumer", x: 720, y: 165, label: "Consumer" },
  ],
  links: [["b1", "b2"], ["b2", "b3"]],
  h: 360,
  variants: [
    {
      name: "acks=1",
      steps: [
        {
          note: "Producer gửi `order#42` với **acks=1**: chỉ cần leader ghi xong.",
          msgs: [["producer", "b1", "order#42 · acks=1"]],
          set: { b1: "P0 leader · offset 42" },
          detail: "Offset 42 lúc này **chỉ có trên Broker 1**; producer luôn ghi vào leader. Từ Kafka 3.0 mặc định là `acks=all`, nên `acks=1` là lựa chọn phải đặt tay (https://kafka.apache.org/42/configuration/producer-configs/). Broker 2 và 3 vẫn ở 41 vì follower kéo theo từng vòng fetch (vài ms tới vài trăm ms).",
        },
        {
          note: "Leader ack ngay, chưa chờ follower.",
          msgs: [["b1", "producer", "ack offset 42", "ok"]],
          detail: "Producer nhận ack thì báo user thành công và **không bao giờ gửi lại**. Lời hứa đã đưa ra khi dữ liệu mới có **đúng 1 bản**.",
        },
        {
          note: "Leader **chết** trước khi follower kịp kéo offset 42.",
          set: { b1: "💥 down" },
          bad: ["b1"],
          detail: "Kafka mặc định **không fsync** từng message, độ bền dựa vào replication, nên dữ liệu trong page cache mất theo máy. Kể cả đĩa còn, cluster cũng không chờ Broker 1 quay lại.",
        },
        {
          note: "Broker 2 được bầu làm leader mới, log của nó chỉ tới 41.",
          set: { b2: "P0 leader · offset 41" },
          msgs: [["b2", "consumer", "đọc tới 41", "warn"]],
          detail: "Controller (KRaft) thấy Broker 1 mất heartbeat và bầu leader mới trong **ISR**. Từ đây log của Broker 2 là sự thật duy nhất, consumer chỉ thấy tới offset 41.",
        },
        {
          note: "`order#42` đã được ack nhưng **biến mất**.",
          bad: ["b2"],
          lesson: "acks=1 nhanh nhưng mất dữ liệu nếu leader chết ngay sau khi ack.",
          detail: "Broker 1 khởi động lại phải truncate log về 41 cho khớp leader mới, nên bản duy nhất cũng bị xoá. User thấy đặt hàng thành công nhưng hệ thống không có đơn: lỗi **im lặng**, rất khó phát hiện.",
        },
      ],
    },
    {
      name: "acks=all + min.insync=2",
      steps: [
        {
          note: "Producer gửi với **acks=all**; topic có replication.factor=3, min.insync.replicas=2.",
          msgs: [["producer", "b1", "order#42 · acks=all"]],
          set: { b1: "P0 leader · offset 42" },
          detail: "Leader ghi offset 42 rồi **giữ request lại**, chưa trả lời. Với `acks=all`, leader chờ **mọi replica trong ISR** (in-sync replicas, các bản đang theo kịp leader) có message; `min.insync.replicas=2` là số replica in-sync tối thiểu, tính cả leader, để được nhận ghi.",
        },
        {
          note: "Follower kéo dữ liệu từ leader.",
          msgs: [{ par: [["b1", "b2", "replicate 42"], ["b1", "b3", "replicate 42"]] }],
          set: { b2: "P0 follower · 42", b3: "P0 follower · 42" },
          detail: "Follower fetch tiếp từ 43 thì leader biết chúng có 42 và nâng **high watermark** lên 43, message coi như đã commit. Consumer không bao giờ đọc được message chưa commit.",
        },
        {
          note: "Leader chỉ ack khi mọi replica trong ISR đã có offset 42.",
          msgs: [["b1", "producer", "ack offset 42", "ok"]],
          detail: "Lời hứa với producer giờ dựa trên **3 bản sao trên 3 máy**. Cái giá là thêm một vòng replication (vài ms cùng region); throughput vẫn cao nhờ batch và nhiều request song song.",
        },
        {
          note: "Leader chết, Broker 2 lên leader và **vẫn có** offset 42.",
          set: { b1: "💥 down", b2: "P0 leader · 42" },
          msgs: [["b2", "consumer", "order#42", "ok"]],
          good: ["b2"],
          detail: "Kafka chỉ bầu leader **trong ISR** (`unclean.leader.election.enable=false`, mặc định), và mọi replica trong ISR đều có đủ message đã commit. Producer chỉ thấy vài lần retry ngắn trong lúc đổi leader.",
        },
        {
          note: "Chỉ còn 1 replica in-sync nên broker **từ chối ghi**: Kafka chọn không mất dữ liệu thay vì luôn nhận ghi.",
          set: { b3: "💥 down" },
          msgs: [["producer", "b2", "order#43"], ["b2", "producer", "NotEnoughReplicas", "err"]],
          bad: ["b3"],
          lesson: "RF=3, acks=all và min.insync.replicas=2: mất một broker vẫn không mất message đã ack.",
          detail: "Broker 3 cũng chết, ISR còn 1 < 2, nên leader trả `NotEnoughReplicas` cho `order#43`. Đây là chọn **consistency hơn availability** (CP); đọc dữ liệu đã có vẫn bình thường.",
        },
      ],
    },
  ],
});
