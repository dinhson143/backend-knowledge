// Khối code (D13) đã chạy bằng `python -I -X utf8` trên CPython 3.14.6 (Windows), chỉ dùng stdlib; output lấy từ lần chạy đó.
// docs.python.org/3 đang là bản 3.15; chỗ nào hành vi khác 3.14 thì ghi rõ phiên bản.
// Ranh giới: pyproject.toml, venv, lock file ở py-packaging-env; `__main__` và `python -m` ở py-import-system;
// signal và mã thoát 128 + n ở os-signals-shutdown.
BK.topic({
  id: "py-cli-scripts",
  track: "py",
  section: "py-tooling",
  title: "CLI: argparse & Entry Point",
  goal: "Viết script và lệnh quản trị bằng argparse, có main() test được và exit code đúng",
  needs: ["py-packaging-env", "py-import-system"],
  tldr: {
    t: "Gom logic vào **`main(argv=None) -> int`**, parse bằng `argparse`, gọi `sys.exit(main())`. Cài thành lệnh bằng **`[project.scripts]`**. Exit code: 0 thành công, 2 sai cú pháp lệnh, 1 lỗi khác.",
    why: "Docs `__main__` khuyên đặt logic trong `main()` và gọi `sys.exit(main())`, để chạy trực tiếp và chạy qua console script giống nhau (https://docs.python.org/3/library/__main__.html). Unix thường dùng 2 cho lỗi cú pháp dòng lệnh và 1 cho lỗi khác (https://docs.python.org/3/library/sys.html#sys.exit).",
  },
  story: {
    problem: "Script đọc `sys.argv[1]` trực tiếp, chạy logic ở cấp module, lỗi vẫn thoát mã 0 nên cron và CI tưởng job thành công.",
    idea: "Parser khai báo đối số và tự in lỗi, `main()` nhận `argv` để test, mã thoát báo đúng kết quả.",
    tradeoff: "`argparse` không tự đọc biến môi trường; giá trị từ env hay file config phải tự ghép vào `default`.",
  },
  diagrams: [
    {
      src: "content/svg/py-cli-scripts-entry-point.svg",
      caption: "Lệnh từ `[project.scripts]` là wrapper gọi `sys.exit(main())`; `parse_args` gặp sai cú pháp thì thoát mã 2, còn handler trả mã thoát.",
      source: "https://packaging.python.org/en/latest/guides/writing-pyproject-toml/#creating-executable-scripts",
    },
  ],
  table: {
    head: ["Muốn", "Khai báo", "Lưu ý"],
    rows: [
      ["Đối số bắt buộc theo vị trí", "`add_argument(\"job\")`", "Thiếu thì parser báo lỗi và thoát mã 2."],
      {
        cells: ["Cờ bật tắt", "`action=\"store_true\"`", "Mặc định `False`; không dùng `type=bool`."],
        why: "`store_true` lưu `True` khi có cờ, mặc định `False` (https://docs.python.org/3/library/argparse.html#action). Docs không khuyên `bool()` làm type vì `bool(\"False\")` vẫn là `True`.",
      },
      {
        cells: ["Cờ có cả dạng phủ định", "`action=argparse.BooleanOptionalAction`", "Tự sinh `--x` và `--no-x`, có từ 3.9."],
        why: "Thêm một đối số `--foo` sinh cả `--foo` và `--no-foo`, lưu `True` và `False` (https://docs.python.org/3/library/argparse.html#argparse.BooleanOptionalAction).",
      },
      {
        cells: ["Chuyển kiểu", "`type=int` hoặc hàm tự viết", "Lỗi chuyển kiểu thành thông báo gọn."],
        why: "Hàm `type` ném `ArgumentTypeError`, `TypeError` hoặc `ValueError` thì parser bắt và in thông báo; exception khác không được xử lý (https://docs.python.org/3/library/argparse.html#type).",
      },
      {
        cells: ["Giới hạn giá trị", "`choices=[\"daily\", \"hourly\"]`", "Kiểm sau khi đã chuyển kiểu."],
        why: "Docs: `choices` được kiểm sau `type`, nên phần tử trong `choices` phải cùng kiểu với kết quả `type` (https://docs.python.org/3/library/argparse.html#choices).",
      },
      {
        cells: ["Lệnh con", "`add_subparsers(dest=\"cmd\", required=True)`", "Gắn hàm xử lý bằng `set_defaults(func=...)`."],
        why: "Mặc định `required=False` (tham số có từ 3.7) nên thiếu lệnh con vẫn parse được; docs gợi ý `set_defaults` để mỗi subparser biết gọi hàm nào (https://docs.python.org/3/library/argparse.html#subcommands).",
      },
    ],
  },
  sections: [
    {
      title: "Từ lệnh gõ tới exit code",
      intro: "Khi gõ lệnh đã cài qua `[project.scripts]`, Python đi qua năm bước theo thứ tự.",
      flow: true,
      points: [
        {
          t: "**Wrapper import hàm** — lệnh `jobctl` ứng với `\"jobctl.cli:main\"` trong `[project.scripts]`.",
          why: "Sau khi cài project, lệnh đó tương đương `import sys; from jobctl.cli import main; sys.exit(main())` (https://packaging.python.org/en/latest/guides/writing-pyproject-toml/#creating-executable-scripts). Hàm trong submodule ghi dạng `pkg.module:func`.",
        },
        {
          t: "**Gọi `main()` không đối số** — nên `main` phải tự lấy `argv` khi không được truyền.",
          why: "Packaging guide: callable được gọi không có đối số nào (https://packaging.python.org/en/latest/guides/writing-pyproject-toml/#creating-executable-scripts). Vì vậy chữ ký `main(argv=None)` vừa hợp wrapper, vừa cho test truyền list.",
        },
        {
          t: "**`parse_args(argv)` đọc đối số** — `argv=None` thì lấy từ `sys.argv`.",
          why: "Đối số sai thì parser in thông báo ra `sys.stderr` và thoát mã 2 (https://docs.python.org/3/library/argparse.html#exit-on-error). Muốn tự bắt lỗi thì tạo parser với `exit_on_error=False`, có từ 3.9, để nhận `ArgumentError`.",
        },
        {
          t: "**Handler trả số nguyên** — 0 khi thành công, khác 0 khi lỗi.",
          why: "Trả `None` (hàm không có `return`) tương đương 0. Trả chuỗi thì `sys.exit` in chuỗi ra stderr và mã thoát là 1 (https://docs.python.org/3/library/__main__.html#packaging-considerations).",
        },
        {
          t: "**`sys.exit(code)` ném `SystemExit`** — các khối `finally` vẫn chạy rồi process thoát với mã đó.",
          why: "`sys.exit` chỉ ném exception nên chỉ thoát process khi gọi từ main thread và không bị chặn bắt (https://docs.python.org/3/library/sys.html#sys.exit). Đa số hệ thống chỉ đảm bảo mã 0–127; ngoài dải này kết quả không xác định.",
        },
      ],
    },
    {
      title: "Parser có lệnh con, main() test được",
      code: {
        lang: "python",
        lines: [
          "import argparse, contextlib, io, sys",
          "",
          "def cmd_run(args: argparse.Namespace) -> int:",
          "    print(f\"run {args.job} workers={args.workers} dry={args.dry_run}\")",
          "    return 0",
          "",
          "def cmd_list(args: argparse.Namespace) -> int:",
          "    print(\"jobs: daily, hourly\")",
          "    return 0",
          "",
          "def build_parser() -> argparse.ArgumentParser:",
          ["    p = argparse.ArgumentParser(prog=\"jobctl\")", "Ghi `prog` để thông báo lỗi giống nhau ở mọi cách chạy."],
          "    sub = p.add_subparsers(dest=\"cmd\", required=True)",
          "    r = sub.add_parser(\"run\", help=\"chạy một job\")",
          "    r.add_argument(\"job\", choices=[\"daily\", \"hourly\"])",
          "    r.add_argument(\"--workers\", type=int, default=4)",
          "    r.add_argument(\"--dry-run\", action=\"store_true\")",
          ["    r.set_defaults(func=cmd_run)", "Mỗi lệnh con gắn sẵn hàm xử lý."],
          "    sub.add_parser(\"list\").set_defaults(func=cmd_list)",
          "    return p",
          "",
          ["def main(argv: list[str] | None = None) -> int:", "`None` thì `parse_args` lấy `sys.argv`."],
          "    args = build_parser().parse_args(argv)",
          "    return args.func(args)",
          "",
          ["print(main([\"run\", \"daily\", \"--workers\", \"8\", \"--dry-run\"]))", "→ `run daily workers=8 dry=True`, rồi `0`."],
          ["print(main([\"list\"]))", "→ `jobs: daily, hourly`, rồi `0`."],
          "",
          "def run_bad(argv: list[str]) -> None:",
          "    err = io.StringIO()",
          "    try:",
          "        with contextlib.redirect_stderr(err):",
          "            main(argv)",
          "    except SystemExit as e:",
          ["        print(e.code, err.getvalue().splitlines()[-1])", "Parser in usage và lỗi ra stderr rồi thoát mã 2."],
          "",
          ["run_bad([\"run\", \"daily\", \"--workers\", \"abc\"])", "→ `2 jobctl run: error: argument --workers: invalid int value: 'abc'`."],
          ["run_bad([\"run\", \"weekly\"])", "→ `2 jobctl run: error: argument job: invalid choice: 'weekly' (choose from 'daily', 'hourly')`."],
          ["run_bad([])", "→ `2 jobctl: error: the following arguments are required: cmd`."],
          "",
          "try:",
          "    sys.exit(\"thiếu file config\")",
          "except SystemExit as e:",
          ["    print(repr(e.code))", "→ `'thiếu file config'`: thoát thật thì in ra stderr, mã 1."],
        ],
      },
    },
  ],
  points: [
    {
      t: "**Khối `__main__` chỉ một dòng**: gọi `sys.exit(main())`, mọi logic khác nằm trong `main()`.",
      why: "Code đặt thẳng trong khối đó thành biến global của module, dễ lỗi; đặt trong `main()` thì import module không chạy gì (https://docs.python.org/3/library/__main__.html). Package chạy bằng `python -m pkg` dùng file `__main__.py` ngắn, không cần kiểm `__name__`.",
    },
    {
      t: "**Test CLI bằng `main([...])`** và bắt `SystemExit`; không cần gọi subprocess.",
      why: "`parse_args` nhận list chuỗi, mặc định mới lấy `sys.argv` (https://docs.python.org/3/library/argparse.html#the-parse-args-method). Kiểm mã thoát qua `SystemExit.code`, kiểm thông báo bằng cách chuyển hướng stderr.",
    },
    {
      t: "**Không dùng `argparse.FileType`**: nhận đường dẫn dạng chuỗi rồi tự mở bằng `with` sau khi parse.",
      why: "`FileType` deprecated từ 3.14; nếu đối số sau đó lỗi, file đã mở không được tự đóng và file output có thể bị ghi đè (https://docs.python.org/3/library/argparse.html#argparse.FileType).",
    },
    {
      t: "**Hạn chế option bắt buộc** (`required=True`); giá trị bắt buộc nên là đối số theo vị trí.",
      why: "Docs: option bắt buộc thường bị coi là thiết kế kém vì người dùng chờ option là tuỳ chọn (https://docs.python.org/3/library/argparse.html#required). Hai option loại trừ nhau thì dùng `add_mutually_exclusive_group()`.",
    },
    {
      t: "**`[project.scripts]` cho lệnh terminal, `[project.gui-scripts]` cho app GUI** chỉ khác nhau trên Windows.",
      why: "Trên Windows, script dạng `scripts` cần cửa sổ terminal; `gui-scripts` trả quyền điều khiển ngay và chạy nền (https://packaging.python.org/en/latest/guides/writing-pyproject-toml/#creating-executable-scripts). Plugin khai trong `[project.entry-points.\"<nhóm>\"]`.",
    },
  ],
  tips: [
    { t: "Viết lệnh quản trị: `main(argv=None) -> int`, lệnh con bằng `set_defaults(func=...)`, cài qua `[project.scripts]`.", why: "Cùng một hàm chạy được bằng `python -m`, bằng lệnh đã cài và trong pytest; exit code đúng để cron, CI và Kubernetes Job biết job lỗi." },
  ],
  cards: [
    ["`argparse` thoát với mã nào khi người dùng gõ sai đối số?", "Mã 2, sau khi in usage và lỗi ra stderr. Đó cũng là quy ước Unix cho lỗi cú pháp lệnh."],
    ["`main()` trả chuỗi `\"lỗi\"` rồi được bọc `sys.exit(main())` thì sao?", "Chuỗi được in ra stderr và process thoát mã 1."],
    ["Vì sao không dùng `type=bool` cho cờ?", "`bool(\"False\")` là `True` vì chuỗi khác rỗng. Dùng `store_true` hoặc `BooleanOptionalAction`."],
  ],
});
