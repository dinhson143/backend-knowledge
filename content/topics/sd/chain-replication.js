BK.topic({
  id: "chain-replication",
  track: "sd",
  section: "sd-core",
  title: "Chain Replication & CRAQ",
  goal: "So sánh chain replication với primary-backup và quorum, giải thích CRAQ đọc ở mọi node",
  needs: ["replication", "linearizability"],
  tldr: {
    t: "**Chain replication** xếp replica thành chuỗi: ghi vào **head**, đi lần lượt tới **tail**; chỉ tail trả lời và phục vụ đọc. CRAQ cho mọi node đọc, chỉ hỏi tail khi bản mình chưa commit.",
    why: "Mọi đọc và ghi được xếp thứ tự tại một node là tail, nên paper gốc đạt strong consistency (https://www.usenix.org/legacy/event/osdi04/tech/full_papers/renesse/renesse.pdf). CRAQ giữ strong consistency mà chia tải đọc cho cả chuỗi (https://www.usenix.org/legacy/event/usenix09/tech/full_papers/terrace/terrace.pdf).",
  },
  story: {
    problem: "Primary-backup dồn cả xếp thứ tự ghi lẫn trả lời đọc lên một máy; quorum thì mỗi lần đọc phải hỏi nhiều node.",
    idea: "Chia vai: head xếp thứ tự ghi, tail trả lời đọc; ghi đi nối tiếp qua mọi replica.",
    tradeoff: "Latency ghi bằng tổng độ trễ cả chuỗi, và cần một dịch vụ ngoài chạy consensus để đổi cấu hình chuỗi.",
  },
  diagrams: [
    {
      src: "content/svg/chain-replication-craq.svg",
      caption: "Ghi đi từ head qua node giữa tới tail rồi ack ngược lên, đọc ở tail; khung dưới là CRAQ: node có version dirty hỏi tail version đã commit.",
      source: "https://www.usenix.org/legacy/event/osdi04/tech/full_papers/renesse/renesse.pdf",
    },
  ],
  sections: [
    {
      title: "Đường ghi và đọc",
      intro: "Một lần ghi đi từ head tới tail; lần đọc chỉ chạm tail.",
      flow: true,
      points: [
        {
          t: "**Client gửi ghi tới head** — head xử lý và tính giá trị mới một lần.",
          why: "Head tính giá trị mới rồi chuyển trạng thái xuống chuỗi, nên các replica sau chỉ việc ghi. Thao tác không tất định cũng chỉ được quyết một lần ở head (https://www.usenix.org/legacy/event/osdi04/tech/full_papers/renesse/renesse.pdf).",
        },
        {
          t: "**Truyền qua từng node** — mỗi node áp thay đổi rồi gửi node kế qua kênh FIFO tin cậy.",
          why: "Mỗi node giữ danh sách các ghi đã gửi đi mà tail chưa xử lý. Node giữa chết thì node trước nó gửi lại phần còn thiếu cho node kế mới, nên ghi không mất.",
        },
        {
          t: "**Tail commit và trả lời** — ghi tới tail là đã commit; tail trả lời client và gửi ack ngược lên.",
          why: "Ghi tới tail thì mọi node trước đã có nó, nên node nào còn sống sau sự cố cũng giữ ghi đó. Ack đi ngược để từng node xoá ghi khỏi danh sách chờ.",
        },
        {
          t: "**Đọc ở tail** — query chỉ chạy ở tail, không chờ node nào khác.",
          why: "Tail chỉ chứa ghi đã commit nên trả lời ngay. Primary-backup thì primary phải chờ backup ack các ghi trước rồi mới trả lời query (https://www.usenix.org/legacy/event/osdi04/tech/full_papers/renesse/renesse.pdf, mục 4).",
        },
      ],
    },
    {
      title: "So với primary-backup và quorum",
      table: {
        head: ["Tiêu chí", "Primary-backup", "Chain replication", "Quorum (leaderless)"],
        rows: [
          {
            cells: ["Gửi ghi tới replica", "Primary gửi song song cho mọi backup.", "Truyền nối tiếp từ head tới tail.", "Gửi song song, chờ đủ W node ack."],
            why: "Gửi song song thì thời gian trả lời tỉ lệ với độ trễ lớn nhất của một backup; nối tiếp thì tỉ lệ với tổng các độ trễ. Paper gốc coi đây là cái giá chính của chain replication (https://www.usenix.org/legacy/event/osdi04/tech/full_papers/renesse/renesse.pdf).",
          },
          ["Đọc ở đâu", "Primary trả lời mọi lần đọc.", "Tail; với CRAQ thì mọi node.", "Hỏi R node, lấy bản mới nhất."],
          {
            cells: ["Consistency", "Strong, vì primary xếp thứ tự mọi request.", "Strong, vì tail xếp thứ tự đọc và ghi.", "Chỉ chồng lấn khi R + W > N; sloppy quorum vẫn đọc cũ được."],
            why: "Primary và tail là điểm duy nhất xếp thứ tự, nên lần đọc sau luôn thấy ghi đã commit. Quorum chỉ đảm bảo tập đọc giao tập ghi; sloppy quorum ghi tạm ra node ngoài tập đó. Xem Replication & Failover.",
          },
          {
            cells: ["Node chết", "Primary chết: dừng khoảng 5 message delay để chọn primary mới.", "Tail chết: dừng khoảng 2 message delay; node giữa chết không dừng.", "Không cần failover; node khác nhận thay."],
            why: "Paper so sánh khi đã phát hiện được lỗi; thời gian phát hiện lỗi là chi phí lớn nhất và như nhau ở hai cách. Head chết thì đọc vẫn chạy, chỉ ghi dừng 2 message delay (https://www.usenix.org/legacy/event/osdi04/tech/full_papers/renesse/renesse.pdf).",
          },
          {
            cells: ["Chịu f node chết", "Cần f+1 node, kèm dịch vụ ngoài chọn primary.", "Cần f+1 node, kèm master đổi cấu hình.", "Cần 2f+1 node khi R và W là đa số."],
            why: "Chuỗi t node chịu được t−1 node chết vì việc quyết cấu hình nằm ở master bên ngoài. Paper giả định master không chết; bản cài thật nhân master trên nhiều máy bằng Paxos. Quorum tự quyết nên cần đa số, như ISR của Kafka so với Raft trong Replication & Failover.",
          },
        ],
      },
    },
    {
      title: "CRAQ: đọc ở mọi node",
      intro: "CRAQ giữ đường ghi của chain replication, chỉ đổi cách đọc.",
      points: [
        {
          t: "**Version clean hoặc dirty** — node chưa phải tail đánh dấu version mới nhận là dirty.",
          why: "Mỗi node giữ nhiều version của một object, mỗi version có số tăng dần. Tail nhận ghi thì đánh dấu clean ngay, tức là ghi đã commit (https://www.usenix.org/legacy/event/usenix09/tech/full_papers/terrace/terrace.pdf).",
        },
        {
          t: "**Tail ack thì thành clean** — node nhận ack thì đánh dấu clean và xoá version cũ hơn.",
          why: "Ghi luôn đi nối tiếp nên tail là node cuối cùng thấy nó; ack đi ngược báo commit cho các node trước.",
        },
        {
          t: "**Đọc dirty thì hỏi tail** — clean thì trả tại chỗ; dirty thì node hỏi tail version đã commit rồi trả đúng version đó.",
          why: "Version query chỉ hỏi số version, nhẹ hơn một lần đọc đầy đủ. Node dirty đã giữ sẵn version tail vừa báo, nên mọi node trả cùng một version dù đang có ghi chạy dọc chuỗi.",
        },
        {
          t: "**Lợi nhiều nhất khi đọc nhiều** — throughput đọc tăng theo số node; ghi dày thì node giữa luôn dirty và dồn version query lên tail.",
          why: "Trong thử nghiệm của paper, CRAQ đọc được khoảng 3 lần chain replication khi không có ghi, rồi giảm còn khoảng 2 lần khi ghi bão hoà chuỗi (https://www.usenix.org/legacy/event/usenix09/tech/full_papers/terrace/terrace.pdf).",
        },
        {
          t: "**Chọn mức consistency mỗi lần đọc** — có thể đọc eventual, hoặc giới hạn độ cũ theo thời gian hay số version.",
          why: "Đọc eventual trả version mới nhất node biết, nên đọc ở hai node khác nhau có thể thấy dữ liệu đi lùi. CRAQ dùng ZooKeeper quản lý thành viên chuỗi thay cho master tự viết.",
        },
      ],
    },
  ],
  tips: [
    "Hệ đọc nhiều cần strong consistency thì nêu chain replication hoặc CRAQ, và nói rõ ghi chậm hơn vì đi nối tiếp.",
    {
      t: "Nhắc chuỗi không tự chọn head mới: cần dịch vụ chạy consensus đổi cấu hình.",
      why: "Chain replication giả định node fail-stop và không chạy tiếp êm khi mạng bị chia cắt; quyết định ai là head, tail nằm ở master. Xem Consensus & Leader Election.",
    },
  ],
  cards: [
    [
      "Vì sao ghi trong chain replication chậm hơn primary-backup?",
      "Ghi đi nối tiếp qua mọi node nên latency là tổng độ trễ; primary-backup gửi song song, chỉ chờ backup chậm nhất.",
    ],
    [
      "Vì sao đọc ở tail luôn thấy mọi ghi đã commit?",
      "Ghi chỉ commit khi tới tail, và tail xếp thứ tự đọc và ghi tại cùng một chỗ.",
    ],
    [
      "Vì sao CRAQ vẫn strong consistency dù đọc ở node giữa?",
      "Node chỉ trả tại chỗ version clean; version dirty thì hỏi tail số version đã commit rồi trả version đó.",
    ],
  ],
});
