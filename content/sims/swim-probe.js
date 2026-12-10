BK.sim({
  id: "swim-probe",
  title: "SWIM: ping, ping-req rồi nghi ngờ trước khi loại node",
  topics: ["gossip-failure-detection"],
  scenario: "Node M ping J không thấy ack; xem SWIM phân biệt đường mạng M–J lỗi với J chết thật ra sao.",
  context: "Mỗi chu kỳ, M ping **một** node ngẫu nhiên; không có ack trong timeout thì nhờ k node khác gửi **ping-req** hộ, vẫn không ai nhận ack thì J chỉ bị **nghi ngờ** (suspect) trước khi bị coi hỏng (https://www.cs.cornell.edu/projects/Quicksilver/public_pdfs/SWIM.pdf). Ở đây k = 2: I1 và I2.",
  nodes: [
    { id: "m", x: 140, y: 150, label: "M", s: "J: alive" },
    { id: "i1", x: 400, y: 60, label: "I1" },
    { id: "i2", x: 400, y: 240, label: "I2" },
    { id: "j", x: 660, y: 150, label: "J", s: "sống" },
  ],
  h: 300,
  variants: [
    {
      name: "Đường M–J lỗi, J vẫn sống",
      steps: [
        {
          note: "M chọn ngẫu nhiên J và gửi **ping**, nhưng gói rơi trên đường M–J.",
          msgs: [["m", "j", "ping", "err"]],
          cut: [["m", "j"]],
          set: { m: "chờ ack của J…" },
          detail: "Timeout chọn theo round-trip time đo được, nhỏ hơn protocol period. Mỗi node chỉ ping một node mỗi chu kỳ nên tải mỗi node là hằng số dù cụm lớn tới đâu.",
        },
        {
          note: "Hết timeout không có ack, M gửi **ping-req(J)** tới I1 và I2.",
          msgs: [{ par: [["m", "i1", "ping-req(J)", "warn"], ["m", "i2", "ping-req(J)", "warn"]] }],
          set: { m: "nhờ k=2 node hỏi hộ" },
          detail: "Mất ack có thể chỉ do đường mạng giữa M và J. Hỏi qua đường khác để không kết luận sai vì một đường lỗi.",
        },
        {
          note: "I1 ping J qua đường khác, J trả ack, I1 chuyển ack về M.",
          msgs: [["i1", "j", "ping"], ["j", "i1", "ack", "ok"], ["i1", "m", "ack(J)", "ok"]],
          set: { m: "J: alive" },
          good: ["j"],
          detail: "Chỉ cần một ack gián tiếp là J được coi là sống. Không có loại gói mới ngoài ping, ping-req, ack.",
          lesson: "Ping gián tiếp tách \"đường mạng M–J có vấn đề\" khỏi \"J chết\", nên một đường lỗi không làm cả cụm loại nhầm J.",
        },
      ],
    },
    {
      name: "J chết thật",
      steps: [
        {
          note: "J đã chết (process crash); M ping J và không có ack.",
          msgs: [["m", "j", "ping", "err"]],
          set: { j: "💥 chết", m: "chờ ack của J…" },
          bad: ["j"],
          detail: "Từ phía M, crash trông giống hệt mất gói: chỉ thấy im lặng.",
        },
        {
          note: "M gửi **ping-req(J)** tới I1 và I2; cả hai ping J đều không có ack.",
          msgs: [{ par: [["m", "i1", "ping-req(J)", "warn"], ["m", "i2", "ping-req(J)", "warn"]] }, { par: [["i1", "j", "ping", "err"], ["i2", "j", "ping", "err"]] }],
          set: { i1: "không ack", i2: "không ack" },
          detail: "Hai đường khác nhau đều im lặng thì khả năng J thật sự có vấn đề cao hơn nhiều so với một đường.",
        },
        {
          note: "M đánh dấu J là **suspect** và lan tin kèm các gói ping/ack của chu kỳ sau.",
          msgs: [{ par: [["m", "i1", "ping + J suspect", "warn"], ["m", "i2", "ping + J suspect", "warn"]] }],
          set: { m: "J: suspect", i1: "J: suspect", i2: "J: suspect" },
          detail: "Nếu J chỉ chậm tạm thời (GC dài), J nghe được tin mình bị nghi và kịp phủ nhận bằng tin alive kèm **incarnation number** (số phiên do J tự tăng) lớn hơn; tin mới hơn này thắng tin suspect. Tin lan kèm gói ping và ack nên không cần multicast riêng.",
        },
        {
          note: "Hết thời gian chờ mà J không phủ nhận, M xác nhận J là **faulty** và lan tin này khắp cụm.",
          msgs: [{ par: [["m", "i1", "ping + J faulty", "warn"], ["m", "i2", "ping + J faulty", "warn"]] }],
          set: { m: "J: faulty", i1: "J: faulty", i2: "J: faulty" },
          bad: ["j"],
          detail: "Độ trễ lan tin tăng theo logarit số node. Timeout nghi ngờ dài thì ít báo nhầm hơn nhưng phát hiện chậm hơn: đây là núm chỉnh cốt lõi.",
          lesson: "SWIM trả giá thời gian phát hiện (ping-req, rồi suspect) để đổi lấy ít báo nhầm, mà vẫn giữ tải mỗi node là hằng số.",
        },
      ],
    },
  ],
});
