BK.topic({
  id: "dsa-bit-manipulation",
  track: "dsa",
  section: "dsa-algo",
  title: "Bit Manipulation",
  goal: "Dùng XOR, mask và phép dịch bit cho bài tìm số lẻ, đếm bit và sinh tập con",
  needs: ["hw-numbers-float"],
  tldr: {
    t: "**XOR** triệt tiêu cặp giống nhau, **mask** `1 << i` đọc hoặc sửa từng bit, `x & (x - 1)` xoá bit 1 thấp nhất. Int của Python **không giới hạn số bit**, nên bài 32 bit phải tự mask.",
    why: "`a ^ a == 0` và `a ^ 0 == a`, XOR lại giao hoán, nên XOR cả dãy chỉ còn phần tử xuất hiện lẻ lần. Python tính phép bit như two's complement với vô hạn bit dấu (https://docs.python.org/3/library/stdtypes.html#bitwise-operations-on-integer-types).",
  },
  story: {
    problem: "Code cộng hai số bằng XOR và AND chép từ Java chạy mãi không dừng trong Python với một số input âm.",
    idea: "Dùng phép bit đúng chỗ, và mô phỏng 32 bit bằng mask `0xFFFFFFFF` khi đề giả định số nguyên cố định độ rộng.",
    tradeoff: "Code bit ngắn và O(1) bộ nhớ nhưng khó đọc; cần chú thích từng biểu thức.",
  },
  diagrams: [
    {
      src: "content/svg/dsa-bit-manipulation-xor-lowbit.svg",
      caption: "XOR cả dãy 4, 1, 2, 1, 2 còn 4, còn với x = 12 thì x & (x − 1) xoá bit 1 thấp nhất và x & −x tách riêng bit đó.",
      source: "https://docs.python.org/3/library/stdtypes.html#bitwise-operations-on-integer-types",
    },
  ],
  table: {
    head: ["Việc cần làm", "Biểu thức Python", "Ghi chú"],
    rows: [
      ["Đọc bit thứ i", "`(x >> i) & 1`", "Bit 0 là bit thấp nhất."],
      ["Bật, tắt, lật bit thứ i", "`x | (1 << i)`, `x & ~(1 << i)`, `x ^ (1 << i)`", "`~m` bằng `-(m + 1)`, tức m với mọi bit đảo."],
      {
        cells: ["Xoá bit 1 thấp nhất", "`x & (x - 1)`", "Dùng để đếm bit và kiểm luỹ thừa của 2."],
        why: "Trừ 1 lật bit 1 thấp nhất thành 0 và mọi bit 0 phía dưới nó thành 1. AND với x giữ nguyên phần cao và xoá đúng bit đó.",
      },
      {
        cells: ["Tách riêng bit 1 thấp nhất", "`x & -x`", "Fenwick tree và bài tách hai số lẻ lần dùng nó."],
        why: "`-x` bằng `~x + 1` trong two's complement. Mọi bit trên bit 1 thấp nhất bị đảo nên AND ra 0, chỉ bit đó còn lại.",
      },
      ["Kiểm x là luỹ thừa của 2", "`x > 0 and x & (x - 1) == 0`", "Luỹ thừa của 2 có đúng một bit 1."],
      {
        cells: ["Đếm số bit 1", "`x.bit_count()`", "Có từ Python 3.10; số âm đếm theo giá trị tuyệt đối."],
        why: "`bit_count()` tương đương `bin(x).count(\"1\")` (https://docs.python.org/3/library/stdtypes.html#int.bit_count). `x.bit_length()` cho số bit cần để biểu diễn |x|, bỏ dấu và số 0 đầu.",
      },
      ["Duyệt mọi tập con của n phần tử", "`for mask in range(1 << n)`", "Bit i bật nghĩa là lấy phần tử i."],
    ],
  },
  sections: [
    {
      title: "Số âm trong Python",
      points: [
        {
          t: "**Không có tràn số**: int của Python lớn tuỳ ý, phép bit tính như two's complement với vô hạn bit dấu.",
          why: "Vì vậy `~0 == -1` và `-1` có vô hạn bit 1. Vòng lặp dịch phải chờ x về 0 sẽ không dừng với số âm. Xem Integer, Float & Decimal.",
        },
        {
          t: "**Dịch phải là floor division**: `x >> n` bằng `x // 2**n`, nên `-1 >> 1 == -1`.",
          why: "Tài liệu Python định nghĩa dịch trái n bit là nhân `pow(2, n)`, dịch phải n bit là floor division cho `pow(2, n)` (https://docs.python.org/3/library/stdtypes.html#bitwise-operations-on-integer-types). Dịch với số bit âm ném `ValueError`.",
        },
        {
          t: "**Mô phỏng 32 bit** bằng `x & 0xFFFFFFFF`, rồi đổi lại số có dấu khi kết quả ≥ `1 << 31`.",
          why: "Mask giữ đúng 32 bit thấp như máy dùng số nguyên 32 bit. Bit 31 bật nghĩa là số âm, giá trị thật là `x - (1 << 32)`.",
        },
        {
          t: "**`bin()` của số âm**: `bin(-5)` là `'-0b101'`, không phải dạng two's complement.",
          why: "Muốn xem 32 bit thật thì viết `bin(-5 & 0xFFFFFFFF)`. Đếm bit 1 của số âm theo kiểu 32 bit cũng phải mask trước.",
        },
        {
          t: "**Phép dịch đứng sau phép cộng**: `1 << i + 1` là `1 << (i + 1)`.",
          why: "Theo bảng độ ưu tiên của Python, dịch bit thấp hơn cộng trừ, và `&`, `^`, `|` còn thấp hơn dịch (https://docs.python.org/3/reference/expressions.html#operator-precedence). Thêm ngoặc khi không chắc.",
        },
      ],
    },
    {
      title: "Template: XOR tìm phần tử lẻ lần và số bị thiếu",
      code: {
        lang: "python",
        lines: [
          "from functools import reduce",
          "from operator import xor",
          "",
          ["def single_number(nums):", "Mọi số xuất hiện hai lần, trừ một số."],
          ["    return reduce(xor, nums, 0)", "Các cặp giống nhau triệt tiêu thành 0, còn lại số lẻ lần."],
          "",
          ["def missing_number(nums):", "`nums` chứa n số khác nhau trong `0..n`, thiếu đúng một số."],
          "    acc = len(nums)",
          "    for i, x in enumerate(nums):",
          ["        acc ^= i ^ x", "XOR mọi chỉ số `0..n` với mọi giá trị: số có mặt triệt tiêu, chỉ số bị thiếu còn lại."],
          "    return acc",
        ],
      },
    },
    {
      title: "Template: đếm bit 1 và sinh tập con bằng mask",
      code: {
        lang: "python",
        lines: [
          ["def count_bits(n):", "Số bit 1 của mọi số từ 0 tới n, O(n)."],
          "    bits = [0] * (n + 1)",
          "    for i in range(1, n + 1):",
          ["        bits[i] = bits[i >> 1] + (i & 1)", "i có các bit của `i >> 1` cộng thêm bit thấp nhất của chính nó."],
          "    return bits",
          "",
          "def subsets(items):",
          "    n = len(items)",
          ["    return [[items[i] for i in range(n) if (mask >> i) & 1]", "Bit i của mask quyết định có lấy `items[i]` không."],
          ["            for mask in range(1 << n)]", "`1 << n` tập con: n = 20 đã là khoảng một triệu tập con."],
        ],
      },
    },
    {
      title: "Template: cộng hai số 32 bit không dùng dấu cộng",
      code: {
        lang: "python",
        lines: [
          ["MASK = 0xFFFFFFFF", "32 bit thấp."],
          "",
          "def get_sum(a, b):",
          ["    a, b = a & MASK, b & MASK", "Đưa số âm về dạng 32 bit để vòng lặp dừng được."],
          "    while b:",
          ["        a, b = (a ^ b) & MASK, ((a & b) << 1) & MASK", "XOR là tổng không nhớ; AND dịch trái là phần nhớ sang bit kế."],
          ["    return a if a < 1 << 31 else a - (1 << 32)", "Bit 31 bật thì đổi lại thành số âm của Python."],
        ],
      },
    },
    {
      title: "Bài LeetCode tiêu biểu",
      points: [
        "**136. Single Number** (https://leetcode.com/problems/single-number/): XOR cả mảng.",
        "**268. Missing Number** (https://leetcode.com/problems/missing-number/): XOR chỉ số với giá trị.",
        "**191. Number of 1 Bits** (https://leetcode.com/problems/number-of-1-bits/): `x & (x - 1)` hoặc `bit_count()`.",
        "**338. Counting Bits** (https://leetcode.com/problems/counting-bits/): `bits[i >> 1] + (i & 1)`.",
        "**78. Subsets** (https://leetcode.com/problems/subsets/): duyệt mask từ 0 tới `(1 << n) - 1`.",
        "**371. Sum of Two Integers** (https://leetcode.com/problems/sum-of-two-integers/): XOR, AND và mask 32 bit.",
      ],
    },
  ],
  tips: [
    "Gặp \"mọi số xuất hiện hai lần trừ một\" hoặc \"O(1) bộ nhớ thêm\" thì thử XOR trước khi nghĩ tới dict.",
    {
      t: "Code bit bằng Python mà đề nói số nguyên 32 bit thì nói ngay sẽ mask `0xFFFFFFFF` và đổi dấu ở cuối.",
      why: "Int của Python không tràn, nên phần nhớ của số âm dịch trái mãi không về 0. Thử với `a = -1`, `b = 1`: thiếu mask thì `b` dài thêm một bit mỗi vòng.",
    },
  ],
  cards: [
    ["Vì sao `x & (x - 1)` xoá bit 1 thấp nhất?", "Trừ 1 lật bit 1 thấp nhất thành 0 và các bit 0 dưới nó thành 1; AND với x xoá đúng phần đó, phần cao giữ nguyên."],
    ["Vì sao XOR cả mảng tìm được số xuất hiện một lần?", "`a ^ a = 0`, `a ^ 0 = a` và XOR giao hoán, nên mọi cặp triệt tiêu, chỉ số lẻ lần còn lại."],
    ["Vì sao `-1 >> 1` trong Python vẫn là −1?", "Dịch phải là chia cho 2 làm tròn xuống, và −1 chia 2 làm tròn xuống vẫn là −1."],
  ],
});
