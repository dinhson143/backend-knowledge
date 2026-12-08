BK.sim({
  id: "es-expected-version",
  title: "Event sourcing: hai command cùng append, expected version chặn bên sau",
  topics: ["event-sourcing"],
  scenario: "Tài khoản `acc-7` còn 100; hai request rút 80 tới cùng lúc, xem event store chặn lần rút thứ hai thế nào.",
  context: "Mỗi aggregate là một stream event. Command **nạp** stream (nhớ version cuối), **quyết định** trên trạng thái dựng lại, rồi **append kèm expected version**: store chỉ ghi khi version hiện tại bằng version đã đọc (https://docs.kurrent.io/clients/node/v1.3/appending-events).",
  nodes: [
    { id: "a", x: 110, y: 70, label: "Request A", s: "rút 80" },
    { id: "b", x: 110, y: 230, label: "Request B", s: "rút 80" },
    { id: "store", x: 430, y: 150, label: "Event store", w: 170, s: "acc-7: v3 · số dư 100" },
    { id: "proj", x: 690, y: 150, label: "Projection", s: "số dư: 100" },
  ],
  h: 300,
  steps: [
    {
      note: "A và B cùng **nạp** stream `acc-7`: 3 event, version 3, số dư 100.",
      msgs: [{ par: [["a", "store", "read acc-7"], ["b", "store", "read acc-7"]] }, { par: [["store", "a", "3 event · v3", "ok"], ["store", "b", "3 event · v3", "ok"]] }],
      set: { a: "thấy v3 · 100", b: "thấy v3 · 100" },
      detail: "Dựng trạng thái bằng replay gọi là rehydration; có snapshot thì chỉ replay event sau snapshot. Version cuối là thứ cần mang sang bước append.",
    },
    {
      note: "Cả hai **quyết định** trên trạng thái của mình: 100 ≥ 80 nên cùng sinh event `Withdrawn(80)`.",
      set: { a: "Withdrawn(80) · expect v3", b: "Withdrawn(80) · expect v3" },
      detail: "Bước quyết định không ghi gì, nên tự nó không biết bên kia đang làm gì. Nếu cả hai cùng ghi được, số dư thành −60.",
    },
    {
      note: "A **append** với expected version 3: khớp, store ghi event v4.",
      msgs: [["a", "store", "append Withdrawn(80) · expect v3"], ["store", "a", "ok · v4", "ok"]],
      set: { store: "acc-7: v4 · số dư 20" },
      good: ["a"],
    },
    {
      note: "B **append** với expected version 3, nhưng stream đã là v4: store **từ chối**.",
      msgs: [["b", "store", "append Withdrawn(80) · expect v3"], ["store", "b", "WrongExpectedVersion (v4)", "err"]],
      bad: ["b"],
      detail: "Đây là optimistic concurrency: không khoá gì khi đọc, chỉ kiểm lúc ghi. Append với `any` thì bỏ kiểm và lần rút thứ hai sẽ lọt.",
    },
    {
      note: "B **nạp lại** (v4, số dư 20), kiểm luật lần nữa và từ chối rút: 20 < 80.",
      msgs: [["b", "store", "read acc-7"], ["store", "b", "4 event · v4", "ok"]],
      set: { b: "từ chối: số dư 20" },
      detail: "Thử lại phải chạy lại cả bước quyết định; append lại event cũ mà không kiểm luật chỉ là ghi đè mù.",
    },
    {
      note: "Projection đọc event v4 theo vị trí và cập nhật read model.",
      msgs: [["store", "proj", "Withdrawn(80) @v4"]],
      set: { proj: "số dư: 20 · vị trí v4" },
      good: ["store", "proj"],
      detail: "Giao event thường là at-least-once nên handler phải idempotent; lưu vị trí cuối đã xử lý để bỏ qua bản trùng (https://learn.microsoft.com/en-us/azure/architecture/patterns/event-sourcing).",
      lesson: "Expected version biến \"đọc rồi ghi\" thành một phép so-và-ghi trên đúng một stream, nên hai command đồng thời không thể cùng thắng.",
    },
  ],
});
