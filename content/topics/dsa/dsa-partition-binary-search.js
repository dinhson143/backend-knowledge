BK.topic({
  id: "dsa-partition-binary-search",
  track: "dsa",
  section: "dsa-algo",
  title: "Binary Search phân hoạch hai mảng",
  goal: "Tìm median của hai mảng đã sắp bằng binary search vị trí cắt, O(log min(m, n))",
  needs: ["dsa-binary-search-answer"],
  tldr: {
    t: "**Binary search phân hoạch**: cắt mảng ngắn ở `i`, mảng dài ở `half − i`, sao cho nửa trái đủ một nửa phần tử. Đúng khi mọi phần tử trái ≤ mọi phần tử phải.",
    why: "Không gộp hai mảng nên không tốn O(m + n). Chỉ `i` là ẩn, `j` suy ra từ `i`, nên binary search trên `i` trong `[0, m]` tốn khoảng log₂(m + 1) vòng. Khuôn chung là tìm điểm chuyển của một điều kiện đơn điệu, như cp-algorithms mô tả (https://cp-algorithms.com/num_methods/binary_search.html).",
  },
  story: {
    problem: "Gộp hai mảng đã sắp rồi lấy phần tử giữa tốn O(m + n), chưa tận dụng thứ tự sẵn có.",
    idea: "Median chỉ cần biết ranh giới nửa trái; ranh giới đó xác định bởi một vị trí cắt trên mảng ngắn.",
    tradeoff: "Code ngắn nhưng nhiều biên: mảng rỗng, cắt ở đầu hoặc cuối, tổng lẻ hay chẵn.",
  },
  diagrams: [
    {
      src: "content/svg/dsa-partition-binary-search-cuts.svg",
      caption: "Ba vòng cắt trên a = 1, 9, 15, 23, 25 và b = 4, 8, 11, 19, 24, 26 đi qua cả ba nhánh lo tăng, hi giảm và cắt hợp lệ cho median 15.",
      source: "https://leetcode.com/problems/median-of-two-sorted-arrays/",
    },
  ],
  table: {
    head: ["Ký hiệu", "Ý nghĩa"],
    rows: [
      {
        cells: ["`half = (m + n + 1) // 2`", "Số phần tử nửa trái; tổng lẻ thì nửa trái nhiều hơn một."],
        why: "Cộng 1 trước khi chia để median của tổng lẻ là phần tử lớn nhất nửa trái, khỏi xét hai trường hợp khi trả kết quả.",
      },
      {
        cells: ["`i`, `j = half − i`", "Số phần tử lấy từ mảng ngắn `a` và mảng dài `b` vào nửa trái."],
        why: "Đổi để `a` luôn là mảng ngắn: `i` chạy trong `[0, m]` thì `j` luôn nằm trong `[0, n]`. Nếu tìm trên mảng dài, `j` có thể âm hoặc vượt `n`.",
      },
      {
        cells: ["`a[i−1]`, `b[j−1]`", "Hai phần tử lớn nhất của nửa trái, một từ mỗi mảng."],
        why: "Cắt ở `i = 0` thì `a` không góp phần tử nào vào nửa trái; code thay bằng −∞ để phép so sánh luôn qua.",
      },
      {
        cells: ["`a[i]`, `b[j]`", "Hai phần tử nhỏ nhất của nửa phải."],
        why: "Cắt ở `i = m` thì `a` không còn phần tử bên phải; code thay bằng +∞.",
      },
    ],
  },
  sections: [
    {
      title: "Một vòng binary search trên vị trí cắt",
      intro: "Lặp trên `i` trong `[lo, hi] = [0, m]` của mảng ngắn tới khi gặp vị trí cắt hợp lệ.",
      flow: true,
      points: [
        {
          t: "**Chọn vị trí cắt** — Lấy `i` ở giữa `[lo, hi]`, rồi tính `j = half − i`.",
          why: "Tổng `i + j` luôn bằng `half`, nên mọi cặp đang xét đều chia đúng số phần tử. Chỉ còn điều kiện thứ tự quyết định cặp nào hợp lệ.",
        },
        {
          t: "**Lấy trái quá nhiều từ `a`** — `a[i−1] > b[j]` thì giảm `hi = i − 1`.",
          why: "Phần tử trái của `a` lớn hơn phần tử phải của `b`, nên `a` phải góp ít hơn. Tăng `i` thì `a[i−1]` không giảm và `b[j]` không tăng, nên điều kiện vẫn sai.",
        },
        {
          t: "**Lấy trái quá ít từ `a`** — `b[j−1] > a[i]` thì tăng `lo = i + 1`.",
          why: "Đối xứng với bước trên: `b` đang góp quá nhiều. Hai điều kiện sai không xảy ra cùng lúc vì `a` và `b` đều đã sắp.",
        },
        {
          t: "**Cắt hợp lệ thì trả median** — Tổng lẻ trả `max(a[i−1], b[j−1])`; tổng chẵn trả trung bình nó với `min(a[i], b[j])`.",
          why: "Khi `a[i−1] ≤ b[j]` và `b[j−1] ≤ a[i]`, mọi phần tử trái ≤ mọi phần tử phải, nên nửa trái đúng là `half` phần tử nhỏ nhất của mảng gộp. Vị trí hợp lệ luôn tồn tại nên vòng lặp không chạy hết mà không trả.",
        },
      ],
    },
    {
      title: "Template: Median of Two Sorted Arrays, so với brute force",
      code: {
        lang: "python",
        lines: [
          "import random",
          "",
          ["ITER = [0]", "Đếm số vòng để assert độ phức tạp."],
          "",
          "def find_median(a, b):",
          "    if len(a) > len(b):",
          ["        a, b = b, a", "Binary search trên mảng ngắn: `j` không ra ngoài `[0, n]`."],
          "    m, n = len(a), len(b)",
          "    half = (m + n + 1) // 2",
          "    lo, hi = 0, m",
          "    while lo <= hi:",
          "        ITER[0] += 1",
          "        i = (lo + hi) // 2",
          "        j = half - i",
          ["        a_left = a[i - 1] if i > 0 else float('-inf')", "Cắt ở đầu: không có phần tử trái."],
          "        a_right = a[i] if i < m else float('inf')",
          "        b_left = b[j - 1] if j > 0 else float('-inf')",
          "        b_right = b[j] if j < n else float('inf')",
          "        if a_left > b_right:",
          "            hi = i - 1",
          "        elif b_left > a_right:",
          "            lo = i + 1",
          "        else:",
          "            left_max = max(a_left, b_left)",
          "            if (m + n) % 2:",
          "                return float(left_max)",
          "            return (left_max + min(a_right, b_right)) / 2",
          "",
          ["def brute(a, b):", "Gộp rồi sort, O((m + n) log(m + n))."],
          "    c = sorted(a + b)",
          "    k = len(c)",
          "    return float(c[k // 2]) if k % 2 else (c[k // 2 - 1] + c[k // 2]) / 2",
          "",
          "assert find_median([1, 3], [2]) == 2.0",
          "assert find_median([1, 2], [3, 4]) == 2.5",
          ["assert find_median([], [5]) == 5.0", "Một mảng rỗng."],
          "random.seed(4)",
          "for _ in range(5000):",
          "    a = sorted(random.randint(-20, 20) for _ in range(random.randint(0, 8)))",
          "    b = sorted(random.randint(-20, 20) for _ in range(random.randint(0 if a else 1, 8)))",
          "    assert find_median(a, b) == brute(a, b)",
          ["for m, n in [(1, 100000), (100000, 100000), (100000, 3)]:", "Mảng lệch và mảng bằng nhau."],
          "    a = sorted(random.randint(0, 10**6) for _ in range(m))",
          "    b = sorted(random.randint(0, 10**6) for _ in range(n))",
          "    ITER[0] = 0",
          "    assert find_median(a, b) == brute(a, b)",
          ["    assert ITER[0] <= (min(m, n) + 1).bit_length()", "Số vòng ≤ ⌊log₂(min(m, n) + 1)⌋ + 1."],
        ],
      },
    },
    {
      title: "Cùng khuôn, bài khác",
      table: {
        head: ["Bài", "Cắt ở đâu", "Khác median ở"],
        rows: [
          {
            cells: ["Phần tử thứ k của hai mảng đã sắp", "`i + j = k` thay cho `half`", "Trả `max(a[i−1], b[j−1])`"],
            why: "Median là trường hợp `k = half`. Với k tuỳ ý, `i` bị chặn thêm: `max(0, k − n) ≤ i ≤ min(m, k)` để `j` không ra ngoài mảng `b`.",
          },
          {
            cells: ["Phần tử nhỏ thứ k trong ma trận có hàng và cột đã sắp", "Binary search trên giá trị, đếm phần tử ≤ giá trị", "Tìm trên đáp án, không trên chỉ số"],
            why: "Đây là binary search trên đáp án: đếm bằng hai con trỏ đi từ góc, O(n) mỗi lần đếm. Xem Binary Search trên đáp án.",
          },
        ],
      },
    },
    {
      title: "Bài LeetCode tiêu biểu",
      points: [
        "**4. Median of Two Sorted Arrays** (https://leetcode.com/problems/median-of-two-sorted-arrays/): template trên.",
        "**378. Kth Smallest Element in a Sorted Matrix** (https://leetcode.com/problems/kth-smallest-element-in-a-sorted-matrix/): cùng ý thứ k, nhưng tìm trên giá trị.",
      ],
    },
    {
      title: "Lỗi hay gặp",
      points: [
        {
          t: "**Binary search trên mảng dài**: `j = half − i` âm hoặc vượt `n`, index sai.",
          why: "Với `m > n`, chọn `i = m` cho `j = half − m`, có thể âm khi `m` lớn hơn hẳn `n`. Đổi chỗ hai mảng ở dòng đầu bỏ hẳn trường hợp này và còn giảm số vòng.",
        },
        {
          t: "**Quên sentinel ±∞ ở biên**: cắt ở `i = 0` hoặc `i = m` đọc ra phần tử không tồn tại.",
          why: "Python `a[-1]` không báo lỗi mà trả phần tử cuối, nên bug im lặng và cho median sai thay vì crash.",
        },
        {
          t: "**Dùng `half = (m + n) // 2`** mà vẫn lấy median lẻ từ nửa trái: lệch một phần tử.",
          why: "Với tổng lẻ, công thức này cho nửa trái ít hơn nửa phải, nên median nằm ở `min` nửa phải chứ không ở `max` nửa trái.",
        },
      ],
    },
  ],
  tips: [
    "Nói trước brute force O(m + n) bằng merge, rồi mới nói vị trí cắt: interviewer thấy bạn biết vì sao cần log.",
  ],
  cards: [
    ["Vì sao binary search trên mảng ngắn hơn?", "Để `j = half − i` luôn nằm trong `[0, n]`, và số vòng chỉ còn log của độ dài ngắn hơn."],
    ["Điều kiện nào cho biết vị trí cắt đúng?", "`a[i−1] ≤ b[j]` và `b[j−1] ≤ a[i]`: mọi phần tử trái nhỏ hơn hoặc bằng mọi phần tử phải."],
  ],
});
