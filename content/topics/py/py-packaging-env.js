// Khối code (D13): khối venv đã chạy bằng `python -I -X utf8` trên CPython 3.14.6 (Windows), `with_pip=False`
// nên không tải gói. Khối pyproject.toml đã parse bằng `tomllib`. Khối inline script metadata đã chạy bằng `python`
// với httpx 0.28 có sẵn trên máy; không chạy `uv run`/`uv sync` vì chúng cài gói (D391).
BK.topic({
  id: "py-packaging-env",
  track: "py",
  section: "py-tooling",
  title: "venv, pip, uv & pyproject.toml",
  goal: "Tạo venv, khai báo dependency trong pyproject.toml và chốt phiên bản bằng lock file",
  needs: ["py-import-system"],
  tldr: {
    t: "Mỗi project một **venv** có site-packages riêng. `pyproject.toml` khai báo khoảng phiên bản chấp nhận; **lock file** ghi đúng phiên bản và hash đã chọn.",
    why: "Venv cách ly khỏi package của Python gốc (https://docs.python.org/3/library/venv.html). Có lock file thì lúc cài không cần resolve lại (https://peps.python.org/pep-0751/).",
  },
  story: {
    problem: "CI cài bản mới của một dependency con, test vỡ dù không ai sửa code.",
    idea: "Venv tách package theo project; lock file chốt cả cây dependency kèm hash để máy nào cũng cài giống nhau.",
    tradeoff: "Lock file phải cập nhật chủ động; quên cập nhật thì không nhận bản vá bảo mật.",
  },
  diagrams: [
    {
      src: "content/svg/py-packaging-env-lock-flow.svg",
      caption: "`pyproject.toml` khai khoảng phiên bản, `uv lock` ghi một nghiệm kèm hash, CI cài đúng lock vào `.venv` bằng `uv sync --locked`.",
      source: "https://docs.astral.sh/uv/concepts/projects/sync/",
    },
  ],
  table: {
    head: ["File", "Chứa gì", "Commit vào git?"],
    rows: [
      {
        cells: ["`.venv/`", "Interpreter và site-packages của project", "Không, xoá rồi tạo lại"],
        why: "Docs venv: không đưa vào source control, coi là đồ dùng một lần, không copy sang máy khác (https://docs.python.org/3/library/venv.html).",
      },
      {
        cells: ["`pyproject.toml` `[project]`", "Tên, `requires-python`, `dependencies` dạng khoảng", "Có"],
        why: "`[project]` là metadata mà phần lớn build backend đọc (https://packaging.python.org/en/latest/guides/writing-pyproject-toml/).",
      },
      {
        cells: ["`[dependency-groups]`", "Dependency cho test, lint; không phát hành", "Có"],
        why: "Bảng này dành cho dependency của việc phát triển như test và lint (https://packaging.python.org/en/latest/guides/writing-pyproject-toml/).",
      },
      {
        cells: ["`uv.lock`", "Kết quả resolve của uv", "Có, với app"],
        why: "`uv sync` cài từ lock file và gỡ package không có trong đó (https://docs.astral.sh/uv/concepts/projects/sync/).",
      },
      {
        cells: ["`pylock.toml` (PEP 751)", "Lock file chuẩn: version, URL, hash", "Có, với app"],
        why: "Mỗi file archive phải có ít nhất một hash (https://peps.python.org/pep-0751/). uv xuất được bằng `uv export --format pylock.toml`.",
      },
    ],
  },
  points: [
    {
      t: "**Không `pip install` vào Python hệ thống**: distro đặt file `EXTERNALLY-MANAGED` trong thư mục stdlib và pip từ chối cài ngoài venv.",
      why: "Pip và trình quản lý gói của distro ghi vào cùng chỗ, đè nhau làm hỏng công cụ hệ thống (https://peps.python.org/pep-0668/). Ép bằng `--break-system-packages` là chấp nhận rủi ro đó.",
    },
    {
      t: "Không cần activate: gọi thẳng `.venv/bin/python` (Windows: `.venv\\Scripts\\python`). Activate chỉ thêm thư mục `bin` vào `PATH`.",
      why: "Script cài trong venv có shebang trỏ về interpreter của venv (https://docs.python.org/3/library/venv.html). Tự khai lệnh cho project bằng `[project.scripts]`: xem CLI: argparse & Entry Point.",
    },
    {
      t: "Dependency trong `pyproject.toml` là **ràng buộc**; lock file là **một nghiệm** của nó. Library chỉ phát hành ràng buộc, app commit thêm lock file.",
      why: "Build wheel, sdist và đưa library lên PyPI: xem Publish Python Package lên PyPI.",
    },
    {
      t: "CI dùng `uv sync --locked`: lock file lệch với `pyproject.toml` thì lỗi thay vì âm thầm resolve lại.",
      why: "`--frozen` thì dùng lock mà không kiểm tra; `uv run` tự lock và sync trước khi chạy (https://docs.astral.sh/uv/concepts/projects/sync/).",
    },
    {
      t: "Script một file khai báo dependency trong khối `# /// script`; `uv run script.py` dựng môi trường riêng cho nó.",
      why: "Khối là TOML nằm trong comment, có `dependencies` và `requires-python` (https://packaging.python.org/en/latest/specifications/inline-script-metadata/). `uv add --script` ghi khối này (https://docs.astral.sh/uv/guides/scripts/).",
    },
  ],
  sections: [
    {
      title: "Từ pyproject.toml tới venv trên máy CI",
      intro: "Bốn bước theo các số trên sơ đồ; bỏ bước 1 thì mỗi máy tự resolve và có thể ra bản khác nhau.",
      flow: true,
      points: [
        {
          t: "**Resolve thành lock** — `uv lock` chọn một phiên bản cho từng package trong cả cây dependency, ghi kèm hash vào `uv.lock`.",
          why: "`pyproject.toml` chỉ là ràng buộc nên nhiều bộ phiên bản cùng thoả; lock file chốt một bộ, có nó thì lúc cài không cần resolve lại (https://peps.python.org/pep-0751/).",
        },
        {
          t: "**Commit ràng buộc và lock** — `pyproject.toml` và `uv.lock` vào git, `.venv/` thì không.",
          why: "Venv chứa đường dẫn của máy tạo ra nó nên là đồ dùng một lần, không copy sang máy khác (https://docs.python.org/3/library/venv.html). Máy khác tạo lại venv từ lock file.",
        },
        {
          t: "**CI cài đúng lock** — `uv sync --locked` cài vào `.venv`, gỡ package thừa, lock lệch `pyproject.toml` thì lỗi.",
          why: "Không có `--locked` thì lock cũ được cập nhật âm thầm và CI chạy với bộ phiên bản chưa ai review (https://docs.astral.sh/uv/concepts/projects/sync/).",
        },
        {
          t: "**Chạy bằng interpreter của venv** — `.venv/bin/python app.py` hoặc `uv run`, không cần activate.",
          why: "Interpreter của venv tự dùng site-packages của venv; activate chỉ thêm thư mục `bin` vào `PATH` (https://docs.python.org/3/library/venv.html).",
        },
      ],
    },
    {
      title: "Tạo venv và kiểm tra đang ở trong venv",
      code: {
        lang: "python",
        lines: [
          "import subprocess",
          "import sys",
          "import tempfile",
          "import venv",
          "from pathlib import Path",
          "",
          ["print(sys.prefix != sys.base_prefix)", "`False` khi chạy bằng Python cài sẵn."],
          "",
          "d = Path(tempfile.mkdtemp()) / \".venv\"",
          ["venv.create(d, with_pip=False)", "Giống `python -m venv .venv` nhưng không cài pip."],
          ["print((d / \"pyvenv.cfg\").read_text().splitlines()[0])", "`home = ...`: trỏ về Python gốc."],
          "",
          "py = d / (\"Scripts/python.exe\" if sys.platform == \"win32\" else \"bin/python\")",
          "r = subprocess.run([py, \"-c\", \"import sys; print(sys.prefix != sys.base_prefix)\"],",
          "                   capture_output=True, text=True)",
          ["print(r.stdout.strip())", "`True`: gọi thẳng interpreter của venv, không cần activate."],
        ],
      },
    },
    {
      title: "pyproject.toml của một service",
      code: {
        lang: "toml",
        lines: [
          ["[build-system]", "Nên luôn có, dù dùng backend nào."],
          "requires = [\"hatchling\"]",
          "build-backend = \"hatchling.build\"",
          "",
          "[project]",
          "name = \"orders-api\"",
          "version = \"0.1.0\"",
          ["requires-python = \">=3.12\"", "Cận dưới; cận trên thì nghĩ kỹ."],
          "dependencies = [",
          ["    \"fastapi>=0.115\",", "Khoảng chấp nhận, không ghim cứng."],
          "    \"sqlalchemy>=2.0,<3\",",
          "]",
          "",
          "[dependency-groups]",
          ["test = [\"pytest>=8\"]", "Không đi kèm khi phát hành package."],
        ],
      },
    },
    {
      title: "Script một file có khai báo dependency",
      code: {
        lang: "python",
        lines: [
          ["# /// script", "Mở khối; mỗi dòng bỏ `# ` đầu dòng là TOML."],
          "# requires-python = \">=3.12\"",
          "# dependencies = [\"httpx<1\"]",
          "# ///",
          "",
          ["import httpx", "`uv run fetch.py` cài `httpx` vào môi trường riêng của script."],
          "",
          "print(httpx.get(\"https://www.python.org\").status_code)",
        ],
      },
    },
  ],
  tips: [
    "Được hỏi vì sao không cài vào Python hệ thống: nhắc PEP 668 và việc pip đè package mà công cụ của distro cần.",
  ],
  cards: [
    ["`pyproject.toml` khác lock file ở đâu?", "`pyproject.toml` khai báo khoảng phiên bản chấp nhận; lock file ghi phiên bản và hash cụ thể đã resolve."],
    ["Có nên commit `.venv/` không?", "Không. Venv dùng một lần, không copy được sang máy khác; tạo lại từ lock file."],
    ["Biết code đang chạy trong venv bằng cách nào?", "`sys.prefix != sys.base_prefix`."],
  ],
});
