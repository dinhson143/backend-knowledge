BK.topic({
  id: "dsa-number-theory",
  track: "dsa",
  section: "dsa-complexity",
  title: "Number Theory & Modular Arithmetic",
  goal: "Dùng GCD, sàng nguyên tố, lũy thừa nhanh và nghịch đảo modulo cho bài đếm lớn",
  needs: ["dsa-recursion"],
  tldr: {
    t: "Năm công cụ: GCD, sieve (sàng Eratosthenes), lấy **mod 10⁹+7** từng bước, **binary exponentiation** (lũy thừa nhanh) O(log e), và **modular inverse** (nghịch đảo modulo) để chia khi đã lấy mod.",
    why: "Khi đáp án vượt xa int 64 bit, đề yêu cầu trả kết quả theo mod, hay gặp nhất là 10⁹+7. Phép cộng, trừ, nhân giữ đúng khi lấy mod từng bước; phép chia thì không, nên phải nhân với nghịch đảo (https://cp-algorithms.com/algebra/module-inverse.html).",
  },
  story: {
    problem: "Đếm số cách rồi chia cho `k!` sau khi đã lấy mod cho kết quả sai, vì `(a % m) // b` khác `(a // b) % m`.",
    idea: "Thay phép chia cho b bằng phép nhân với nghịch đảo của b theo mod m, tính bằng `pow(b, -1, m)`.",
    tradeoff: "Nghịch đảo chỉ tồn tại khi `gcd(b, m) = 1`; m nguyên tố như 10⁹+7 bảo đảm điều đó với mọi b không chia hết cho m.",
  },
  diagrams: [
    {
      src: "content/svg/dsa-number-theory-modpow-sieve.svg",
      caption: "`mod_pow(3, 13, 7)` đi qua bốn bit của 13 = 1101 và ra 3 sau bốn vòng; sàng tới 30 chỉ cần i = 2, 3, 5 gạch bội từ i × i là còn đúng 10 số nguyên tố.",
      source: "https://cp-algorithms.com/algebra/sieve-of-eratosthenes.html",
    },
  ],
  table: {
    head: ["Dấu hiệu trong đề", "Công cụ", "Độ phức tạp"],
    rows: [
      {
        cells: ["Ước chung lớn nhất, rút gọn phân số, chu kỳ lặp", "`math.gcd`, `math.lcm`, hoặc Euclid tự viết", "O(log min(a, b))"],
        why: "Mỗi bước thay `(a, b)` bằng `(b, a % b)`; trường hợp xấu nhất là hai số Fibonacci liên tiếp (https://cp-algorithms.com/algebra/euclid-algorithm.html). `math.gcd` có từ 3.5, nhận nhiều đối số từ 3.9; `math.lcm` có từ 3.9; từ 3.15 các tên này là alias của module `math.integer`, vẫn dùng được (https://docs.python.org/3/library/math.html).",
      },
      {
        cells: ["Đếm hoặc liệt kê số nguyên tố đến n", "Sàng Eratosthenes", "O(n log log n) thời gian, O(n) bộ nhớ"],
        why: "Mỗi số nguyên tố i gạch các bội từ `i * i`, vì bội nhỏ hơn đã bị gạch bởi một ước nguyên tố nhỏ hơn (https://cp-algorithms.com/algebra/sieve-of-eratosthenes.html).",
      },
      {
        cells: ["Kiểm một số n có nguyên tố", "Thử chia đến `math.isqrt(n)`", "O(√n)"],
        why: "Nếu n là hợp số thì có một ước không vượt √n. `math.isqrt` (từ 3.8) trả căn nguyên chính xác, tránh sai số của `n ** 0.5` với số lớn.",
      },
      {
        cells: ["\"Trả kết quả theo mod 10⁹+7\"", "Lấy `% MOD` sau mỗi phép cộng và nhân", "O(1) mỗi phép"],
        why: "`(a + b) % m` và `(a * b) % m` bằng phép đó trên `a % m` và `b % m`. Int Python không tràn (https://docs.python.org/3/library/stdtypes.html#numeric-types-int-float-complex), nhưng số càng lớn thì phép nhân càng chậm.",
      },
      {
        cells: ["Lũy thừa với số mũ tới 10¹⁸", "`pow(a, e, m)` hoặc bình phương liên tiếp", "O(log e)"],
        why: "Dạng ba đối số tính nhanh hơn `pow(a, e) % m` (https://docs.python.org/3/library/functions.html#pow). Tự viết thì duyệt bit của e từ thấp lên; bản đệ quy chia đôi nằm ở topic khác. Xem Đệ quy.",
      },
      {
        cells: ["Chia khi đã lấy mod, tính `C(n, k) % MOD`", "Nghịch đảo `pow(b, -1, MOD)` và bảng giai thừa", "O(n) dựng, O(1) mỗi lần hỏi"],
        why: "Từ 3.8, `pow(b, -1, m)` trả nghịch đảo của b khi b và m nguyên tố cùng nhau, nếu không thì `ValueError` (https://docs.python.org/3/library/functions.html#pow). Với m nguyên tố, nghịch đảo cũng bằng `b ** (m - 2) % m` theo định lý Fermat nhỏ.",
      },
    ],
  },
  sections: [
    {
      title: "Template: GCD theo Euclid và sàng nguyên tố",
      code: {
        lang: "python",
        lines: [
          "import math",
          "",
          ["def gcd(a, b):", "Bản tự viết; trong bài cứ dùng `math.gcd`."],
          "    while b:",
          ["        a, b = b, a % b", "`gcd(a, b) = gcd(b, a % b)`; b giảm nhanh nên số vòng là O(log)."],
          "    return a",
          "",
          ["def sieve(n):", "Mọi số nguyên tố trong `[2, n]`."],
          "    is_prime = [False, False] + [True] * (n - 1)",
          ["    for i in range(2, math.isqrt(n) + 1):", "Ước nguyên tố nhỏ nhất của một hợp số ≤ n không vượt √n."],
          "        if is_prime[i]:",
          ["            is_prime[i * i::i] = [False] * len(range(i * i, n + 1, i))", "Gán slice một lần thay cho vòng lặp Python từng bội."],
          "    return [i for i, p in enumerate(is_prime) if p]",
        ],
      },
    },
    {
      title: "Template: lũy thừa nhanh theo mod",
      code: {
        lang: "python",
        lines: [
          "MOD = 10**9 + 7",
          "",
          ["def mod_pow(a, e, m):", "Kết quả bằng `pow(a, e, m)`; tự viết khi interviewer yêu cầu."],
          "    result = 1",
          "    a %= m",
          "    while e > 0:",
          ["        if e & 1:", "Bit thấp nhất của e bật: nhân lũy thừa hiện tại vào kết quả."],
          "            result = result * a % m",
          ["        a = a * a % m", "a lần lượt là a¹, a², a⁴, a⁸… theo mod m."],
          "        e >>= 1",
          "    return result",
        ],
      },
    },
    {
      title: "Template: C(n, k) theo mod bằng giai thừa và nghịch đảo",
      code: {
        lang: "python",
        lines: [
          "def build_comb(n, m=MOD):",
          "    fact = [1] * (n + 1)",
          "    for i in range(1, n + 1):",
          "        fact[i] = fact[i - 1] * i % m",
          "    inv = [1] * (n + 1)",
          ["    inv[n] = pow(fact[n], -1, m)", "Chỉ một lần nghịch đảo O(log m); m phải nguyên tố và lớn hơn n."],
          "    for i in range(n, 0, -1):",
          ["        inv[i - 1] = inv[i] * i % m", "`1/(i-1)! = i/i!`, nên lùi dần ra mọi nghịch đảo giai thừa trong O(n)."],
          "",
          "    def comb(a, b):",
          "        if b < 0 or b > a:",
          "            return 0",
          ["        return fact[a] * inv[b] % m * inv[a - b] % m", "`a! / (b! (a-b)!)` với phép chia thay bằng nhân nghịch đảo."],
          "    return comb",
        ],
      },
    },
    {
      title: "Bài LeetCode tiêu biểu",
      points: [
        "**204. Count Primes** (https://leetcode.com/problems/count-primes/): sàng Eratosthenes.",
        "**1979. Find Greatest Common Divisor of Array** (https://leetcode.com/problems/find-greatest-common-divisor-of-array/): `math.gcd`.",
        "**1922. Count Good Numbers** (https://leetcode.com/problems/count-good-numbers/): lũy thừa nhanh theo mod 10⁹+7.",
        "**372. Super Pow** (https://leetcode.com/problems/super-pow/): lũy thừa theo mod với số mũ rất lớn.",
        "**62. Unique Paths** (https://leetcode.com/problems/unique-paths/): giải bằng tổ hợp `C(m + n - 2, m - 1)`.",
      ],
    },
    {
      title: "Lỗi hay gặp",
      points: [
        { t: "**Chia sau khi đã lấy mod** bằng `//`.", why: "`(a % m) // b` không bằng `(a // b) % m`, vì phần bị mod đã mất. Nhân với `pow(b, -1, m)` thay cho chia." },
        { t: "**Chỉ lấy mod ở cuối** trong vòng lặp dài.", why: "Python không tràn nên kết quả vẫn đúng, nhưng số lớn hàng nghìn chữ số làm mỗi phép nhân chậm dần. Lấy mod sau mỗi phép giữ mọi tích trung gian ở cỡ 10¹⁸." },
        { t: "**Kết quả âm sau phép trừ** khi port code sang Java.", why: "Trong Python, `%` với số chia dương luôn trả số không âm (https://docs.python.org/3/reference/expressions.html#binary-arithmetic-operations). Java `%` âm khi số bị chia âm (https://docs.oracle.com/javase/specs/jls/se21/html/jls-15.html#jls-15.17.3), nên phải viết `(a - b + m) % m`." },
        { t: "**Dùng Fermat khi m không nguyên tố.**", why: "`b ** (m - 2)` chỉ là nghịch đảo khi m nguyên tố. `pow(b, -1, m)` dùng được với mọi m, và báo `ValueError` khi `gcd(b, m) ≠ 1`." },
        { t: "**Sàng bắt đầu gạch từ `2 * i`** thay vì `i * i`.", why: "Vẫn đúng nhưng gạch thừa các bội đã bị số nguyên tố nhỏ hơn gạch rồi. Vòng ngoài cũng chỉ cần chạy tới √n." },
      ],
    },
  ],
  tips: [
    { t: "Thấy \"trả kết quả mod 10⁹+7\" thì đoán ngay đáp án rất lớn và cần lấy mod từng bước.", why: "10⁹+7 là số nguyên tố, và tích hai số dư nhỏ hơn 2⁶³, nên vừa có nghịch đảo vừa không tràn int 64 bit ở Java, C++." },
    "Trong Python nói rõ bạn biết `pow(a, e, m)` và `pow(b, -1, m)`, rồi viết bản tự cài nếu được hỏi.",
  ],
  cards: [
    ["Vì sao không chia trực tiếp khi đã lấy mod?", "Phép mod làm mất phần thương; phải nhân với nghịch đảo modulo, tồn tại khi `gcd(b, m) = 1`."],
    ["Lũy thừa nhanh chạy bao nhiêu vòng?", "Một vòng mỗi bit của số mũ, tức O(log e); e = 10¹⁸ chỉ khoảng 60 vòng."],
    ["Sàng Eratosthenes bắt đầu gạch từ đâu, vì sao?", "Từ `i * i`: bội nhỏ hơn có ước nguyên tố nhỏ hơn i nên đã bị gạch rồi."],
  ],
});
