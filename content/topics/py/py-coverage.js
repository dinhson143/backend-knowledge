// Khối cấu hình (D13) đã parse bằng `tomllib` trên CPython 3.14.6; giá trị tuỳ chọn đối chiếu docs coverage.py và pytest-cov.
// Ranh giới: line vs branch, cách đặt ngưỡng và diff coverage ở code-test-coverage; coverage không đo chất lượng test ở
// code-advanced-testing (mutation testing); viết test pytest ở py-pytest. Topic này chỉ giữ cấu hình và bẫy riêng của Python.
BK.topic({
  id: "py-coverage",
  track: "py",
  section: "py-tooling",
  title: "Coverage: coverage.py & pytest-cov",
  goal: "Cấu hình coverage.py trong pyproject, chạy qua pytest-cov và đo được cả subprocess",
  needs: ["py-pytest", "code-test-coverage"],
  tldr: {
    t: "**coverage.py** đo, **pytest-cov** gọi nó qua cờ `--cov`; cấu hình nằm ở `[tool.coverage.*]` trong `pyproject.toml` hoặc `.coveragerc`. Test gọi subprocess cần **`patch = subprocess`**.",
    why: "pytest-cov 7.0 bỏ hỗ trợ subprocess và chỉ sang tuỳ chọn `patch = subprocess` của coverage (https://pytest-cov.readthedocs.io/en/latest/subprocess-support.html). Tuỳ chọn `patch` có từ coverage 7.10 (https://coverage.readthedocs.io/en/latest/config.html). Đo gì và chọn ngưỡng: xem Test Coverage: line, branch & diff.",
  },
  story: {
    problem: "Test CLI gọi lệnh qua `subprocess.run` đều xanh, nhưng báo cáo coverage ghi module CLI gần như chưa chạy.",
    idea: "Thêm `patch = subprocess` vào `[tool.coverage.run]`: mỗi process con ghi data file riêng, gộp lại trước khi báo cáo.",
    tradeoff: "Có nhiều data file phải gộp, và process con bị kill vẫn mất số liệu.",
  },
  diagrams: [
    {
      src: "content/svg/py-coverage-pipeline.svg",
      caption: "Mỗi process ghi data file riêng, `coverage combine` gộp lại, rồi báo cáo và so với `fail_under`.",
      source: "https://coverage.readthedocs.io/en/latest/subprocess.html",
    },
  ],
  sections: [
    {
      title: "Một lần đo coverage",
      flow: true,
      points: [
        {
          t: "**Chạy test dưới coverage** — `coverage run -m pytest` hoặc `pytest --cov`; chỉ dòng chạy sau khi bộ đo bật mới được ghi.",
          why: "Hàm định nghĩa trước lúc coverage bắt đầu đo thì dòng `def` không được tính, chỉ thân hàm được đo (https://coverage.readthedocs.io/en/latest/faq.html).",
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
          why: "`precision` mặc định 0 nên báo cáo hiện số làm tròn như `91%` (https://coverage.readthedocs.io/en/latest/config.html). Báo cáo JSON chứa đủ số liệu để tự tính lại tỉ lệ (https://coverage.readthedocs.io/en/latest/faq.html).",
        },
        {
          t: "**So với `fail_under`** — tổng dưới ngưỡng thì lệnh thoát mã khác 0, CI đỏ.",
          why: "Quan sát với pytest-cov 7.1.0: `fail_under` trong `pyproject.toml` cũng được áp, pytest thoát mã 1 và in `FAIL Required test coverage`. Chọn ngưỡng bao nhiêu: xem Test Coverage: line, branch & diff.",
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
          ["`fail_under = 90`", "Ngưỡng tổng tối thiểu, nhận số thực.", "`coverage report` thoát mã 2 khi dưới ngưỡng."],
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
          why: "pytest-cov 7.0 bỏ hỗ trợ subprocess; bật patch này thì `parallel = true` được đặt tự động (https://pytest-cov.readthedocs.io/en/latest/subprocess-support.html). Patch còn bắt `os.system()`, họ `exec*` và `spawn*` (https://coverage.readthedocs.io/en/latest/subprocess.html).",
        },
        {
          t: "**Code dùng `multiprocessing`** cần `concurrency = multiprocessing` và process con phải thoát êm.",
          why: "Process con không thoát êm thì data của nó không được ghi; với Pool, gọi `close()` rồi `join()` (https://coverage.readthedocs.io/en/latest/subprocess.html). `concurrency` mặc định là `thread`.",
        },
        {
          t: "**Vòng lặp luôn thoát bằng `break`** cần `# pragma: no branch` để không bị báo nhánh thiếu.",
          why: "Pragma này làm dòng đó không bị đánh dấu partial branch; coverage tự xử lý một số dạng như `while True:` (https://coverage.readthedocs.io/en/latest/branch.html).",
        },
        {
          t: "**Số liệu lạ sau khi sửa code** thường do data cũ; chạy `coverage erase` rồi đo lại.",
          why: "Data cũ có thể đánh dấu đã chạy cho dòng giờ không còn chạy được (https://coverage.readthedocs.io/en/latest/faq.html). pytest-cov xoá data cũ mỗi lần chạy trừ khi có `--cov-append`.",
        },
      ],
    },
    {
      title: "Ví dụ: pyproject.toml đo cả subprocess",
      code: {
        lang: "toml",
        lines: [
          "[tool.coverage.run]",
          "branch = true",
          "source = [\"src\"]",
          ["patch = [\"subprocess\"]", "Cần coverage 7.10 trở lên; tự bật `parallel`."],
          "",
          "[tool.coverage.paths]",
          ["source = [\"src/\", \"/ci/build/*/src/\"]", "Khi combine, đường dẫn sau được quy về `src/`."],
          "",
          "[tool.coverage.report]",
          "show_missing = true",
          "fail_under = 90",
          "exclude_also = [",
          ["    \"if TYPE_CHECKING:\",", "Thêm vào mẫu mặc định, `# pragma: no cover` vẫn chạy."],
          "    \"raise NotImplementedError\",",
          "]",
          "",
          "# $ pytest --cov --cov-report=term-missing",
        ],
      },
    },
  ],
  tips: [
    "Bị hỏi \"test CLI chạy subprocess mà coverage 0%\": nói pytest-cov 7 không tự đo nữa, bật `patch = subprocess` của coverage 7.10.",
  ],
  cards: [
    ["`--cov=src` và `source` trong config, cái nào thắng?", "`--cov=src` ghi đè `source`; `--cov` không giá trị thì dùng `source` trong config."],
    ["`exclude_lines` khác `exclude_also` thế nào?", "`exclude_lines` thay toàn bộ mẫu mặc định nên `# pragma: no cover` mất tác dụng; `exclude_also` chỉ thêm vào."],
    ["Test chạy subprocess mà coverage không thấy, sửa thế nào?", "Thêm `patch = subprocess` vào `[run]`; chế độ parallel tự bật và data được gộp bằng `coverage combine`."],
  ],
});
