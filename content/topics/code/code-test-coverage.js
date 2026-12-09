// Khối code (D13) đã chạy bằng coverage.py 7.18.0 trên CPython 3.14.6 (Windows): `coverage run fee.py`,
// `coverage run --branch fee.py`, `coverage report -m`, `coverage report --fail-under=90`; output dán vào chú thích dòng.
// Ranh giới: "coverage không đo assert" và mutation testing ở code-advanced-testing; cổng CI chặn lỗi mới ở code-static-analysis;
// chia shard và cache ở code-fast-ci. Topic này nói về loại coverage, cách đặt ngưỡng và diff coverage.
BK.topic({
  id: "code-test-coverage",
  track: "code",
  section: "code-testing",
  title: "Test Coverage: line, branch & diff",
  goal: "Đọc line và branch coverage, đặt ngưỡng hợp lý và chặn PR bằng diff coverage",
  needs: ["code-testing-fundamentals"],
  tldr: {
    t: "**Coverage** đo phần code test đã chạy qua: line đếm dòng, **branch** đếm từng hướng của `if`. Cổng CI nên chặn trên **diff coverage** của PR, không ép số toàn repo.",
    why: "JaCoCo coi một dòng là đã chạy khi ít nhất một lệnh bytecode của nó chạy, nên dòng có `if` chỉ đi một hướng vẫn tính đủ (https://www.jacoco.org/jacoco/trunk/doc/counters.html). Coverage chỉ nói code đã chạy, không nói test có kiểm đúng; xem Property, Mutation & Snapshot Test.",
  },
  story: {
    problem: "Repo cũ phủ 40%, đặt cổng 80% toàn repo thì mọi PR đỏ, đội viết test rỗng cho đủ số.",
    idea: "Chặn trên dòng PR thêm hoặc sửa, còn số toàn repo chỉ cấm tụt và tăng dần theo thời gian.",
    tradeoff: "Diff coverage bỏ qua code cũ bị ảnh hưởng gián tiếp, và vẫn chỉ đo dòng đã chạy.",
  },
  diagrams: [
    {
      src: "content/svg/code-test-coverage-ci-gate.svg",
      caption: "Bốn bước dựng cổng coverage trong CI, kèm ví dụ shipping_fee chỉ có một test cho line 100% nhưng branch 86%, thiếu hướng 3→5 và 5→7.",
      source: "https://coverage.readthedocs.io/en/latest/branch.html",
    },
  ],
  table: {
    head: ["Loại", "Đo gì", "Bỏ sót", "Ví dụ tool"],
    rows: [
      {
        cells: ["Line hay statement", "Dòng hoặc câu lệnh đã chạy ít nhất một lần.", "Hướng `false` của `if` không có `else`.", "Go `-cover`, coverage.py mặc định."],
        why: "Go đo theo statement: tool `cover` chèn bộ đếm vào từng block và in \"coverage: 42.9% of statements\". Nó không đo riêng `f()` và `g()` trong `f() && g()` (https://go.dev/blog/cover).",
      },
      {
        cells: ["Branch", "Mỗi hướng đi của `if` và `switch`.", "Tổ hợp hướng đi qua nhiều `if` (path).", "JaCoCo, coverage.py `--branch`, Jest."],
        why: "JaCoCo đếm branch của `if` và `switch` nhưng không coi exception handling là branch (https://www.jacoco.org/jacoco/trunk/doc/counters.html). Với `shipping_fee` ở ví dụ dưới, thêm test `(100, False)` đưa branch lên 100% mà đường member với đơn nhỏ vẫn chưa chạy.",
      },
      ["Function", "Hàm đã được gọi ít nhất một lần.", "Gần như mọi nhánh bên trong hàm.", "Jest `functions`, JaCoCo method."],
      {
        cells: ["Diff hay patch", "Tỉ lệ dòng mới đổi trong PR đã được phủ.", "Code cũ không đổi nhưng bị ảnh hưởng.", "`diff-cover`, dịch vụ coverage trên PR."],
        why: "`diff-cover` so report coverage XML với `git diff`, mặc định so với `origin/main`, và chỉ tính dòng đã đổi (https://github.com/Bachmann1234/diff_cover).",
      },
    ],
  },
  sections: [
    {
      title: "Dựng cổng coverage trong CI",
      intro: "Bốn bước theo thứ tự: đo đủ, xuất report chuẩn, chặn dòng mới, rồi giữ sàn toàn repo.",
      flow: true,
      points: [
        {
          t: "**Bật branch coverage** — coverage.py đặt `branch = True` trong `[run]`; JaCoCo và Jest đo sẵn.",
          why: "Option `branch` của coverage.py mặc định `False`, chỉ đo statement (https://coverage.readthedocs.io/en/latest/config.html). Không bật thì nhánh `false` của `if` không `else` không bao giờ hiện là thiếu.",
        },
        {
          t: "**Xuất report định dạng chuẩn** — Cobertura, JaCoCo XML hoặc LCov để tool khác đọc được.",
          why: "`diff-cover` nhận Cobertura, Clover, JaCoCo XML và LCov; pytest-cov, JaCoCo, lcov đều sinh được (https://github.com/Bachmann1234/diff_cover).",
        },
        {
          t: "**Chặn PR bằng diff coverage** — `diff-cover coverage.xml --fail-under=80` trả exit khác 0 khi dòng mới phủ dưới 80%.",
          why: "Cổng trên dòng mới không phạt người sửa code cũ chưa có test, nên repo nợ nhiều vẫn bật được ngay. Cùng ý \"chặn mới, trả nợ cũ dần\" với baseline. Xem Static analysis làm cổng CI.",
        },
        {
          t: "**Giữ sàn toàn repo** — đặt `fail_under` thấp hơn số hiện tại một chút để chặn tụt, nâng dần.",
          why: "coverage.py thoát mã 2 khi tổng dưới `fail_under` (https://coverage.readthedocs.io/en/latest/config.html). Jest có `coverageThreshold`: số dương là phần trăm tối thiểu, số âm là số mục chưa phủ tối đa (https://jestjs.io/docs/configuration).",
        },
      ],
    },
    {
      title: "Ví dụ Python: line 100% mà branch thiếu",
      code: {
        lang: "python",
        lines: [
          "def shipping_fee(total: int, is_member: bool) -> int:",
          "    fee = 30",
          ["    if is_member:", "Chưa test nào đi hướng `False` của `if` này."],
          "        fee = 0",
          "    if total >= 500:",
          "        fee = 0",
          "    return fee",
          "",
          "",
          "def test_member_big_order():",
          "    assert shipping_fee(600, True) == 0",
          "",
          "",
          ["test_member_big_order()", "`coverage run fee.py` rồi `coverage report -m`: 10 statement, Miss 0, Cover 100%."],
          ["# coverage run --branch fee.py", "Branch 4, BrPart 2, Cover 86%, Missing `3->5, 5->7`."],
          ["# coverage report --fail-under=90", "In `Coverage failure: total of 86 is less than fail-under=90`, thoát mã 2."],
        ],
      },
    },
  ],
  points: [
    {
      t: "**Chỉ coverage thấp là tín hiệu** — dòng chưa chạy chắc chắn chưa được test; dòng đã chạy chưa chắc được kiểm.",
      why: "Bài Code Coverage Best Practices của Google Testing Blog: đẩy con số sát 100% tạo cảm giác an toàn giả (https://testing.googleblog.com/2020/08/code-coverage-best-practices.html).",
    },
    {
      t: "**Ngưỡng Google gợi ý** — 60% chấp nhận được, 75% đáng khen, 90% mẫu mực; đây là khuyến nghị, không phải chuẩn.",
      why: "Cùng bài viết nói không có con số coverage lý tưởng và gọi đây là hướng dẫn chung ở Google. Họ tránh áp số từ trên xuống, để mỗi đội tự chọn theo nhu cầu nghiệp vụ.",
    },
    {
      t: "**Ngưỡng cho từng commit cao hơn** — cùng nguồn gợi ý 99% là mục tiêu hợp lý, 90% là sàn tốt.",
      why: "Bài viết cho rằng mục tiêu toàn project trên 90% nhiều khả năng không đáng công, còn per-commit thì 99% hợp lý. Suy luận: dòng mới dễ phủ hơn vì người viết đang có ngữ cảnh và viết test cùng lúc.",
    },
    {
      t: "**Go chỉ đo package đang test** — integration test gọi qua package khác cần `-coverpkg`.",
      why: "`-coverpkg` áp coverage cho các package khớp pattern; `-covermode` mặc định `set`, thành `atomic` khi bật `-race` (https://pkg.go.dev/cmd/go/internal/test).",
    },
    {
      t: "**Loại trừ có lý do** — `# pragma: no cover` cho code không test được, không dùng để kéo số lên.",
      why: "coverage.py khuyên `exclude_also` thay `exclude_lines` vì giữ được pattern mặc định như `pragma: no cover` (https://coverage.readthedocs.io/en/latest/config.html). Nhánh cố ý chỉ đi một hướng dùng `# pragma: no branch` (https://coverage.readthedocs.io/en/latest/branch.html).",
    },
  ],
  tips: [
    {
      t: "Hỏi \"coverage bao nhiêu là đủ\": nêu dải 60, 75, 90% Google gợi ý, rồi nói bạn chặn trên dòng mới của PR.",
      why: "Kết bằng giới hạn của coverage: nó chỉ đo dòng nào đã chạy, còn mutation testing đo xem test có bắt được lỗi không; xem Property, Mutation & Snapshot Test.",
    },
    "Khi review, mở report xem dòng nào chưa phủ trong diff thay vì chỉ nhìn phần trăm.",
  ],
  cards: [
    ["Line coverage 100% thì branch coverage có 100% không?", "Không. `if` không có `else` chỉ đi hướng `True` vẫn đủ dòng, nhưng thiếu một branch."],
    ["Vì sao chặn PR bằng diff coverage thay vì coverage toàn repo?", "Repo nợ cũ thì số toàn repo làm mọi PR đỏ. Diff coverage chỉ đòi PR phủ code nó thêm, nên bật được ngay."],
    ["Go `go test -cover` đo loại coverage nào?", "Statement coverage theo block; không đo riêng từng vế của `f() && g()`."],
  ],
});
