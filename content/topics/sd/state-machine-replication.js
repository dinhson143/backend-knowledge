BK.topic({
  id: "state-machine-replication",
  track: "sd",
  section: "sd-core",
  title: "State Machine Replication",
  goal: "Giải thích vì sao log có thứ tự và state machine deterministic giữ replica giống nhau",
  needs: ["replication", "linearizability"],
  tldr: {
    t: "**State machine replication** (SMR): mọi replica bắt đầu cùng trạng thái, áp **cùng chuỗi lệnh theo cùng thứ tự**, và state machine **deterministic**, nên ra cùng trạng thái. Consensus giữ log thống nhất.",
    why: "Raft paper mô tả: mỗi server lưu một log lệnh, state machine chạy lệnh theo thứ tự log. Log giống nhau và state machine deterministic nên mọi server tính ra cùng trạng thái, cùng output. Chubby và ZooKeeper là ví dụ (https://raft.github.io/raft.pdf).",
  },
  story: {
    problem: "Hai replica nhận cùng hai lệnh nhưng theo thứ tự khác nhau, trạng thái lệch nhau và không ai biết bản nào đúng.",
    idea: "Tách làm hai việc: thống nhất thứ tự lệnh trong một log, rồi mỗi replica tự áp log đó lên state machine.",
    tradeoff: "Mọi lệnh ghi đi qua một điểm sắp thứ tự; lệnh phải deterministic, và log phải dọn bằng snapshot.",
  },
  diagrams: [
    {
      src: "content/svg/state-machine-replication-log.svg",
      caption: "Ba replica áp cùng log theo cùng thứ tự nên ra cùng trạng thái; leader dedup lệnh theo client id và số thứ tự.",
      source: "https://raft.github.io/raft.pdf",
    },
  ],
  table: {
    head: ["Thành phần", "Làm gì", "Ai cung cấp"],
    rows: [
      {
        cells: ["Total order broadcast", "Mọi node nhận cùng tập message theo cùng thứ tự.", "Thuật toán consensus như Raft, Paxos, Zab."],
        why: "Zab của ZooKeeper bảo đảm reliable delivery (một server nhận thì mọi server nhận), total order (a trước b ở một server thì a trước b ở mọi server) và causal order (https://zookeeper.apache.org/doc/r3.9.3/zookeeperInternals.html).",
      },
      {
        cells: ["Replicated log", "Chuỗi lệnh đã commit, mỗi lệnh có index tăng dần.", "Lưu bền trên đĩa ở mỗi replica."],
        why: "Raft paper: module consensus nhận lệnh từ client, nối vào log và trao đổi với server khác để mọi log cuối cùng chứa cùng lệnh, cùng thứ tự, kể cả khi vài server hỏng (https://raft.github.io/raft.pdf).",
      },
      {
        cells: ["State machine", "Áp từng lệnh theo thứ tự log và trả output.", "Code ứng dụng: KV store, kho metadata, lock service."],
        why: "State machine không biết gì về mạng hay bầu leader; nó chỉ nhận lệnh đã commit. Nhờ tách lớp, cùng một thư viện consensus phục vụ được nhiều loại state machine.",
      },
    ],
  },
  sections: [
    {
      title: "Một lệnh đi qua SMR",
      intro: "Năm bước từ client tới kết quả. Quorum, bầu leader và đổi thành viên: xem Consensus & Leader Election.",
      flow: true,
      points: [
        {
          t: "**Client gửi lệnh tới leader** — kèm client id và số thứ tự riêng cho từng lệnh.",
          why: "Raft paper: client gửi mọi request tới leader; server không phải leader từ chối và báo leader mới nhất mà nó nghe được (https://raft.github.io/raft.pdf).",
        },
        {
          t: "**Leader nối lệnh vào log** — consensus chép entry tới đa số rồi đánh dấu commit.",
        },
        {
          t: "**Replica áp lệnh theo index** — áp lần lượt từng entry đã commit, không bỏ qua, không đảo thứ tự.",
          why: "Mọi replica áp cùng chuỗi lệnh theo cùng thứ tự nên ra cùng trạng thái. Nhờ vậy cả cụm trông như một state machine duy nhất, tin cậy cao (https://raft.github.io/raft.pdf).",
        },
        {
          t: "**Bỏ lệnh trùng** — số thứ tự đã chạy thì trả lại kết quả đã lưu, không chạy lại.",
          why: "Leader có thể chết sau khi commit nhưng trước khi trả lời; client retry với leader mới và lệnh chạy hai lần. Raft giải bằng cách state machine nhớ số thứ tự mới nhất và kết quả của từng client (https://raft.github.io/raft.pdf).",
        },
        {
          t: "**Trả kết quả cho client** — leader trả output sau khi state machine của nó đã áp lệnh.",
        },
      ],
    },
    {
      title: "Dựng compare-and-set từ log: giành username",
      intro: "Log có thứ tự đủ để dựng compare-and-set tuyến tính, ví dụ bảo đảm mỗi username chỉ thuộc một tài khoản. Ba bước sau thay cho khoá riêng.",
      flow: true,
      points: [
        {
          t: "**Nối claim vào log** — node ghi entry \"xin username X cho tài khoản A\" và chưa trả lời client.",
          why: "Entry lúc này chỉ là ý định: node khác có thể đang nối claim cho cùng username, và chưa ai biết entry nào đứng trước.",
        },
        {
          t: "**Chờ log giao lại entry** — node áp log tới khi gặp entry của mình.",
          why: "Total order broadcast cố định thứ tự lúc giao: không message nào được chèn vào trước một message đã giao. Vì vậy khi entry của mình về tới nơi, mọi claim đứng trước nó đã biết đủ.",
        },
        {
          t: "**Claim đầu tiên thắng** — claim đầu tiên cho X là của mình thì commit, của người khác thì huỷ.",
          why: "Mọi replica thấy cùng thứ tự nên tự đi tới cùng kết luận ai thắng mà không cần hỏi nhau. Cách này cho ghi tuyến tính, nhưng đọc từ replica áp log chậm vẫn có thể ra giá trị cũ. ZooKeeper khuyên gọi `sync()` trước khi đọc nếu cần thấy bản mới nhất (https://zookeeper.apache.org/doc/r3.9.3/zookeeperProgrammers.html).",
        },
      ],
    },
    {
      title: "Điều kiện để replica không lệch",
      points: [
        {
          t: "**Lệnh phải deterministic** — cùng trạng thái và cùng lệnh luôn cho cùng kết quả trên mọi replica.",
          why: "Đây là suy luận từ điều kiện của Raft paper: đọc giờ hệ thống, số ngẫu nhiên hay thứ tự duyệt hash map lúc áp lệnh sẽ cho mỗi replica một kết quả. Cách chữa là leader chọn giá trị một lần rồi ghi thẳng vào lệnh.",
        },
        {
          t: "**Đọc cũng cần thứ tự** — replica chưa áp tới entry mới nhất có thể trả dữ liệu cũ.",
          why: "Trạng thái của một replica chỉ phản ánh tới index nó đã áp, nên đọc linearizable phải chờ áp tới điểm đã commit. Cách leader Raft làm việc này: xem Consensus & Leader Election. Đọc ở follower: xem Follower Read & Bounded Staleness.",
        },
        {
          t: "**Snapshot giữ log hữu hạn** — chụp trạng thái tới một index, rồi xoá mọi entry tới index đó.",
          why: "Raft lưu kèm last included index và term để kiểm entry đầu tiên sau snapshot. Follower tụt quá xa thì leader gửi snapshot qua RPC InstallSnapshot (https://raft.github.io/raft.pdf).",
        },
        {
          t: "**Code mới phải tương thích** — đổi code state machine thì bản mới vẫn phải áp entry cũ ra đúng kết quả như bản cũ.",
          why: "Đây là suy luận: lúc rolling upgrade, hai bản code cùng áp một log. Nếu bản mới hiểu một lệnh khác bản cũ thì replica lệch dù log giống hệt.",
        },
      ],
    },
    {
      title: "SMR khác gì các cách nhân bản khác",
      table: {
        head: ["Cách", "Chép gì", "Điểm khác"],
        rows: [
          ["SMR", "Lệnh, tức input của state machine.", "Mỗi replica tự tính trạng thái; lệnh phải deterministic."],
          {
            cells: ["Chép thay đổi vật lý", "Kết quả đã tính, như WAL record.", "Standby không chạy lại logic, nên lệnh gốc không cần deterministic."],
            why: "PostgreSQL streaming replication gửi WAL record tới standby ngay khi sinh ra, và standby liên tục áp WAL nhận từ primary (https://www.postgresql.org/docs/current/warm-standby.html). Coi WAL là thay đổi đã tính chứ không phải câu SQL là suy luận từ cơ chế physical replication.",
          },
          {
            cells: ["Event sourcing", "Event nghiệp vụ của từng aggregate.", "Cùng ý trạng thái là fold của log; log là nguồn sự thật nghiệp vụ."],
            why: "Đây là so sánh khái niệm, không phải định nghĩa chính thức: event sourcing là mô hình dữ liệu nghiệp vụ, SMR là cách nhân bản chịu lỗi. Xem Event Sourcing chuyên sâu.",
          },
        ],
      },
    },
  ],
  points: [
    {
      t: "**Ba bài toán tương đương**: total order broadcast, compare-and-set tuyến tính và consensus; giải được một bài là dựng được hai bài kia.",
      why: "Chandra và Toueg chứng minh consensus và atomic broadcast (tên khác của total order broadcast) chuyển được cho nhau trong hệ bất đồng bộ có node crash (https://doi.org/10.1145/226643.226647). Herlihy chứng minh thanh ghi compare-and-swap giải được consensus cho số tiến trình bất kỳ (https://cs.brown.edu/~mph/Herlihy91/p124-herlihy.pdf). Chiều ngược lại: bộ đếm increment-and-get tuyến tính gắn số liên tục cho từng message, bên nhận giao theo số và biết phải chờ số còn thiếu. Lamport timestamp không làm được vậy vì dãy số có lỗ hổng. Nên muốn bộ đếm đó chịu lỗi thì rốt cuộc phải dùng một thuật toán consensus.",
    },
    {
      t: "**SMR trong hệ quen thuộc**: ZooKeeper chạy Zab, etcd chạy Raft, Kafka KRaft giữ metadata cụm trong log `__cluster_metadata`.",
      why: "Kafka docs: metadata log do controller và broker giữ, controller tham gia metadata quorum, và log nằm trong thư mục `__cluster_metadata-0` (https://kafka.apache.org/43/operations/kraft/). Raft paper kể GFS, HDFS, RAMCloud dùng một replicated state machine riêng cho leader election và cấu hình.",
    },
  ],
  tips: [
    {
      t: "Hỏi \"vì sao Raft cần log\": consensus chọn thứ tự lệnh, state machine deterministic biến thứ tự đó thành cùng trạng thái.",
      why: "Câu trả lời tách hai lớp rõ ràng và cho thấy bạn biết vì sao cần dedupe lệnh và snapshot.",
    },
  ],
  cards: [
    ["Vì sao state machine phải deterministic?", "Replica chỉ chia sẻ log lệnh. Lệnh đọc đồng hồ hay random thì mỗi replica ra kết quả khác dù log giống nhau."],
    ["Vì sao state machine phải nhớ số thứ tự lệnh của từng client?", "Leader chết sau commit thì client retry, lệnh chạy hai lần. Nhớ số mới nhất và kết quả cho phép trả lại kết quả cũ."],
    ["Vì sao standby PostgreSQL không cần lệnh deterministic như SMR?", "Vì PostgreSQL chép WAL, tức thay đổi đã tính, standby chỉ áp. SMR chép lệnh nên mỗi replica tự chạy lại."],
  ],
});
