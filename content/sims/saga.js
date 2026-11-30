BK.sim({
  id: "saga",
  title: "Saga: rollback khi bước 3 thất bại",
  topics: ["pattern-multi-step", "patterns"],
  scenario: "Đặt hàng qua 3 service (tạo order, trừ tiền, giữ hàng) nhưng kho đã hết.",
  context: "Mỗi service có DB riêng nên không có `ROLLBACK` xuyên service; Saga gắn cho mỗi bước một **compensating action**. Theo dõi trạng thái dưới Order Svc và Payment Svc đi từ PENDING, charged sang CANCELLED, refunded; variant 1 dùng orchestrator, variant 2 dùng choreography qua Kafka.",
  nodes: [
    { id: "orch", x: 400, y: 60, label: "Saga Orchestrator", w: 170 },
    { id: "order", x: 130, y: 225, label: "Order Svc" },
    { id: "pay", x: 400, y: 225, label: "Payment Svc" },
    { id: "inv", x: 670, y: 225, label: "Inventory Svc", s: "stock=0" },
  ],
  variants: [
    {
      name: "Orchestration",
      steps: [
        {
          note: "Orchestrator tạo order **PENDING**.",
          msgs: [["orch", "order", "create order"], ["order", "orch", "PENDING", "ok"]],
          set: { order: "order#1 PENDING" },
          detail: "PENDING nghĩa là chưa chốt: UI chưa báo thành công, giao hàng và email bỏ qua đơn này. Orchestrator ghi bước hiện tại vào **saga log** để restart biết làm tiếp từ đâu.",
        },
        {
          note: "Bước 2: Payment Svc trừ tiền.",
          msgs: [["orch", "pay", "charge $50"], ["pay", "orch", "charged", "ok"]],
          set: { pay: "charged $50" },
          detail: "Payment Svc trừ $50 và commit thật, kèm **idempotency key** (ví dụ `saga#1-step2`) để lần gọi lại không trừ hai lần. Hệ thống lệch tạm thời: tiền đã trừ nhưng chưa chắc có hàng.",
        },
        {
          note: "Bước 3: giữ hàng, nhưng **hết hàng**.",
          msgs: [["orch", "inv", "reserve"], ["inv", "orch", "OUT_OF_STOCK", "err"]],
          bad: ["inv"],
          detail: "`OUT_OF_STOCK` là lỗi nghiệp vụ nên retry vô ích, còn bước 1 và 2 đã commit ở 2 DB khác nhau. Dừng ở đây thì user mất $50 cho đơn không bao giờ giao.",
        },
        {
          note: "Không có rollback phân tán nên chạy **compensating action** ngược thứ tự: hoàn tiền trước.",
          msgs: [["orch", "pay", "refund $50", "warn"], ["pay", "orch", "refunded", "ok"]],
          set: { pay: "refunded $50" },
          detail: "Refund là transaction mới, sổ sách giữ cả `charged $50` lẫn `refunded $50`. Compensation phải thành công cuối cùng: orchestrator retry tới khi được, nên refund cũng phải idempotent.",
        },
        {
          note: "Huỷ order, hệ thống về trạng thái nhất quán.",
          msgs: [["orch", "order", "cancel", "warn"]],
          set: { order: "order#1 CANCELLED" },
          lesson: "Mỗi bước Saga là local transaction có compensation; orchestration dễ theo dõi vì có điểm điều phối trung tâm.",
          detail: "Đây là **eventual consistency**: vài trăm ms giữa bước 2 và 4 user có thể thấy tiền bị trừ, nên UI cần trạng thái \"đang xử lý\". Orchestration giữ cả luồng một chỗ, dễ biết saga kẹt ở bước nào.",
        },
      ],
    },
    {
      name: "Choreography",
      nodes: [
        { id: "orch", x: 400, y: 60, label: "Event Bus (Kafka)", w: 170 },
        { id: "order", x: 130, y: 225, label: "Order Svc" },
        { id: "pay", x: 400, y: 225, label: "Payment Svc" },
        { id: "inv", x: 670, y: 225, label: "Inventory Svc", s: "stock=0" },
      ],
      steps: [
        {
          note: "Order Svc tạo order và phát event.",
          msgs: [["order", "orch", "OrderCreated"]],
          set: { order: "order#1 PENDING" },
          detail: "Không còn orchestrator; Order Svc không biết ai phản ứng với event. Thực tế dùng **transactional outbox** để ghi order và event trong cùng transaction DB.",
        },
        {
          note: "Payment nghe event, tự trừ tiền, phát event mới.",
          msgs: [["orch", "pay", "OrderCreated"], ["pay", "orch", "PaymentDone", "ok"]],
          set: { pay: "charged $50" },
          detail: "Không ai ra lệnh: nghe `OrderCreated` thì Payment Svc trừ $50 rồi phát `PaymentDone`. Kafka giao at-least-once nên Payment phải dedupe theo order id.",
        },
        {
          note: "Inventory nghe event nhưng hết hàng.",
          msgs: [["orch", "inv", "PaymentDone"], ["inv", "orch", "StockFailed", "err"]],
          bad: ["inv"],
          detail: "Inventory phát `StockFailed`, nhưng **không ai nắm toàn cảnh** để biết cần huỷ gì. Trách nhiệm compensation nằm rải rác trong từng service.",
        },
        {
          note: "Payment và Order **tự** nghe `StockFailed` để compensate.",
          msgs: [{ par: [["orch", "pay", "StockFailed", "warn"], ["orch", "order", "StockFailed", "warn"]] }],
          set: { pay: "refunded $50", order: "order#1 CANCELLED" },
          lesson: "Choreography bỏ điểm trung tâm, service lỏng lẻo, nhưng luồng khó nhìn và khó debug.",
          detail: "Payment hoàn $50 và Order chuyển `order#1` sang CANCELLED song song; muốn biết đơn đang ở bước nào phải ghép log bằng tracing và correlation id. Thiết kế chặt hơn cho Order huỷ khi nghe `PaymentRefunded` thay vì `StockFailed`.",
        },
      ],
    },
  ],
});
