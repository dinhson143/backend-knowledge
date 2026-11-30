BK.topic({
  id: "gossip-failure-detection",
  track: "sd",
  section: "sd-core",
  title: "Gossip & Failure Detection",
  goal: "Giải thích cách cụm lớn biết node nào sống bằng heartbeat, gossip và SWIM",
  needs: ["replication", "consistent-hashing"],
  tldr: {
    t: "**Gossip** (lan tin kiểu tin đồn): mỗi node định kỳ trao đổi trạng thái với vài node ngẫu nhiên. **SWIM** thêm dò ping gián tiếp và bước nghi ngờ để giảm báo nhầm.",
    why: "Heartbeat tới mọi node làm tải mạng tăng theo bình phương số node; gossip giữ tải mỗi node gần như hằng số.",
  },
  story: {
    problem: "Cụm 1000 node cần biết node nào chết, mà mọi node gửi heartbeat cho mọi node thì mạng ngập.",
    idea: "Mỗi vòng, mỗi node dò một node ngẫu nhiên và kèm tin thành viên mới vào chính các gói đó.",
    tradeoff: "Thông tin chỉ nhất quán dần, và không bao giờ phân biệt chắc chắn node chết với node chậm.",
  },
  table: {
    head: ["Cách", "Tải mạng", "Điểm yếu"],
    rows: [
      {
        cells: ["Mọi node gửi heartbeat về một server", "Tập trung vào một chỗ", "Server thành điểm nóng"],
        why: "Gửi tất cả heartbeat về một server tạo hot spot (https://www.cs.cornell.edu/projects/Quicksilver/public_pdfs/SWIM.pdf).",
      },
      {
        cells: ["Heartbeat tới mọi node", "Tăng theo bình phương số node", "Không scale"],
        why: "Gửi heartbeat cho mọi thành viên làm tải mạng và nhóm tăng theo bình phương kích thước nhóm (cùng nguồn).",
      },
      {
        cells: ["SWIM", "Hằng số mỗi node", "Có báo nhầm, cần cơ chế nghi ngờ"],
        why: "Tải kỳ vọng mỗi thành viên là hằng số, không đổi theo kích thước nhóm (cùng nguồn).",
      },
    ],
  },
  points: [
    {
      t: "**Một vòng SWIM**: node M ping một node ngẫu nhiên; không có ack trong hạn thì nhờ k node khác ping hộ (**ping-req**). Không ai nhận được ack thì M coi node đó đã hỏng.",
      why: "Ping gián tiếp tránh kết luận sai khi chỉ đường mạng giữa M và node đích có vấn đề.",
    },
    {
      t: "**Suspicion**: node không phản hồi trước tiên chỉ bị \"nghi ngờ\"; hết thời gian chờ định trước mới bị tuyên bố hỏng, và nếu nó trả lời kịp thì được hồi phục.",
      why: "Timeout dài làm giảm báo nhầm nhưng tăng thời gian phát hiện; đây là điều chỉnh cốt lõi.",
    },
    {
      t: "**Tin lan kèm gói ping và ack**, không cần multicast riêng. Độ trễ lan tin tăng theo logarit số node.",
      why: "Không phát thêm gói nào ngoài ping, ping-req, ack nên tải vẫn hằng số.",
    },
    {
      t: "**Timeout đặt thế nào**: SWIM chọn timeout dựa trên round-trip time đo được, nhỏ hơn protocol period.",
      why: "Bước nghi ngờ chuyển phần báo nhầm do gói trễ thành thời gian chờ thêm, thay vì kết luận ngay.",
    },
    {
      t: "**Cassandra chạy gossip mỗi giây**: cập nhật heartbeat của chính nó, chọn một node ngẫu nhiên để trao đổi, thử node không liên lạc được, và nói chuyện với seed node nếu chưa.",
      why: "Trạng thái được đánh phiên bản bằng `(generation, version)` để node bỏ qua thông tin cũ (https://cassandra.apache.org/doc/latest/cassandra/architecture/dynamo.html).",
    },
    {
      t: "**Mỗi node tự quyết định node khác sống hay chết** bằng Phi Accrual Failure Detector, dựa trên heartbeat nhận được. Trạng thái UP/DOWN là quyết định cục bộ, không lan bằng gossip.",
      why: "Node bị coi là chết thì không nhận đọc, còn ghi được lưu thành hint cho tới khi nó quay lại.",
    },
  ],
  tips: [
    "Nói rõ gossip cho cuối cùng nhất quán chứ không tức thì, nên dùng cho thành viên cụm, không cho dữ liệu cần đồng thuận (xem `consensus`).",
  ],
  cards: [
    ["Cassandra biết node nào sống bằng cách nào?", "Gossip mỗi giây trao đổi heartbeat; mỗi node chạy Phi Accrual Failure Detector và tự quyết, không lan trạng thái UP/DOWN."],
    ["Timeout phát hiện lỗi đặt bao nhiêu?", "Theo round-trip time đo được, kèm bước nghi ngờ: timeout dài giảm báo nhầm nhưng phát hiện chậm hơn."],
    ["Gossip lan tin trong bao nhiêu vòng?", "Không có số vòng cố định: theo SWIM, độ trễ lan tin tăng chậm, theo logarit số node."],
  ],
});
