BK.topic({
  id: "dsa-prefix-sum",
  track: "dsa",
  section: "dsa-algo",
  title: "Prefix Sum & Difference Array",
  goal: "Trả lời tổng đoạn trong O(1) và gộp nhiều lần cộng theo đoạn bằng difference array",
  needs: ["dsa-arrays-hashing"],
  tldr: {
    t: "**Prefix sum** `P[i]` là tổng `a[0..i)`, nên tổng đoạn `a[l..r]` bằng `P[r + 1] − P[l]`. **Difference array** làm chiều ngược: cộng cả đoạn trong O(1), cuối cùng dựng lại bằng prefix sum.",
    why: "Hai tổng tiền tố có chung phần `a[0..l)`, phép trừ triệt tiêu phần đó và để lại đúng đoạn cần hỏi. `P` dài n + 1 với `P[0] = 0` để đoạn bắt đầu từ 0 không cần nhánh riêng.",
  },
  story: {
    problem: "Hỏi 10⁵ lần tổng một đoạn của mảng 10⁵ phần tử, cộng lại từng lần là khoảng 10¹⁰ phép.",
    idea: "Dựng tổng tiền tố một lần O(n); mỗi truy vấn sau đó chỉ còn một phép trừ.",
    tradeoff: "Chỉ hợp khi mảng không đổi giữa các truy vấn; cập nhật xen truy vấn thì cần Fenwick tree hoặc segment tree.",
  },
  diagrams: [
    {
      src: "content/svg/dsa-prefix-sum-range-diff.svg",
      caption: "Tổng nums[1..4] chỉ là P[5] − P[1] = 2, còn hai cập nhật theo đoạn chỉ sửa bốn ô của diff rồi một lượt prefix sum dựng lại kết quả.",
      source: "https://docs.python.org/3/library/itertools.html#itertools.accumulate",
    },
  ],
  table: {
    head: ["Dấu hiệu trong đề", "Kỹ thuật", "Độ phức tạp"],
    rows: [
      ["Nhiều truy vấn tổng đoạn trên mảng không đổi", "Prefix sum 1D: `P[r + 1] - P[l]`", "O(n) dựng, O(1) mỗi truy vấn"],
      {
        cells: ["Đếm mảng con có tổng bằng k, mảng có số âm", "Prefix sum cộng dict đếm các tiền tố đã gặp", "O(n)"],
        why: "Đoạn kết thúc tại i có tổng k khi tồn tại tiền tố trước đó bằng `prefix − k`. Số âm phá tính đơn điệu nên sliding window không dùng được; prefix sum không cần điều kiện đó.",
      },
      {
        cells: ["Mảng con có tổng chia hết cho k", "Dict đếm theo `prefix % k`", "O(n)"],
        why: "Hai tiền tố cùng số dư thì đoạn giữa chúng chia hết cho k. Với k dương, `%` của Python luôn trả số không âm vì kết quả mang dấu số chia (https://docs.python.org/3/reference/expressions.html#binary-arithmetic-operations).",
      },
      ["Tổng hình chữ nhật con trên ma trận", "Prefix sum 2D với bao hàm và loại trừ", "O(R·C) dựng, O(1) mỗi truy vấn"],
      {
        cells: ["Nhiều lần cộng v vào đoạn, chỉ đọc kết quả cuối", "Difference array: `D[l] += v`, `D[r + 1] -= v`", "O(1) mỗi cập nhật, O(n) dựng lại"],
        why: "Prefix sum của `D` mang giá trị v từ vị trí l và triệt tiêu nó từ r + 1. Mọi cập nhật cộng dồn vào `D`, nên chỉ cần một lượt dựng lại ở cuối.",
      },
      {
        cells: ["Tích mọi phần tử trừ chính nó, không dùng phép chia", "Tích tiền tố nhân tích hậu tố", "O(n)"],
        why: "Cùng ý tưởng với tổng tiền tố nhưng thay phép cộng bằng phép nhân. Không dùng phép chia nên mảng có số 0 vẫn đúng.",
      },
    ],
  },
  sections: [
    {
      title: "Template: dựng prefix sum và hỏi tổng đoạn",
      code: {
        lang: "python",
        lines: [
          "from itertools import accumulate",
          "",
          "def build(nums):",
          ["    return list(accumulate(nums, initial=0))", "`initial` (Python 3.8+) thêm `P[0] = 0`, kết quả dài n + 1 (https://docs.python.org/3/library/itertools.html#itertools.accumulate)."],
          "",
          ["def range_sum(P, l, r):", "Đoạn đóng `nums[l..r]`."],
          ["    return P[r + 1] - P[l]", "Lệch một chỉ số vì `P[i]` là tổng **trước** vị trí i."],
        ],
      },
    },
    {
      title: "Template: đếm mảng con có tổng bằng k",
      code: {
        lang: "python",
        lines: [
          "from collections import defaultdict",
          "",
          "def subarray_sum(nums, k):",
          ["    seen = defaultdict(int)", "Key là một tổng tiền tố, value là số lần đã gặp nó."],
          ["    seen[0] = 1", "Tiền tố rỗng: cho phép đoạn bắt đầu ngay từ chỉ số 0."],
          "    prefix = count = 0",
          "    for x in nums:",
          "        prefix += x",
          ["        count += seen[prefix - k]", "Mỗi tiền tố cũ bằng `prefix - k` là một đoạn kết thúc tại đây có tổng k."],
          ["        seen[prefix] += 1", "Ghi **sau** khi đếm, nếu không thì k = 0 sẽ đếm cả đoạn rỗng."],
          "    return count",
        ],
      },
    },
    {
      title: "Template: prefix sum 2D cho tổng hình chữ nhật",
      code: {
        lang: "python",
        lines: [
          "def build_2d(grid):",
          "    rows, cols = len(grid), len(grid[0])",
          ["    P = [[0] * (cols + 1) for _ in range(rows + 1)]", "Thêm một hàng và một cột 0 ở đầu, giống `P[0]` của bản 1D."],
          "    for r in range(rows):",
          "        for c in range(cols):",
          ["            P[r + 1][c + 1] = grid[r][c] + P[r][c + 1] + P[r + 1][c] - P[r][c]", "Cộng phần trên và phần trái thì góc trên trái bị tính hai lần, nên trừ một lần."],
          "    return P",
          "",
          ["def rect_sum(P, r1, c1, r2, c2):", "Hình chữ nhật đóng từ `(r1, c1)` tới `(r2, c2)`."],
          ["    return P[r2 + 1][c2 + 1] - P[r1][c2 + 1] - P[r2 + 1][c1] + P[r1][c1]", "Trừ dải trên và dải trái, rồi cộng lại góc chung đã bị trừ hai lần."],
        ],
      },
    },
    {
      title: "Template: difference array cho cập nhật theo đoạn",
      code: {
        lang: "python",
        lines: [
          "from itertools import accumulate",
          "",
          ["def apply_updates(n, updates):", "`updates` là các bộ `(l, r, v)`: cộng v vào mọi vị trí của đoạn đóng `[l, r]`."],
          ["    diff = [0] * (n + 1)", "Thừa một ô để `r + 1 = n` không vượt biên."],
          "    for l, r, v in updates:",
          ["        diff[l] += v", "Từ l trở đi được cộng v."],
          ["        diff[r + 1] -= v", "Từ r + 1 trở đi trả lại v."],
          ["    return list(accumulate(diff[:n]))", "Dựng lại một lần ở cuối, bỏ ô thừa."],
        ],
      },
    },
    {
      title: "Bài LeetCode tiêu biểu",
      points: [
        "**303. Range Sum Query - Immutable** (https://leetcode.com/problems/range-sum-query-immutable/): prefix sum 1D.",
        "**560. Subarray Sum Equals K** (https://leetcode.com/problems/subarray-sum-equals-k/): prefix sum cộng dict, có số âm.",
        "**974. Subarray Sums Divisible by K** (https://leetcode.com/problems/subarray-sums-divisible-by-k/): dict theo số dư.",
        "**304. Range Sum Query 2D - Immutable** (https://leetcode.com/problems/range-sum-query-2d-immutable/): prefix sum 2D.",
        "**1109. Corporate Flight Bookings** (https://leetcode.com/problems/corporate-flight-bookings/): difference array.",
        "**238. Product of Array Except Self** (https://leetcode.com/problems/product-of-array-except-self/): tích tiền tố và hậu tố.",
      ],
    },
    {
      title: "Lỗi hay gặp",
      points: [
        { t: "**Lệch một chỉ số** khi `P` dài n thay vì n + 1.", why: "Với `P[i] = a[0] + … + a[i]`, đoạn bắt đầu từ 0 phải viết nhánh riêng. Thêm `P[0] = 0` làm mọi đoạn dùng chung một công thức." },
        { t: "**Quên `seen[0] = 1`** trong bài đếm tổng bằng k.", why: "Thiếu nó thì mọi đoạn bắt đầu từ chỉ số 0 bị bỏ sót, vì không có tiền tố cũ nào bằng 0 để khớp." },
        { t: "**Dùng sliding window khi mảng có số âm.**", why: "Thêm phần tử có thể làm tổng giảm, nên không biết khi nào co cửa sổ. Prefix sum không cần điều kiện đơn điệu. Xem Sliding Window." },
        { t: "**Prefix sum 2D quên cộng lại góc chung** `P[r1][c1]`.", why: "Dải trên và dải trái cùng chứa góc trên trái, nên trừ cả hai là đã trừ góc đó hai lần." },
        { t: "**Dùng prefix sum khi mảng đổi giữa các truy vấn.**", why: "Mỗi lần sửa một phần tử phải dựng lại O(n). Cập nhật và truy vấn xen kẽ thì Fenwick tree hoặc segment tree cho cả hai thao tác O(log n). Xem Segment Tree & Fenwick Tree." },
      ],
    },
  ],
  tips: [
    "Nghe \"tổng đoạn\", \"số mảng con có tổng k\" thì nghĩ prefix sum; nghe \"cộng v từ l tới r\" thì nghĩ difference array.",
    "Nói rõ quy ước đoạn đóng hay nửa mở trước khi viết chỉ số, rồi giữ đúng quy ước đó trong cả bài.",
  ],
  cards: [
    ["Vì sao tổng đoạn `a[l..r]` bằng `P[r + 1] - P[l]`?", "Hai tiền tố có chung phần `a[0..l)`; phép trừ triệt tiêu phần chung, còn đúng các phần tử từ l tới r."],
    ["Vì sao bài tổng bằng k có số âm không dùng sliding window?", "Số âm làm tổng không đơn điệu khi mở rộng cửa sổ; prefix sum cộng dict đếm `prefix - k` thì đúng trong O(n)."],
    ["Vì sao difference array chỉ sửa hai ô cho mỗi đoạn?", "`D[l] += v` bắt đầu cộng v, `D[r + 1] -= v` huỷ nó; prefix sum của `D` lan v đúng qua `[l, r]`."],
  ],
});
