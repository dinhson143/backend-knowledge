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
  diagrams: [
    {
      src: "content/svg/py-code-quality-pipeline.svg",
      caption: "pre-commit chạy ruff check --fix rồi ruff format ở máy dev; CI chạy lại cùng hook cùng mypy và test vì hook bỏ qua được.",
      source: "https://pre-commit.com/",
    },
  ],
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
      why: "PEP 8 xếp tính nhất quán: với guide, trong project, trong module; nhất quán trong project quan trọng hơn với guide (https://peps.python.org/pep-0008/).",
    },
    "**Import** nhóm theo thứ tự stdlib, bên thứ ba, nội bộ, mỗi nhóm cách một dòng trống; tránh `from x import *` (https://peps.python.org/pep-0008/).",
    "**Ruff** là linter và formatter viết bằng Rust, thay được Flake8, Black, isort và nhiều tool khác (https://docs.astral.sh/ruff/).",
    {
      t: "**Thứ tự hook**: đặt hook lint (`ruff-check --fix`) trước hook format (`ruff-format`), vì sửa lint có thể sinh code cần format lại (https://docs.astral.sh/ruff/integrations/).",
      why: "Không dùng `--fix` thì hook lint không sửa file, nên thứ tự hai hook không quan trọng (https://docs.astral.sh/ruff/integrations/).",
    },
    {
      t: "**mypy cho codebase cũ**: bắt đầu từ phần nhỏ, ghim phiên bản mypy, commit cấu hình, chạy CI sớm, tắt lỗi theo module (`ignore_errors = True`) (https://mypy.readthedocs.io/en/stable/existing_code.html).",
      why: "Chặn lỗi mới lọt vào trong khi nợ cũ còn lại; module nào xong thì bỏ khỏi danh sách tắt.",
    },
    "**Siết dần**: bật `check_untyped_defs` sớm, `disallow_untyped_defs` theo từng module đã annotate xong, đích cuối là `mypy --strict`; annotate module hay được import trước (https://mypy.readthedocs.io/en/stable/existing_code.html).",
  ],
  sections: [
    {
      title: "Từ commit tới PR xanh",
      intro: "Bốn bước theo các số trên sơ đồ; bỏ bước 3 thì code chưa qua hook vẫn vào được nhánh chính.",
      flow: true,
      points: [
        {
          t: "**Hook chạy khi commit** — `ruff check --fix` rồi `ruff format`; hook lỗi thì commit dừng.",
          why: "Sửa lint có thể sinh code cần format lại, nên format đứng sau để kết quả ổn định (https://docs.astral.sh/ruff/integrations/).",
        },
        {
          t: "**Push lên remote** — kể cả commit `--no-verify` hoặc từ máy chưa chạy `pre-commit install`.",
          why: "Hook chỉ chạy khi dev đã cài và bỏ qua được bằng `--no-verify` (https://git-scm.com/docs/githooks), nên không thể coi hook là chốt chặn.",
        },
        {
          t: "**CI chạy lại cùng hook** — `pre-commit run --all-files` trên mọi file.",
          why: "CI dùng chung cấu hình với máy dev nên kết quả local và CI không lệch nhau (https://pre-commit.com/).",
        },
        {
          t: "**CI thêm mypy và test** — lỗi ở bất kỳ bước nào làm PR đỏ.",
          why: "Codebase cũ bật mypy theo từng module và ghim phiên bản mypy để chặn lỗi mới mà không phải sửa hết nợ cũ một lúc (https://mypy.readthedocs.io/en/stable/existing_code.html).",
        },
      ],
    },
  ],
  tips: [
    "Trả lời câu pipeline: pre-commit chạy format và lint nhanh ở máy, CI chạy lại cùng lệnh cộng mypy và test.",
  ],
  cards: [
    ["Đã có pre-commit, vì sao CI vẫn chạy lại lint?", "Hook chỉ chạy khi dev đã cài và bỏ qua được bằng `git commit --no-verify`; CI là chốt chặn không bỏ qua được."],
    ["Bật mypy cho codebase cũ từng bước thế nào?", "Chạy trên một phần nhỏ, tắt lỗi theo module, siết dần `check_untyped_defs` rồi `--strict` từng module."],
    ["Vì sao hook lint chạy trước format?", "Sửa lint có thể sinh code cần format lại; format sau cùng thì kết quả ổn định."],
  ],
});
