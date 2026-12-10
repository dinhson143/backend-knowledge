BK.sim({
  id: "py-task-queues",
  title: "Celery khi deploy: ack trước khi chạy hay acks_late",
  topics: ["py-task-queues", "py-celery-ops"],
  scenario: "Đang deploy thì worker cũ bị kill giữa task gửi hoá đơn của đơn 42; xem message còn trong broker để worker mới chạy lại không.",
  context: "Task `send_receipt(42)` gửi mail kèm `idempotency_key`, lưu PDF hoá đơn mất vài phút, rồi đánh dấu `receipt_sent_at`. Pod worker chạy trên Kubernetes với grace period mặc định 30 giây, broker là RabbitMQ. Mail API trong ví dụ bỏ qua request trùng key.",
  h: 310,
  nodes: [
    { id: "web", x: 65, y: 150, label: "Web", w: 100 },
    { id: "broker", x: 320, y: 150, label: "Broker (RabbitMQ)", w: 170, s: "ready: rỗng" },
    { id: "old", x: 535, y: 50, label: "Worker cũ" },
    { id: "new", x: 535, y: 250, label: "Worker mới", s: "chưa chạy" },
    { id: "mail", x: 735, y: 150, label: "Mail API", w: 100 },
  ],
  variants: [
    {
      name: "Mặc định: ack trước khi chạy",
      steps: [
        {
          note: "Web gửi task sau khi transaction của đơn 42 commit.",
          msgs: [["web", "broker", "send_receipt(42)"]],
          set: { web: "đơn 42 đã commit", broker: "ready: [42]" },
          detail: "`delay_on_commit()` (Celery 5.4+, dùng với Django) chỉ gửi message khi transaction commit, nên worker không đọc phải dòng chưa tồn tại (https://docs.celeryq.dev/en/stable/userguide/tasks.html). Message nằm trong queue, chờ worker lấy.",
        },
        {
          note: "Worker cũ nhận message và **ack ngay**, trước khi chạy task.",
          msgs: [["broker", "old", "deliver 42"], ["old", "broker", "ack", "warn"]],
          set: { broker: "rỗng · không unacked", old: "chạy 42 · đã ack" },
          detail: "Ack (acknowledge) là lời worker báo broker \"xong rồi, xoá đi\". Worker không biết task có idempotent không, nên mặc định Celery ack ngay trước khi chạy để task đã bắt đầu không bao giờ chạy lại (https://docs.celeryq.dev/en/stable/userguide/tasks.html). Từ đây broker không còn bản nào của task 42.",
        },
        {
          note: "Task gửi mail cho khách, rồi bắt đầu lưu PDF hoá đơn.",
          msgs: [["old", "mail", "send key=receipt-42"], ["mail", "old", "202 đã nhận", "ok"]],
          set: { mail: "đã gửi receipt-42", old: "đang lưu PDF" },
          detail: "Phần gửi mail đã xong. Phần lưu PDF và đánh dấu `receipt_sent_at` còn phải chạy thêm vài phút.",
        },
        {
          note: "Deploy: kubelet gửi `SIGTERM`, worker vào **warm shutdown**.",
          set: { old: "warm shutdown · chờ task" },
          detail: "Nhận `TERM`, worker ngừng lấy task mới và chạy nốt task đang chạy trước khi thoát (https://docs.celeryq.dev/en/stable/userguide/workers.html). Nhưng kubelet chỉ chờ grace period, mặc định 30 giây (https://kubernetes.io/docs/concepts/workloads/pods/pod-lifecycle/).",
        },
        {
          note: "Hết 30 giây, kubelet gửi `SIGKILL`: worker chết khi PDF chưa lưu xong.",
          cut: [["broker", "old"]],
          set: { old: "chết giữa task" },
          bad: ["old"],
          detail: "`SIGKILL` không bắt được nên task không kịp dọn dẹp. Docs Celery cảnh báo: kill worker thì task đang chạy bị mất, trừ khi task bật `acks_late` (https://docs.celeryq.dev/en/stable/userguide/workers.html).",
        },
        {
          note: "Worker mới lên, nghe queue nhưng **không còn task 42** để chạy.",
          set: { new: "rảnh · queue rỗng", broker: "không còn 42" },
          bad: ["new"],
          detail: "Message đã bị ack từ bước 2 nên broker coi như xong. Khách có mail nhưng hoá đơn không được lưu và đơn 42 không bao giờ được đánh dấu; không ai biết nếu không có log hay cảnh báo riêng.",
          lesson: "Ack trước khi chạy nghĩa là worker chết giữa chừng thì phần còn lại của task mất hẳn, vì broker không còn message để giao lại.",
        },
      ],
    },
    {
      name: "acks_late + task idempotent",
      steps: [
        {
          note: "Web gửi task; cấu hình đã bật `task_acks_late=True`.",
          msgs: [["web", "broker", "send_receipt(42)"]],
          set: { web: "đơn 42 đã commit", broker: "ready: [42]" },
          detail: "`task_acks_late` mặc định tắt; bật thì message được ack **sau** khi task chạy xong (https://docs.celeryq.dev/en/stable/userguide/configuration.html). Đổi lại, docs nói task có thể chạy nhiều lần nếu worker chết giữa chừng.",
        },
        {
          note: "Worker cũ nhận message nhưng **chưa ack**; broker giữ nó ở trạng thái unacked.",
          msgs: [["broker", "old", "deliver 42"]],
          set: { broker: "unacked: [42]", old: "chạy 42 · chưa ack" },
          detail: "Unacked là trạng thái đã giao cho worker nhưng chưa nhận ack: broker không giao message cho worker khác, nhưng vẫn giữ nó. Nếu kênh giao nó bị đóng trước khi có ack, broker sẽ đưa lại vào queue.",
        },
        {
          note: "Task gửi mail kèm `idempotency_key`, rồi bắt đầu lưu PDF.",
          msgs: [["old", "mail", "send key=receipt-42"], ["mail", "old", "202 đã nhận", "ok"]],
          set: { mail: "đã gửi receipt-42", old: "đang lưu PDF" },
          detail: "Key `receipt-42` cố định theo đơn, không sinh ngẫu nhiên mỗi lần chạy, nên lần chạy lại gửi đúng key cũ.",
        },
        {
          note: "Deploy: `SIGTERM`, warm shutdown; hết 30 giây thì `SIGKILL`.",
          cut: [["broker", "old"]],
          set: { old: "SIGKILL · chưa ack" },
          bad: ["old"],
          detail: "Kubelet gửi `TERM`, chờ grace period rồi gửi `KILL` cho mọi process còn sống (https://kubernetes.io/docs/concepts/workloads/pods/pod-lifecycle/). Cả process chính lẫn process con chết, nên connection tới broker đóng khi task 42 chưa ack.",
        },
        {
          note: "RabbitMQ thấy connection đóng nên **requeue** message 42.",
          set: { broker: "ready: [42] · giao lại" },
          good: ["broker"],
          detail: "Delivery chưa ack được tự động đưa lại queue khi channel hoặc connection đóng, kèm cờ `redelivered` (https://www.rabbitmq.com/docs/confirms). Với Redis, message phải chờ hết `visibility_timeout`, mặc định 1 giờ (https://docs.celeryq.dev/en/stable/getting-started/backends-and-brokers/redis.html). Nếu chỉ process con chết còn process chính sống, Celery vẫn ack, trừ khi bật `task_reject_on_worker_lost`.",
        },
        {
          note: "Worker mới chạy lại task từ đầu và gửi mail với **cùng key**.",
          msgs: [["broker", "new", "deliver 42 (lại)"], ["new", "mail", "send key=receipt-42", "warn"], ["mail", "new", "trùng key · bỏ qua", "ok"]],
          set: { new: "chạy lại 42", mail: "bỏ bản trùng" },
          detail: "`receipt_sent_at` vẫn trống vì lần trước chết trước khi đánh dấu, nên task không biết mail đã gửi. Theo giả định của ví dụ, Mail API nhận ra key cũ và không gửi lần hai, nên khách chỉ nhận một mail. Mail API thật có làm vậy hay không thì phải xem docs của nhà cung cấp; nếu API không hỗ trợ, task phải tự ghi lại key đã gửi và kiểm tra trước khi gửi.",
        },
        {
          note: "Task lưu PDF, đánh dấu đơn 42 rồi **ack**; broker xoá message.",
          msgs: [["new", "broker", "ack", "ok"]],
          set: { new: "xong 42 · đã ack", broker: "rỗng · không unacked" },
          good: ["new"],
          detail: "Chỉ lúc này message mới rời broker. Task dài hơn grace period sẽ bị kill và chạy lại từ đầu mỗi lần deploy, nên cần chia nhỏ hoặc nới grace period.",
          lesson: "`acks_late` giữ message tới khi task xong nên không mất task khi worker chết, nhưng task sẽ chạy lại, vì vậy mọi tác dụng ra ngoài phải idempotent.",
        },
      ],
    },
  ],
});
