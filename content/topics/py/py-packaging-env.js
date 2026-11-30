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
      why: "Script cài trong venv có shebang trỏ về interpreter của venv (https://docs.python.org/3/library/venv.html).",
    },
    "Dependency trong `pyproject.toml` là **ràng buộc**; lock file là **một nghiệm** của nó. Library chỉ phát hành ràng buộc, app commit thêm lock file.",
    {
      t: "CI dùng `uv sync --locked`: lock file lệch với `pyproject.toml` thì lỗi thay vì âm thầm resolve lại.",
      why: "`--frozen` thì dùng lock mà không kiểm tra; `uv run` tự lock và sync trước khi chạy (https://docs.astral.sh/uv/concepts/projects/sync/).",
    },
    {
      t: "Script một file khai báo dependency trong khối `# /// script`; `uv run script.py` dựng môi trường riêng cho nó.",
      why: "Khối là TOML nằm trong comment, có `dependencies` và `requires-python` (https://packaging.python.org/en/latest/specifications/inline-script-metadata/). `uv add --script` ghi khối này (https://docs.astral.sh/uv/guides/scripts/).",
    },
    "Nghĩ kỹ trước khi đặt cận trên như `requires-python = \"<= 3.10\"` (https://packaging.python.org/en/latest/guides/writing-pyproject-toml/).",
  ],
  sections: [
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
    {
      t: "Lock file giải bài gì: `pyproject.toml` cho một khoảng, lock file chốt một nghiệm cụ thể.",
      why: "Lock file ghi phiên bản đã resolve kèm hash nên dev, CI và production cài giống hệt nhau.",
    },
    "Được hỏi vì sao không cài vào Python hệ thống: nhắc PEP 668 và việc pip đè package mà công cụ của distro cần.",
  ],
  cards: [
    ["`pyproject.toml` khác lock file ở đâu?", "`pyproject.toml` khai báo khoảng phiên bản chấp nhận; lock file ghi phiên bản và hash cụ thể đã resolve."],
    ["Có nên commit `.venv/` không?", "Không. Venv dùng một lần, không copy được sang máy khác; tạo lại từ lock file."],
    ["Biết code đang chạy trong venv bằng cách nào?", "`sys.prefix != sys.base_prefix`."],
  ],
});
