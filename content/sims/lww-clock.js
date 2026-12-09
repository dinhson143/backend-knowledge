BK.sim({
  id: "lww-clock",
  title: "Last-write-wins theo giờ máy làm mất ghi mới",
  topics: ["time-ordering", "replication"],
  scenario: "Client ghi `x=1` qua replica N1 rồi ghi `x=2` qua replica N2, hai replica gộp bằng luật **ghi có số lớn hơn thắng**: số lấy từ giờ máy hay từ logical clock cho kết quả khác nhau.",
  context: "Last-write-wins (LWW): mỗi lệnh ghi mang một số, replica giữ bản có số lớn nhất. Cassandra làm đúng như vậy với timestamp của từng mutation, và ghi rõ tính đúng đắn phụ thuộc đồng hồ, cần chạy NTP (https://cassandra.apache.org/doc/latest/cassandra/architecture/dynamo.html).",
  h: 300,
  variants: [
    {
      name: "LWW theo giờ máy",
      nodes: [
        { id: "C", x: 400, y: 45, label: "Client" },
        { id: "N1", x: 150, y: 200, label: "Replica N1", w: 150, s: "giờ nhanh 3s · trống" },
        { id: "N2", x: 650, y: 200, label: "Replica N2", w: 150, s: "giờ đúng · trống" },
      ],
      steps: [
        {
          note: "Lúc **10:00:02** giờ thật, client ghi `x=1` qua N1; N1 gắn timestamp theo đồng hồ của mình: **10:00:05**.",
          msgs: [["C", "N1", "write x=1"], ["N1", "C", "OK", "ok"]],
          set: { N1: "x=1 @10:00:05", C: "đã ghi x=1" },
          detail: "Đồng hồ N1 chạy nhanh 3 giây, nhưng không ai biết: NTP chưa kịp chỉnh, hoặc đang chỉnh dần. Timestamp là giờ máy của node nhận ghi, không phải giờ thật.",
        },
        {
          note: "N1 replicate `x=1 @10:00:05` sang N2.",
          msgs: [["N1", "N2", "x=1 @10:00:05"]],
          set: { N2: "x=1 @10:00:05" },
          detail: "Hai replica giờ có cùng bản ghi, kèm timestamp do N1 gắn.",
        },
        {
          note: "Lúc **10:00:03** giờ thật, tức **sau** ghi đầu, client ghi `x=2` qua N2; N2 gắn **10:00:03**.",
          msgs: [["C", "N2", "write x=2"], ["N2", "C", "OK", "ok"]],
          set: { C: "đã ghi x=2" },
          bad: ["N2"],
          detail: "N2 có đồng hồ đúng nên gắn đúng giờ thật. Nhưng 10:00:03 nhỏ hơn 10:00:05 mà N1 gắn cho ghi trước, dù ghi này xảy ra sau. Client vẫn nhận OK.",
        },
        {
          note: "Gộp theo LWW: `10:00:03 < 10:00:05` nên cả hai replica **giữ x=1**.",
          msgs: [["N2", "N1", "x=2 @10:00:03", "warn"]],
          set: { N2: "x=1 @10:00:05 · bỏ x=2", N1: "x=1 @10:00:05 · bỏ x=2" },
          bad: ["N1", "N2"],
          detail: "Luật chỉ so số, không biết ghi nào xảy ra trước. Ghi mới hơn bị coi là cũ và bị bỏ, không có lỗi nào được báo.",
        },
        {
          note: "Client đọc lại `x` và nhận **x=1**: ghi `x=2` đã OK nhưng mất im lặng.",
          msgs: [["C", "N2", "read x"], ["N2", "C", "x=1", "err"]],
          set: { C: "đọc x=1" },
          bad: ["C"],
          detail: "Chỉ cần một node lệch giờ lớn hơn khoảng cách giữa hai lần ghi là ghi sau thua. Cassandra dùng LWW theo timestamp mutation cho từng cột, nên tài liệu của nó yêu cầu đồng bộ giờ bằng NTP (https://cassandra.apache.org/doc/latest/cassandra/architecture/dynamo.html).",
          lesson: "Last-write-wins theo giờ máy để node chạy nhanh quyết định ghi nào thắng: ghi xảy ra sau có thể bị bỏ mà client vẫn nhận OK.",
        },
      ],
    },
    {
      name: "LWW theo Lamport clock",
      nodes: [
        { id: "C", x: 400, y: 45, label: "Client" },
        { id: "N1", x: 150, y: 200, label: "Replica N1", w: 150, s: "giờ nhanh 3s · L=4" },
        { id: "N2", x: 650, y: 200, label: "Replica N2", w: 150, s: "giờ đúng · L=2" },
      ],
      steps: [
        {
          note: "Client ghi `x=1` qua N1; N1 tăng bộ đếm lên **L=5** và gắn `(5, N1)` cho lệnh ghi.",
          msgs: [["C", "N1", "write x=1"], ["N1", "C", "OK", "ok"]],
          set: { N1: "L=5 · x=1 @(5,N1)", C: "đã ghi x=1" },
          detail: "Luật 1 của Lamport: process tăng bộ đếm giữa hai sự kiện liên tiếp. Giờ máy của N1 vẫn nhanh 3 giây nhưng không còn tham gia vào việc so thứ tự (https://lamport.azurewebsites.net/pubs/time-clocks.pdf).",
        },
        {
          note: "N1 replicate kèm số 5; N2 đặt bộ đếm **max(2, 5) + 1 = 6**.",
          msgs: [["N1", "N2", "x=1 @(5,N1)"]],
          set: { N2: "L=6 · x=1 @(5,N1)" },
          good: ["N2"],
          detail: "Luật 2: message mang timestamp của bên gửi, bên nhận đặt bộ đếm lớn hơn timestamp đó. Nhờ vậy mọi sự kiện sau khi N2 nhận message đều mang số lớn hơn ghi `x=1` (https://lamport.azurewebsites.net/pubs/time-clocks.pdf).",
        },
        {
          note: "Client ghi `x=2` qua N2; N2 tăng lên **L=7** và gắn `(7, N2)`.",
          msgs: [["C", "N2", "write x=2"], ["N2", "C", "OK", "ok"]],
          set: { N2: "L=7 · x=2 @(7,N2)", C: "đã ghi x=2" },
          detail: "Ghi `x=1` xảy ra trước ghi `x=2` theo quan hệ happened-before: N2 đã nhận message của N1 trước khi nhận ghi mới. Lamport bảo đảm khi đó số của ghi trước nhỏ hơn. Nếu message chưa tới, client phải mang số `L=5` từ lần OK trước sang N2, nếu không hai ghi không có quan hệ nhân quả nào để bộ đếm dựa vào.",
        },
        {
          note: "Gộp theo số Lamport: `(7, N2) > (5, N1)` nên cả hai replica **giữ x=2**.",
          msgs: [["N2", "N1", "x=2 @(7,N2)", "ok"]],
          set: { N1: "L=8 · x=2 @(7,N2)" },
          good: ["N1", "N2"],
          detail: "Vẫn là last-write-wins, chỉ đổi giờ máy thành số Lamport. N1 nhận message nên cũng nhảy bộ đếm lên max(5, 7) + 1 = 8.",
        },
        {
          note: "Client đọc lại `x` và nhận **x=2**, đúng ghi mới nhất.",
          msgs: [["C", "N1", "read x"], ["N1", "C", "x=2", "ok"]],
          set: { C: "đọc x=2" },
          good: ["C"],
          detail: "Hai số Lamport bằng nhau thì so tiếp theo id node, như Lamport đề xuất dùng một thứ tự tuỳ ý giữa các process, nên luôn có một bản thắng duy nhất (https://lamport.azurewebsites.net/pubs/time-clocks.pdf). Nhưng hai ghi **đồng thời** (không bên nào thấy bên kia) vẫn bị xếp tuỳ ý và một ghi bị bỏ; muốn phát hiện thì cần vector clock hoặc CRDT.",
          lesson: "Số Lamport đi theo message nên ghi xảy ra sau theo nhân quả luôn mang số lớn hơn; giờ máy lệch không còn quyết định ghi nào thắng, còn ghi đồng thời vẫn cần luật riêng.",
        },
      ],
    },
  ],
});
