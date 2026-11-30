BK.topic({
  id: "crdt-conflict-resolution",
  track: "sd",
  section: "sd-core",
  title: "Conflict Resolution & CRDT",
  goal: "Chọn LWW, version vector hay CRDT để gộp ghi đồng thời ở multi-leader hoặc offline",
  needs: ["replication"],
  tldr: {
    t: "Khi hai replica nhận ghi đồng thời, phải gộp. **LWW** giữ bản mới nhất và âm thầm bỏ bản kia. **Version vector** giữ cả hai để app gộp. **CRDT** có luật gộp tự hội tụ.",
    why: "Không bên nào thấy ghi của bên kia lúc ghi, nên thứ tự \"trước sau\" không tồn tại; chỉ còn chọn mất dữ liệu hay gộp có luật.",
  },
  story: {
    problem: "Hai người sửa cùng một ghi chú khi mất mạng; lúc đồng bộ lại, một bản bị xoá mất.",
    idea: "Thiết kế kiểu dữ liệu sao cho mọi thứ tự áp dụng thao tác đều ra cùng kết quả.",
    tradeoff: "Mỗi kiểu dữ liệu cần luật gộp riêng, và thao tác như xoá để lại tombstone làm tốn bộ nhớ.",
  },
  table: {
    head: ["Cách", "Ghi đồng thời xử lý ra sao", "Giá phải trả"],
    rows: [
      {
        cells: ["LWW", "Giữ bản có timestamp lớn nhất", "Mất dữ liệu, cần đồng hồ tốt"],
        why: "Bản có timestamp lớn nhất có hiệu lực, các bản đồng thời có timestamp thấp hơn bị bỏ; đơn giản nhưng mất dữ liệu (https://www.cl.cam.ac.uk/teaching/2122/ConcDisSys/dist-sys-notes.pdf).",
      },
      {
        cells: ["Version vector", "Phát hiện đồng thời, giữ mọi bản (sibling)", "App phải gộp; vector phình theo số client"],
        why: "Timestamp có thứ tự riêng phần cho biết khi nào bản mới ghi đè bản cũ và khi nào hai bản đồng thời (cùng nguồn).",
      },
      {
        cells: ["CRDT", "Luật gộp của kiểu dữ liệu tự hội tụ", "Chỉ có cho vài kiểu dữ liệu"],
        why: "Mọi replica nhận cùng tập cập nhật thì về cùng trạng thái, không cần phối hợp khi ghi (https://arxiv.org/abs/1805.06358).",
      },
    ],
  },
  points: [
    {
      t: "**LWW mất dữ liệu khi hai ghi đồng thời**: bản timestamp thấp hơn bị bỏ, dù người dùng đều thấy ghi của mình thành công.",
      why: "Chấp nhận được nếu bỏ cập nhật đồng thời là ổn với nghiệp vụ; Cassandra dùng timestamp vật lý nên cần đồng hồ đồng bộ.",
    },
    {
      t: "**Version vector** (vector clock) nhận ra hai ghi là đồng thời và giữ cả hai giá trị làm conflict (sibling) để app gộp lại sau.",
      why: "Mỗi client cần một ô trong vector, nên hệ nhiều client có vector có thể lớn hơn chính dữ liệu.",
    },
    {
      t: "**CRDT** (Conflict-free Replicated Data Type) cho phép cập nhật replica bất kỳ mà không cần phối hợp, và gộp được về một trạng thái nhất quán mà không cần code xử lý xung đột riêng.",
      why: "Theo crdt.tech, nhờ đó cũng chạy được không cần server trung tâm (https://crdt.tech/).",
    },
    {
      t: "**Counter** hội tụ tự nhiên vì tăng và giảm giao hoán: trạng thái là số lần tăng trừ số lần giảm.",
      why: "Áp dụng theo thứ tự nào cũng ra cùng kết quả, nên không cần thứ tự giữa các replica (https://arxiv.org/pdf/1805.06358.pdf).",
    },
    {
      t: "**Gán giá trị thì không tự hội tụ**: hai lần gán 1 và 2 đồng thời có nhiều đáp án hợp lý, nên CRDT phải chọn luật như add-wins, remove-wins hoặc last-writer-wins.",
      why: "Add-wins set cho phép thêm thắng xoá đồng thời; OR-Set là tên khác của nó (https://crdt.tech/glossary).",
    },
    {
      t: "**Hai cách đồng bộ**: state-based gửi cả trạng thái rồi merge (giao hoán, kết hợp, idempotent); operation-based gửi thao tác, không được mất hay áp dụng hai lần.",
      why: "Operation-based cần mọi cặp thao tác đồng thời giao hoán, và thường cần giao theo thứ tự nhân quả.",
    },
    "**Tombstone** đánh dấu giá trị đã xoá và làm tăng bộ nhớ; có thuật toán dọn tombstone. Yjs là thư viện CRDT cho ứng dụng cộng tác, dùng được cho phần mềm local-first (https://docs.yjs.dev/).",
  ],
  tips: [
    "Hỏi trước \"mất một ghi đồng thời có chấp nhận được không\": nếu có thì LWW đủ, nếu không thì chọn CRDT hoặc để app gộp.",
  ],
  cards: [
    ["LWW làm mất dữ liệu khi nào?", "Khi hai ghi đồng thời cùng key: bản có timestamp lớn hơn thắng, bản kia bị bỏ dù cả hai đều báo thành công."],
    ["CRDT counter hoạt động thế nào?", "Tăng và giảm giao hoán nên mọi replica nhận cùng tập thao tác đều ra cùng số, bất kể thứ tự."],
    ["Version vector khác LWW ở đâu?", "Nó phát hiện ghi đồng thời và giữ mọi bản để app gộp, thay vì âm thầm bỏ một bản."],
  ],
});
