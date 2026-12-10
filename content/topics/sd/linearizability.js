BK.topic({
  id: "linearizability",
  track: "sd",
  section: "sd-core",
  title: "Linearizability & Consistency Models",
  goal: "Phân biệt linearizable, serializable, causal, read-your-writes và chọn mức đủ dùng",
  needs: ["cap"],
  tldr: {
    t: "**Consistency model** là luật về kết quả được phép trả. Mạnh nhất cho một object là **linearizable**: mỗi thao tác như xảy ra tức thì, đúng thời gian thật.",
    why: "Mô hình càng mạnh càng loại bớt kết quả lạ, nên các node phải phối hợp nhiều hơn. Khi network partition, mô hình mạnh buộc một phía ngừng trả lời.",
  },
  diagrams: [
    {
      src: "content/svg/linearizability-model-ladder.svg",
      caption: "Thang consistency model từ mạnh đến yếu, kèm việc mỗi mô hình làm gì khi network partition.",
      source: "https://jepsen.io/consistency/models",
    },
  ],
  story: {
    problem: "User đổi mật khẩu xong, request sau đọc replica chưa kịp cập nhật và vẫn đăng nhập được bằng mật khẩu cũ.",
    idea: "Gọi đúng tên bảo đảm cần có cho từng dữ liệu, rồi chỉ trả giá phối hợp ở chỗ cần nó.",
    tradeoff: "Mô hình mạnh thêm round trip, phụ thuộc leader hoặc quorum, và mất availability khi network partition.",
  },
  table: {
    head: ["Mô hình", "Bảo đảm", "Khi network partition"],
    rows: [
      {
        cells: ["Strict serializable", "Transaction nhiều object, đúng thời gian thật", "Một số node phải dừng"],
        why: "Jepsen mô tả nó là serializable cộng thêm ràng buộc thời gian thật của linearizable (https://jepsen.io/consistency/models/strict-serializable).",
      },
      {
        cells: ["Linearizable", "Một object, đúng thời gian thật", "Một số node phải dừng"],
        why: "Thao tác A xong trước khi B bắt đầu thì B phải thấy A. Mô hình này không thể totally available hay sticky available (https://jepsen.io/consistency/models/linearizable).",
      },
      {
        cells: ["Sequential", "Mọi process thấy cùng một thứ tự", "Một số node phải dừng"],
        why: "Thứ tự chung tôn trọng thứ tự của từng process nhưng không cần khớp đồng hồ, nên được đọc cũ (https://jepsen.io/consistency/models/sequential).",
      },
      {
        cells: ["Causal", "Thao tác nhân quả giữ đúng thứ tự", "Chạy tiếp nếu client bám một node"],
        why: "Thao tác độc lập thì các process được thấy theo thứ tự khác nhau. Sticky available: client không đổi server thì vẫn chạy (https://jepsen.io/consistency/models/causal).",
      },
      {
        cells: ["Read-your-writes", "Process đọc thấy chính lần ghi của nó", "Chạy tiếp nếu client bám một node"],
        why: "Chỉ áp dụng trong một process; process khác có thể chưa thấy lần ghi đó (https://jepsen.io/consistency/models/read-your-writes).",
      },
      {
        cells: ["Eventual", "Ngừng ghi thì các bản sao hội tụ", "Mọi node vẫn trả lời"],
        why: "Không bảo đảm gì về lần đọc lúc đang ghi, nên rẻ nhất và chịu partition tốt nhất.",
      },
    ],
  },
  sections: [
    {
      title: "Linearizable khác serializable",
      points: [
        {
          t: "**Serializable** nói về **transaction**: kết quả như thể các transaction chạy lần lượt theo một thứ tự nào đó.",
          why: "Jepsen nhấn mạnh serializable không có ràng buộc thời gian thật, kể cả theo từng process (https://jepsen.io/consistency/models/serializable).",
        },
        {
          t: "**Serializable vẫn cho phép đọc cũ** — đặt mọi lần đọc ở đầu thứ tự vẫn hợp lệ.",
          why: "Thứ tự chỉ cần tồn tại, không cần khớp đồng hồ, nên database được trả snapshot cũ mà vẫn đúng định nghĩa.",
        },
        {
          t: "**Linearizable** nói về **một object** (một key, một thanh ghi) và bắt buộc đúng thời gian thật.",
          why: "Ghép hai thứ lại thành strict serializable: transaction nhiều object, thứ tự khớp thời gian thật.",
        },
        "**Hai trục khác nhau** — isolation level của database thuộc trục serializable; consistency của replica thuộc trục linearizable.",
      ],
    },
    {
      title: "Làm read-your-writes khi đọc từ replica",
      points: [
        {
          t: "**Đọc từ leader sau khi ghi** — trong vài giây sau lần ghi của user, đọc dữ liệu của chính user đó từ leader.",
          why: "Leader luôn có bản mới nhất; chỉ dồn tải lên leader cho phần nhỏ dữ liệu vừa đổi.",
        },
        {
          t: "**Token vị trí ghi** — trả client vị trí log của lần ghi (LSN của PostgreSQL); replica áp tới đó mới trả lời.",
          why: "Replica tụt hơn token thì chờ hoặc chuyển request sang leader, nên không bao giờ trả bản cũ hơn lần ghi của user.",
        },
        {
          t: "**Sticky session** — giữ một user trên một replica để không bị đọc lùi (monotonic reads).",
          why: "Hai replica trễ khác nhau thì luân phiên giữa chúng làm dữ liệu lúc có lúc mất.",
        },
      ],
    },
    {
      title: "Kiểu replication nào linearizable được",
      intro: "Linearizable nghĩa là hệ thống cư xử như chỉ có một bản dữ liệu. Mỗi kiểu replication giữ được ảo giác đó ở mức khác nhau.",
      table: {
        head: ["Kiểu replication", "Linearizable?", "Điều kiện hoặc bẫy"],
        rows: [
          {
            cells: ["Single-leader", "Có thể, khi đọc từ leader hoặc follower đồng bộ.", "Leader cũ chưa biết mình bị thay vẫn trả dữ liệu cũ."],
            why: "Follower nhận log bất đồng bộ có thể tụt sau leader, nên đọc từ nó không linearizable (https://martin.kleppmann.com/2015/05/11/please-stop-calling-databases-cp-or-ap.html). Leader phải chắc mình chưa bị thay trước khi trả lời đọc; Raft làm việc này bằng heartbeat tới đa số node (https://raft.github.io/raft.pdf). Failover khi replication bất đồng bộ còn có thể làm mất lần ghi đã báo thành công.",
          },
          {
            cells: ["Consensus (Raft, Paxos)", "Có.", "Mỗi thao tác linearizable đi qua consensus nên chậm hơn."],
            why: "Quorum đa số và số term chặn split brain, tức hai node cùng tin mình là leader. etcd mặc định linearizable cho mọi thao tác; đọc ở chế độ serializable nhanh hơn nhưng có thể trả dữ liệu cũ (https://etcd.io/docs/v3.6/learning/api_guarantees/).",
          },
          {
            cells: ["Multi-leader", "Không.", "Nhiều node cùng nhận ghi rồi đồng bộ cho nhau sau."],
            why: "Hai leader ghi cùng key một lúc thì sinh conflict phải gộp, bằng chứng là không có một bản dữ liệu duy nhất. Mô hình này vẫn nhận ghi ở cả hai phía khi network partition, trong khi linearizable không thể totally available (https://jepsen.io/consistency/models/linearizable).",
          },
          {
            cells: ["Leaderless quorum (kiểu Dynamo)", "Nên coi là không, kể cả khi W + R > N.", "Do độ trễ mạng, lần đọc sau có thể thấy bản cũ hơn."],
            why: "Một lần ghi đang lan dần tới các replica: client A đọc quorum gặp bản mới, client B bắt đầu sau A lại đọc trúng hai replica còn bản cũ. Cassandra giải conflict bằng last-write-wins theo timestamp nên đúng hay sai phụ thuộc đồng hồ các máy (https://cassandra.apache.org/doc/latest/cassandra/architecture/dynamo.html). Sloppy quorum ghi tạm ra node ngoài tập replica nên càng xa linearizable. Compare-and-set cần consensus, vì vậy Cassandra tách nó thành API lightweight transaction riêng.",
          },
        ],
      },
    },
    {
      title: "Vì sao linearizable chậm và cái gì cần nó",
      points: [
        {
          t: "**Chậm** — mỗi thao tác phải qua leader hoặc quorum để chắc không có bản mới hơn ở đâu đó.",
          why: "Replica tự trả lời thì có thể đang tụt; muốn chắc phải hỏi nơi giữ thứ tự, tốn thêm round trip.",
        },
        {
          t: "**Cần thật**: leader election, distributed lock, unique constraint (username), compare-and-set số dư.",
          why: "Hai node cùng tin mình đúng là hỏng ngay: hai leader, hai người giữ lock, hai user cùng tên.",
        },
        {
          t: "**Có kênh thứ hai** — lưu ảnh vào file store rồi báo worker resize qua queue; worker có thể đọc trước khi replica có ảnh.",
          why: "Web server chỉ gửi message sau khi ghi ảnh xong, nên worker tin chắc sẽ thấy ảnh. Nhưng nếu worker đọc trúng một replica còn chạy sau leader, nó nhận bản cũ hoặc không thấy ảnh nào. Kleppmann gọi đường báo tin kiểu này là backchannel. Database không biết client còn nói với nhau qua kênh nào, nên muốn linearizable thì nó phải trông như chỉ có một bản dữ liệu (https://martin.kleppmann.com/2015/05/11/please-stop-calling-databases-cp-or-ap.html). Cách tránh: worker đọc từ leader; hoặc message mang theo version của ảnh, và replica chưa có version đó thì chờ đồng bộ xong mới trả lời.",
        },
        {
          t: "**Dùng consensus** (Raft, Paxos) để có linearizable mà vẫn chịu được node chết; một leader đơn lẻ chỉ đúng khi nó còn sống.",
          why: "Quorum đa số bảo đảm hai bên của partition không cùng ra quyết định; phía thiểu số phải ngừng.",
        },
        {
          t: "**Không cần**: feed, số like, view count, gợi ý. Eventual hoặc causal là đủ.",
          why: "Sai lệch vài giây ở đây không làm hỏng dữ liệu, còn availability và latency thì user thấy ngay.",
        },
      ],
    },
  ],
  tips: [
    "Nói mô hình theo từng loại dữ liệu: “số dư cần linearizable qua leader, feed chấp nhận eventual”.",
    "Bị hỏi “strong consistency” thì hỏi lại: linearizable trên một key hay serializable trên transaction?",
  ],
  cards: [
    [
      "Linearizable khác serializable ở đâu?",
      "Linearizable: một object, đúng thời gian thật. Serializable: transaction như chạy lần lượt, không ràng buộc thời gian thật nên vẫn đọc cũ được.",
    ],
    [
      "Read-your-writes làm thế nào khi đọc từ replica?",
      "Đọc từ leader một lúc sau khi ghi, hoặc gửi token vị trí ghi để replica chờ áp tới đó.",
    ],
    [
      "Vì sao linearizable chậm hơn?",
      "Phải qua leader hoặc quorum mỗi lần để chắc không có bản mới hơn; partition thì phía thiểu số phải dừng.",
    ],
  ],
});
