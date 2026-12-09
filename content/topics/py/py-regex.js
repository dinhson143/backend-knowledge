// Khối code (D13) đã chạy bằng `python -I -X utf8` trên CPython 3.14.6 (Windows).
// Ranh giới: automaton, catastrophic backtracking và ReDoS ở pl-regex-automata (chặng cs.lang).
// Bài này dạy API module `re` để tách log và giải bài chuỗi trong vòng coding.
BK.topic({
  id: "py-regex",
  track: "py",
  section: "py-interview",
  title: "Module re: Regex cho log & coding",
  goal: "Tách trường từ dòng log bằng named group, non-greedy, lookahead và biết khi nào bỏ regex",
  needs: ["py-coding-stdlib", "pl-regex-automata"],
  tldr: {
    t: "Viết pattern bằng **raw string**, `compile` một lần, đặt tên group bằng `(?P<name>...)`. Chọn đúng hàm: `search` tìm bất kỳ đâu, `fullmatch` kiểm cả chuỗi, `finditer` duyệt mọi chỗ khớp.",
    why: "Raw string `r\"\\d\"` giữ nguyên dấu `\\` cho engine regex, chuỗi thường thì Python xử lý escape trước (https://docs.python.org/3/library/re.html). Named group làm code đọc `m[\"status\"]` thay vì đếm vị trí ngoặc.",
  },
  story: {
    problem: "Script đếm lỗi 5xx dùng `line.split()[8]`, log thêm một trường là đếm sai mà không báo lỗi.",
    idea: "Một regex có named group mô tả cả dòng log; dòng không khớp thì `search` trả `None` và bị đếm riêng.",
    tradeoff: "Regex khó đọc khi dài và có thể chạy rất chậm với pattern lặp lồng; cần `VERBOSE` và test.",
  },
  diagrams: [
    {
      src: "content/svg/py-regex-log-groups.svg",
      caption: "Mỗi named group trong pattern bắt một trường của dòng log, và non-greedy `<.*?>` khớp ngắn nhất thay vì cả chuỗi.",
      source: "https://docs.python.org/3/library/re.html",
    },
  ],
  table: {
    head: ["Hàm", "Trả về", "Dùng khi"],
    rows: [
      {
        cells: ["`re.search(p, s)`", "`Match` đầu tiên ở bất kỳ vị trí nào, hoặc `None`.", "Tìm một trường trong dòng log."],
        why: "Không khớp thì trả `None`, nên kiểm bằng `if m := re.search(...)` trước khi gọi `m.group()` (https://docs.python.org/3/library/re.html).",
      },
      {
        cells: ["`re.match(p, s)`", "Chỉ khớp tại đầu chuỗi.", "Hiếm khi cần; dễ nhầm với `search`."],
        why: "`re.match(r\"\\d+\", \"id 42\")` trả `None` dù chuỗi có số (đo trên 3.14.6). Từ 3.15 hàm này có thêm tên `prefixmatch`, còn tên `match` bị soft-deprecate nhưng không bị gỡ (https://docs.python.org/3/library/re.html).",
      },
      {
        cells: ["`re.fullmatch(p, s)`", "Khớp khi pattern phủ hết chuỗi.", "Validate input: mã, email, số."],
        why: "`$` khớp cả ngay trước `\\n` cuối chuỗi, nên `re.match(r\"\\d+$\", \"42\\n\")` khớp còn `fullmatch` thì không (đo trên 3.14.6; https://docs.python.org/3/library/re.html).",
      },
      {
        cells: ["`re.findall(p, s)`", "List chuỗi; có group thì list giá trị group.", "Lấy nhanh mọi chỗ khớp."],
        why: "Không group trả cả chỗ khớp, một group trả group đó, nhiều group trả list tuple; group `(?:...)` không tính (https://docs.python.org/3/library/re.html).",
      },
      ["`re.finditer(p, s)`", "Iterator các `Match`, lười.", "File log lớn, cần cả vị trí và nhiều group."],
      {
        cells: ["`re.sub(p, repl, s)`", "Chuỗi mới; `repl` là chuỗi hoặc hàm nhận `Match`.", "Che token trong log, chuẩn hoá dữ liệu."],
        why: "Từ 3.13, truyền `count` và `flags` theo vị trí bị deprecate; viết `count=1`, `flags=re.I` (https://docs.python.org/3/library/re.html). Đo trên 3.14.6: `re.sub(\"a\", \"b\", s, 1)` phát `DeprecationWarning`.",
      },
      ["`re.split(p, s)`", "List các đoạn giữa chỗ khớp.", "Tách theo dấu phân cách có khoảng trắng tuỳ ý."],
    ],
  },
  sections: [
    {
      title: "Cú pháp hay dùng",
      table: {
        head: ["Cú pháp", "Nghĩa", "Ví dụ"],
        rows: [
          ["`(...)`", "Group bắt giá trị, đánh số từ 1.", "`(\\d+)ms` lấy số mili giây."],
          ["`(?:...)`", "Group không bắt, chỉ để nhóm.", "`(?:GET|POST) ` không đổi kết quả `findall`."],
          ["`(?P<name>...)`", "Group có tên; đọc bằng `m[\"name\"]` hoặc `groupdict()`.", "`(?P<status>\\d{3})`."],
          {
            cells: ["`*?`, `+?`, `??`", "Non-greedy: khớp ít ký tự nhất có thể.", "`<.*?>` trên `<a> b <c>` chỉ lấy `<a>`."],
            why: "`*`, `+`, `?` mặc định greedy, nên `<.*>` lấy cả `<a> b <c>`; thêm `?` thì khớp tối thiểu (https://docs.python.org/3/library/re.html).",
          },
          {
            cells: ["`(?=...)`, `(?!...)`", "Lookahead: kiểm phía sau mà không tiêu ký tự.", "`(?=.*\\d)(?=.*[A-Z]).{8,}` kiểm mật khẩu."],
            why: "Lookahead chỉ kiểm điều kiện rồi đứng yên tại chỗ, nên ghép được nhiều điều kiện độc lập. Lookbehind `(?<=...)` chỉ nhận pattern có độ dài cố định: `a|b` được, `a*` không (https://docs.python.org/3/library/re.html).",
          },
          ["`\\b`", "Ranh giới từ.", "`\\berror\\b` không khớp `errors`."],
          {
            cells: ["`re.I`, `re.M`, `re.S`, `re.X`", "Không phân biệt hoa thường; `^ $` theo dòng; `.` khớp `\\n`; cho phép comment.", "`re.compile(p, re.X)`."],
            why: "`re.X` (VERBOSE) bỏ qua khoảng trắng và cho phép `#` comment trong pattern, trừ trong `[...]` hoặc sau `\\` (https://docs.python.org/3/library/re.html).",
          },
        ],
      },
    },
    {
      title: "Ví dụ: tách dòng log và các bẫy",
      code: {
        lang: "python",
        lines: [
          "import re",
          "",
          ["LINE = re.compile(r\"\"\"", "Compile một lần ở cấp module, `re.X` cho phép xuống dòng."],
          "    (?P<ip>\\d{1,3}(?:\\.\\d{1,3}){3})\\s+",
          "    \\[(?P<ts>[^\\]]+)\\]\\s+",
          "    \"(?P<method>[A-Z]+)\\s(?P<path>\\S+)[^\"]*\"\\s+",
          "    (?P<status>\\d{3})\\s+(?P<ms>\\d+)ms",
          "\"\"\", re.X)",
          "",
          "log = '10.0.0.7 [2026-12-04T10:00:01Z] \"GET /api/orders?id=9 HTTP/1.1\" 500 1234ms'",
          "if m := LINE.search(log):",
          ["    print(m[\"status\"], m[\"path\"], int(m[\"ms\"]))", "→ `500 /api/orders?id=9 1234`."],
          "",
          ["print(re.findall(r\"(\\w+)=(\\d+)\", \"a=1 b=22\"))", "→ `[('a', '1'), ('b', '22')]`: có group thì trả group."],
          ["print(re.findall(r\"\\w+=\\d+\", \"a=1 b=22\"))", "→ `['a=1', 'b=22']`."],
          ["print(re.search(r\"<.*?>\", \"<a> b <c>\")[0])", "→ `<a>`: non-greedy."],
          ["print(re.match(r\"\\d+\", \"id 42\"), re.search(r\"\\d+\", \"id 42\")[0])", "→ `None 42`."],
          ["print(bool(re.match(r\"\\d+$\", \"42\\n\")), bool(re.fullmatch(r\"\\d+\", \"42\\n\")))", "→ `True False`."],
          "",
          ["print(re.sub(r\"(?P<k>token=)\\w+\", r\"\\g<k>[redacted]\", \"x token=abc y\"))", "→ `x token=[redacted] y`: che secret trong log."],
          ["print(re.sub(r\"\\d+\", lambda m: str(int(m[0]) * 2), \"a1 b20\"))", "→ `a2 b40`: `repl` là hàm."],
          "",
          "pw = re.compile(r\"(?=.*\\d)(?=.*[A-Z]).{8,}\")",
          ["print(bool(pw.fullmatch(\"abcdefgH1\")), bool(pw.fullmatch(\"abcdefgh1\")))", "→ `True False`: thiếu chữ hoa."],
          ["print(re.escape(\"a.b*c\"))", "→ `a\\.b\\*c`: chuỗi người dùng thành literal."],
        ],
      },
    },
    {
      title: "Bẫy hay gặp",
      points: [
        {
          t: "**Group lặp lồng nhau** như `(\\w+\\s?)*$` có thể treo CPU trên dòng log dài không khớp.",
          why: "Module `re` là engine backtracking và không có tham số timeout; input gần khớp buộc engine thử mọi cách chia. Đo trên 3.14.6: 22 ký tự `a` kèm `!` mất khoảng 0,3 giây, mỗi 2 ký tự thêm thì gấp khoảng 4 lần. Cơ chế và cách chặn: xem Regex & Finite Automata.",
        },
        {
          t: "**Chuỗi người dùng ghép vào pattern** phải qua `re.escape`, nếu không `.` và `*` thành ký tự đặc biệt.",
          why: "`re.escape` thoát mọi ký tự đặc biệt để khớp literal; không dùng nó cho chuỗi thay thế của `sub`, ở đó chỉ cần thoát `\\` (https://docs.python.org/3/library/re.html).",
        },
        {
          t: "**Gọi `re.search(pattern, ...)` trong vòng lặp** không phải compile lại mỗi lần, nhưng vẫn tra cache mỗi lần.",
          why: "Docs: pattern mới dùng gần đây được cache, nên chương trình dùng ít regex không cần lo compile (https://docs.python.org/3/library/re.html). `compile` ở cấp module vẫn đáng làm vì pattern có tên, đọc dễ hơn và lỗi cú pháp lộ ngay lúc import.",
        },
        {
          t: "**Dữ liệu có cấu trúc** như JSON, HTML, CSV thì dùng parser, không dùng regex.",
          why: "Regex không đếm được ngoặc lồng nhau và không xử lý escape trong chuỗi trích dẫn. `json`, `csv`, `html.parser` của stdlib làm đúng các việc này. Việc đơn giản như tách theo dấu phẩy thì `str.split` đủ và nhanh hơn để đọc.",
        },
      ],
    },
  ],
  tips: [
    "Vòng coding cho phép regex thì nói rõ độ phức tạp và trường hợp không khớp; bài thuật toán chuỗi thường muốn tự duyệt.",
    "Viết pattern log bằng `re.X`, mỗi trường một dòng, rồi test với dòng thiếu trường.",
  ],
  cards: [
    [
      "Vì sao `re.findall(r\"(\\w+)=\\d+\", s)` chỉ trả tên key?",
      "Pattern có đúng một group nên `findall` trả giá trị group đó. Đổi thành `(?:\\w+)` hoặc bỏ ngoặc để lấy cả chỗ khớp.",
    ],
    [
      "`<.*>` khác `<.*?>` thế nào trên `<a> b <c>`?",
      "`<.*>` greedy lấy cả `<a> b <c>`; `<.*?>` non-greedy dừng ở `>` đầu tiên, lấy `<a>`.",
    ],
    [
      "Validate mã đơn hàng nên dùng `match` với `$` hay `fullmatch`?",
      "`fullmatch`. `$` vẫn khớp khi chuỗi có `\\n` ở cuối, nên `match` với `$` cho lọt input thừa ký tự.",
    ],
  ],
});
