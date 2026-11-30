BK.sim({
  id: "cap",
  title: "Network partition: chọn CP hay AP",
  topics: ["cap"],
  scenario: "Kho còn **1** sản phẩm nhân bản trên 2 node thì đường mạng giữa hai node đứt.",
  context: "Khi có **network partition**, hệ phải chọn C (từ chối nếu không chắc dữ liệu mới nhất) hoặc A (luôn trả lời, chấp nhận dữ liệu cũ). Theo dõi dòng `stock` dưới Node A (Hà Nội), Node B (HCM) và đường nối A–B bị cắt.",
  nodes: [
    { id: "u1", x: 90, y: 65, label: "User Hà Nội" },
    { id: "A", x: 420, y: 65, label: "Node A", s: "stock=1" },
    { id: "B", x: 420, y: 225, label: "Node B", s: "stock=1" },
    { id: "u2", x: 90, y: 225, label: "User HCM" },
  ],
  links: [["A", "B"]],
  variants: [
    {
      name: "CP — ưu tiên đúng",
      steps: [
        {
          note: "A và B đồng bộ với nhau.",
          msgs: [{ par: [["A", "B", "sync", "ok"], ["B", "A", "sync", "ok"]] }],
          detail: "Cả hai node giữ `stock=1`, mỗi lần ghi ở một node được replicate sang node kia qua đường nối A–B.",
        },
        {
          note: "**Network partition**: hai node không liên lạc được.",
          cut: [["A", "B"]],
          msgs: [["A", "B", "✗", "err"]],
          detail: "Đường mạng đứt nhưng cả hai vẫn sống và vẫn có user gọi tới. Mỗi node chỉ thấy node kia **im lặng**, không phân biệt được chết hay mạng đứt.",
        },
        {
          note: "User Hà Nội mua sản phẩm cuối trên A.",
          msgs: [["u1", "A", "BUY"], ["A", "u1", "OK", "ok"]],
          set: { A: "stock=0" },
          detail: "Trong hệ CP thật, A chỉ được ghi nếu là leader hoặc ở phía có quorum. Với đúng 2 node không phía nào có đa số, nên Raft/Paxos sẽ khiến **cả A cũng từ chối**; mô phỏng ngầm coi A là primary.",
        },
        {
          note: "B không nhận được cập nhật.",
          set: { B: "stock=1 (chưa biết)" },
          msgs: [["A", "B", "replicate ✗", "err"]],
          detail: "Gói replicate `stock=0` không tới nên B vẫn hiện `stock=1 (chưa biết)`. B không biết mình đang cũ.",
        },
        {
          note: "User HCM gọi B; hệ **CP** nên B từ chối vì không chắc mình có dữ liệu mới nhất.",
          msgs: [["u2", "B", "BUY"], ["B", "u2", "503 Unavailable", "err"]],
          bad: ["B"],
          lesson: "CP giữ đúng dữ liệu, hy sinh availability; chọn cho tồn kho, thanh toán, đặt vé.",
          detail: "B trả `503 Unavailable` vì mất liên lạc với primary/quorum, kể cả khi lẽ ra vẫn còn hàng. Đổi lại không bao giờ bán quá số hàng có, đúng cho nơi sai số liệu đắt hơn vài phút lỗi.",
        },
      ],
    },
    {
      name: "AP — ưu tiên sẵn sàng",
      steps: [
        {
          note: "A và B đồng bộ với nhau.",
          msgs: [{ par: [["A", "B", "sync", "ok"], ["B", "A", "sync", "ok"]] }],
          detail: "Giống variant CP: A và B đồng bộ hai chiều, cùng `stock=1`.",
        },
        {
          note: "**Network partition**: hai node không liên lạc được.",
          cut: [["A", "B"]],
          msgs: [["A", "B", "✗", "err"]],
          detail: "Với AP, mỗi node **tiếp tục phục vụ độc lập** bằng dữ liệu nó đang có.",
        },
        {
          note: "User Hà Nội mua sản phẩm cuối trên A.",
          msgs: [["u1", "A", "BUY"], ["A", "u1", "OK", "ok"]],
          set: { A: "stock=0" },
          detail: "A không cần hỏi ai: nhận ghi cục bộ và định gửi cập nhật cho B sau.",
        },
        {
          note: "B không nhận được cập nhật.",
          set: { B: "stock=1 (chưa biết)" },
          msgs: [["A", "B", "replicate ✗", "err"]],
          detail: "Cập nhật nằm chờ trong queue của A. B vẫn tin `stock=1` và không có cách nào biết điều ngược lại.",
        },
        {
          note: "Hệ **AP**: B trả lời bằng dữ liệu cũ nên user HCM mua được sản phẩm không còn (oversell).",
          msgs: [["u2", "B", "BUY"], ["B", "u2", "OK (stale)", "warn"]],
          set: { B: "stock=0 (bán thêm 1)" },
          bad: ["B"],
          detail: "Giờ **hai đơn đã xác nhận cho một sản phẩm**. Cả hai user đều nhận thành công nên lúc đó không lỗi nào hiện ra.",
        },
        {
          note: "Mạng nối lại, hai node **reconcile** và phát hiện bán 2 khi chỉ có 1, phải huỷ đơn hoặc compensate.",
          uncut: [["A", "B"]],
          msgs: [["A", "B", "sync", "ok"], ["B", "A", "conflict!", "err"]],
          lesson: "AP luôn trả lời và chấp nhận stale; chọn cho feed, like, profile.",
          detail: "Last-write-wins chỉ giữ `stock=0` và lặng lẽ bỏ qua chuyện đã bán 2, nên cần phát hiện conflict (vector clock, CRDT counter, so tổng đơn với tồn kho). Xử lý bằng nghiệp vụ: huỷ một đơn, hoàn tiền hoặc nhập thêm hàng.",
        },
      ],
    },
  ],
});
