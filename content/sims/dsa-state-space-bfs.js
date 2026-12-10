BK.sim({
  id: "dsa-state-space-bfs",
  title: "BFS một chiều so với hai chiều trên Word Ladder",
  topics: ["dsa-state-space-bfs"],
  scenario: "Đổi từ `hit` thành `cog`, mỗi bước đổi đúng một chữ và từ mới phải có trong từ điển `hot, dot, dog, lot, log, cog`; xem mỗi cách BFS phải mở rộng bao nhiêu trạng thái.",
  context: "Đây là ví dụ của bài LeetCode 127 **Word Ladder** (đáp án 5 từ): mỗi từ là một đỉnh của **graph ẩn**, hai từ khác nhau đúng một chữ thì nối cạnh; sơ đồ vẽ các cạnh, trừ `dot–lot` và `dog–log` cho đỡ rối. **Mở rộng** một trạng thái nghĩa là sinh mọi láng giềng của nó, đây là phần tốn thời gian. BFS tìm được đường ít cạnh nhất trong graph không trọng số và đánh dấu đỉnh ngay khi cho vào queue (https://cp-algorithms.com/graph/breadth-first-search.html).",
  h: 330,
  nodes: [
    { id: "hit", x: 60, y: 165, label: "hit", w: 90 },
    { id: "hot", x: 185, y: 165, label: "hot", w: 90 },
    { id: "dot", x: 315, y: 65, label: "dot", w: 90 },
    { id: "lot", x: 315, y: 265, label: "lot", w: 90 },
    { id: "dog", x: 445, y: 65, label: "dog", w: 90 },
    { id: "log", x: 445, y: 265, label: "log", w: 90 },
    { id: "cog", x: 575, y: 165, label: "cog", w: 90 },
    { id: "cnt", x: 715, y: 165, label: "Bộ đếm", w: 150, s: "mở rộng 0 · seen 0" },
  ],
  links: [["hit", "hot"], ["hot", "dot"], ["hot", "lot"], ["dot", "dog"], ["lot", "log"], ["dog", "cog"], ["log", "cog"]],
  variants: [
    {
      name: "BFS một chiều từ hit",
      steps: [
        {
          note: "Cho `hit` vào queue và đánh dấu **seen** ngay lúc đó.",
          set: { hit: "tầng 1 · trong queue", cnt: "mở rộng 0 · seen 1" },
          detail: "`seen` là tập trạng thái đã gặp; một từ đã vào `seen` thì không bao giờ vào queue lần nữa. Queue lúc này chỉ có `hit`, khoảng cách 1 vì đề đếm cả từ đầu.",
        },
        {
          note: "Lấy `hit` ra, sinh láng giềng: chỉ có `hot`, vào queue ở tầng 2.",
          msgs: [["hit", "hot", "đổi i → o"]],
          set: { hit: "đã mở rộng", hot: "tầng 2", cnt: "mở rộng 1 · seen 2" },
          detail: "Láng giềng được sinh lúc lấy từ khỏi queue, không dựng sẵn cả graph. Gom từ theo mẫu như `h*t` thì tra láng giềng không cần so từng cặp từ.",
        },
        {
          note: "Lấy `hot` ra, sinh `dot` và `lot`, cả hai vào queue ở tầng 3.",
          msgs: [{ par: [["hot", "dot", "đổi h → d"], ["hot", "lot", "đổi h → l"]] }],
          set: { hot: "đã mở rộng", dot: "tầng 3", lot: "tầng 3", cnt: "mở rộng 2 · seen 4" },
          detail: "`hit` cũng là láng giềng của `hot` nhưng đã nằm trong `seen` nên bị bỏ qua. Cả `dot` và `lot` được đánh dấu ngay khi vào queue, trước khi được lấy ra.",
        },
        {
          note: "Mở rộng `dot` sinh `dog`, mở rộng `lot` sinh `log`: tầng 4.",
          msgs: [{ par: [["dot", "dog", "đổi t → g"], ["lot", "log", "đổi t → g"]] }],
          set: { dot: "đã mở rộng", lot: "đã mở rộng", dog: "tầng 4", log: "tầng 4", cnt: "mở rộng 4 · seen 6" },
          detail: "`dot` và `lot` là láng giềng của nhau nhưng đã cùng nằm trong `seen`. Nếu chỉ đánh dấu lúc lấy ra, `dot` sẽ cho `lot` vào queue **lần thứ hai** dù `lot` đang chờ sẵn; queue phình theo số cạnh thay vì số đỉnh.",
        },
        {
          note: "Mở rộng `dog` sinh `cog` ở tầng 5; mở rộng `log` không thêm gì mới.",
          msgs: [["dog", "cog", "đổi d → c"]],
          set: { dog: "đã mở rộng", log: "đã mở rộng", cog: "tầng 5", cnt: "mở rộng 6 · seen 7" },
          detail: "`log` có láng giềng `cog` và `dog`, nhưng cả hai đã ở trong `seen`. BFS vẫn phải mở rộng `log` vì nó thuộc tầng 4, tầng đứng trước `cog` trong queue.",
        },
        {
          note: "Lấy `cog` ra, đúng đích: trả về **5**, sau khi đã mở rộng 6 trên 7 từ.",
          set: { cog: "đích · độ dài 5", cnt: "mở rộng 6 · seen 7" },
          bad: ["cnt"],
          detail: "BFS gặp đích lần đầu là đã có đường ngắn nhất, vì nó thăm theo khoảng cách tăng dần. Cái giá là phải mở rộng hết mọi tầng trước đích; với hệ số rẽ nhánh b và khoảng cách d, số trạng thái cỡ b^d.",
          lesson: "BFS một chiều luôn cho số bước ít nhất nhưng phải quét mọi tầng trước đích, nên số trạng thái mở rộng tăng theo b^d.",
        },
      ],
    },
    {
      name: "BFS hai chiều",
      steps: [
        {
          note: "Hai biên: `front = {hit}` và `back = {cog}`; cả hai từ vào `seen`, d = 1.",
          set: { hit: "biên đầu", cog: "biên cuối", cnt: "mở rộng 0 · seen 2" },
          detail: "Biên là tập trạng thái của tầng mới nhất ở mỗi phía. Đổi một chữ là thao tác tự đảo ngược, nên phía từ `cog` dùng cùng hàm sinh láng giềng với phía từ `hit`.",
        },
        {
          note: "Hai biên cùng cỡ 1, mở rộng `front`: `hit` sinh `hot`, d = 2.",
          msgs: [["hit", "hot", "đổi i → o"]],
          set: { hit: "đã mở rộng", hot: "biên đầu", cnt: "mở rộng 1 · seen 3" },
          detail: "Mỗi vòng mở rộng **cả tầng** của một phía. `hot` không nằm trong biên cuối nên chưa chạm, `front` thành `{hot}`.",
        },
        {
          note: "Vẫn cùng cỡ 1, mở rộng `front`: `hot` sinh `dot` và `lot`, d = 3.",
          msgs: [{ par: [["hot", "dot", "đổi h → d"], ["hot", "lot", "đổi h → l"]] }],
          set: { hot: "đã mở rộng", dot: "biên đầu", lot: "biên đầu", cnt: "mở rộng 2 · seen 5" },
          detail: "Biên đầu giờ có 2 từ, biên cuối vẫn chỉ có `cog`. Vòng sau sẽ chọn phía nhỏ hơn.",
        },
        {
          note: "Biên đầu (2) lớn hơn biên cuối (1) nên **đổi phía**: mở rộng `cog`, sinh `dog` và `log`, d = 4.",
          msgs: [{ par: [["cog", "dog", "đổi c → d"], ["cog", "log", "đổi c → l"]] }],
          set: { cog: "đã mở rộng", dog: "biên cuối", log: "biên cuối", cnt: "mở rộng 3 · seen 7" },
          detail: "Biên nhỏ sinh ít láng giềng hơn, nên luôn mở rộng phía nhỏ giữ chi phí mỗi vòng thấp. Hai biên giờ là `{dot, lot}` và `{dog, log}`, cách nhau đúng một cạnh.",
        },
        {
          note: "Cùng cỡ 2, mở rộng `{dog, log}`: `dog` sinh `dot`, nằm ngay trong biên bên kia, **hai biên chạm nhau**.",
          msgs: [["dog", "dot", "dot ∈ biên đầu", "ok"]],
          set: { dog: "chạm biên đầu", dot: "điểm gặp", cnt: "mở rộng 4 · seen 7" },
          good: ["dog", "dot"],
          detail: "Code dừng ngay khi một láng giềng nằm trong biên còn lại và trả d + 1 = 5. Vì mỗi vòng mở rộng trọn một tầng, lần chạm đầu tiên cho tổng số bước nhỏ nhất.",
        },
        {
          note: "Đường ngắn nhất `hit → hot → dot → dog → cog` dài **5**, chỉ mở rộng 4 lần.",
          set: { cnt: "mở rộng 4 · seen 7" },
          good: ["hit", "hot", "dot", "dog", "cog", "cnt"],
          detail: "Ở từ điển 7 từ này `seen` vẫn chứa đủ 7 từ, nên khác biệt chỉ thấy ở số lần mở rộng: 4 so với 6. Trên graph lớn, mỗi phía chỉ đi khoảng d/2 tầng: sách AI của Poole và Mackworth ghi BFS tốn thời gian tỉ lệ b^d, còn tìm kiếm hai chiều đối xứng chỉ cỡ 2·b^(d/2), với giả định kiểm tra hai biên giao nhau không tốn gì (https://artint.info/html1e/ArtInt_65.html).",
          lesson: "Biết rõ đích thì BFS hai chiều, luôn mở rộng biên nhỏ hơn và dừng khi hai biên chạm nhau, cho cùng đáp án mà thăm ít trạng thái hơn.",
        },
      ],
    },
  ],
});
