(() => {
// Hàng trên: mỗi ký tự một ô, dòng trạng thái dưới ô cho biết L, R hay "trong" cửa sổ.
// Hàng dưới: bộ đếm, cửa sổ hiện tại, đáp án tốt nhất.
const SW_A = "abcabcbb", SW_B = "ADOBECODEBANC";
const swCells = (str, p, x0, dx, w) => str.split("").map((ch, i) => ({ id: p + i, x: x0 + i * dx, y: 45, w, label: ch }));
// Trạng thái mọi ô khi cửa sổ là [L, R]
const swWin = (str, p, L, R) => Object.fromEntries(str.split("").map((_, i) => [p + i,
  i === L && i === R ? "L R" : i === L ? "L" : i === R ? "R" : i > L && i < R ? "trong" : ""]));

BK.sim({
  id: "dsa-sliding-window",
  title: "Sliding window: cập nhật đáp án trước hay trong vòng co",
  topics: ["dsa-sliding-window"],
  scenario: "Chạy cửa sổ co giãn `[left, right]` trên hai bài: chuỗi con dài nhất không lặp ký tự và cửa sổ ngắn nhất chứa đủ ký tự của t.",
  context: "`right` luôn tiến một ô, `left` chỉ tiến khi vòng co chạy, bộ đếm giữ trạng thái của cửa sổ. Hai bài dùng cùng khung nhưng **so đáp án ở hai chỗ khác nhau**, và đó là lỗi hay gặp nhất. Đề bài là LeetCode 3 **Longest Substring Without Repeating Characters** (https://leetcode.com/problems/longest-substring-without-repeating-characters/) và LeetCode 76 **Minimum Window Substring** (https://leetcode.com/problems/minimum-window-substring/); hai chuỗi `abcabcbb` và `ADOBECODEBANC` là ví dụ trong đề, còn từng bước bên dưới được lần tay theo code của bài học.",
  h: 230,
  variants: [
    {
      name: "Dài nhất (LC 3): so sau vòng co",
      nodes: [
        ...swCells(SW_A, "a", 64, 96, 72),
        { id: "cnt", x: 105, y: 170, w: 150, label: "count", s: "rỗng" },
        { id: "win", x: 400, y: 170, w: 150, label: "Cửa sổ", s: "rỗng" },
        { id: "best", x: 695, y: 170, w: 150, label: "best", s: "0" },
      ],
      steps: [
        {
          note: "`right` đi từ 0 tới 2, thêm `a`, `b`, `c`; chưa có ký tự trùng nên vòng co không chạy.",
          msgs: [["win", "cnt", "+a +b +c"], ["cnt", "win", "mọi count ≤ 1"], ["win", "best", "best = 3", "ok"]],
          set: { ...swWin(SW_A, "a", 0, 2), cnt: "a:1 b:1 c:1", win: "[0,2] abc · dài 3", best: "3" },
          good: ["best"],
          detail: "Mỗi lần `right` tiến, chỉ cần `count[ch] += 1`, tốn O(1). Cửa sổ hợp lệ khi mọi `count` ≤ 1. Vòng `while count[ch] > 1` không chạy lần nào, nên ngay sau nó cửa sổ hợp lệ và `best = max(best, right − left + 1) = 3`.",
        },
        {
          note: "`right` = 3 thêm `a` thứ hai: `count[a] = 2`, cửa sổ `abca` **không hợp lệ**.",
          msgs: [["win", "cnt", "+a → a:2", "err"]],
          set: { ...swWin(SW_A, "a", 0, 3), cnt: "a:2 b:1 c:1", win: "[0,3] abca · trùng a" },
          bad: ["a0", "a3", "win"],
          detail: "Nếu so đáp án ngay lúc này, trước vòng co, thì `best` thành 4 và sai, vì `abca` có ký tự lặp. Bài dài nhất chỉ được so đáp án khi cửa sổ đã hợp lệ trở lại.",
        },
        {
          note: "Vòng co bỏ `s[0] = a` rồi tăng `left`: cửa sổ `bca` hợp lệ lại, lúc này mới so đáp án.",
          msgs: [["win", "cnt", "−a → a:1", "warn"], ["cnt", "win", "hợp lệ lại"], ["win", "best", "max(3, 3)", "ok"]],
          set: { ...swWin(SW_A, "a", 1, 3), cnt: "a:1 b:1 c:1", win: "[1,3] bca · dài 3" },
          good: ["win"],
          detail: "Phải giảm `count[s[left]]` **trước** khi tăng `left`; quên bước này thì bộ đếm còn giữ ký tự đã ra khỏi cửa sổ, điều kiện hợp lệ sai và vòng co có thể chạy mãi. Vòng co dừng ngay khi `count[a]` về 1.",
        },
        {
          note: "`right` = 4 rồi 5 thêm `b`, `c`; mỗi lần trùng, `left` tiến đúng một ô.",
          msgs: [["win", "cnt", "+b −b, +c −c", "warn"], ["win", "best", "vẫn 3", "ok"]],
          set: { ...swWin(SW_A, "a", 3, 5), cnt: "a:1 b:1 c:1", win: "[3,5] abc · dài 3" },
          detail: "Thêm `b` làm `count[b] = 2`, vòng co bỏ `s[1] = b` và `left` = 2. Thêm `c` thì bỏ `s[2] = c` và `left` = 3. Sau mỗi vòng co cửa sổ dài 3, nên `best` vẫn là 3.",
        },
        {
          note: "`right` = 6 thêm `b`; vòng co phải chạy **hai lần** mới bỏ được `b` cũ.",
          msgs: [["win", "cnt", "+b → b:2", "err"], ["win", "cnt", "−a, −b → b:1", "warn"], ["win", "best", "max(3, 2)", "ok"]],
          bad: ["a4", "a6"],
          set: { ...swWin(SW_A, "a", 5, 6), cnt: "a:0 b:1 c:1", win: "[5,6] cb · dài 2" },
          detail: "`b` cũ nằm ở vị trí 4, nên `left` phải đi qua `s[3] = a` trước (bỏ `a` dù `a` không trùng) rồi mới bỏ `b`. Cửa sổ liên tiếp nên không thể nhảy qua `a` mà giữ lại nó. Cửa sổ mới chỉ dài 2, `best` giữ 3.",
        },
        {
          note: "`right` = 7 thêm `b` cuối; co hai lần nữa nên `left` = 7, và đáp án là **3** (`abc`).",
          msgs: [["win", "cnt", "+b → b:2", "err"], ["win", "cnt", "−c, −b → b:1", "warn"], ["win", "best", "max(3, 1)", "ok"]],
          bad: ["a6", "a7"],
          set: { ...swWin(SW_A, "a", 7, 7), cnt: "a:0 b:1 c:0", win: "[7,7] b · dài 1" },
          good: ["best"],
          detail: "Cả bài `right` đi 8 bước và `left` đi 7 bước. Vì `left` chỉ tăng, tổng số lần chạy vòng `while` không vượt quá n, nên dù có vòng lặp lồng, thuật toán vẫn là O(n) thay vì O(n²) của cách thử mọi đoạn.",
          lesson: "Bài dài nhất: mở rộng `right`, co `left` tới khi hợp lệ, rồi mới so đáp án sau vòng co; mỗi ký tự vào và ra cửa sổ tối đa một lần nên tổng là O(n).",
        },
      ],
    },
    {
      name: "Ngắn nhất (LC 76): so trong vòng co",
      nodes: [
        ...swCells(SW_B, "b", 40, 60, 50),
        { id: "need", x: 105, y: 170, w: 150, label: "need · thiếu", s: "A:1 B:1 C:1 · thiếu 3" },
        { id: "win", x: 400, y: 170, w: 150, label: "Cửa sổ", s: "rỗng" },
        { id: "best", x: 695, y: 170, w: 150, label: "best", s: "chưa có" },
      ],
      steps: [
        {
          note: "Với t = `ABC`, `right` đi từ 0 tới 5; tới `C` thì cửa sổ `ADOBEC` **đủ** A, B, C.",
          msgs: [["win", "need", "+C → thiếu 0", "ok"], ["need", "win", "đủ A, B, C"]],
          set: { ...swWin(SW_B, "b", 0, 5), need: "A:0 B:0 C:0 · thiếu 0", win: "[0,5] ADOBEC · dài 6" },
          good: ["win"],
          detail: "`need` bắt đầu là số lần cần của mỗi ký tự trong t; `thiếu` (biến `missing`) là tổng số ký tự còn thiếu. Gặp ký tự còn cần (`need > 0`) thì `thiếu` giảm 1. Ký tự không cần như D, O, E vẫn bị trừ và thành âm.",
        },
        {
          note: "Trong vòng co: cửa sổ còn đủ nên **so đáp án trước**, rồi mới bỏ `A` và tăng `left`.",
          msgs: [["win", "best", "best = ADOBEC", "ok"], ["win", "need", "−A → thiếu 1", "warn"]],
          set: { ...swWin(SW_B, "b", 1, 5), need: "A:1 B:0 C:0 · thiếu 1", win: "[1,5] DOBEC · thiếu A", best: "ADOBEC · dài 6" },
          good: ["best"],
          bad: ["win"],
          detail: "Bỏ `A` làm cửa sổ hết đủ, vòng co dừng. Nếu đợi tới sau vòng co mới so đáp án như bài dài nhất thì cửa sổ lúc đó là `DOBEC`, thiếu A, và đáp án sai. Bài ngắn nhất chỉ có cửa sổ hợp lệ ở **bên trong** vòng co.",
        },
        {
          note: "`right` đi tiếp tới 10; gặp `A` thì đủ lại, cửa sổ `DOBECODEBA` dài 10.",
          msgs: [["win", "need", "+A → thiếu 0", "ok"], ["need", "win", "đủ lại"]],
          set: { ...swWin(SW_B, "b", 1, 10), need: "A:0 B:−1 C:0 · thiếu 0", win: "[1,10] · dài 10" },
          good: ["win"],
          detail: "`B` thứ hai ở vị trí 9 làm `need[B] = −1`: cửa sổ đang thừa một B. Python `Counter` cho phép đếm bằng 0 hoặc âm (https://docs.python.org/3/library/collections.html#collections.Counter), nên số âm ghi lại đúng phần thừa mà không cần biến riêng.",
        },
        {
          note: "Co: bỏ `D`, `O`, `B`, `E` thừa; cửa sổ dài 10 rồi 9, 8, 7, 6, không ngắn hơn 6 nên giữ đáp án.",
          msgs: [["win", "best", "dài 10 → 6: giữ", "ok"], ["win", "need", "−C → thiếu 1", "warn"]],
          set: { ...swWin(SW_B, "b", 6, 10), need: "A:0 B:0 C:1 · thiếu 1", win: "[6,10] ODEBA · thiếu C" },
          detail: "Bỏ `B` ở vị trí 3 chỉ đưa `need[B]` từ −1 về 0, vẫn đủ, nên vòng co chạy tiếp. Tới `CODEBA` (dài 6, không nhỏ hơn 6) thì so xong rồi bỏ `C`: `need[C] = 1 > 0`, `thiếu` = 1, vòng co dừng ở `left` = 6.",
        },
        {
          note: "`right` thêm `N`, rồi `C` ở vị trí 12: đủ lại, cửa sổ `ODEBANC` dài 7.",
          msgs: [["win", "need", "+C → thiếu 0", "ok"], ["need", "win", "đủ lại"]],
          set: { ...swWin(SW_B, "b", 6, 12), need: "A:0 B:0 C:0 · thiếu 0", win: "[6,12] ODEBANC · dài 7" },
          good: ["win"],
          detail: "`N` không có trong t nên chỉ làm `need[N] = −1`. `C` còn cần nên `thiếu` về 0 và vòng co bắt đầu.",
        },
        {
          note: "Co: bỏ `O`, `D`, `E`; mỗi lần còn đủ thì so, đáp án ngắn dần `EBANC` rồi `BANC`.",
          msgs: [["win", "best", "EBANC → BANC", "ok"]],
          set: { ...swWin(SW_B, "b", 9, 12), need: "A:0 B:0 C:0 · thiếu 0", win: "[9,12] BANC · dài 4", best: "BANC · dài 4" },
          good: ["best"],
          detail: "Dài 7 và 6 không ngắn hơn 6 nên giữ. `EBANC` dài 5 thay `ADOBEC`, rồi `BANC` dài 4 thay `EBANC`. Mỗi lần so xảy ra khi cửa sổ vẫn còn đủ A, B, C.",
        },
        {
          note: "Bỏ `B` làm thiếu B, vòng co dừng, `right` hết chuỗi và đáp án là **`BANC`**.",
          msgs: [["win", "need", "−B → thiếu 1", "warn"]],
          set: { ...swWin(SW_B, "b", 10, 12), need: "A:0 B:1 C:0 · thiếu 1", win: "[10,12] ANC · thiếu B" },
          bad: ["win"],
          good: ["best"],
          detail: "Cửa sổ cuối `ANC` không hợp lệ, nên nếu so đáp án sau vòng co thì vừa sai vừa bỏ lỡ `BANC`. Cả bài `right` đi 13 bước, `left` đi 10 bước: mỗi ký tự vào và ra một lần, O(|s| + |t|).",
          lesson: "Bài ngắn nhất: co khi cửa sổ còn đủ và so đáp án bên trong vòng co, trước khi bỏ ký tự làm cửa sổ hết đủ; bài dài nhất thì ngược lại, so sau vòng co.",
        },
      ],
    },
  ],
});
})();
