BK.sim({
  id: "chandy-lamport",
  title: "Chandy–Lamport: chụp state hai process và tiền đang bay trên kênh",
  topics: ["distributed-snapshot"],
  scenario: "P1 giữ 100, P2 giữ 50, tổng luôn là 150; P2 vừa chuyển 20 cho P1 thì bắt đầu chụp, xem bản chụp có còn đủ 150 không.",
  context: "Kênh FIFO giữa P1 và P2 theo cả hai chiều. Quy tắc gửi: ghi state xong thì gửi **marker** trên mọi kênh đi ra trước mọi message khác. Quy tắc nhận: gặp marker đầu tiên thì ghi state và ghi kênh đó rỗng; gặp marker trên kênh khác thì state của kênh là các message tới sau lúc chụp và trước marker (https://lamport.azurewebsites.net/pubs/chandy.pdf).",
  nodes: [
    { id: "p1", x: 160, y: 130, label: "P1", s: "số dư 100" },
    { id: "p2", x: 640, y: 130, label: "P2", s: "số dư 50" },
    { id: "coll", x: 400, y: 260, label: "Nơi gom", w: 170, s: "bản chụp: —" },
  ],
  h: 310,
  variants: [
    {
      name: "Có marker",
      steps: [
        {
          note: "P2 chuyển 20 cho P1; message `+20` đang bay trên kênh P2 → P1.",
          msgs: [["p2", "p1", "+20 (đang bay)", "warn"]],
          set: { p2: "số dư 30" },
          detail: "Hệ thật lúc này: P1 = 100, P2 = 30, trên kênh 20. Tổng vẫn 150 nhưng 20 không nằm ở process nào.",
        },
        {
          note: "P1 **khởi động** chụp: ghi state 100, gửi marker trên kênh P1 → P2.",
          msgs: [["p1", "p2", "marker"]],
          set: { p1: "chụp: 100", coll: "P1 = 100" },
          detail: "Marker được gửi trước mọi message tiếp theo trên kênh đó, nên nó tách \"trước chụp\" và \"sau chụp\" mà không cần đồng hồ chung.",
        },
        {
          note: "P2 nhận marker **lần đầu**: ghi state 30, ghi kênh P1 → P2 là rỗng, gửi marker trên kênh P2 → P1.",
          msgs: [["p2", "p1", "marker (sau +20)"]],
          set: { p2: "chụp: 30", coll: "P1 = 100 · P2 = 30" },
          detail: "Kênh FIFO nên mọi message P1 gửi trước marker đã tới P2 trước marker và đã nằm trong số 30. Marker của P2 đi **sau** message `+20` trên cùng kênh.",
        },
        {
          note: "P1 nhận `+20` **sau khi chụp và trước marker** trên kênh P2 → P1, nên ghi nó vào state của kênh.",
          set: { p1: "số dư thật 120 · kênh P2→P1: [+20]", coll: "P1 = 100 · P2 = 30 · kênh = 20" },
          detail: "Đây là tiền P2 gửi đi trước khi P2 chụp, nhưng chưa tới P1 lúc P1 chụp. Không ghi nó thì bản chụp mất 20.",
        },
        {
          note: "P1 nhận marker trên kênh P2 → P1: mọi kênh vào đều có marker, bản chụp xong với tổng 100 + 30 + 20 = **150**.",
          set: { coll: "100 + 30 + 20 = 150 ✓" },
          good: ["coll"],
          detail: "Không message nào được ghi là đã nhận mà chưa được ghi là đã gửi: đây là consistent cut. Hệ thống không dừng lúc nào trong lúc chụp.",
          lesson: "Marker trên kênh FIFO cho mỗi process biết message nào thuộc \"trước chụp\", và state của kênh giữ lại tiền đang bay, nên bản chụp nhất quán mà không cần đồng hồ chung.",
        },
      ],
    },
    {
      name: "Mỗi bên tự chụp theo đồng hồ",
      steps: [
        {
          note: "P2 chuyển 20 cho P1; message đang bay.",
          msgs: [["p2", "p1", "+20 (đang bay)", "warn"]],
          set: { p2: "số dư 30" },
          detail: "Cùng tình huống như variant có marker.",
        },
        {
          note: "Đến \"12:00\" theo đồng hồ riêng, P1 ghi 100 và P2 ghi 30; không ai ghi kênh.",
          set: { p1: "chụp: 100", p2: "chụp: 30", coll: "P1 = 100 · P2 = 30" },
          detail: "Không có marker nên không ai biết có message đang bay cần ghi lại.",
        },
        {
          note: "Gom lại: 100 + 30 = **130**, mất 20 dù hệ thật chưa từng mất đồng nào.",
          set: { coll: "100 + 30 = 130 ✗" },
          bad: ["coll"],
          detail: "Đồng hồ lệch còn tệ hơn: nếu P1 chụp **sau** khi nhận +20 mà P2 chụp **trước** khi gửi, bản chụp thấy 120 + 50 = 170. Paper nêu ví dụ tương tự với hệ hai process chuyền nhau một token: bản chụp thấy hai token hoặc không token nào.",
          lesson: "Chụp từng process theo đồng hồ riêng bỏ sót hoặc đếm trùng message đang bay; cần marker (hoặc dừng cả hệ) để có bản chụp nhất quán.",
        },
      ],
    },
  ],
});
