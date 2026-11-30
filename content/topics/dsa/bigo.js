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
        cells: ["O(n log n)", "Merge sort, Quick sort, Timsort (`sorted()`)", "~10⁶"],
        why: "Sort bằng so sánh không nhanh hơn được, vì phân biệt n! hoán vị cần log₂(n!) ≈ n log n phép so sánh.",
      },
      {
        cells: ["O(n²)", "2 vòng for lồng nhau, Bubble sort", "~10⁴"],
        why: "~n²/2 phép tính; n = 10⁴ là 10⁸, vừa đủ ~1 giây.",
      },
    ],
  },
  points: [
    {
      t: "+ Luôn nói cả **time** và **space** khi chốt lời giải.",
      why: "Hash map biến O(n²) thành O(n) nhưng tốn O(n) RAM. Interviewer hay hỏi tiếp “giảm bộ nhớ được không?”.",
    },
    {
      t: "! Quick sort worst case là **O(n²)** khi pivot tệ; Miro chỉ ghi O(n log n).",
      why: "Pivot luôn là min hoặc max thì cần n tầng, mỗi tầng O(n). Pivot ngẫu nhiên hoặc median-of-three tránh được.",
    },
  ],
  diagrams: [
    {
      src: "content/svg/bigo-growth.svg",
      caption: "Với n = 10⁵, O(n log n) nằm trong ngân sách ~10⁸ phép tính/giây, còn O(n²) vượt khoảng 100 lần.",
    },
  ],
  cards: [
    ["Độ phức tạp Quick sort: trung bình và tệ nhất?", "Trung bình O(n log n), tệ nhất O(n²); space O(log n) trung bình, O(n) tệ nhất nếu không đệ quy phía nhỏ trước."],
    ["n = 10⁵ thì cần độ phức tạp bao nhiêu?", "O(n log n) hoặc O(n); O(n²) = 10¹⁰ là quá chậm."],
  ],
});
