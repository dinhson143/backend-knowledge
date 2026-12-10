BK.topic({
  id: "dsa-arrays-hashing",
  track: "dsa",
  section: "dsa-ds",
  title: "Array & Hashing",
  goal: "Giải bài đếm tần suất, two-sum, nhóm theo key trong O(n)",
  needs: ["bigo"],
  tldr: {
    t: "Một lượt qua mảng, **hash map** nhớ những gì đã gặp: thay vòng lặp lồng O(n²) bằng O(n). Ba dạng: tra phần bù, đếm tần suất, nhóm theo key.",
    why: "Tra `dict`/`set` trung bình O(1) (https://docs.python.org/3/faq/design.html#how-are-dictionaries-implemented-in-cpython), nên câu hỏi \"đã gặp X chưa?\" không còn tốn một vòng lặp. Đổi lại tốn O(n) bộ nhớ.",
  },
  story: {
    problem: "Two Sum bằng hai vòng lặp là O(n²): n = 10⁴ cho khoảng 5×10⁷ cặp, chậm và dễ quá giờ.",
    idea: "Đi một lượt, với mỗi `x` hỏi dict xem `target − x` đã gặp chưa, rồi mới ghi `x`.",
    tradeoff: "Tốn O(n) bộ nhớ; mảng đã sắp thì two pointers làm được với O(1) bộ nhớ.",
  },
  diagrams: [
    {
      src: "content/svg/dsa-arrays-hashing-two-sum-groups.svg",
      caption: "Two Sum trên [3, 5, 11, 4, 8], đích 12, tra phần bù trước khi ghi và tìm ra [3, 4] sau một lượt; Group Anagrams gom ba nhóm theo bộ đếm chữ.",
    },
  ],
  table: {
    head: ["Dấu hiệu trong đề", "Dạng", "Key của dict"],
    rows: [
      { cells: ["Tìm cặp có tổng / hiệu k", "Tra phần bù", "key giá trị, value chỉ số"], why: "Tra trước rồi mới ghi, nên phần tử không ghép với chính nó." },
      { cells: ["Đếm, phần tử xuất hiện nhiều nhất", "Đếm tần suất", "key giá trị, value số lần"], why: "`Counter` là dict đếm; `most_common(k)` trả k phần tử nhiều nhất." },
      { cells: ["Anagram, cùng \"hình dạng\" thì chung nhóm", "Nhóm theo key", "key dạng chuẩn hoá, value list"], why: "Hai phần tử cùng nhóm khi và chỉ khi dạng chuẩn hoá bằng nhau." },
      { cells: ["Có trùng không, dãy liên tiếp dài nhất", "Tập đã gặp", "`set` giá trị"], why: "Chỉ cần biết có hay không, nên `set` gọn hơn dict." },
      ["Đếm mảng con có tổng k", "Prefix sum + dict", "key tổng tiền tố, value số lần"],
    ],
  },
  points: [
    { t: "**Key phải hashable**: `list` không làm key được, đổi sang `tuple` hoặc chuỗi (https://docs.python.org/3/faq/design.html#why-must-dictionary-keys-be-immutable).", why: "Hash của key phải cố định suốt đời key. List sửa được tại chỗ nên hash có thể đổi và key bị lạc." },
    { t: "`Counter.most_common()` xếp các phần tử bằng số lần theo thứ tự gặp đầu tiên (https://docs.python.org/3/library/collections.html#collections.Counter.most_common).", why: "Đề yêu cầu thứ tự ổn định khi hoà thì không cần tự sắp lại." },
    { t: "**O(1) là trung bình**: nhiều key va chạm cùng bucket thì một lần tra có thể tới O(n).", why: "Worst case O(n) mỗi lần tra, hiếm với hash tốt và key ngẫu nhiên. Khi key do người dùng chọn, worst case thành lỗ hổng: xem mục \"Worst case trong backend: hash flooding\" bên dưới và list, dict, set: Internals & Big-O." },
  ],
  sections: [
    {
      title: "Template: tra phần bù (Two Sum)",
      code: {
        lang: "python",
        lines: [
          "def two_sum(nums, target):",
          ["    seen = {}", "Key là giá trị đã gặp, value là chỉ số của nó."],
          "    for i, x in enumerate(nums):",
          ["        if target - x in seen: return [seen[target - x], i]", "Tra **trước** khi ghi: không ghép `x` với chính nó."],
          "        seen[x] = i",
          "    return []",
          "",
          "assert two_sum([2, 7, 11, 15], 9) == [0, 1]",
          "assert two_sum([3, 3], 6) == [0, 1]",
        ],
      },
    },
    {
      title: "Template: nhóm theo key (Group Anagrams) và đếm tần suất",
      code: {
        lang: "python",
        lines: [
          "from collections import Counter, defaultdict",
          "def group_anagrams(words):",
          ["    groups = defaultdict(list)", "Key chưa có thì tự tạo list rỗng."],
          "    for w in words:",
          "        cnt = [0] * 26",
          "        for ch in w: cnt[ord(ch) - ord('a')] += 1",
          ["        groups[tuple(cnt)].append(w)", "List không hashable nên đổi sang tuple."],
          "    return list(groups.values())",
          "",
          "g = group_anagrams(['eat', 'tea', 'tan', 'ate', 'nat', 'bat'])",
          "assert sorted(map(sorted, g)) == [['ate', 'eat', 'tea'], ['bat'], ['nat', 'tan']]",
          ["assert Counter('abracadabra').most_common(2) == [('a', 5), ('b', 2)]", "`b` và `r` cùng 2 lần, `b` gặp trước nên đứng trước."],
        ],
      },
    },
    {
      title: "Template: tập đã gặp (Longest Consecutive Sequence)",
      code: {
        lang: "python",
        lines: [
          "def longest_consecutive(nums):",
          "    s, best = set(nums), 0",
          "    for x in s:",
          ["        if x - 1 in s: continue", "Chỉ đếm từ **đầu dãy**: mỗi số được duyệt tối đa hai lần, tổng O(n)."],
          "        y = x",
          "        while y + 1 in s: y += 1",
          "        best = max(best, y - x + 1)",
          "    return best",
          "",
          "assert longest_consecutive([100, 4, 200, 1, 3, 2]) == 4",
          "assert longest_consecutive([]) == 0",
        ],
      },
    },
    {
      title: "Độ phức tạp",
      table: {
        head: ["Bài", "Thời gian", "Bộ nhớ thêm"],
        rows: [
          ["Two Sum bằng dict", "O(n)", "O(n)"],
          ["Group Anagrams, mảng đếm 26", "O(n·k), k = độ dài từ", "O(n·k)"],
          ["Longest Consecutive bằng set", "O(n)", "O(n)"],
        ],
      },
    },
    {
      title: "Worst case trong backend: hash flooding",
      intro: "Hash flooding (HashDoS) là kiểu tấn công gửi nhiều key có cùng hash. Mọi key dồn vào một bucket nên chèn n key tốn O(n²) và giữ CPU bận.",
      points: [
        { t: "**Năm 2011, bản tin bảo mật oCERT-2011-003** báo lỗi này ở Java, PHP, Python, V8, Ruby đến 1.8.7 và các server, framework Tomcat, Jetty, Rack (https://ocert.org/advisories/ocert-2011-003.html).", why: "Framework parse tham số của request POST vào một hash map. Hàm hash đoán trước được, lại không giới hạn số tham số, nên một request với hàng nghìn tên tham số va chạm giữ CPU ở 100% trong thời gian dài." },
        { t: "**Python** salt hash của `str` và `bytes` bằng giá trị ngẫu nhiên mỗi process, mặc định từ 3.3 (https://docs.python.org/3/reference/datamodel.html#object.__hash__).", why: "Từ 3.4 hàm hash là SipHash với secret key 128 bit sinh lúc khởi động (https://peps.python.org/pep-0456/). Hash không đổi trong một process nhưng khác giữa các lần chạy, nên kẻ tấn công không tính trước được key va chạm. Hệ quả phụ: thứ tự duyệt `set` chứa chuỗi đổi giữa các lần chạy. Biến môi trường `PYTHONHASHSEED` cố định seed để tái lập lỗi, nhưng cố định trên production là tự tắt lớp bảo vệ này." },
        { t: "**Go** cho mỗi map một seed ngẫu nhiên riêng, sinh lại khi map bị xoá hết (https://github.com/golang/go/blob/master/src/internal/runtime/maps/map.go).", why: "Seed theo từng map chứ không theo process, nên dò ra va chạm của một map không dùng được cho map khác. Việc sinh lại seed khi map rỗng nhằm làm khó tấn công va chạm (https://go.dev/issue/25237)." },
        { t: "**Java `HashMap`** không salt hash; từ Java 8, bucket quá dài đổi từ danh sách liên kết thành cây đỏ-đen (https://openjdk.org/jeps/180).", why: "Cây được tạo khi thêm phần tử vào bucket đã có từ 8 phần tử (`TREEIFY_THRESHOLD`). `String.hashCode()` là công thức cố định `s[0]*31^(n-1) + ... + s[n-1]` (https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/lang/String.html#hashCode()), nên kẻ tấn công tính trước được key va chạm. Cây giữ worst case O(log n) mỗi lần tra khi key có hash khác nhau hoặc so sánh được (`Comparable`). Bảng còn nhỏ hơn 64 ô (`MIN_TREEIFY_CAPACITY`) thì resize thay vì đổi thành cây; khi resize, bucket còn từ 6 phần tử trở xuống (`UNTREEIFY_THRESHOLD`) trở lại danh sách (https://github.com/openjdk/jdk/blob/master/src/java.base/share/classes/java/util/HashMap.java). Câu phỏng vấn quen thuộc \"HashMap xử lý va chạm thế nào\" hỏi đúng cơ chế này." },
        { t: "**Giới hạn số key mỗi request**: số tham số, số field JSON, kích thước body. Tomcat từ chối request quá `maxParameterCount`, mặc định 1000 (https://tomcat.apache.org/tomcat-11.0-doc/config/http.html).", why: "Seed ngẫu nhiên làm khó tìm key va chạm, còn giới hạn số key chặn luôn chi phí O(n²) dù hash có bị đoán ra. Cũng đừng tự viết hàm hash đơn giản cho key người dùng điều khiển: dùng map chuẩn của runtime, vốn đã có các lớp bảo vệ trên." },
      ],
    },
    {
      title: "Bài LeetCode tiêu biểu",
      points: [
        "**1. Two Sum** (https://leetcode.com/problems/two-sum/): tra phần bù.",
        "**217. Contains Duplicate** (https://leetcode.com/problems/contains-duplicate/): tập đã gặp.",
        "**242. Valid Anagram** (https://leetcode.com/problems/valid-anagram/): so hai bộ đếm.",
        "**49. Group Anagrams** (https://leetcode.com/problems/group-anagrams/): nhóm theo key chuẩn hoá.",
        "**128. Longest Consecutive Sequence** (https://leetcode.com/problems/longest-consecutive-sequence/): set, chỉ đếm từ đầu dãy.",
      ],
    },
    {
      title: "Lỗi hay gặp",
      points: [
        "**Ghi trước rồi mới tra** trong Two Sum: `[3]` với target 6 trả về cặp `[0, 0]` sai.",
        { t: "**Đếm từ mọi số** trong Longest Consecutive: thành O(n²) với dãy `1..n`.", why: "Mỗi số lại đi hết phần còn lại của dãy. Kiểm `x - 1 in s` cắt còn một lượt cho mỗi dãy." },
      ],
    },
  ],
  tips: [
    "Nghe \"đã gặp chưa\", \"đếm\", \"nhóm\" thì nói ngay \"hash map, O(n) thời gian, O(n) bộ nhớ\".",
    "Nói cả phương án không tốn bộ nhớ: sắp rồi two pointers, O(n log n) thời gian.",
  ],
  cards: [
    ["Vì sao Two Sum phải tra trước rồi mới ghi?", "Ghi trước thì `x` có thể ghép với chính nó khi `target = 2x`."],
    ["Key nào cho Group Anagrams nhanh nhất?", "Tuple 26 số đếm chữ cái: O(k) mỗi từ, thay vì sort O(k log k)."],
    ["Longest Consecutive Sequence O(n) bằng cách nào?", "Bỏ số vào set, chỉ đếm từ số `x` mà `x − 1` không có trong set."],
  ],
});
