BK.topic({
  id: "dsa-sliding-window",
  track: "dsa",
  section: "dsa-algo",
  title: "Sliding Window",
  goal: "Giải bài chuỗi con dài nhất bằng cửa sổ co giãn",
  needs: ["dsa-two-pointers"],
  tldr: {
    t: "Cửa sổ `[left, right]` trên **đoạn liên tiếp**: `right` mở rộng, `left` co khi vi phạm, bộ đếm giữ trạng thái. Hai dạng: cố định k và co giãn. O(n).",
    why: "Thêm một phần tử phải, bớt một trái, cập nhật O(1). `left` chỉ tăng nên vòng `while` cả bài chạy tối đa n lần.",
  },
  story: {
    problem: "\"Chuỗi con dài nhất không lặp ký tự\" bằng hai vòng lặp là O(n²), chuỗi 10⁵ ký tự thì quá giờ.",
    idea: "Giữ cửa sổ luôn hợp lệ: thêm `s[right]`, hỏng thì tăng `left` tới khi hợp lệ lại.",
    tradeoff: "Cần điều kiện **đơn điệu**; mảng có số âm với \"tổng = k\" phải dùng prefix sum + hash map.",
  },
  table: {
    head: ["Dấu hiệu trong đề", "Dạng", "Trạng thái cửa sổ"],
    rows: [
      { cells: ["Đoạn **liên tiếp** dài nhất thoả điều kiện", "Co giãn, cập nhật sau khi hợp lệ", "`dict` đếm, số vi phạm"], why: "Cửa sổ chỉ biểu diễn đoạn liên tiếp, nên trạng thái phụ thuộc đúng hai đầu `left`, `right`. Subsequence (không liên tiếp) thường là DP." },
      { cells: ["Ngắn nhất chứa đủ / tổng ≥ k", "Co giãn, co khi còn hợp lệ", "`dict` còn thiếu, tổng hiện tại"], why: "Cập nhật đáp án bên trong vòng co, lúc cửa sổ hợp lệ và đang ngắn dần." },
      ["Mọi đoạn độ dài k: tổng, max", "Cố định k", "tổng chạy; `deque` đơn điệu"],
      ["Chứa hoán vị / anagram của p", "Cố định `len(p)`", "So hai bộ đếm"],
      ["Tối đa k lần đổi", "Co giãn với ngân sách k", "đếm tần suất, số vi phạm"],
    ],
  },
  sections: [
    {
      title: "Template: co giãn — đoạn dài nhất hợp lệ",
      code: {
        lang: "python",
        lines: [
          "from collections import defaultdict",
          ["def longest_unique(s):", "Ví dụ: chuỗi con dài nhất không lặp ký tự."],
          ["    count = defaultdict(int); left = best = 0", "Trạng thái của cửa sổ `s[left:right + 1]`."],
          ["    for right, ch in enumerate(s):", "Bước 1: mở rộng bên phải."],
          ["        count[ch] += 1", "Cập nhật trạng thái O(1)."],
          ["        while count[ch] > 1:", "Bước 2: co bên trái tới khi hợp lệ lại. Đổi điều kiện này là ra bài khác."],
          ["            count[s[left]] -= 1; left += 1", "Bỏ phần tử ra khỏi trạng thái trước khi tăng `left`."],
          ["        best = max(best, right - left + 1)", "Bước 3: cửa sổ đã hợp lệ, so với đáp án."],
          "    return best",
        ],
      },
    },
    {
      title: "Template: co giãn — đoạn ngắn nhất chứa đủ (minimum window)",
      code: {
        lang: "python",
        lines: [
          "from collections import Counter",
          "def min_window(s, t):",
          ["    need, missing = Counter(t), len(t)", "`missing` = số ký tự của t còn thiếu trong cửa sổ."],
          "    left, best = 0, (0, float(\"inf\"))",
          "    for right, ch in enumerate(s):",
          ["        if need[ch] > 0: missing -= 1", "Chỉ giảm khi ký tự này còn cần; thừa thì không tính."],
          ["        need[ch] -= 1", "Âm nghĩa là thừa trong cửa sổ."],
          ["        while missing == 0:", "Cửa sổ đủ: thử co để ngắn nhất."],
          ["            if right - left < best[1] - best[0]: best = (left, right)", "Cập nhật **trong** vòng co, khi cửa sổ còn hợp lệ."],
          "            need[s[left]] += 1",
          ["            if need[s[left]] > 0: missing += 1", "Vừa bỏ một ký tự cần thiết: cửa sổ hết đủ."],
          "            left += 1",
          "    return \"\" if best[1] == float(\"inf\") else s[best[0]:best[1] + 1]",
        ],
      },
    },
    {
      title: "Template: cố định k — max của mỗi cửa sổ bằng deque đơn điệu",
      code: {
        lang: "python",
        lines: [
          "from collections import deque",
          "def max_sliding(nums, k):",
          ["    dq, out = deque(), []", "`dq` giữ **chỉ số**, giá trị giảm dần từ đầu tới cuối."],
          "    for i, x in enumerate(nums):",
          ["        while dq and nums[dq[-1]] <= x: dq.pop()", "Phần tử nhỏ hơn x và đứng trước x không bao giờ là max nữa."],
          "        dq.append(i)",
          ["        if dq[0] <= i - k: dq.popleft()", "Chỉ số đầu đã trượt ra khỏi cửa sổ."],
          ["        if i >= k - 1: out.append(nums[dq[0]])", "Đầu `dq` là max của cửa sổ hiện tại."],
          ["    return out", "Mỗi chỉ số vào và ra `dq` một lần: O(n) tổng."],
        ],
      },
    },
    {
      title: "Độ phức tạp",
      table: {
        head: ["Dạng", "Thời gian", "Bộ nhớ thêm"],
        rows: [
          ["Co giãn với bộ đếm", "O(n): `left` tổng cộng ≤ n bước", "O(σ), σ là số giá trị khác nhau"],
          ["Cố định k với tổng chạy", "O(n)", "O(1)"],
          ["Cố định k với deque đơn điệu", "O(n)", "O(k)"],
          ["Brute force mọi đoạn", "O(n²) đoạn × chi phí mỗi đoạn", "—"],
        ],
      },
    },
    {
      title: "Bài LeetCode tiêu biểu",
      points: [
        "**3. Longest Substring Without Repeating Characters** (https://leetcode.com/problems/longest-substring-without-repeating-characters/): co giãn, dài nhất.",
        "**424. Longest Repeating Character Replacement** (https://leetcode.com/problems/longest-repeating-character-replacement/): hợp lệ khi `độ dài − tần suất lớn nhất ≤ k`.",
        "**567. Permutation in String** (https://leetcode.com/problems/permutation-in-string/): cố định `len(s1)`, so bộ đếm.",
        "**76. Minimum Window Substring** (https://leetcode.com/problems/minimum-window-substring/): co giãn, ngắn nhất.",
        "**239. Sliding Window Maximum** (https://leetcode.com/problems/sliding-window-maximum/): cố định k, deque đơn điệu.",
      ],
    },
    {
      title: "Lỗi hay gặp",
      points: [
        { t: "**Dùng cửa sổ khi có số âm**, như \"tổng bằng k\".", why: "Thêm phần tử có thể làm tổng giảm nên không biết lúc nào co. Dùng prefix sum + hash map." },
        "Cập nhật đáp án sai chỗ: dài nhất cập nhật **sau** vòng co, ngắn nhất cập nhật **trong** vòng co.",
        { t: "**Tăng `left` quên bỏ phần tử**: bộ đếm lệch khỏi cửa sổ thật.", why: "Trạng thái còn giữ phần tử đã ra ngoài, nên điều kiện hợp lệ sai: vòng co có thể lặp vô hạn hoặc co quá tay." },
        "**Off-by-one**: độ dài `[left, right]` là `right - left + 1`.",
        { t: "**So hai `dict` mỗi bước** trong bài anagram tốn O(σ).", why: "26 chữ cái thì ổn; σ lớn thì giữ biến \"số ký tự đã khớp\" cập nhật O(1)." },
      ],
    },
  ],
  diagrams: [
    {
      src: "content/svg/dsa-sliding-window-steps.svg",
      caption: "Trên \"abcabcbb\", right tiến từng ô còn left chỉ tiến khi gặp ký tự trùng, nên mỗi ký tự vào và ra cửa sổ tối đa một lần.",
    },
  ],
  tips: [
    "Nghe \"liên tiếp\" + \"dài nhất / ngắn nhất / độ dài k\" thì nói \"sliding window, O(n)\", rồi nêu điều kiện hợp lệ và trạng thái.",
    "Bị hỏi \"vì sao O(n) mà có `while` lồng?\": `left` chỉ tăng, tổng số lần co ≤ n.",
  ],
  cards: [
    ["Điều kiện dùng được sliding window?", "Đoạn **liên tiếp**, và tính hợp lệ đơn điệu khi mở rộng/co (ví dụ mảng không âm khi xét tổng)."],
    ["Dạng dài nhất và ngắn nhất cập nhật đáp án ở đâu?", "Dài nhất: sau vòng co. Ngắn nhất: trong vòng co."],
    ["Max của mọi cửa sổ độ dài k trong O(n)?", "Deque giữ chỉ số có giá trị giảm dần; đầu là max; bỏ đầu khi trượt khỏi cửa sổ."],
  ],
});
