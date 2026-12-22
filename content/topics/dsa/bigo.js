BK.topic({
  id: "bigo",
  track: "dsa",
  section: "dsa-complexity",
  title: "Big-O",
  goal: "Đọc ràng buộc đề để biết cần độ phức tạp nào",
  tldr: {
    t: "Đọc constraint để biết độ phức tạp cần đạt: n ≤ 10⁵ thì cần **O(n log n)** hoặc tốt hơn.",
    why: "Máy chạy khoảng 10⁸ phép tính/giây. n log n ≈ 1,7×10⁶ là vừa, n² = 10¹⁰ vượt khoảng 100 lần.",
  },
  story: {
    problem: "O(n²) với n = 10⁵ là 10¹⁰ phép tính, chạy hàng chục giây và bị Time Limit Exceeded.",
    idea: "Big-O tả số phép tính tăng theo n; suy ngược từ constraint ra độ phức tạp tối đa trước khi code.",
    tradeoff: "Big-O bỏ qua hằng số và cache, nên với n nhỏ O(n²) đơn giản đôi khi nhanh hơn.",
  },
  table: {
    head: ["Big-O", "Ví dụ", "n tối đa (~1s)"],
    rows: [
      {
        cells: ["O(1)", "`arr[i]`, push/pop stack, get/set hash map", "—"],
        why: "`arr[i]` tính địa chỉ `base + i × size` một lần. Hash map tính hash rồi nhảy thẳng vào bucket (trung bình) (https://docs.python.org/3/builtins/time-complexity.html).",
      },
      {
        cells: ["O(log n)", "Binary search, push/pop heap", "Hàng tỷ trở lên"],
        why: "n = 10⁹ chỉ cần ~30 bước binary search. Heap cao log n nên push/pop đi một đường lá–gốc (https://docs.python.org/3/library/heapq.html).",
      },
      {
        cells: ["O(n)", "Duyệt mảng; Bubble sort best case", "~10⁷–10⁸"],
        why: "Bubble sort chỉ O(n) khi có cờ dừng sớm: một lượt không swap là mảng đã sắp xếp.",
      },
      {
        cells: ["O(n log n)", "Merge sort, Quick sort (trung bình), Timsort (`sorted()`)", "~10⁶"],
        why: "Sort bằng so sánh không nhanh hơn được, vì phân biệt n! hoán vị cần log₂(n!) ≈ n log n phép so sánh.",
      },
      {
        cells: ["O(n²)", "2 vòng for lồng nhau, Bubble sort", "~10⁴"],
        why: "~n²/2 phép tính; n = 10⁴ là 10⁸, vừa đủ ~1 giây.",
      },
      {
        cells: ["O(2ⁿ), O(n!)", "Liệt kê mọi subset, mọi hoán vị (backtracking)", "~20–25; ~10–11"],
        why: "2²⁰ ≈ 10⁶ và 2²⁵ ≈ 3×10⁷, còn 10! ≈ 3,6×10⁶ nhưng 12! ≈ 4,8×10⁸. Đề cho n ≤ 20 thường là gợi ý duyệt mọi subset.",
      },
    ],
  },
  points: [
    {
      t: "Luôn nói cả **time** và **space** khi chốt lời giải.",
      why: "Hash map biến O(n²) thành O(n) nhưng tốn O(n) RAM. Interviewer hay hỏi tiếp “giảm bộ nhớ được không?”.",
    },
    {
      t: "Phân biệt **worst case**, **trung bình** và **amortized**: `dict` get O(1) trung bình, `list.append` O(1) amortized.",
      why: "Amortized là đảm bảo trên tổng một chuỗi thao tác: thỉnh thoảng resize tốn O(n) nhưng chia đều ra. Trung bình phụ thuộc hash phân bố tốt; mọi key cùng hash thì mỗi thao tác O(n) (https://docs.python.org/3/builtins/time-complexity.html).",
    },
  ],
  diagrams: [
    {
      src: "content/svg/bigo-growth.svg",
      caption: "Với n = 10⁵, O(n log n) nằm trong ngân sách ~10⁸ phép tính/giây, còn O(n²) vượt khoảng 100 lần.",
    },
  ],
  cards: [
    ["Amortized O(1) khác trung bình O(1) ở đâu?", "Amortized đảm bảo tổng chi phí cả chuỗi thao tác (`list.append`); trung bình là kỳ vọng, worst case một lần vẫn có thể O(n) (`dict` va chạm)."],
    ["n = 10⁵ thì cần độ phức tạp bao nhiêu?", "O(n log n) hoặc O(n); O(n²) = 10¹⁰ là quá chậm."],
  ],
});
