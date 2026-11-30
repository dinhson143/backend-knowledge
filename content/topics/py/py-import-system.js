// Khối code (D13): khối import vòng đã chạy bằng `python -I -X utf8` trên CPython 3.14.6 (Windows).
// Khối `lazy import` là cú pháp 3.15 (PEP 810), máy viết bài chỉ có 3.14 nên không chạy, không compile (D391).
BK.topic({
  id: "py-import-system",
  track: "py",
  section: "py-runtime",
  title: "Modules, Packages & Imports",
  goal: "Sửa import vòng, đặt sys.path đúng và giảm thời gian khởi động bằng lazy import",
  needs: ["py-object-model"],
  tldr: {
    t: "`import` tra **`sys.modules`** trước; chưa có thì tìm theo `sys.path`, chạy file **một lần** rồi cache. Import vòng nhận module đang chạy dở.",
    why: "Module vào `sys.modules` trước khi code của nó chạy, để tránh đệ quy vô hạn khi nó import lại chính mình (https://docs.python.org/3/reference/import.html).",
  },
  story: {
    problem: "`models.py` và `services.py` import lẫn nhau, app chết lúc khởi động với `partially initialized module`.",
    idea: "Import chạy file từ trên xuống và cache sớm; tách phần dùng chung ra module thứ ba hoặc dời import.",
    tradeoff: "Import trong hàm hoặc `lazy` dời lỗi tới lần gọi đầu và làm phụ thuộc khó thấy hơn.",
  },
  table: {
    head: ["Câu hỏi", "Trả lời", "Hệ quả"],
    rows: [
      {
        cells: ["Import lần hai có chạy lại?", "Không, lấy từ `sys.modules`", "Code top-level chạy đúng một lần"],
        why: "Tên đã có trong `sys.modules` thì import trả luôn object đó (https://docs.python.org/3/reference/import.html). Muốn chạy lại thì `importlib.reload`.",
      },
      {
        cells: ["`sys.path[0]` là gì?", "Thư mục script; với `-m`, `-c`: cwd", "`json.py` cạnh script che stdlib"],
        why: "Mục đầu của search path là thư mục chứa script (https://docs.python.org/3/library/sys_path_init.html). Cờ `-P` (3.11) bỏ mục này (https://docs.python.org/3/using/cmdline.html).",
      },
      {
        cells: ["Thư mục có `__init__.py`?", "Regular package, file chạy khi import", "Không có: namespace package"],
        why: "Namespace package không có `__init__.py` và có thể ghép từ nhiều thư mục (https://docs.python.org/3/reference/import.html).",
      },
      {
        cells: ["`if __name__ == \"__main__\":`", "Đúng khi file chạy làm `__main__`", "Không chạy khi bị import"],
        why: "Khối này chỉ chạy khi module là `__main__`, không chạy khi import bình thường (https://docs.python.org/3/reference/import.html). `multiprocessing` kiểu spawn import lại file chính nên cần guard.",
      },
      {
        cells: ["`python pkg/m.py` có `from . import x`?", "`ImportError`: no known parent package", "Chạy bằng `python -m pkg.m`"],
        why: "Chạy thẳng file thì `__main__.__spec__` là `None`, module không biết package cha (https://docs.python.org/3/reference/import.html).",
      },
    ],
  },
  points: [
    {
      t: "**`import a` trong vòng vẫn chạy**, nhưng `from a import X` lỗi nếu `X` chưa được gán lúc đó.",
      why: "`import a` chỉ cần object module, dù dở. `from` cần thuộc tính ngay nên gặp module dở thì ném `ImportError`.",
    },
    {
      t: "Sửa import vòng: tách phần chung ra module thứ ba; import chỉ để type hint thì đặt trong `if TYPE_CHECKING:`.",
      why: "`TYPE_CHECKING` là `False` lúc chạy, chỉ type checker coi là `True` (https://docs.python.org/3/library/typing.html#typing.TYPE_CHECKING).",
    },
    {
      t: "**Code top-level chạy lúc import**: kết nối DB hay đọc config ở đó làm test và `--help` cũng chạm vào DB.",
      why: "Đặt vào hàm `main()` hoặc factory; import chỉ nên định nghĩa tên.",
    },
    {
      t: "Đo import chậm bằng `python -X importtime -c \"import app\"`: mỗi module một dòng, có self time và cumulative time.",
      why: "Cumulative gồm cả import lồng bên trong, self thì không (https://docs.python.org/3/using/cmdline.html#cmdoption-X).",
    },
    {
      t: "**`lazy import json`** (3.15, PEP 810): tên gắn ngay, module chỉ nạp khi dùng lần đầu. CLI nhiều lệnh khởi động nhanh hơn.",
      why: "Chỉ dùng ở top-level module, không trong hàm, class hay `try`; `lazy from x import *` là `SyntaxError` (https://peps.python.org/pep-0810/).",
    },
    "Bật lazy toàn cục bằng `-X lazy_imports=all`, tắt bằng `none`, hoặc `PYTHON_LAZY_IMPORTS`; `sys.set_lazy_imports()` ưu tiên hơn cả hai (https://peps.python.org/pep-0810/).",
  ],
  sections: [
    {
      title: "Import vòng: import a chạy, from ... import lỗi",
      code: {
        lang: "python",
        lines: [
          "import sys",
          "import tempfile",
          "from pathlib import Path",
          "",
          "d = Path(tempfile.mkdtemp())",
          "(d / \"a.py\").write_text(\"print('chạy a')\\nimport b\\nX = 1\\n\", encoding=\"utf-8\")",
          ["(d / \"b.py\").write_text(\"import a\\nprint('b thấy a.X:', hasattr(a, 'X'))\\n\", encoding=\"utf-8\")", "`b` nhận `a` đang chạy dở, chưa có `X`."],
          "(d / \"c.py\").write_text(\"from d import Y\\nZ = 1\\n\", encoding=\"utf-8\")",
          "(d / \"d.py\").write_text(\"from c import Z\\nY = 2\\n\", encoding=\"utf-8\")",
          "sys.path.insert(0, str(d))",
          "",
          ["import a", "In `chạy a` rồi `b thấy a.X: False`."],
          ["import a", "Không in gì: lấy từ `sys.modules`."],
          ["print(a.X, \"a\" in sys.modules)", "`1 True`."],
          "",
          "try:",
          "    import c",
          "except ImportError as e:",
          ["    print(e)", "`cannot import name 'Z' from partially initialized module 'c' (most likely due to a circular import)`."],
        ],
      },
    },
    {
      title: "Lazy import (3.15, chưa chạy trên máy viết bài)",
      code: {
        lang: "python",
        lines: [
          ["lazy import json", "Tên `json` có ngay, module chưa nạp."],
          "lazy from decimal import Decimal",
          "",
          "def dump(data):",
          ["    return json.dumps(data)", "Lần dùng đầu mới gọi `__import__`; lỗi import cũng hiện ở đây."],
        ],
      },
    },
  ],
  diagrams: [
    {
      src: "content/svg/py-import-system.svg",
      caption: "Module vào `sys.modules` trước khi code chạy, nên trong import vòng `import a` nhận module chạy dở còn `from c import Z` lỗi vì `Z` chưa được gán.",
      source: "https://docs.python.org/3/reference/import.html",
    },
  ],
  tips: [
    "Được hỏi import vòng: nói module vào `sys.modules` trước khi chạy xong, rồi đưa ba cách sửa: tách module, dời import, `TYPE_CHECKING`.",
    "CLI khởi động chậm: đo bằng `-X importtime` trước, rồi dời import nặng vào hàm hoặc dùng `lazy import` trên 3.15.",
  ],
  cards: [
    ["Module import hai lần có chạy lại không?", "Không. Lần sau lấy từ `sys.modules`; muốn chạy lại phải `importlib.reload`."],
    ["Vì sao `from a import X` lỗi trong import vòng còn `import a` thì không?", "`import a` chỉ cần object module dù chạy dở; `from` cần `X` đã được gán."],
    ["`lazy import` đặt được ở đâu?", "Chỉ top-level module. Không trong hàm, class, `try`, và không dùng với `import *`."],
  ],
});
