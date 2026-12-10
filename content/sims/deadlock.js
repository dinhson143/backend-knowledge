BK.sim({
  id: "deadlock",
  title: "Deadlock và lock ordering",
  h: 330,
  topics: ["concurrency", "conc-livelock-starvation"],
  scenario: "T1 chuyển tiền A → B, T2 chuyển B sang A cùng lúc, mỗi thread cần khoá cả hai tài khoản.",
  context: "Chuyển tiền khoá **cả hai tài khoản**, và deadlock xảy ra khi đủ 4 điều kiện Coffman: mutual exclusion, hold & wait, no preemption, circular wait. Chữ dưới T1, T2 (\"giữ X · chờ Y\") là hold & wait; chữ dưới Lock A, Lock B cho biết ai đang giữ.",
  nodes: [
    { id: "T1", x: 130, y: 165, label: "Thread T1" },
    { id: "T2", x: 670, y: 165, label: "Thread T2" },
    { id: "A", x: 400, y: 55, label: "Lock A", s: "free" },
    { id: "B", x: 400, y: 265, label: "Lock B", s: "free" },
  ],
  variants: [
    {
      name: "Gây deadlock",
      steps: [
        {
          note: "T1 lấy lock A.",
          msgs: [["T1", "A", "acquire"], ["A", "T1", "OK", "ok"]],
          set: { A: "held by T1", T1: "giữ A" },
          detail: "T1 khoá tài khoản nguồn trước; A đang free nên thành công.",
        },
        {
          note: "Cùng lúc T2 lấy lock B.",
          msgs: [["T2", "B", "acquire"], ["B", "T2", "OK", "ok"]],
          set: { B: "held by T2", T2: "giữ B" },
          detail: "Mỗi thread theo quy tắc hợp lý cục bộ \"khoá nguồn trước\", nhưng hướng chuyển ngược nên **thứ tự lấy lock ngược nhau**. Đây là mầm của deadlock.",
        },
        {
          note: "T1 chờ T2 nhả B, T2 chờ T1 nhả A.",
          msgs: [{ par: [["T1", "B", "acquire…", "warn"], ["T2", "A", "acquire…", "warn"]] }],
          set: { T1: "giữ A · chờ B ⏳", T2: "giữ B · chờ A ⏳" },
          detail: "Mỗi bên giữ một lock trong khi chờ lock kia, và không ai bị buộc nhả. Không lỗi, không exception, cả hai chỉ đứng chờ.",
        },
        {
          note: "**Circular wait** — không ai nhả lock, cả hai treo vĩnh viễn.",
          bad: ["T1", "T2"],
          lesson: "Deadlock cần đủ 4 điều kiện: mutual exclusion, hold & wait, no preemption, circular wait.",
          detail: "Lỗi **im lặng**: CPU không tăng, không log, chỉ thấy request timeout và thread pool cạn dần. Database thì có deadlock detector: PostgreSQL chờ lock quá `deadlock_timeout` (mặc định 1s) mới kiểm tra vòng chờ rồi huỷ một transaction (https://www.postgresql.org/docs/current/runtime-config-locks.html), MySQL InnoDB phát hiện ngay và rollback một bên; app chỉ cần retry. Còn lock trong code ứng dụng thì không ai phát hiện giúp.",
        },
      ],
    },
    {
      name: "Lock ordering",
      steps: [
        {
          note: "Luật lấy lock **theo thứ tự cố định** (A trước B), nên T1 lấy A.",
          msgs: [["T1", "A", "acquire"], ["A", "T1", "OK", "ok"]],
          set: { A: "held by T1", T1: "giữ A" },
          detail: "Ví dụ theo account id tăng dần, bất kể chiều chuyển tiền. Quy tắc không bỏ lock nào, chỉ ép cùng một thứ tự.",
        },
        {
          note: "T2 cũng phải lấy A trước nên chờ, nhưng **không giữ lock nào**.",
          msgs: [["T2", "A", "acquire…", "warn"]],
          set: { T2: "chờ A ⏳ (không giữ gì)" },
          detail: "T1 đang giữ A nên T2 chờ. Không ai giữ lock \"lớn hơn\" rồi chờ lock \"nhỏ hơn\", nên vòng chờ không thể hình thành.",
        },
        {
          note: "T1 lấy tiếp B, làm xong, nhả cả hai.",
          msgs: [
            ["T1", "B", "acquire"],
            ["B", "T1", "OK", "ok"],
            { par: [["T1", "A", "release", "ok"], ["T1", "B", "release", "ok"]] },
          ],
          set: { T1: "xong ✓", A: "free", B: "free" },
          detail: "B đang free vì T2 chưa đụng vào. Cái giá duy nhất là T2 phải chờ T1 chạy xong, nhưng hai lần chuyển tiền chạm cùng tài khoản vốn phải chạy tuần tự thì mới đúng.",
        },
        {
          note: "T2 lấy A rồi B — không có vòng chờ.",
          msgs: [["T2", "A", "acquire"], ["T2", "B", "acquire"]],
          set: { T2: "giữ A, B ✓", A: "held by T2", B: "held by T2" },
          good: ["T2"],
          lesson: "Lock ordering phá điều kiện circular wait.",
          detail: "Đây là cách rẻ và chắc nhất, nhưng phải biết trước mọi lock cần lấy và mọi code path phải tuân thủ; quên một chỗ là deadlock quay lại. Có thể thêm lớp phòng hờ: `tryLock` có timeout, lấy không được thì nhả hết lock đang giữ rồi retry có backoff.",
        },
      ],
    },
  ],
});
