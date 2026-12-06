// Khối code (D13) đã chạy bằng `python -I -m pytest -p no:cacheprovider --cov --cov-report=term-missing` trên CPython 3.14.6
// (Windows) trong venv có pytest 9.2.0, pytest-cov 7.1.0, coverage 7.18.0. Output in ra lấy từ lần chạy đó.
// Ranh giới: coverage không đo chất lượng test ở code-testing-fundamentals và code-advanced-testing (mutation testing);
// viết test pytest ở py-pytest. Topic này chỉ giữ cách đo và cấu hình coverage cho Python.
BK.topic({
  id: "py-coverage",
  track: "py",
  section: "py-tooling",
  title: "Coverage: coverage.py & pytest-cov",
  goal: "Đo line và branch coverage bằng pytest-cov, đặt fail_under trong CI và đọc cột Missing",
  needs: ["py-pytest"],
  tldr: {
    t: "**coverage.py** ghi dòng nào đã chạy khi test. Bật **branch coverage** để thấy nhánh `if` chưa đi qua. **`fail_under`** làm CI đỏ khi tổng dưới ngưỡng; pytest-cov gọi coverage.py qua cờ `--cov`.",
    why: "Branch coverage so các bước nhảy có thể có, tìm bằng phân tích tĩnh, với bước nhảy đã thật sự chạy (https://coverage.readthedocs.io/en/latest/branch.html). `coverage report` thoát mã 2 khi tổng dưới `fail_under` (https://coverage.readthedocs.io/en/latest/config.html).",
  },
  story: {
    problem: "Line coverage báo 100%, nhưng chưa test nào gọi hàm tính phí với khách không phải member.",
    idea: "Bật branch coverage: cột Missing chỉ ra `3->5`, tức `if` ở dòng 3 chưa từng đi thẳng xuống dòng 5.",
    tradeoff: "Branch coverage cộng thêm nhánh vào mẫu số nên tỉ lệ thường thấp hơn; ngưỡng cũ có thể phải chỉnh.",
  },
  sections: [
    {
      title: "Một lần đo coverage",
      flow: true,
      points: [
        {
          t: "**Chạy test dưới coverage** — `coverage run -m pytest` hoặc `pytest --cov`; chỉ dòng chạy sau khi bộ đo bật mới được ghi.",
          why: "Coverage chỉ ghi được dòng chạy sau khi nó bắt đầu đo. Hàm định nghĩa trước lúc đó thì dòng `def` không được tính, chỉ thân hàm được đo (https://coverage.readthedocs.io/en/latest/faq.html).",
        },
        {
          t: "**Ghi data file** — kết quả nằm trong file `.coverage`; nhiều process thì mỗi process một file.",
          why: "`parallel = true` thêm tên máy, process id và số ngẫu nhiên vào tên data file (https://coverage.readthedocs.io/en/latest/config.html). pytest-cov tự ghi đè tuỳ chọn `parallel` (https://pytest-cov.readthedocs.io/en/latest/config.html).",
        },
        {
          t: "**Gộp bằng `coverage combine`** — chỉ cần khi có nhiều data file, ví dụ test chạy subprocess.",
          why: "Đo subprocess cần `patch = subprocess`, chế độ parallel và `coverage combine` trước khi báo cáo (https://coverage.readthedocs.io/en/latest/subprocess.html). Mục `[paths]` khai báo đường dẫn tương đương khi gộp dữ liệu từ máy khác.",
        },
        {
          t: "**Báo cáo** — `term-missing` in dòng và nhánh thiếu; `html`, `xml`, `json` cho người đọc và CI.",
          why: "Tỉ lệ = (dòng đã chạy + nhánh đã đi) / (số statement + số nhánh) (https://coverage.readthedocs.io/en/latest/faq.html). `precision` mặc định 0 nên báo cáo hiện số làm tròn như `91%`.",
        },
        {
          t: "**So với `fail_under`** — tổng dưới ngưỡng thì lệnh thoát mã khác 0, CI đỏ.",
          why: "`fail_under` nhận số thực; `coverage report` thoát mã 2 khi không đạt (https://coverage.readthedocs.io/en/latest/config.html). Quan sát với pytest-cov 7.1.0: `fail_under` trong `pyproject.toml` cũng được áp, pytest thoát mã 1 và in `FAIL Required test coverage`.",
        },
      ],
    },
    {
      title: "Cấu hình hay dùng",
      intro: "Đặt trong `[tool.coverage.run]` và `[tool.coverage.report]` của `pyproject.toml`, hoặc trong `.coveragerc`.",
      table: {
        head: ["Tuỳ chọn", "Làm gì", "Cần nhớ"],
        rows: [
          {
            cells: ["`branch = true`", "Đo cả nhánh, không chỉ dòng.", "Mặc định tắt."],
            why: "Mặc định `False` (https://coverage.readthedocs.io/en/latest/config.html). Cờ dòng lệnh tương ứng là `coverage run --branch` hoặc `pytest --cov-branch`.",
          },
          {
            cells: ["`source = [\"src\"]`", "Chỉ đo package hoặc thư mục này.", "Có `source` thì `include` bị bỏ qua."],
            why: "Đặt `source` còn giúp coverage báo cả file chưa từng chạy, tức module không test nào import (https://coverage.readthedocs.io/en/latest/source.html). `--cov=src` của pytest-cov ghi đè `source` (https://pytest-cov.readthedocs.io/en/latest/config.html).",
          },
          ["`omit`", "Bỏ file khớp pattern khỏi đo và báo cáo.", "Dùng cho migration, file sinh tự động."],
          ["`fail_under = 90`", "Ngưỡng tổng tối thiểu, nhận số thực.", "Dưới ngưỡng thì lệnh báo cáo thoát lỗi."],
          ["`show_missing`, `skip_covered`", "In số dòng thiếu; ẩn file đã 100%.", "Cả hai mặc định tắt."],
          {
            cells: ["`exclude_also`", "Thêm regex dòng không cần đo.", "Giữ mẫu mặc định như `pragma: no cover`."],
            why: "Có từ coverage 7.2. Dùng `exclude_lines` là thay hết mẫu mặc định, nên `# pragma: no cover` mất tác dụng (https://coverage.readthedocs.io/en/latest/config.html).",
          },
        ],
      },
    },
    {
      title: "Cờ của pytest-cov",
      table: {
        head: ["Cờ", "Làm gì"],
        rows: [
          ["`--cov=src`", "Đo package `src`; `--cov` không giá trị thì lấy `source` trong config."],
          {
            cells: ["`--cov-report=term-missing`", "In bảng kèm cột Missing; thêm `:skip-covered` để ẩn file đủ."],
            why: "Loại báo cáo gồm term, term-missing, annotate, html, xml, json, markdown, markdown-append, lcov; `--cov-report=` rỗng thì không in gì (https://pytest-cov.readthedocs.io/en/latest/config.html).",
          },
          ["`--cov-branch`", "Bật branch coverage, ghi đè `branch` trong config."],
          ["`--cov-fail-under=90`", "Đỏ khi tổng dưới 90, như `fail_under`."],
          ["`--no-cov`", "Tắt hẳn coverage, dùng khi chạy debugger."],
          ["`--cov-context=test`", "Ghi kèm tên test đã chạy qua mỗi dòng (dynamic context)."],
        ],
      },
    },
    {
      title: "Bẫy hay gặp",
      points: [
        {
          t: "**Test gọi subprocess** không được đo nếu thiếu `patch = subprocess` trong `[run]`.",
          why: "pytest-cov 7.0 bỏ hỗ trợ subprocess và chỉ sang tuỳ chọn `patch = subprocess` của coverage; bật patch này thì `parallel = true` được đặt tự động (https://pytest-cov.readthedocs.io/en/latest/subprocess-support.html).",
        },
        {
          t: "**Code dùng `multiprocessing`** cần `concurrency = multiprocessing` và process con phải thoát êm.",
          why: "Process con bị kill thì data của nó không được ghi; đóng và `join` Pool trước khi thoát (https://coverage.readthedocs.io/en/latest/subprocess.html). `concurrency` mặc định là `thread`.",
        },
        {
          t: "**Vòng lặp luôn thoát bằng `break`** cần `# pragma: no branch` để không bị báo nhánh thiếu.",
          why: "Pragma này làm dòng đó không bị đánh dấu partial branch; coverage tự xử lý một số dạng như `while True:` (https://coverage.readthedocs.io/en/latest/branch.html).",
        },
        {
          t: "**Số liệu lạ sau khi sửa code** thường do data cũ; chạy `coverage erase` rồi đo lại.",
          why: "Data cũ có thể đánh dấu đã chạy cho dòng giờ không còn chạy được (https://coverage.readthedocs.io/en/latest/faq.html). pytest-cov xoá data cũ mỗi lần chạy trừ khi có `--cov-append`.",
        },
        "**Coverage cao chưa chắc tốt**: test không `assert` vẫn tăng số. Xem Property, Mutation & Snapshot Test.",
      ],
    },
    {
      title: "Ví dụ (1/3): pricing.py",
      intro: "Ba file nằm chung một thư mục. Hai test đều truyền `member=True`, nên mọi dòng chạy nhưng một nhánh thì không.",
      code: {
        lang: "python",
        lines: [
          "def shipping_fee(total: int, member: bool) -> int:",
          "    fee = 30",
          ["    if member:", "Dòng 3: chưa test nào đi nhánh member=False."],
          "        fee = 0",
          "    if total >= 500:",
          "        return 0",
          "    return fee",
        ],
      },
    },
    {
      title: "Ví dụ (2/3): test_pricing.py",
      code: {
        lang: "python",
        lines: [
          "from pricing import shipping_fee",
          "",
          "def test_member_small_order():",
          "    assert shipping_fee(100, member=True) == 0",
          "",
          "def test_big_order():",
          "    assert shipping_fee(600, member=True) == 0",
        ],
      },
    },
    {
      title: "Ví dụ (3/3): pyproject.toml và kết quả",
      code: {
        lang: "toml",
        lines: [
          "[tool.coverage.run]",
          "branch = true",
          "source = [\".\"]",
          "omit = [\"test_*.py\"]",
          "",
          "[tool.coverage.report]",
          "show_missing = true",
          "fail_under = 90",
          "",
          "# $ python -I -m pytest -q -p no:cacheprovider --cov --cov-report=term-missing",
          "# Name         Stmts   Miss Branch BrPart  Cover   Missing",
          ["# pricing.py       7      0      4      1    91%   3->5", "Không thiếu dòng nào, nhưng thiếu nhánh 3→5: (7 + 3) / (7 + 4) = 90,91%."],
          ["# Required test coverage of 90.0% reached. Total coverage: 90.91%", "Đặt `fail_under = 100` thì pytest in FAIL và thoát mã 1."],
        ],
      },
    },
  ],
  tips: [
    "Bị hỏi \"đặt ngưỡng coverage bao nhiêu\": nói bật branch coverage, đặt sàn bằng `fail_under`, và nhìn cột Missing ở code mới.",
  ],
  cards: [
    ["Vì sao line coverage 100% vẫn sót nhánh?", "Mọi dòng đều chạy nhưng `if` chưa từng đi theo hướng còn lại; chỉ branch coverage báo `3->5` thiếu."],
    ["coverage.py tính tỉ lệ khi bật branch thế nào?", "(dòng đã chạy + nhánh đã đi) chia (số statement + số nhánh)."],
    ["Test chạy subprocess mà coverage không thấy, sửa thế nào?", "Thêm `patch = subprocess` vào `[run]`; chế độ parallel tự bật và data được gộp bằng `coverage combine`."],
  ],
});
