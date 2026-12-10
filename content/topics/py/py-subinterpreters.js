BK.topic({
  id: "py-subinterpreters",
  track: "py",
  section: "py-concurrency",
  title: "Subinterpreters (PEP 734)",
  goal: "Chọn giữa thread, process và subinterpreter khi cần chạy song song trong Python",
  needs: ["py-threading-multiprocessing"],
  tldr: {
    t: "**Subinterpreter** là nhiều interpreter Python trong một process, cô lập như process nhưng nhẹ hơn. Python 3.14 thêm `concurrent.interpreters` và `InterpreterPoolExecutor`; mỗi cái có GIL riêng nên song song thật.",
    why: "Docs ví von: cô lập của process, hiệu quả của thread (https://docs.python.org/3/whatsnew/3.14.html).",
  },
  story: {
    problem: "Việc nặng CPU không chạy song song bằng thread vì GIL, còn process tốn bộ nhớ và chi phí khởi tạo.",
    idea: "Mỗi interpreter có GIL, module và biến riêng nhưng nằm trong cùng process, nên chạy song song trên nhiều core.",
    tradeoff: "Chia sẻ dữ liệu bị hạn chế, nhiều extension trên PyPI chưa tương thích, và khởi tạo chưa được tối ưu.",
  },
  diagrams: [
    {
      src: "content/svg/py-subinterpreters-isolation.svg",
      caption: "Thread dùng chung module và một GIL; subinterpreter cô lập trong một process với GIL riêng, chia sẻ qua Queue; process cô lập hoàn toàn.",
      source: "https://docs.python.org/3/library/concurrent.interpreters.html",
    },
  ],
  table: {
    head: ["Tiêu chí", "Thread", "Subinterpreter", "Process"],
    rows: [
      {
        cells: ["Trạng thái chung", "Chung hết", "Cô lập, chia sẻ có kiểm soát", "Cô lập hoàn toàn"],
        why: "Thread trong một interpreter dùng chung `sys.modules`, class, hàm; interpreter thì có bản riêng (https://peps.python.org/pep-0734/).",
      },
      ["GIL", "Một GIL chung", "Mỗi interpreter một GIL", "Mỗi process một GIL"],
      ["Chi phí", "Thấp", "Giữa", "Cao nhất"],
    ],
  },
  points: [
    {
      t: "**Mới dùng được từ Python 3.14** — CPython chạy nhiều interpreter trong một process hơn 20 năm, nhưng trước đó chỉ qua C-API.",
      why: "PEP 734 (https://peps.python.org/pep-0734/) mở nó cho code Python. PEP 684 (3.12) cho mỗi interpreter GIL riêng, nên hai interpreter chạy song song trên hai core.",
    },
    {
      t: "**Cô lập**: mỗi interpreter có module, class và biến riêng; ngay cả class định nghĩa giống nhau cũng thành bản riêng.",
      why: "Cô lập theo PEP 734 (https://peps.python.org/pep-0734/). Docs cảnh báo đây không phải ranh giới bảo mật: đừng dùng khi các phần không được thấy dữ liệu của nhau (https://docs.python.org/3/library/concurrent.interpreters.html).",
    },
    "**Chạy mã**: `create()` tạo interpreter; `exec()` chạy chuỗi mã; `call()` gọi hàm trong thread hiện tại; `call_in_thread()` trong thread mới. Không tự sinh thread (https://docs.python.org/3/library/concurrent.interpreters.html).",
    {
      t: "**Chia sẻ dữ liệu**: mặc định đối tượng được copy bằng pickle, nên đối tượng đổi được sẽ không đồng bộ.",
      why: "Chỉ `memoryview` và `Queue` chia sẻ dữ liệu đổi được. Không chia sẻ mặc định là cốt lõi của cô lập; Queue là kênh chính để truyền việc và kết quả (https://docs.python.org/3/library/concurrent.interpreters.html).",
    },
    {
      t: "**`InterpreterPoolExecutor`** (3.14) là `ThreadPoolExecutor` mà mỗi thread chạy trong interpreter riêng; callable, đối số và kết quả được pickle.",
      why: "Dùng giống `ProcessPoolExecutor` nhưng không tạo process; `chunksize` của `map` không có tác dụng (https://docs.python.org/3/library/concurrent.futures.html).",
    },
    "**Giới hạn ghi ở bản 3.14**: khởi tạo chưa tối ưu, tốn bộ nhớ, ít cách chia sẻ, nhiều extension PyPI chưa tương thích (stdlib tương thích) (https://docs.python.org/3/whatsnew/3.14.html).",
    "**Không có trên WASI hoặc WebAssembly** (https://docs.python.org/3/library/concurrent.interpreters.html); `sys.implementation.supports_isolated_interpreters` báo implementation Python có hỗ trợ không (https://peps.python.org/pep-0734/).",
  ],
  sections: [
    {
      title: "Ví dụ: interpreter phụ, Queue và pool (Python 3.14)",
      code: {
        lang: "python",
        lines: [
            "from concurrent import interpreters",
            "from concurrent.futures import InterpreterPoolExecutor",
            "",
            "def worker(q):",
            "    q.put(\"xong\")",
            "",
            "def square(x):",
            "    return x * x",
            "",
            "if __name__ == \"__main__\":",
            "    interp = interpreters.create()",
            ["    interp.exec(\"counter = 41\")", "Chạy mã trong interpreter khác; biến chỉ tồn tại ở đó."],
            "    interp.exec(\"counter += 1\")",
            ["    assert \"counter\" not in globals()", "Interpreter chính không thấy biến của interpreter phụ."],
            "",
            ["    queue = interpreters.create_queue()", "Queue là cách chia sẻ dữ liệu chính, ngoài memoryview."],
            "    t = interp.call_in_thread(worker, queue)",
            "    assert queue.get() == \"xong\"",
            "    t.join()",
            "    interp.close()",
            "",
            ["    with InterpreterPoolExecutor(max_workers=2) as pool:", "Mỗi worker thread có interpreter và GIL riêng."],
            "        assert list(pool.map(square, range(5))) == [0, 1, 4, 9, 16]",
            "    print(\"ok\")",
        ],
      },
    },
  ],
  tips: [
    "Việc CPU-bound mà cần chia dữ liệu lớn qua lại thì tính cả chi phí pickle trước khi chọn.",
  ],
  cards: [
    ["Subinterpreter khác thread và process ở đâu?", "Cô lập module và biến như process nhưng trong một process, có GIL riêng nên chạy song song như thread nhiều core."],
    ["Chia sẻ dữ liệu giữa interpreter thế nào?", "Copy bằng pickle theo mặc định; `Queue` và `memoryview` là hai kiểu chia sẻ dữ liệu đổi được."],
    ["`InterpreterPoolExecutor` là gì?", "Pool thread mà mỗi thread có interpreter riêng; hàm, đối số và kết quả phải pickle được."],
  ],
});
