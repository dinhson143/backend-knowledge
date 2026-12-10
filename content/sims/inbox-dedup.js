BK.sim({
  id: "inbox-dedup",
  title: "Inbox: consumer crash sau commit, broker giao lại, inbox chặn bản trùng",
  topics: ["inbox-pattern"],
  scenario: "Consumer cộng 50k vào ví khi nhận `PaymentReceived#m-9`, commit xong thì crash trước khi ack; broker giao lại message, xem ví có bị cộng hai lần không.",
  context: "Inbox là bảng `(consumer, message_id)` trên **cùng database** với dữ liệu nghiệp vụ, chèn trong **cùng transaction** với thay đổi; trùng khoá chính nghĩa là đã xử lý, nên rollback và ack (https://microservices.io/patterns/communication-style/idempotent-consumer.html). Thứ tự: commit rồi mới ack.",
  nodes: [
    { id: "broker", x: 90, y: 150, label: "Broker", s: "m-9 chưa ack" },
    { id: "cons", x: 330, y: 150, label: "Consumer", s: "wallet-svc" },
    { id: "inbox", x: 690, y: 70, label: "Bảng inbox", s: "trống" },
    { id: "acc", x: 690, y: 230, label: "Bảng wallets", s: "u1: 100k" },
  ],
  h: 300,
  variants: [
    {
      name: "Có inbox",
      steps: [
        {
          note: "Broker giao `m-9`; consumer mở transaction, chèn `(wallet-svc, m-9)` vào inbox thành công.",
          msgs: [["broker", "cons", "m-9: +50k cho u1"], ["cons", "inbox", "INSERT (wallet-svc, m-9)"]],
          set: { inbox: "(wallet-svc, m-9) · chưa commit" },
          detail: "Khoá chính gồm cả tên consumer, nên cùng message tới hai consumer khác nhau là hai dòng riêng.",
        },
        {
          note: "Cùng transaction: cộng 50k vào ví u1, rồi **commit**.",
          msgs: [["cons", "acc", "UPDATE u1 += 50k"], ["cons", "acc", "COMMIT", "ok"]],
          set: { acc: "u1: 150k", inbox: "(wallet-svc, m-9) ✓" },
          detail: "Inbox và ví commit cùng lúc hoặc cùng không: không có trạng thái \"đã cộng tiền mà chưa đánh dấu\".",
        },
        {
          note: "Consumer **crash** trước khi kịp ack; broker giao lại `m-9`.",
          msgs: [["broker", "cons", "m-9 (giao lại)", "warn"]],
          set: { cons: "khởi động lại" },
          bad: ["cons"],
          detail: "Broker không nhận ack nên coi như chưa xử lý: giao at-least-once nghĩa là consumer chắc chắn gặp bản trùng.",
        },
        {
          note: "Chèn `(wallet-svc, m-9)` lần hai **trùng khoá chính**: rollback, ack, bỏ qua.",
          msgs: [["cons", "inbox", "INSERT (wallet-svc, m-9)"], ["inbox", "cons", "duplicate key", "err"], ["cons", "broker", "ack m-9", "ok"]],
          set: { broker: "m-9 đã ack", acc: "u1: 150k (đúng)" },
          good: ["acc"],
          detail: "Hai bản giao cùng lúc thì PostgreSQL bắt bên chèn sau chờ bên trước commit rồi mới báo trùng, nên vẫn chỉ một bên cộng tiền.",
          lesson: "Ghi dấu \"đã xử lý\" cùng transaction với thay đổi nghiệp vụ, commit rồi mới ack: crash ở bất kỳ đâu chỉ gây giao lại, và inbox chặn bản giao lại.",
        },
      ],
    },
    {
      name: "Không có inbox",
      steps: [
        {
          note: "Broker giao `m-9`; consumer cộng 50k và commit.",
          msgs: [["broker", "cons", "m-9: +50k cho u1"], ["cons", "acc", "UPDATE u1 += 50k · COMMIT", "ok"]],
          set: { acc: "u1: 150k" },
        },
        {
          note: "Consumer crash trước khi ack; broker giao lại `m-9`.",
          msgs: [["broker", "cons", "m-9 (giao lại)", "warn"]],
          bad: ["cons"],
        },
        {
          note: "Consumer không biết đã xử lý, cộng thêm 50k lần nữa.",
          msgs: [["cons", "acc", "UPDATE u1 += 50k · COMMIT"], ["cons", "broker", "ack m-9", "ok"]],
          set: { acc: "u1: 200k ✗" },
          bad: ["acc"],
          detail: "Ack trước commit cũng không cứu được: crash giữa ack và commit làm **mất** message, vì broker đã xoá còn database chưa có gì.",
          lesson: "Không có dấu \"đã xử lý\" trong cùng transaction, at-least-once biến thành cộng tiền hai lần.",
        },
      ],
    },
  ],
});
