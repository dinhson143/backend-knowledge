BK.sim({
  id: "dsa-shortest-path-mst",
  title: "Cạnh âm: Dijkstra chốt sai, Bellman-Ford relax theo lượt",
  topics: ["dsa-shortest-path-mst"],
  scenario: "Tìm đường ngắn nhất từ đỉnh 0 trên graph có hướng với ba cạnh 0→1 nặng 4, 0→2 nặng 5 và 2→1 nặng −3.",
  context: "Đáp án đúng là `dist = [0, 2, 5]`: đi 0→2→1 tốn 5 − 3 = 2, rẻ hơn cạnh thẳng 0→1 nặng 4. **Relax** cạnh `(u, v, w)` nghĩa là gán `dist[v] = dist[u] + w` nếu tổng đó nhỏ hơn `dist[v]` hiện tại. Theo dõi bảng `dist` bên phải và đỉnh nào đã bị chốt.",
  h: 290,
  links: [["v0", "v1"], ["v0", "v2"], ["v2", "v1"]],
  variants: [
    {
      name: "Dijkstra chốt đỉnh khi pop",
      nodes: [
        { id: "v0", x: 85, y: 215, label: "Đỉnh 0 (nguồn)" },
        { id: "v2", x: 255, y: 45, label: "Đỉnh 2" },
        { id: "v1", x: 425, y: 215, label: "Đỉnh 1" },
        { id: "q", x: 655, y: 60, label: "Min-heap", w: 180, s: "(0, đỉnh 0)" },
        { id: "dist", x: 655, y: 215, label: "Bảng dist", w: 180, s: "[0, ∞, ∞]" },
      ],
      steps: [
        {
          note: "Khởi tạo `dist[0] = 0`, các đỉnh khác vô cực, đẩy `(0, đỉnh 0)` vào heap.",
          set: { v0: "d=0" },
          detail: "Heap sắp theo khoảng cách nên luôn pop đỉnh có `dist` nhỏ nhất. Bản Dijkstra ở đây giữ tập đỉnh **đã chốt**: pop ra là coi `dist` của đỉnh đó là cuối cùng, không sửa nữa.",
        },
        {
          note: "Pop đỉnh 0, chốt nó, relax hai cạnh ra: `dist[1] = 4`, `dist[2] = 5`.",
          msgs: [{ par: [["v0", "v1", "0 + 4 = 4", "ok"], ["v0", "v2", "0 + 5 = 5", "ok"]] }, ["v0", "q", "push (4,1), (5,2)"]],
          set: { v0: "chốt d=0", v1: "d=4", v2: "d=5", q: "(4, đỉnh 1), (5, đỉnh 2)", dist: "[0, 4, 5]" },
          good: ["v0"],
          detail: "Hai đỉnh kề được đẩy vào heap kèm khoảng cách tạm. Tới đây chưa có gì sai: đỉnh 0 là nguồn nên khoảng cách 0 chắc chắn đúng.",
        },
        {
          note: "Pop `(4, đỉnh 1)` vì 4 < 5, và **chốt `dist[1] = 4`**.",
          msgs: [["q", "v1", "pop (4, 1)", "warn"]],
          set: { v1: "chốt d=4", q: "(5, đỉnh 2)" },
          detail: "Dijkstra lập luận: mọi đường khác tới đỉnh 1 phải đi qua một đỉnh còn trong heap, mà đỉnh đó đã có `dist` ≥ 4, nên không thể rẻ hơn 4. Lập luận này chỉ đúng khi **không có cạnh âm**: đi thêm cạnh thì tổng không giảm.",
        },
        {
          note: "Pop `(5, đỉnh 2)`; cạnh 2→1 cho 5 − 3 = 2 < 4 nhưng đỉnh 1 đã chốt nên **bị bỏ qua**.",
          msgs: [["q", "v2", "pop (5, 2)"], ["v2", "v1", "5 − 3 = 2: bỏ qua", "err"]],
          set: { v2: "chốt d=5", v1: "chốt d=4 · sai", q: "rỗng" },
          bad: ["v1"],
          detail: "Cạnh −3 phá giả định ở bước trước: đi vòng qua đỉnh 2 dài hơn về số cạnh nhưng rẻ hơn về tổng. algs4 ghi bản Dijkstra không đẩy lại đỉnh đã xử lý có thể cho kết quả sai khi có cạnh âm (https://algs4.cs.princeton.edu/44sp/).",
        },
        {
          note: "Heap rỗng, thuật toán trả `[0, 4, 5]` trong khi đáp án đúng là `[0, 2, 5]`.",
          set: { dist: "[0, 4, 5] · sai dist[1]" },
          bad: ["dist"],
          detail: "Chương trình vẫn chạy hết, không báo lỗi, nên lỗi chỉ lộ ra khi so với test. algs4 phát biểu Dijkstra giải bài đường ngắn nhất một nguồn trên digraph có **trọng số không âm** (https://algs4.cs.princeton.edu/44sp/).",
          lesson: "Dijkstra chốt đỉnh theo thứ tự khoảng cách nên chỉ đúng khi mọi cạnh không âm; có cạnh âm thì dùng Bellman-Ford.",
        },
      ],
    },
    {
      name: "Bellman-Ford relax theo lượt",
      nodes: [
        { id: "v0", x: 85, y: 215, label: "Đỉnh 0 (nguồn)" },
        { id: "v2", x: 255, y: 45, label: "Đỉnh 2" },
        { id: "v1", x: 425, y: 215, label: "Đỉnh 1" },
        { id: "q", x: 655, y: 60, label: "Danh sách cạnh", w: 180, s: "0→1, 0→2, 2→1" },
        { id: "dist", x: 655, y: 215, label: "Bảng dist", w: 180, s: "[0, ∞, ∞]" },
      ],
      steps: [
        {
          note: "Khởi tạo `dist = [0, ∞, ∞]`; không cần heap, chỉ lặp trên danh sách cạnh.",
          set: { v0: "d=0", q: "n = 3 · tối đa 2 lượt" },
          detail: "Đường ngắn nhất không lặp đỉnh có tối đa n − 1 cạnh, nên n − 1 = 2 lượt relax là đủ khi không có cycle âm (https://cp-algorithms.com/graph/bellman_ford.html). Không đỉnh nào bị chốt sớm.",
        },
        {
          note: "Lượt 1, hai cạnh đầu: relax 0→1 được `dist[1] = 4`, relax 0→2 được `dist[2] = 5`.",
          msgs: [["v0", "v1", "0 + 4 = 4", "ok"], ["v0", "v2", "0 + 5 = 5", "ok"]],
          set: { v1: "d=4", v2: "d=5", q: "lượt 1 · đã đổi", dist: "[0, 4, 5]" },
          detail: "Tới đây giống hệt Dijkstra. Khác biệt là `dist[1] = 4` chỉ là giá trị tạm, lượt sau vẫn được phép hạ nó xuống.",
        },
        {
          note: "Lượt 1, cạnh thứ ba: 5 − 3 = 2 < 4 nên **hạ `dist[1]` xuống 2**.",
          msgs: [["v2", "v1", "5 − 3 = 2 < 4", "ok"]],
          set: { v1: "d=2", dist: "[0, 2, 5]" },
          good: ["v1"],
          detail: "Cạnh 2→1 nằm sau 0→2 trong danh sách nên dùng được `dist[2] = 5` vừa cập nhật. Nếu danh sách xếp 2→1 lên đầu thì lượt 1 chưa thấy nó, lượt 2 mới sửa: thứ tự cạnh chỉ đổi số lượt cần, không đổi đáp án.",
        },
        {
          note: "Lượt 2 duyệt lại cả ba cạnh, **không cạnh nào relax được**: bảng `dist` đã ổn định.",
          msgs: [{ par: [["v0", "v1", "0 + 4 ≥ 2", "warn"], ["v0", "v2", "0 + 5 ≥ 5", "warn"], ["v2", "v1", "5 − 3 ≥ 2", "warn"]] }],
          set: { q: "lượt 2 · không đổi" },
          detail: "Một lượt không đổi gì thì các lượt sau cũng đọc đúng bảng `dist` đó nên cũng không đổi. cp-algorithms gợi ý dừng ngay khi một lượt không thay đổi gì; cách này không giảm độ phức tạp xấu nhất O(V·E) nhưng thường nhanh hơn trên thực tế (https://cp-algorithms.com/graph/bellman_ford.html).",
        },
        {
          note: "Sau đủ n − 1 lượt vẫn không cạnh nào relax được, nên không có cycle âm; trả `[0, 2, 5]`.",
          set: { q: "không có cycle âm", dist: "[0, 2, 5] · đúng" },
          good: ["dist"],
          detail: "Cách kiểm thông thường là chạy thêm lượt thứ n: sau n − 1 lượt mà còn relax được cạnh nào thì có **cycle âm** tới được từ nguồn, đi thêm một vòng lại rẻ hơn nên không có đường ngắn nhất. Ở đây lượt 2 đã không đổi gì nên lượt thứ n chắc chắn cũng không đổi, không cần chạy (https://cp-algorithms.com/graph/bellman_ford.html).",
          lesson: "Bellman-Ford không chốt đỉnh nào sớm mà relax mọi cạnh theo lượt, nên chịu được cạnh âm và phát hiện được cycle âm, đổi lại tốn O(V·E).",
        },
      ],
    },
  ],
});
