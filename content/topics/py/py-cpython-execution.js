// Khối code (D13) đã chạy bằng `python -I -X utf8` trên CPython 3.14.6 (bản chính thức cho Windows, có JIT nhưng tắt).
// Tên opcode và kết quả dis là chi tiết của 3.14.6, đổi theo phiên bản (D202). needs bỏ pl-compile-vs-interpret: topic chưa có.
BK.topic({
  id: "py-cpython-execution",
  track: "py",
  section: "py-runtime",
  title: "Bytecode, Interpreter & JIT",
  goal: "Đọc output của dis, giải thích .pyc và vì sao Python 3.11 nhanh hơn 3.10",
  needs: ["py-object-model"],
  tldr: {
    t: "CPython compile source thành **bytecode**, cache ở `__pycache__/*.pyc`, eval loop chạy từng lệnh trên stack. Từ 3.11 interpreter **tự specialize** lệnh theo kiểu gặp được. JIT vẫn là thử nghiệm.",
    why: "Python có bước compile, chỉ là ra bytecode chứ không ra mã máy (https://docs.python.org/3/library/dis.html).",
  },
  story: {
    problem: "Team tin \"Python không compile\" nên đoán mò chỗ chậm, sửa ba chỗ không chỗ nào nằm trong vòng lặp nóng.",
    idea: "Profile tìm hàm nóng, rồi dùng `dis` xem vòng lặp chạy những lệnh nào, như tra global hay gọi hàm.",
    tradeoff: "Bytecode là chi tiết nội bộ, đổi mỗi phiên bản; không viết code dựa vào nó.",
  },
  sections: [
    {
      title: "Từ source tới lúc chạy",
      intro: "CPython đi qua sáu giai đoạn; mỗi giai đoạn có công cụ để xem tận mắt.",
      as: "flow",
      flow: true,
      table: {
        head: ["Giai đoạn", "Làm gì", "Xem bằng"],
        rows: [
          { cells: ["Parse", "Biến source thành AST.", "`ast.parse`."] },
          { cells: ["Compile", "Biến AST thành code object chứa bytecode.", "`compile()` và `dis`."] },
          {
            cells: ["Cache", "Ghi `.pyc` cho module được import.", "`__pycache__` và `py_compile`."],
            why: "Script chạy thẳng từ command line không được cache, chỉ module được import mới có `.pyc` (https://docs.python.org/3/tutorial/modules.html).",
          },
          { cells: ["Eval loop", "Chạy từng lệnh bytecode trên value stack.", "`dis.dis(f)`."] },
          {
            cells: ["Specialize (3.11+)", "Thay lệnh chung bằng lệnh theo kiểu dữ liệu.", "`dis.dis(f, adaptive=True)`."],
            why: "Lệnh chạy đủ số lần thì được specialize theo kiểu gặp được; đoán sai thì quay về dạng chung (https://peps.python.org/pep-0659/).",
          },
          {
            cells: ["JIT (thử nghiệm)", "Dịch đoạn nóng ra mã máy.", "`PYTHON_JIT=1` và `sys._jit`."],
            why: "Có trong bản chính thức cho Windows và macOS của 3.14 nhưng không khuyên dùng ở production (https://docs.python.org/3/whatsnew/3.14.html).",
          },
        ],
      },
    },
    {
      title: ".pyc, tốc độ và bytecode",
      points: [
        {
          t: "**`.pyc` chỉ làm load nhanh hơn**, không làm chạy nhanh hơn.",
          why: "Tutorial nói rõ chỗ nhanh duy nhất là tốc độ load. Tên file có tag phiên bản, ví dụ `m.cpython-314.pyc` (https://docs.python.org/3/tutorial/modules.html).",
        },
        {
          t: "**`.pyc` tạo lại khi source đổi**: so mtime và kích thước source lưu trong `.pyc`.",
          why: "Đó là mặc định; build tái lập dùng `.pyc` theo hash thay vì mtime. Chi tiết ở mục Cached bytecode invalidation (https://docs.python.org/3/reference/import.html); hash-based từ PEP 552 (https://peps.python.org/pep-0552/).",
        },
        {
          t: "**3.11 nhanh hơn 3.10** trung bình 1.25 lần trên pyperformance.",
          why: "Tuỳ workload nhanh hơn 10–60%, nhờ specializing adaptive interpreter và `try` không tốn chi phí khi không có exception. Số liệu từ What's New 3.11 (https://docs.python.org/3/whatsnew/3.11.html).",
        },
        {
          t: "**JIT của 3.14** bật bằng `PYTHON_JIT=1`; kết quả tuỳ workload.",
          why: "Ảnh hưởng từ chậm 10% tới nhanh 20% (https://docs.python.org/3/whatsnew/3.14.html). Thiết kế copy-and-patch nằm trong PEP 744 (https://peps.python.org/pep-0744/).",
        },
        {
          t: "**`dis` cho thấy cách tra tên**: biến local đọc bằng `LOAD_FAST` theo vị trí, biến global bằng `LOAD_GLOBAL` theo tên.",
          why: "`LOAD_FAST` là cả một họ lệnh (như `LOAD_FAST_BORROW` ở 3.14) đọc theo chỉ số trong mảng local, nhanh hơn tra tên trong dict global (https://docs.python.org/3/library/dis.html).",
        },
        {
          t: "**Bytecode không ổn định**: opcode thêm, bớt, đổi giữa các bản.",
          why: "Vì vậy đừng lưu hay sinh bytecode bằng tay; tài liệu `dis` nói đây là chi tiết cài đặt của CPython (https://docs.python.org/3/library/dis.html).",
        },
      ],
    },
    {
      title: "dis, specialize, .pyc và JIT",
      code: {
        lang: "python",
        lines: [
          "import dis, importlib.util, sys",
          "",
          "def add(a, b):",
          "    return a + b",
          "",
          "def ops(f, adaptive=False):",
          "    return [i.opname for i in dis.get_instructions(f, adaptive=adaptive)]",
          "",
          ["print(ops(add))", "→ `['RESUME', 'LOAD_FAST_BORROW_LOAD_FAST_BORROW', 'BINARY_OP', 'RETURN_VALUE']`."],
          "for _ in range(1000):",
          ["    add(1, 2)", "Chạy nóng với `int`."],
          ["print(ops(add, adaptive=True))", "→ `BINARY_OP` thành `BINARY_OP_ADD_INT`, `RESUME` thành `RESUME_CHECK` (đo trên 3.14.6)."],
          "",
          "LIMIT = 10",
          "",
          "def check(x):",
          "    return x < LIMIT",
          "",
          ["print([o for o in ops(check) if o.startswith(\"LOAD\")])", "→ `['LOAD_FAST_BORROW', 'LOAD_GLOBAL']`: `LIMIT` tra theo tên."],
          ["print(importlib.util.cache_from_source(\"m.py\"))", "→ `__pycache__\\m.cpython-314.pyc` trên Windows."],
          ["print(sys._jit.is_available(), sys._jit.is_enabled())", "→ `True False`: bản 3.14.6 cho Windows có JIT nhưng chưa bật."],
        ],
      },
    },
  ],
  diagrams: [
    {
      src: "content/svg/py-cpython-execution.svg",
      caption: "Source thành AST rồi bytecode (cache ở `.pyc` khi import), eval loop chạy bytecode và specialize lệnh nóng; JIT thử nghiệm chỉ chạy khi đặt `PYTHON_JIT=1`.",
      source: "https://docs.python.org/3/library/dis.html",
    },
  ],
  tips: [
    "Hỏi \"Python có compile không\": có, ra bytecode cho một VM stack; khác Java ở chỗ không có JIT bật mặc định.",
    "Trước khi đọc `dis`, profile để chắc hàm đó nóng; `dis` giải thích vì sao chậm, không tìm chỗ chậm.",
  ],
  cards: [
    ["`.pyc` là gì, khi nào tạo lại?", "Bytecode cache của module được import; tạo lại khi mtime hoặc kích thước source khác giá trị lưu trong `.pyc`."],
    ["Vì sao 3.11 nhanh hơn 3.10?", "Specializing adaptive interpreter (PEP 659) và try không tốn chi phí; trung bình 1.25 lần trên pyperformance."],
    ["JIT của CPython đã dùng production được chưa?", "Chưa. 3.14 có trong bản Windows, macOS, bật bằng `PYTHON_JIT=1`, vẫn thử nghiệm."],
  ],
});
