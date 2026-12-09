BK.sim({
  id: "dsa-heap-topk",
  title: "Heap cỡ k cho top-K và hai heap cho median",
  topics: ["dsa-heap-topk"],
  scenario: "Các số đến lần lượt; xem heap thay đổi sau mỗi số khi tìm số lớn thứ k và khi giữ median của luồng số.",
  context: "`heapq` là **min-heap** lưu trong list thường: `heap[k] <= heap[2k+1]` và `heap[k] <= heap[2k+2]`, nên `heap[0]` luôn nhỏ nhất (https://docs.python.org/3/library/heapq.html). Dòng dưới mỗi heap ghi đúng thứ tự phần tử trong list sau mỗi bước.",
  h: 320,
  variants: [
    {
      name: "Top-K: số lớn thứ 3",
      nodes: [
        { id: "in", x: 100, y: 160, label: "Luồng số", s: "3, 2, 1, 5, 6, 4" },
        { id: "heap", x: 400, y: 160, label: "Min-heap cỡ k=3", w: 170, s: "[]" },
        { id: "out", x: 700, y: 80, label: "Kết quả", s: "chưa có" },
        { id: "drop", x: 700, y: 240, label: "Bị loại", s: "chưa có" },
      ],
      steps: [
        {
          note: "Đẩy **3, 2, 1**: heap chưa quá k=3 phần tử nên chưa bỏ số nào.",
          msgs: [["in", "heap", "push 3, 2, 1"]],
          set: { in: "còn 5, 6, 4", heap: "[1, 3, 2] · đỉnh 1" },
          detail: "Mỗi lần push, số mới vào cuối list rồi **sift-up**: đổi chỗ với cha khi nhỏ hơn cha. Số 2 đổi chỗ với 3; số 1 đổi chỗ với 2 để lên đỉnh. Mỗi lần push tốn O(log k) vì cây cao log k.",
        },
        {
          note: "Đẩy **5** thì heap có 4 phần tử, quá k, nên pop đỉnh **1**.",
          msgs: [["in", "heap", "push 5"], ["heap", "drop", "pop 1", "warn"]],
          set: { in: "còn 6, 4", heap: "[2, 3, 5] · đỉnh 2", drop: "1" },
          detail: "Pop lấy `heap[0]`, đưa phần tử cuối (5) lên gốc rồi **sift-down**: đổi với con nhỏ hơn (2) tới khi đúng bất biến. Số 1 bị loại vì đã có 3 số lớn hơn nó, nên nó không thể nằm trong top-3.",
        },
        {
          note: "Đẩy **6**, quá k, pop đỉnh **2**.",
          msgs: [["in", "heap", "push 6"], ["heap", "drop", "pop 2", "warn"]],
          set: { in: "còn 4", heap: "[3, 6, 5] · đỉnh 3", drop: "1, 2" },
          detail: "6 vào cuối list và không cần sift-up vì lớn hơn cha. Sau khi pop 2, phần tử cuối 6 lên gốc rồi đổi với con nhỏ hơn là 3.",
        },
        {
          note: "Đẩy **4**: sift-up qua 6, rồi pop đỉnh **3**.",
          msgs: [["in", "heap", "push 4"], ["heap", "drop", "pop 3", "warn"]],
          set: { in: "hết", heap: "[4, 6, 5] · đỉnh 4", drop: "1, 2, 3" },
          detail: "4 vào vị trí 3, cha của nó là 6 (vị trí 1) lớn hơn nên đổi chỗ: `[3, 4, 5, 6]`. Pop 3 xong, 6 lên gốc rồi đổi với 4. Heap luôn giữ đúng 3 số lớn nhất đã gặp.",
        },
        {
          note: "Hết luồng: `heap[0]` = **4** là số lớn thứ 3.",
          msgs: [["heap", "out", "heap[0] = 4", "ok"]],
          set: { out: "số lớn thứ 3 = 4" },
          good: ["heap", "out"],
          detail: "Đỉnh min-heap là số nhỏ nhất trong 3 số lớn nhất, đúng định nghĩa số lớn thứ k. Tổng cộng n lần push/pop trên heap cỡ k nên O(n log k) thời gian và O(k) bộ nhớ, thay vì sort O(n log n).",
          lesson: "Muốn k số lớn nhất thì giữ **min**-heap cỡ k: đỉnh là ứng viên yếu nhất, bị loại đầu tiên khi có số lớn hơn.",
        },
      ],
    },
    {
      name: "Median: hai heap lo và hi",
      nodes: [
        { id: "in", x: 100, y: 160, label: "Luồng số", s: "5, 9, 4, 12, 8, 9" },
        { id: "hi", x: 400, y: 160, label: "hi: nửa lớn (min)", w: 170, s: "{}" },
        { id: "lo", x: 700, y: 240, label: "lo: nửa nhỏ (max)", w: 170, s: "{}" },
        { id: "med", x: 700, y: 70, label: "Median", s: "chưa có" },
      ],
      steps: [
        {
          note: "Thêm **5**: đi qua `hi` rỗng rồi sang `lo`.",
          msgs: [["in", "hi", "5"], ["hi", "lo", "5"]],
          set: { in: "còn 9, 4, 12, 8, 9", lo: "{5} · đỉnh 5", med: "5" },
          detail: "`heappushpop(hi, x)` đẩy x vào `hi` rồi trả số nhỏ nhất của `hi`; số đó vào `lo`. Nhờ vậy mọi số trong `lo` luôn ≤ mọi số trong `hi`. `lo` là max-heap giả: lưu `-x` trong min-heap của `heapq`.",
        },
        {
          note: "Thêm **9**: `lo` có 2 số, hơn `hi` quá 1 nên chuyển đỉnh 9 sang `hi`.",
          msgs: [["in", "hi", "9"], ["hi", "lo", "9", "warn"], ["lo", "hi", "cân lại: 9", "ok"]],
          set: { in: "còn 4, 12, 8, 9", lo: "{5} · đỉnh 5", hi: "{9} · đỉnh 9", med: "(5+9)/2 = 7" },
          detail: "Điều kiện cân là `len(lo) > len(hi) + 1`. Sau khi cân, hai heap bằng cỡ nên median là trung bình hai đỉnh.",
        },
        {
          note: "Thêm **4**: nhỏ hơn đỉnh `hi` (9) nên đi thẳng sang `lo`.",
          msgs: [["in", "hi", "4"], ["hi", "lo", "4"]],
          set: { in: "còn 12, 8, 9", lo: "{5, 4} · đỉnh 5", med: "5" },
          detail: "Đẩy 4 vào `hi` rồi lấy số nhỏ nhất thì lấy lại chính 4, nên `hi` không đổi. `lo` hơn `hi` đúng 1 phần tử là được phép, median là đỉnh `lo`.",
        },
        {
          note: "Thêm **12**: `hi` đẩy 9 sang `lo`, `lo` quá cỡ nên trả 9 về `hi`.",
          msgs: [["in", "hi", "12"], ["hi", "lo", "9", "warn"], ["lo", "hi", "cân lại: 9", "ok"]],
          set: { in: "còn 8, 9", lo: "{5, 4} · đỉnh 5", hi: "{9, 12} · đỉnh 9", med: "(5+9)/2 = 7" },
          detail: "12 vào `hi`, số nhỏ nhất của `hi` lúc đó là 9 nên 9 sang `lo`. `lo` có 3, `hi` có 1: lệch 2 nên chuyển đỉnh `lo` (9) về `hi`. Mỗi lần thêm tối đa ba thao tác heap, mỗi thao tác O(log n).",
        },
        {
          note: "Thêm **8**: nhỏ hơn đỉnh `hi` (9) nên sang `lo`, không cần cân.",
          msgs: [["in", "hi", "8"], ["hi", "lo", "8"]],
          set: { in: "còn 9", lo: "{8, 5, 4} · đỉnh 8", med: "8" },
          detail: "`lo` có 3, `hi` có 2: lệch 1 nên giữ nguyên. Tổng lẻ nên median là đỉnh `lo`, đọc trong O(1).",
        },
        {
          note: "Thêm **9**: bằng đỉnh `hi` nên sang `lo`, rồi cân lại về `hi`.",
          msgs: [["in", "hi", "9"], ["hi", "lo", "9", "warn"], ["lo", "hi", "cân lại: 9", "ok"]],
          set: { in: "hết", lo: "{8, 5, 4} · đỉnh 8", hi: "{9, 9, 12} · đỉnh 9", med: "(8+9)/2 = 8.5" },
          good: ["lo", "hi", "med"],
          detail: "Đẩy 9 vào `hi` rồi lấy số nhỏ nhất thì được 9, nên một số 9 sang `lo`; `lo` có 4, `hi` có 2 nên cân lại. Dãy median qua sáu số là 5, 7, 5, 7, 8, 8.5, khớp assert trong template của topic.",
          lesson: "Hai heap chia luồng số làm hai nửa, lệch cỡ tối đa 1; median nằm ở đỉnh, nên thêm số O(log n) và đọc median O(1).",
        },
      ],
    },
  ],
});
