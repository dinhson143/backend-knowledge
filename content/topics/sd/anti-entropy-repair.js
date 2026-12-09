BK.topic({
  id: "anti-entropy-repair",
  track: "sd",
  section: "sd-core",
  title: "Anti-entropy & read repair",
  goal: "Giải thích cách replica lệch tự hội tụ bằng hinted handoff, read repair và Merkle tree",
  needs: ["replication"],
  tldr: {
    t: "Replica trong hệ leaderless lệch nhau khi node chết hay ghi thiếu. Hinted handoff sửa lúc ghi, read repair sửa lúc đọc, **anti-entropy** chạy nền so **Merkle tree**; chỉ cái cuối bảo đảm hội tụ.",
    why: "Dynamo dùng hint cho lỗi tạm thời, read repair để sửa replica cũ ngay khi đọc, và anti-entropy bằng Merkle tree cho trường hợp hint bị mất trước khi trả về (https://www.allthingsdistributed.com/files/amazon-dynamo-sosp2007.pdf). Cassandra ghi rõ hint là best-effort, không bảo đảm eventual consistency như repair (https://cassandra.apache.org/doc/latest/cassandra/managing/operating/hints.html).",
  },
  story: {
    problem: "Một replica chết vài giờ, quay lại thiếu hàng nghìn lần ghi, và đọc trúng nó thì thấy dữ liệu cũ.",
    idea: "Sửa cơ hội lúc ghi và lúc đọc, rồi chạy nền so hash từng key range để tìm phần lệch còn sót.",
    tradeoff: "Repair nền tốn đọc đĩa, CPU tính hash và mạng; bỏ qua nó thì dữ liệu đã xoá có thể sống lại.",
  },
  diagrams: [
    {
      src: "content/svg/anti-entropy-repair-merkle.svg",
      caption: "Hai replica so Merkle tree của cùng key range: hash gốc lệch, bỏ qua nhánh khớp, đi xuống nhánh lệch tới key k3 rồi chép bản mới hơn.",
      source: "https://www.allthingsdistributed.com/files/amazon-dynamo-sosp2007.pdf",
    },
  ],
  table: {
    head: ["Cơ chế", "Chạy khi", "Sửa được", "Bỏ sót"],
    rows: [
      {
        cells: ["Hinted handoff", "Lúc ghi, replica đích không trả lời", "Lần ghi lỡ trong lúc node chết ngắn", "Node chết lâu hơn cửa sổ hint, hoặc node giữ hint cũng chết"],
        why: "Node khác giữ bản ghi kèm gợi ý về replica đích, rồi trả lại khi replica sống lại (https://www.allthingsdistributed.com/files/amazon-dynamo-sosp2007.pdf). Cassandra ngừng tạo hint sau `max_hint_window`, mặc định 3 giờ; quá đó replica lệch cho tới khi được repair (https://cassandra.apache.org/doc/latest/cassandra/managing/operating/hints.html).",
      },
      {
        cells: ["Read repair", "Lúc đọc, các replica trả về bản khác nhau", "Replica có mặt trong lần đọc đó", "Key ít được đọc và replica không được hỏi"],
        why: "Coordinator thấy bản cũ trong các response thì ghi bản mới vào replica đó (https://www.allthingsdistributed.com/files/amazon-dynamo-sosp2007.pdf). Cassandra chỉ sửa replica tham gia lần đọc, và nói read repair không thay được full repair (https://cassandra.apache.org/doc/latest/cassandra/managing/operating/read_repair.html).",
      },
      {
        cells: ["Anti-entropy repair", "Chạy nền định kỳ, hoặc khi người vận hành gọi", "Mọi key lệch trong key range được so", "Tốn tài nguyên nên không chạy liên tục"],
        why: "Hai replica so Merkle tree của cùng key range rồi chỉ chép phần khác nhau (https://www.allthingsdistributed.com/files/amazon-dynamo-sosp2007.pdf). Đây là cơ chế duy nhất trong ba cái quét cả key không ai đọc.",
      },
    ],
  },
  sections: [
    {
      title: "So hai replica bằng Merkle tree",
      intro: "Mỗi bước chỉ đi xuống nhánh có hash khác, nên phần lớn dữ liệu giống nhau không phải gửi qua mạng.",
      flow: true,
      points: [
        {
          t: "**Dựng cây cho từng key range**: lá là hash giá trị từng key, nút cha là hash các con.",
          why: "Dynamo giữ một Merkle tree riêng cho mỗi key range mà node phụ trách (https://www.allthingsdistributed.com/files/amazon-dynamo-sosp2007.pdf). Hai replica cùng giữ một key range thì so được cây của range đó.",
        },
        {
          t: "**So hash gốc**: hai gốc bằng nhau thì cả key range đã khớp, dừng.",
          why: "Hash gốc phụ thuộc mọi lá, nên gốc bằng nhau nghĩa là mọi key trong vùng giống nhau. So một giá trị hash thay cho đọc và gửi cả vùng dữ liệu.",
        },
        {
          t: "**Đi xuống nhánh lệch**: so hash các con, chỉ tiếp tục ở con khác nhau.",
          why: "Mỗi nhánh kiểm tra độc lập, không cần tải cả cây hay cả tập dữ liệu (https://www.allthingsdistributed.com/files/amazon-dynamo-sosp2007.pdf). Dynamo nói cách này giảm cả dữ liệu truyền đi lẫn số lần đọc đĩa.",
        },
        {
          t: "**Tới lá thì biết key nào lệch**, rồi chép bản mới hơn sang replica cũ.",
          why: "Bản nào thắng do cơ chế giải xung đột của hệ thống quyết định, ví dụ timestamp (LWW) hay vector clock. Xem Replication & Failover.",
        },
      ],
    },
    {
      title: "Bẫy khi vận hành",
      points: [
        {
          t: "**Dữ liệu đã xoá sống lại** nếu repair không chạy trước khi tombstone bị dọn.",
          why: "Lệnh xoá là ghi một tombstone; Cassandra dọn tombstone sau `gc_grace_seconds`, mặc định 10 ngày (https://cassandra.apache.org/doc/latest/cassandra/managing/operating/compaction/tombstones.html). Replica lỡ lệnh xoá quay lại sau đó thì bản cũ của nó bị coi là dữ liệu mới. Với mặc định đó, Cassandra khuyên repair mọi node ít nhất mỗi 7 ngày (https://cassandra.apache.org/doc/latest/cassandra/managing/operating/repair.html).",
        },
        {
          t: "**Incremental repair** (chỉ so phần ghi mới) vẫn cần full repair định kỳ.",
          why: "Incremental repair của Cassandra chỉ so dữ liệu ghi từ lần repair trước, không kiểm lại phần đã đánh dấu repaired. Full repair định kỳ bắt dữ liệu hỏng trên đĩa, mất dữ liệu do thao tác sai và bug của Cassandra (https://cassandra.apache.org/doc/latest/cassandra/managing/operating/repair.html).",
        },
        {
          t: "**Thêm hoặc bớt node buộc dựng lại cây** của các key range bị đổi chủ.",
          why: "Dynamo ghi nhận nhược điểm này: nhiều key range đổi khi node vào hoặc ra, nên cây phải tính lại. Họ giảm nó bằng cách chia không gian hash thành các phần bằng nhau, cố định (https://www.allthingsdistributed.com/files/amazon-dynamo-sosp2007.pdf).",
        },
      ],
    },
  ],
  tips: [
    "Thiết kế key-value store kiểu Dynamo: nêu đủ ba lớp hint, read repair, anti-entropy và nói cái nào bảo đảm hội tụ.",
    { t: "Hỏi \"xoá rồi sao dữ liệu quay lại\": trả lời bằng tombstone bị dọn trước khi repair chạm replica lệch.", why: "Câu trả lời đúng gắn chu kỳ repair với thời gian giữ tombstone, không chỉ nói \"eventual consistency\"." },
  ],
  cards: [
    ["Vì sao read repair không đủ để mọi replica hội tụ?", "Nó chỉ sửa replica tham gia lần đọc. Key không ai đọc, hoặc replica không được hỏi, vẫn lệch mãi nếu không có anti-entropy."],
    ["Merkle tree giúp anti-entropy rẻ hơn thế nào?", "Hai replica so hash gốc trước; khác nhau mới đi xuống nhánh lệch. Chỉ key lệch được chép, phần giống không phải gửi."],
    ["Node chết 5 giờ, cửa sổ hint 3 giờ. Điều gì xảy ra?", "Lần ghi sau giờ thứ 3 không có hint, nên replica lệch tới khi read repair hoặc anti-entropy repair chạm tới."],
  ],
});
