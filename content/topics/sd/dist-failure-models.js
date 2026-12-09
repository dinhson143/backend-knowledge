BK.topic({
  id: "dist-failure-models",
  track: "sd",
  section: "sd-core",
  title: "Partial Failure & Failure Models",
  goal: "Mô tả hệ phân tán hỏng thế nào và vì sao không có \"exactly once\" miễn phí",
  needs: ["cap"],
  tldr: {
    t: "Hệ phân tán hỏng **từng phần**: node chết, tin nhắn mất hoặc trễ. Mô hình lỗi gồm ba trục: **liên kết mạng**, hành vi node, tính đồng bộ thời gian.",
    why: "Timeout không phân biệt được node chết với node chậm hay mạng mất tin; mọi thiết kế phải chấp nhận điều đó.",
  },
  story: {
    problem: "Client gửi request, hết giờ chờ mà không có phản hồi, và không ai biết server đã xử lý chưa.",
    idea: "Chọn mô hình lỗi rõ ràng, rồi thiết kế để retry an toàn thay vì cố biết chắc.",
    tradeoff: "Mô hình hẹp thì thuật toán đơn giản nhưng sai khi thực tế vượt giả định; mô hình rộng thì đắt.",
  },
  diagrams: [
    {
      src: "content/svg/dist-failure-models-timeout.svg",
      caption: "Request mất, server crash sau khi ghi, response trễ: ba sự cố khác nhau mà client chỉ thấy cùng một timeout.",
      source: "https://www.cl.cam.ac.uk/teaching/2122/ConcDisSys/dist-sys-notes.pdf",
    },
  ],
  table: {
    head: ["Trục", "Các lựa chọn", "Ý nghĩa"],
    rows: [
      {
        cells: ["Liên kết mạng", "Reliable, fair-loss, arbitrary", "Tin mất, lặp hoặc bị kẻ xấu sửa"],
        why: "Fair-loss: gửi lại đủ nhiều thì cuối cùng sẽ tới. Thêm retry và lọc trùng ở bên nhận thì thành reliable (https://www.cl.cam.ac.uk/teaching/2122/ConcDisSys/dist-sys-notes.pdf).",
      },
      {
        cells: ["Hành vi node", "Crash-stop, crash-recovery, Byzantine", "Chết hẳn, sống lại, sai tuỳ ý"],
        why: "Crash-recovery mất dữ liệu trong RAM nhưng giữ dữ liệu trên đĩa; Byzantine là node lệch khỏi thuật toán, kể cả cố ý (cùng nguồn). Paxos và Raft giả định crash-recovery cùng partially synchronous, cặp mô hình sát thực tế nhất với datacenter nội bộ (cùng nguồn, mục 6.1). Giả định \"đĩa sống qua crash\" vẫn có thể sai: đĩa hỏng làm node quên dữ liệu đã xác nhận, và ZooKeeper bản gốc khi đó có thể mất dữ liệu (https://www.usenix.org/conference/fast18/presentation/alagappan).",
      },
      {
        cells: ["Thời gian", "Synchronous, partially synchronous, asynchronous", "Trễ có chặn, có lúc, không đảm bảo"],
        why: "Partially synchronous là thoả hiệp: hệ thống bất đồng bộ trong các khoảng hữu hạn không biết trước, còn lại đồng bộ (cùng nguồn).",
      },
    ],
  },
  points: [
    {
      t: "**Two generals problem**: hai bên liên lạc qua kênh có thể mất tin thì không giao thức nào làm cả hai chắc đã đồng ý.",
      why: "Mỗi lời xác nhận lại có thể mất, nên luôn còn một bên không chắc (https://www.cl.cam.ac.uk/teaching/2122/ConcDisSys/dist-sys-notes.pdf, mục 2.1).",
    },
    {
      t: "**Failure detector** gắn nhãn \"chết\" cho node không trả lời trong hạn. Nó chỉ chính xác trong hệ synchronous, crash-stop, liên kết reliable.",
      why: "Với partially synchronous chỉ có eventually perfect detector: có timeout nhầm tạm thời rồi cuối cùng đúng. Cơ chế cụ thể: xem Gossip & Failure Detection.",
    },
    {
      t: "**Không biết server xử lý chưa thì gửi lại.** Có ba mức: at-most-once (không retry), at-least-once (retry tới khi ack), exactly-once (retry cộng dedup).",
      why: "Exactly-once là hiệu ứng, không phải số lần chạy: cập nhật có thể chạy nhiều lần nhưng kết quả như một lần. Chi tiết: xem Idempotency.",
    },
    "**Dedup phải lưu qua crash.** Node nhận phải ghi ID request vào bộ nhớ bền, không thì restart là mất bản trùng.",
    {
      t: "**Byzantine** cần ít hơn một phần ba node độc hại: cụm 3f + 1 node chịu được f node sai.",
      why: "Hệ nội bộ chạy cùng phần mềm thường giả định crash-recovery; Byzantine dành cho nơi có node không tin cậy, như blockchain.",
    },
    {
      t: "**Safety và liveness** — safety nghĩa là điều sai không bao giờ xảy ra; liveness nghĩa là điều cần có cuối cùng sẽ xảy ra.",
      why: "Vi phạm safety chỉ ra được đúng thời điểm và không gỡ lại được, ví dụ cấp trùng một fencing token. Liveness luôn còn cơ hội: request chưa có phản hồi vẫn có thể nhận sau, nên định nghĩa thường chứa chữ \"cuối cùng\" (https://www.cs.cornell.edu/fbs/publications/DefLiveness.pdf). Thuật toán phải giữ safety kể cả khi mọi node chết hay mạng đứt hẳn. Liveness được phép kèm điều kiện, như đa số node còn sống và mạng cuối cùng hồi phục.",
    },
    {
      t: "**FLP**: trong hệ asynchronous, chỉ cần một node có thể crash là không thuật toán consensus tất định nào chắc chắn kết thúc.",
      why: "Paxos và Raft dùng đồng hồ chỉ cho timeout để có tiến triển; tính đúng không phụ thuộc thời gian. Xem Consensus & Leader Election.",
    },
  ],
  tips: [
    "Trả lời \"timeout rồi thì sao\" bằng ba bước: không biết đã xử lý chưa, retry với idempotency key, và dedup lưu bền.",
  ],
  cards: [
    ["Gửi request bị timeout: server đã xử lý chưa?", "Không biết: có thể request mất, server chết, hoặc phản hồi mất. Gửi lại với khoá idempotency."],
    ["Two generals problem nói lên gì?", "Qua kênh có thể mất tin, hai bên không thể cùng chắc chắn đã đồng ý; chỉ giảm rủi ro bằng retry."],
    ["Byzantine có cần cho hệ thống nội bộ?", "Thường không: giả định crash-recovery. Chỉ cần khi có node độc hại hoặc không tin cậy, với ít hơn 1/3 node sai."],
  ],
});
