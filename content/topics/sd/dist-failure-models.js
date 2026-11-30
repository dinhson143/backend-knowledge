BK.topic({
  id: "dist-failure-models",
  track: "sd",
  section: "sd-core",
  title: "Partial Failure & Failure Models",
  goal: "Mô tả hệ phân tán hỏng thế nào và vì sao không có \"exactly once\" miễn phí",
  needs: ["cap", "replication"],
  tldr: {
    t: "Hệ phân tán hỏng **từng phần**: node chết, tin nhắn mất hoặc trễ. Mô hình lỗi gồm ba trục: **liên kết mạng**, **hành vi node**, **tính đồng bộ thời gian**.",
    why: "Timeout không phân biệt được node chết với node chậm hay mạng mất tin; mọi thiết kế phải chấp nhận điều đó.",
  },
  story: {
    problem: "Client gửi request, hết giờ chờ mà không có phản hồi, và không ai biết server đã xử lý chưa.",
    idea: "Chọn mô hình lỗi rõ ràng, rồi thiết kế để retry an toàn thay vì cố biết chắc.",
    tradeoff: "Mô hình hẹp thì thuật toán đơn giản nhưng sai khi thực tế vượt giả định; mô hình rộng thì đắt.",
  },
  table: {
    head: ["Trục", "Các lựa chọn", "Ý nghĩa"],
    rows: [
      {
        cells: ["Liên kết mạng", "Reliable, fair-loss, arbitrary", "Tin có thể mất, lặp hoặc bị kẻ xấu sửa"],
        why: "Fair-loss: gửi lại đủ nhiều thì cuối cùng sẽ tới. Thêm retry và lọc trùng ở bên nhận thì thành reliable (https://www.cl.cam.ac.uk/teaching/2122/ConcDisSys/dist-sys-notes.pdf).",
      },
      {
        cells: ["Hành vi node", "Crash-stop, crash-recovery, Byzantine", "Chết hẳn, chết rồi sống lại, hoặc làm sai tuỳ ý"],
        why: "Crash-recovery mất dữ liệu trong RAM nhưng giữ dữ liệu trên đĩa; Byzantine là node lệch khỏi thuật toán, kể cả cố ý (cùng nguồn).",
      },
      {
        cells: ["Thời gian", "Synchronous, partially synchronous, asynchronous", "Trễ có chặn trên, có lúc không, hay không đảm bảo"],
        why: "Partially synchronous là thoả hiệp: hệ thống bất đồng bộ trong những khoảng hữu hạn nhưng không biết trước, còn lại thì đồng bộ (cùng nguồn).",
      },
    ],
  },
  points: [
    {
      t: "**Two generals problem**: hai bên chỉ liên lạc qua kênh có thể mất tin thì không giao thức nào làm cả hai chắc chắn đã đồng ý.",
      why: "Mỗi lời xác nhận lại có thể mất, nên luôn còn một bên không chắc (https://www.cl.cam.ac.uk/teaching/2122/ConcDisSys/dist-sys-notes.pdf, mục 2.1).",
    },
    {
      t: "**Failure detector** gắn nhãn \"chết\" cho node không trả lời trong hạn. Nó chỉ chính xác trong hệ synchronous, crash-stop, liên kết reliable.",
      why: "Với partially synchronous chỉ có eventually perfect detector: có timeout nhầm tạm thời rồi cuối cùng đúng. Cơ chế cụ thể: xem `gossip-failure-detection`.",
    },
    {
      t: "**Không biết server xử lý chưa thì gửi lại.** Bảo đảm theo cách gửi: at-most-once (không retry), at-least-once (retry tới khi ack), exactly-once (retry cộng idempotence hoặc dedup).",
      why: "Exactly-once là hiệu ứng, không phải số lần chạy: cập nhật có thể chạy nhiều lần nhưng kết quả như một lần. Chi tiết: xem `idempotency`.",
    },
    "**Dedup phải lưu qua crash.** Trong mô hình crash-recovery, node nhận phải ghi ID request (hoặc metadata của nó) vào bộ nhớ bền, nếu không sau khi khởi động lại nó không nhận ra bản trùng.",
    {
      t: "**Byzantine** cần ít hơn một phần ba node độc hại: cụm 3f + 1 node chịu được f node sai.",
      why: "Hệ nội bộ chạy cùng phần mềm thường giả định crash-recovery; Byzantine dành cho nơi có node không tin cậy, như blockchain.",
    },
    {
      t: "**FLP**: không có thuật toán consensus tất định nào đảm bảo kết thúc trong hệ asynchronous crash-stop.",
      why: "Paxos và Raft dùng đồng hồ chỉ cho timeout để có tiến triển; tính đúng không phụ thuộc thời gian. Xem `consensus`.",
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
