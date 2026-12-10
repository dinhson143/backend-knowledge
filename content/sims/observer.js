BK.sim({
  id: "observer",
  title: "Observer: 1 subject, nhiều observer",
  topics: ["patterns-gof", "patterns-behavioral"],
  scenario: "Giá cổ phiếu thay đổi, nhiều thành phần cần phản ứng mà Subject không cần biết chúng là ai.",
  context: "**Subject** (Stock AAPL) giữ danh sách observer và gọi `update()` khi giá đổi, chỉ biết interface `Observer` nên thêm observer không phải sửa Subject. Theo dõi giá và số observer dưới Subject, và việc mỗi observer làm khi nhận update.",
  nodes: [
    { id: "subject", x: 160, y: 145, label: "Stock (Subject)", w: 150, s: "AAPL=190" },
    { id: "o1", x: 590, y: 50, label: "Mobile App" },
    { id: "o2", x: 590, y: 145, label: "Email Alert" },
    { id: "o3", x: 590, y: 240, label: "Dashboard" },
  ],
  h: 310,
  steps: [
    {
      note: "3 observer **subscribe** vào Subject.",
      msgs: [
        {
          par: [["o1", "subject", "subscribe"], ["o2", "subject", "subscribe"], ["o3", "subject", "subscribe"]],
        },
      ],
      set: { subject: "AAPL=190 · 3 observers" },
      detail: "Mỗi observer gọi `subject.subscribe(this)`, Subject chỉ giữ một `List<Observer>` và không import class cụ thể nào. Thêm Slack bot chỉ cần implement `Observer` rồi subscribe.",
    },
    {
      note: "Giá đổi, Subject gọi `notify()`, hàm này gọi `update()` của từng observer.",
      msgs: [
        {
          par: [
            ["subject", "o1", "update(195)", "ok"],
            ["subject", "o2", "update(195)", "ok"],
            ["subject", "o3", "update(195)", "ok"],
          ],
        },
      ],
      set: { subject: "AAPL=195" },
      detail: "Giá đổi từ 190 lên 195, Subject lặp danh sách và gọi `update(195)` **đồng bộ, cùng thread**: observer chậm (email mất 2s) làm cả vòng chậm, observer ném exception có thể chặn các observer sau. Đây là kiểu **push**; kiểu pull chỉ báo \"đã đổi\" để observer tự hỏi lại.",
    },
    {
      note: "Mỗi observer tự xử lý theo cách riêng.",
      set: { o1: "push notification", o2: "gửi email", o3: "vẽ lại chart" },
      detail: "Cùng dữ liệu, Mobile App đẩy notification, Email Alert gửi email, Dashboard vẽ lại chart. Observer nên đẩy việc nặng sang queue hoặc thread khác để không chặn Subject.",
    },
    {
      note: "Email Alert **unsubscribe**, nên lần giá đổi sau chỉ còn 2 observer nhận.",
      msgs: [
        ["o2", "subject", "unsubscribe", "warn"],
        { par: [["subject", "o1", "update(198)", "ok"], ["subject", "o3", "update(198)", "ok"]] },
      ],
      set: { subject: "AAPL=198 · 2 observers", o2: "" },
      lesson: "Observer cho một Subject báo tới N observer mà hai bên chỉ phụ thuộc interface (loose coupling).",
      detail: "Lần giá đổi sang 198, chỉ Mobile App và Dashboard nhận `update(198)`. Observer quên unsubscribe khi bị huỷ thì Subject vẫn giữ tham chiếu, GC không thu hồi được: lỗi **lapsed listener**, nguồn memory leak kinh điển.",
    },
  ],
});
