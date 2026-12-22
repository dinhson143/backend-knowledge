BK.topic({
  id: "consensus",
  track: "sd",
  section: "sd-core",
  title: "Consensus & Leader Election",
  goal: "Giải thích Raft, lease, fencing và vì sao cluster cần đa số",
  needs: ["dist-lock"],
  tldr: {
    t: "**Consensus**: các node thống nhất một giá trị dù có node chết. Raft, Paxos dùng **quorum đa số**, nên 5 node chịu được 2 node chết.",
    why: "Hai tập đa số luôn có một node chung, node đó chặn quyết định trái ngược. Hai nửa (2 trên 4) thì có thể mỗi bên tự quyết.",
  },
  story: {
    problem: "Follower tự lên làm leader khi leader im lặng, mạng chập chờn là ra hai leader cùng nhận ghi.",
    idea: "Muốn làm leader phải nhận phiếu của đa số cho một term mới; ghi chỉ commit khi đa số đã lưu.",
    tradeoff: "Mỗi lần ghi tốn round-trip tới đa số; mất đa số thì cluster **ngừng nhận ghi** (chọn C hơn A).",
  },
  diagrams: [
    {
      src: "content/svg/consensus-raft-quorum.svg",
      caption: "Leader chỉ commit entry khi 3 trên 5 node đã lưu, và hai đa số bất kỳ luôn có node chung nên không thể quyết định trái ngược.",
      source: "https://raft.github.io/raft.pdf",
    },
  ],
  table: {
    head: ["Số node", "Quorum (đa số)", "Chịu được node chết", "Ghi chú"],
    rows: [
      ["1", "1", "0", "Không phải cluster"],
      { cells: ["2", "2", "0", "Kém hơn 1 node: thêm chỗ hỏng mà không chịu thêm lỗi"], why: "Một node chết là mất đa số. Thêm node thành số chẵn không mua thêm fault tolerance (https://etcd.io/docs/v3.5/faq/)." },
      ["3", "2", "1", "Mức tối thiểu hay dùng"],
      ["4", "3", "1", "Như 3 node nhưng ghi chậm hơn"],
      { cells: ["5", "3", "2", "Raft paper gọi là cỡ điển hình"], why: "Năm server chịu hai lỗi (https://raft.github.io/raft.pdf): một node bảo trì và một node hỏng cùng lúc." },
      { cells: ["7", "4", "3", "etcd khuyên không quá 7"], why: "Mỗi node thêm là thêm một nơi leader phải chờ, trong khi fault tolerance chỉ tăng mỗi hai node." },
    ],
  },
  points: [
    {
      t: "**Raft**: follower, candidate, leader; mỗi term nhiều nhất một leader. Hết **election timeout ngẫu nhiên** (ví dụ 150–300ms) thì ứng cử.",
      why: "Ngẫu nhiên để các node không cùng ứng cử rồi chia phiếu (https://raft.github.io/raft.pdf). etcd mặc định heartbeat `100ms`, election timeout `1000ms`, ít nhất 10 lần RTT (https://etcd.io/docs/v3.5/tuning/). Node bị cô lập cứ hết timeout là tăng term, quay lại có thể buộc leader đang khoẻ bước xuống; etcd bật **Pre-Vote** mặc định để node hỏi thử đa số trước khi tăng term (https://etcd.io/docs/v3.6/op-guide/configuration/).",
    },
    {
      t: "**Log replication** — entry **commit** khi đa số đã lưu, rồi mới áp vào state machine.",
      why: "Mọi node áp cùng chuỗi lệnh theo cùng thứ tự nên state machine giống nhau. Entry đã commit nằm trên ít nhất một node của mọi đa số tương lai, nên leader sau nào cũng gặp nó.",
    },
    {
      t: "**Election restriction** — chỉ bầu cho candidate có log **ít nhất mới bằng** mình. Leader mới luôn có mọi entry đã commit.",
      why: "Thiếu luật này, node bị lạc lâu ngày có thể thắng cử rồi ghi đè dữ liệu đã hứa với client.",
    },
    {
      t: "**Leader có thể đọc cũ** — Raft commit no-op đầu term, hỏi đa số trước khi đọc; lease nhanh nhưng cần đồng hồ lệch có hạn.",
      why: "Leader ở phía thiểu số vẫn tưởng mình là leader và trả dữ liệu cũ, trong khi phía đa số đã bầu leader mới.",
    },
    {
      t: "**Lease + fencing token cho app** — Kubernetes `Lease` hoặc lease TTL trên etcd/ZooKeeper, kèm token tăng nghiêm ngặt do kho lease cấp, như revision etcd.",
      why: "Process giữ lease có thể bị GC pause tới quá hạn rồi tỉnh dậy vẫn ghi, nên kiểm lease ngay trước khi ghi vẫn không đủ. Chỉ khi tài nguyên nhớ token lớn nhất đã thấy và từ chối token nhỏ hơn thì lần ghi muộn đó mới bị chặn. Token bên ZooKeeper và cơ chế chi tiết nằm ở bài Distributed Lock (https://kubernetes.io/docs/concepts/architecture/leases/, https://etcd.io/docs/v3.5/learning/data_model/).",
    },
    {
      t: "**Không tự cài consensus** — dùng etcd (Raft), ZooKeeper, KRaft cho Kafka; mỗi range của CockroachDB là một Raft group.",
      why: "Lỗi chỉ lộ ra ở tổ hợp hiếm của crash và thứ tự tin nhắn, test thông thường không bắt được (https://docs.cockroachlabs.com/docs/stable/architecture/replication-layer).",
    },
    {
      t: "**Đổi thành viên phải qua consensus** — Raft dùng joint consensus; etcd đổi tuần tự từng node.",
      why: "Đổi thẳng 3 lên 5 node thì có lúc đa số cũ (2) và đa số mới (3) rời nhau, bầu ra hai leader (https://etcd.io/docs/v3.5/op-guide/runtime-configuration/).",
    },
  ],
  table2Title: "Consensus dùng ở đâu",
  table2: {
    head: ["Nhu cầu", "Dùng gì", "Vì sao cần consensus"],
    rows: [
      ["Một instance chạy job", "Lease (etcd, ZooKeeper, Kubernetes) + fencing", "Kho lease không cấp cho hai người"],
      ["Kho cấu hình, service discovery", "etcd, ZooKeeper, Consul", "Mọi client đọc cùng phiên bản, có watch"],
      ["Metadata của hệ phân tán", "KRaft (Kafka), etcd (Kubernetes)", "Ai là leader partition phải thống nhất"],
      ["Dữ liệu strong consistency nhiều máy", "DB phân tán, mỗi shard một Raft group", "Ghi commit khi đa số replica lưu"],
      { cells: ["Đếm like, cache, log", "Không cần", "Eventual consistency rẻ hơn nhiều"], why: "Consensus trả bằng latency ghi và mất availability khi mất đa số." },
    ],
  },
  tips: [
    {
      t: "Hỏi chỉ một instance chạy cron: lease trên etcd/ZooKeeper, job **idempotent**, fencing token nếu ghi vào kho chung.",
      why: "Lease chặn hai leader, idempotent chịu leader mới chạy lại, fencing chặn leader cũ ghi muộn.",
    },
  ],
  cards: [
    [
      "Vì sao cần đa số chứ không phải một nửa?",
      "Hai đa số luôn có node chung chặn quyết định trái ngược. Hai nửa (2/4) dễ rời nhau khi cắt mạng, mỗi bên một leader.",
    ],
    [
      "5 node chịu mấy node chết? 6 node?",
      "5 node: đa số 3, chịu 2. 6 node: đa số 4, vẫn chịu 2, mà ghi chờ thêm một node.",
    ],
    [
      "Leader Raft bị cắt khỏi đa số thì sao?",
      "Ghi không commit được. Đọc có thể cũ nếu không hỏi đa số, nên Raft gửi heartbeat tới đa số trước khi trả lời đọc.",
    ],
  ],
  related: ["split-brain", "cap"],
});
