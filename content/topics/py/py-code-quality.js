BK.topic({
  id: "py-code-quality",
  track: "py",
  section: "py-tooling",
  title: "Linters, Formatters & CI",
  goal: "Dựng pipeline lint, format, type check bằng ruff, mypy và pre-commit rồi chạy lại trong CI",
  needs: ["py-typing", "py-pytest"],
  tldr: {
    t: "Formatter (`ruff format`) lo kiểu chữ, **linter** (`ruff check`) bắt lỗi và code smell, **type checker** (`mypy`) bắt lỗi kiểu. pre-commit chạy chúng trước commit; CI chạy lại chặn thứ lọt.",
    why: "Hook pre-commit chỉ chạy khi dev cài nó và có thể bị bỏ qua bằng `--no-verify` (https://git-scm.com/docs/githooks), nên CI là lớp chặn cuối. CI dùng lại cùng cấu hình bằng `pre-commit run --all-files` để local và CI không lệch nhau (https://pre-commit.com/).",
  },
  story: {
    problem: "Review PR mất thời gian cãi về dấu cách, import và kiểu dữ liệu thay vì bàn về logic.",
    idea: "Giao việc nhất quán cho công cụ chạy tự động, để review chỉ còn bàn thiết kế.",
    tradeoff: "Luật chặt ngay từ đầu làm codebase cũ báo hàng nghìn lỗi; phải bật dần từng bước.",
  },
  table: {
    head: ["Công cụ", "Việc", "Lệnh"],
    rows: [
      {
        cells: ["Ruff (linter)", "Bắt lỗi và vi phạm quy tắc", "`ruff check --fix`"],
        why: "Ruff chỉ áp sửa an toàn theo mặc định; sửa không an toàn phải thêm `--unsafe-fixes` (https://docs.astral.sh/ruff/linter/).",
      },
      {
        cells: ["Ruff (formatter)", "Định dạng code", "`ruff format`"],
        why: "`ruff format --check` báo file chưa format mà không ghi, hợp cho CI (https://docs.astral.sh/ruff/formatter/).",
      },
      ["mypy", "Kiểm kiểu từ type hint", "`mypy src/`"],
      ["pre-commit", "Chạy các tool trước mỗi commit", "`pre-commit install`"],
    ],
  },
  points: [
    {
      t: "**PEP 8** đặt chuẩn: 4 dấu cách mỗi cấp, dòng tối đa 79 ký tự (đội thống nhất: 99), hàm `snake_case`, class `CapWords`, hằng `UPPER_CASE` (https://peps.python.org/pep-0008/).",
      why: "PEP 8 xếp tính nhất quán: với guide, trong project, trong module; nhất quán trong project quan trọng hơn với guide (https://peps.python.org/pep-0008/). Đội được phép nâng giới hạn dòng lên 99 ký tự.",
    },
    "**Import** nhóm theo thứ tự stdlib, bên thứ ba, nội bộ, mỗi nhóm cách một dòng trống; tránh `from x import *` (https://peps.python.org/pep-0008/).",
    {
      t: "**Ruff** là linter và formatter viết bằng Rust, thay được Flake8, Black, isort và nhiều tool khác (https://docs.astral.sh/ruff/).",
      why: "Tài liệu Ruff nêu có thể thay Flake8, Black, isort và tự nhận chạy cực nhanh, nên đặt được trong pre-commit (https://docs.astral.sh/ruff/).",
    },
    {
      t: "**Thứ tự hook**: đặt hook lint (`ruff-check --fix`) trước hook format (`ruff-format`), vì sửa lint có thể sinh code cần format lại (https://docs.astral.sh/ruff/integrations/).",
      why: "Khi dùng `--fix`, hook lint phải đứng trước hook format vì bản sửa có thể cần format lại; không dùng `--fix` thì thứ tự linh hoạt (https://docs.astral.sh/ruff/integrations/).",
    },
    {
      t: "**mypy cho codebase cũ**: bắt đầu từ phần nhỏ, ghim phiên bản mypy, commit cấu hình, chạy CI sớm, tắt lỗi theo module (`ignore_errors = True`) (https://mypy.readthedocs.io/en/stable/existing_code.html).",
      why: "Chặn lỗi mới lọt vào trong khi nợ cũ còn lại; module nào xong thì bỏ khỏi danh sách tắt.",
    },
    "**Siết dần**: bật `check_untyped_defs` sớm, `disallow_untyped_defs` theo từng module đã annotate xong, đích cuối là `mypy --strict`; annotate module hay được import trước (https://mypy.readthedocs.io/en/stable/existing_code.html).",
    {
      t: "**Hai chỗ chạy**: `pre-commit install` cài hook local từ `.pre-commit-config.yaml`; CI chạy `pre-commit run --all-files` hoặc từng lệnh để chặn commit bỏ qua hook (https://pre-commit.com/).",
      why: "Hook local có thể bị bỏ qua hoặc chưa cài; CI là chốt chặn cuối không thương lượng.",
    },
  ],
  tips: [
    "Trả lời câu pipeline: pre-commit chạy format và lint nhanh ở máy, CI chạy lại cùng lệnh cộng mypy và test.",
    "Với codebase cũ, nói ba bước: chạy mypy trên một thư mục, tắt lỗi theo module, siết dần theo module.",
  ],
  cards: [
    ["Lint và type check chạy ở đâu trong pipeline?", "Ở máy dev qua pre-commit cho nhanh, rồi trong CI để chặn thứ lọt qua."],
    ["Bật mypy cho codebase cũ từng bước thế nào?", "Chạy trên một phần nhỏ, tắt lỗi theo module, siết dần `check_untyped_defs` rồi `--strict` từng module."],
    ["Vì sao hook lint chạy trước format?", "Sửa lint có thể sinh code cần format lại; format sau cùng thì kết quả ổn định."],
  ],
});
