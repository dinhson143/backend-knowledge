BK.sim({
  id: "command-ack",
  title: "Vòng đời lệnh tới thiết bị: push, pull và ack",
  topics: ["command-delivery-ack"],
  scenario: "Admin gửi một lệnh tới thiết bị; xem lệnh đi qua các bước tạo, push đánh thức, pull, thực thi và ack, rồi xem chuyện gì xảy ra khi response rớt hoặc push bị mất.",
  context: "Push chỉ **đánh thức**, pull từ DB mới là nguồn sự thật, và server chỉ chốt lệnh khi nhận ack `(id, version)`. Theo dõi dòng chữ dưới Database (trạng thái lệnh) và Thiết bị (đã thực thi chưa).",
  nodes: [
    { id: "admin", x: 80, y: 60, label: "Admin" },
    { id: "api", x: 330, y: 60, label: "API", w: 150 },
    { id: "db", x: 330, y: 200, label: "Database", w: 190, s: "lệnh: —" },
    { id: "push", x: 620, y: 200, label: "Push (FCM/APNs)", w: 160 },
    { id: "dev", x: 620, y: 60, label: "Thiết bị", w: 160, s: "chưa có lệnh" },
  ],
  h: 280,
  variants: [
    {
      name: "Bình thường",
      steps: [
        {
          note: "Admin tạo lệnh; server ghi lệnh PENDING và bản ghi outbox trong **một transaction**.",
          msgs: [["admin", "api", "tạo lệnh"], ["api", "db", "INSERT cmd c1 v1 PENDING + outbox; COMMIT"]],
          set: { db: "c1 v1: PENDING" },
          detail: "Ghi lệnh và bản ghi cần gửi push cùng transaction thì không có lệnh nào tạo ra mà thiếu tín hiệu đánh thức.",
        },
        {
          note: "Từ bản ghi outbox, server cập nhật cache lệnh của thiết bị rồi gửi push đánh thức.",
          msgs: [["db", "push", "wake (không chứa lệnh)"], ["push", "dev", "wake", "ok"]],
          detail: "Cache (không vẽ trong hình) được cập nhật trước push, để lần pull ngay sau khi thiết bị tỉnh dậy thấy lệnh mới chứ không đọc phải kết quả cũ báo EMPTY (không có lệnh). Push chỉ mang tín hiệu nhỏ, không mang nội dung lệnh.",
        },
        {
          note: "Thiết bị gọi API có xác thực để **pull** lệnh; trạng thái thành DELIVERED.",
          msgs: [["dev", "api", "pull"], ["api", "db", "UPDATE c1 → DELIVERED"], ["api", "dev", "lệnh c1 v1", "ok"]],
          set: { db: "c1 v1: DELIVERED", dev: "nhận c1 v1" },
          detail: "Kéo qua API riêng nên xác thực được thiết bị và không cần tin nội dung push. DELIVERED là trạng thái trung gian, chưa phải hoàn tất.",
        },
        {
          note: "Thiết bị thực thi lệnh rồi gửi ack `(c1, v1)`; server chốt ACKED.",
          msgs: [["dev", "api", "ack (c1, v1)"], ["api", "db", "UPDATE c1 → ACKED"]],
          set: { db: "c1 v1: ACKED ✓", dev: "đã thực thi c1" },
          good: ["db", "dev"],
          lesson: "Lệnh chỉ hoàn tất khi nhận ack tường minh `(id, version)`; trước đó nó vẫn có thể được giao lại.",
          detail: "Ack trùng trả kết quả an toàn, không đổi trạng thái lần hai. Ack sai version bị bỏ để lệnh mới hơn không bị ghi đè.",
        },
      ],
    },
    {
      name: "Response rớt: serve-is-ack",
      steps: [
        {
          note: "Thiết bị pull, server **trả lệnh và coi như xong** (serve-is-ack).",
          msgs: [["dev", "api", "pull"], ["api", "db", "đánh dấu c1 DONE ngay khi trả"]],
          set: { db: "c1: DONE (chưa chờ ack)" },
          detail: "Server đánh dấu hoàn tất ngay lúc trả lệnh, không chờ thiết bị báo đã nhận.",
        },
        {
          note: "Response rớt trên mạng yếu; thiết bị chưa từng nhận lệnh.",
          msgs: [["api", "dev", "lệnh c1 (mất)", "err"]],
          set: { dev: "không nhận được gì" },
          bad: ["dev"],
          detail: "Từ phía server không phân biệt được thiết bị đã nhận hay chưa, nhưng trạng thái đã là DONE.",
        },
        {
          note: "Lần pull sau, server không còn gì để giao: **lệnh mất vĩnh viễn**.",
          msgs: [["dev", "api", "pull (lại)"], ["api", "dev", "rỗng", "warn"]],
          set: { db: "c1: DONE ❌ (thiết bị chưa chạy)" },
          bad: ["db"],
          lesson: "Serve-is-ack là at-most-once: response rớt thì lệnh mất, nên không dùng cho lệnh quan trọng.",
          detail: "Không có lỗi nào được ghi lại; chỉ khi người dùng thấy thiết bị không làm gì mới phát hiện.",
        },
      ],
    },
    {
      name: "Response rớt: ack tường minh",
      steps: [
        {
          note: "Thiết bị pull, server trả lệnh nhưng chỉ chuyển sang DELIVERED.",
          msgs: [["dev", "api", "pull"], ["api", "db", "UPDATE c1 → DELIVERED"]],
          set: { db: "c1 v1: DELIVERED" },
          detail: "Chưa ack thì server chưa chốt: trạng thái trung gian cho phép giao lại.",
        },
        {
          note: "Response rớt, thiết bị không nhận được lệnh nên không ack.",
          msgs: [["api", "dev", "lệnh c1 v1 (mất)", "err"]],
          set: { dev: "không nhận được gì" },
          bad: ["dev"],
          detail: "Lệnh vẫn nằm ở DELIVERED, chưa ACKED. Một job định kỳ quét các lệnh chưa ack quá ngưỡng và dựng lại cache từ DB, nên lần pull sau chắc chắn thấy lệnh này.",
        },
        {
          note: "Lần pull sau, server **giao lại** lệnh vì chưa có ack khớp.",
          msgs: [["dev", "api", "pull (lại)"], ["api", "dev", "lệnh c1 v1 (giao lại)", "warn"]],
          set: { dev: "nhận c1 v1" },
          detail: "Đây là at-least-once: lệnh có thể tới hai lần nên thiết bị phải xử lý idempotent theo version.",
        },
        {
          note: "Thiết bị thực thi và ack `(c1, v1)`; nếu đã chạy rồi thì chỉ ack lại.",
          msgs: [["dev", "api", "ack (c1, v1)"], ["api", "db", "UPDATE c1 → ACKED"]],
          set: { db: "c1 v1: ACKED ✓", dev: "chạy c1 đúng 1 lần" },
          good: ["db", "dev"],
          lesson: "At-least-once với ack `(id, version)` cộng xử lý idempotent trên thiết bị: response rớt chỉ làm lệnh giao lại, không làm mất.",
          detail: "Thiết bị so version đã xử lý; thấy trùng thì chỉ ack, không chạy lại. Exactly-once trên mạng không thực hiện được, đây là cách gần nhất.",
        },
      ],
    },
    {
      name: "Push không tới",
      steps: [
        {
          note: "Server ghi lệnh PENDING, cập nhật cache và gửi push.",
          msgs: [["admin", "api", "tạo lệnh"], ["api", "db", "INSERT cmd c1 v1 PENDING; COMMIT"], ["db", "push", "wake"]],
          set: { db: "c1 v1: PENDING" },
          detail: "Lệnh đã bền trong DB trước khi gửi push, nên mất push không làm mất lệnh.",
        },
        {
          note: "Push **không tới** thiết bị (offline, bị loại hoặc throttle).",
          msgs: [["push", "dev", "wake (mất)", "err"]],
          cut: [["push", "dev"]],
          set: { dev: "không biết có lệnh" },
          bad: ["dev"],
          detail: "FCM chỉ xác nhận đã nhận tin để chuyển đi, không xác nhận thiết bị đã nhận (https://firebase.google.com/docs/cloud-messaging/customize-messages/setting-message-lifespan). Apple coi background notification là ưu tiên thấp và không đảm bảo giao (https://developer.apple.com/documentation/usernotifications/pushing-background-updates-to-your-app).",
        },
        {
          note: "Tới chu kỳ **heartbeat**, thiết bị tự pull và nhận lệnh.",
          msgs: [["dev", "api", "heartbeat / pull"], ["api", "db", "UPDATE c1 → DELIVERED"], ["api", "dev", "lệnh c1 v1", "ok"]],
          set: { db: "c1 v1: DELIVERED", dev: "nhận c1 v1" },
          detail: "Thiết bị còn kéo định kỳ phòng khi push mất. Cái giá chỉ là độ trễ tới chu kỳ heartbeat kế tiếp.",
        },
        {
          note: "Thiết bị thực thi và ack `(c1, v1)`.",
          msgs: [["dev", "api", "ack (c1, v1)"], ["api", "db", "UPDATE c1 → ACKED"]],
          set: { db: "c1 v1: ACKED ✓", dev: "đã thực thi c1" },
          good: ["db", "dev"],
          lesson: "Push chỉ là gợi ý đánh thức; pull định kỳ từ DB mới là nguồn sự thật nên mất push chỉ làm lệnh đến chậm hơn.",
          detail: "Heartbeat rỗng (không có lệnh nào) chiếm phần lớn traffic, nên cache phân biệt EMPTY (biết chắc không có lệnh) với MISS (chưa biết) để đa số lần pull trả lời ngay mà không chạm DB.",
        },
      ],
    },
  ],
});
