BK.topic({
  id: "pl-compile-vs-interpret",
  track: "cs",
  section: "cs-lang",
  title: "Compiler, Interpreter & JIT",
  goal: "Giải thích đường từ source tới lúc chạy và đánh đổi khởi động với tốc độ",
  needs: ["os-memory-layout"],
  tldr: {
    t: "**Compiler** dịch source sang dạng khác mà không chạy. **Interpreter** chạy luôn. Nhiều ngôn ngữ dùng cả hai: dịch ra bytecode, VM chạy bytecode, có khi thêm JIT.",
    why: "\"CPython là interpreter, và nó có một compiler\" (https://craftinginterpreters.com/a-map-of-the-territory.html). Hai khái niệm không loại trừ nhau.",
  },
  story: {
    problem: "Nghe \"Python thông dịch nên chậm\" nhưng không giải thích được chậm ở bước nào.",
    idea: "Tách đường chạy thành các bước: lexing, parsing, compile, rồi thực thi trên máy thật hoặc VM.",
    tradeoff: "Dịch nhiều trước thì chạy nhanh nhưng build lâu; dịch lúc chạy thì linh hoạt nhưng tốn CPU khi chạy.",
  },
  diagrams: [
    {
      src: "content/svg/pl-compile-vs-interpret-cpython-path.svg",
      caption: "Một dòng Python đi qua lexer, parser, compiler ra bytecode rồi mới tới VM, khác AOT compile dịch thẳng ra mã máy trước khi chạy.",
      source: "https://craftinginterpreters.com/a-map-of-the-territory.html",
    },
  ],
  table: {
    head: ["Cách chạy", "Làm gì", "Được", "Mất"],
    rows: [
      ["AOT compile", "Dịch thẳng ra mã máy trước khi chạy", "Chạy nhanh, không cần runtime dịch", "Build lâu, gắn với kiến trúc CPU"],
      {
        cells: ["Tree-walk interpreter", "Duyệt AST, tính từng node", "Đơn giản nhất", "Chậm"],
        why: "Mỗi node tốn một lời gọi hàm và truy cập con trỏ; phổ biến trong ngôn ngữ nhỏ và đồ án (https://craftinginterpreters.com/a-map-of-the-territory.html).",
      },
      {
        cells: ["Bytecode + VM", "Dịch ra lệnh cho máy ảo, VM chạy", "Gọn, chạy được mọi nơi", "Chậm hơn mã máy"],
        why: "Bytecode là lệnh của một CPU tưởng tượng; VM là chương trình giả lập CPU đó lúc chạy.",
      },
      {
        cells: ["JIT", "Dịch đoạn chạy nóng sang mã máy", "Nhanh ở hot path", "Khởi động chậm, tốn bộ nhớ"],
        why: "JIT đo xem đoạn nào chạy nóng rồi mới tối ưu đoạn đó. Xem Compiler Optimization & IR.",
      },
      ["Transpiler", "Dịch sang source ngôn ngữ khác", "Dùng lại toolchain có sẵn", "Debug qua hai lớp"],
    ],
  },
  points: [
    "Các bước của một implementation: **lexing** ra token, **parsing** ra AST, phân tích tĩnh, IR, tối ưu, sinh code (https://craftinginterpreters.com/a-map-of-the-territory.html).",
    "Bytecode CPython là chi tiết implementation, đổi giữa các phiên bản; xem bằng `dis` (https://docs.python.org/3/library/dis.html).",
  ],
  sections: [
    {
      title: "Một dòng Python trước khi chạy",
      flow: true,
      points: [
        {
          t: "**Lexer cắt source thành token**: tên, toán tử, số.",
          why: "Đây là bước đầu của mọi implementation, compiler hay interpreter đều có (https://craftinginterpreters.com/a-map-of-the-territory.html).",
        },
        {
          t: "**Parser dựng AST** theo ngữ pháp.",
          why: "AST là cây thể hiện cấu trúc câu lệnh; `ast.parse` cho xem cây này. Tree-walk interpreter dừng ở đây và chạy thẳng trên cây, nên chậm.",
        },
        {
          t: "**Compiler dịch AST ra bytecode**, cache trong `__pycache__/*.pyc`.",
          why: "`.pyc` chỉ giúp nạp nhanh hơn, không giúp chạy nhanh hơn; CPython so thời gian sửa source để biết khi nào compile lại (https://docs.python.org/3/tutorial/modules.html). Script chạy trực tiếp từ dòng lệnh không được cache.",
        },
        {
          t: "**VM chạy bytecode**; lệnh chạy nhiều được thay bằng bản chuyên biệt.",
          why: "**Specializing adaptive interpreter** từ 3.11 chuyên biệt hoá lệnh theo kiểu dữ liệu thật (https://peps.python.org/pep-0659/). **JIT copy-and-patch** từ 3.13 vẫn còn thử nghiệm (https://peps.python.org/pep-0744/). Từ 3.14, bản cài chính thức cho Windows và macOS có sẵn JIT nhưng tắt; muốn thử thì đặt `PYTHON_JIT=1`, chưa nên dùng cho production (https://docs.python.org/3/whatsnew/3.14.html).",
        },
      ],
    },
    {
      title: "Ví dụ: một dòng Python đi qua AST rồi bytecode",
      code: {
        lang: "python",
        lines: [
          "import ast",
          "import dis",
          "",
          "src = \"total = price * qty\"",
          ["print(ast.dump(ast.parse(src)))", "Module(body=[Assign(... BinOp(... op=Mult() ...))])"],
          ["code = compile(src, \"<demo>\", \"exec\")", "Compile ra code object chứa bytecode."],
          ["dis.dis(code)", "LOAD_NAME price, LOAD_NAME qty, BINARY_OP *, STORE_NAME total"],
          ["exec(code, {\"price\": 3, \"qty\": 4})", "VM chạy bytecode."],
        ],
      },
    },
  ],
  cards: [
    ["Python có compile không?", "Có. CPython compile source ra bytecode, cache trong `.pyc`, rồi VM chạy bytecode."],
    ["JIT nhanh hơn interpreter nhờ gì?", "Dịch đoạn chạy nóng sang mã máy, tối ưu theo kiểu dữ liệu thật quan sát được lúc chạy."],
    ["Vì sao JIT không giúp script chạy 1 giây?", "Code chưa kịp nóng để được dịch; thời gian đo và dịch còn cộng thêm."],
  ],
});
