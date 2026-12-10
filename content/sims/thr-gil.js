BK.sim({
  id: "thr-gil",
  title: "GIL: thread thay phiên hay chờ I/O chồng lên nhau",
  topics: ["thr-gil"],
  scenario: "Hai thread Python trên bản CPython mặc định (có GIL) chạy cùng lúc; xem ai giữ GIL ở từng thời điểm khi việc là tính toán và khi việc là chờ I/O.",
  context: "**GIL** (Global Interpreter Lock) là lock của CPython chỉ cho một thread chạy bytecode Python tại một thời điểm (https://docs.python.org/3/glossary.html#term-global-interpreter-lock). Thread muốn chạy code Python phải giữ GIL; theo dõi dòng trạng thái dưới node GIL để biết ai đang giữ nó.",
  h: 320,
  variants: [
    {
      name: "CPU-bound: thay phiên giữ GIL",
      nodes: [
        { id: "T1", x: 110, y: 160, label: "Thread 1", s: "sẵn sàng" },
        { id: "T2", x: 690, y: 160, label: "Thread 2", s: "sẵn sàng" },
        { id: "GIL", x: 400, y: 45, label: "GIL", s: "trống" },
        { id: "OS", x: 400, y: 265, label: "OS scheduler", w: 150 },
      ],
      steps: [
        {
          note: "Thread 1 giữ GIL và chạy vòng lặp Python thuần; Thread 2 xin GIL và phải chờ.",
          msgs: [["T1", "GIL", "giành GIL", "ok"], ["T2", "GIL", "xin GIL", "warn"]],
          set: { T1: "giữ GIL · chạy", T2: "chờ GIL", GIL: "chủ: Thread 1" },
          detail: "Vòng lặp như `while n: n -= 1` là bytecode Python nên cần GIL suốt thời gian chạy. Docs threading ghi: do GIL, \"only one thread can execute Python code at once\" (https://docs.python.org/3/library/threading.html).",
        },
        {
          note: "Hết **switch interval** (mặc định 5 ms), Thread 1 bị yêu cầu nhả GIL.",
          msgs: [["GIL", "T1", "hết lượt: nhả GIL", "warn"], ["T1", "GIL", "nhả GIL"]],
          set: { T1: "chờ GIL", GIL: "trống" },
          detail: "Switch interval là độ dài lý tưởng của một lượt chạy, xem bằng `sys.getswitchinterval()` và đổi bằng `sys.setswitchinterval()` (https://docs.python.org/3/library/sys.html#sys.setswitchinterval). Mặc định là 5 ms từ Python 3.2 (https://docs.python.org/3/whatsnew/3.2.html#multi-threading); chạy thử trên CPython 3.14.6 hàm này vẫn trả `0.005` giây. Nhờ vậy một thread tính nặng không giữ GIL mãi.",
        },
        {
          note: "Hệ điều hành chọn thread chạy tiếp, lần này là Thread 2.",
          msgs: [["OS", "T2", "chọn Thread 2", "ok"]],
          set: { OS: "chọn Thread 2" },
          detail: "Docs ghi rõ: thread nào được chạy khi hết lượt là quyết định của hệ điều hành, \"the interpreter doesn't have its own scheduler\" (https://docs.python.org/3/library/sys.html#sys.setswitchinterval). Vì vậy Thread 1 cũng có thể được chọn lại.",
        },
        {
          note: "Thread 2 giữ GIL và chạy; Thread 1 quay sang chờ.",
          msgs: [["T2", "GIL", "giành GIL", "ok"], ["T1", "GIL", "xin GIL", "warn"]],
          set: { T2: "giữ GIL · chạy", T1: "chờ GIL", GIL: "chủ: Thread 2", OS: "" },
          detail: "Hai thread là thread hệ điều hành thật và có thể nằm trên hai core khác nhau, nhưng tại mỗi thời điểm chỉ một thread chạy bytecode. Core còn lại ngồi chờ GIL.",
        },
        {
          note: "Thread 2 gọi một hàm C chạy lâu không nhả GIL, nên quá 5 ms vẫn chưa đổi lượt.",
          msgs: [["GIL", "T2", "hết lượt: nhả GIL", "warn"]],
          set: { T2: "hàm C dài · giữ GIL", T1: "đứng chờ", GIL: "kẹt ở Thread 2" },
          bad: ["T1", "GIL"],
          detail: "Switch interval chỉ là độ dài lý tưởng: docs ghi lượt thực tế \"can be higher, especially if long-running internal functions or methods are used\" (https://docs.python.org/3/library/sys.html#sys.setswitchinterval). Ngược lại, extension như `hashlib`, `zlib` chủ động nhả GIL khi tính nặng (https://docs.python.org/3/glossary.html#term-global-interpreter-lock).",
        },
        {
          note: "Cộng lại, 4 thread tính toán chạy gần như tuần tự: 0,69 s so với 0,71 s khi chạy lần lượt.",
          set: { T1: "xong", T2: "xong", GIL: "luôn chỉ 1 chủ" },
          bad: ["GIL"],
          detail: "Đây là số đo khi tự chạy khối code của bài trên một máy Windows 16 core với CPython 3.14.6, chỉ để minh hoạ và sẽ khác theo máy: 4 thread mất 0,69 s, chạy lần lượt mất 0,71 s, còn 4 process mất 0,41 s. Docs khuyên dùng `multiprocessing` hoặc `ProcessPoolExecutor` để tận dụng nhiều core (https://docs.python.org/3/library/threading.html).",
          lesson: "Với code Python thuần CPU-bound, thread chỉ thay phiên nhau giữ GIL nên không nhanh hơn; cần process, thư viện C nhả GIL, hoặc bản CPython free-threaded (build không có GIL).",
        },
      ],
    },
    {
      name: "I/O-bound: nhả GIL khi chờ",
      nodes: [
        { id: "T1", x: 110, y: 160, label: "Thread 1", s: "sẵn sàng" },
        { id: "T2", x: 690, y: 160, label: "Thread 2", s: "sẵn sàng" },
        { id: "GIL", x: 400, y: 45, label: "GIL", s: "trống" },
        { id: "Net", x: 400, y: 265, label: "Socket / Disk", w: 150, s: "rảnh" },
      ],
      steps: [
        {
          note: "Thread 1 giữ GIL để chạy code Python dựng request rồi gửi qua socket.",
          msgs: [["T1", "GIL", "giành GIL", "ok"], ["T1", "Net", "gửi request"]],
          set: { T1: "giữ GIL · gửi", GIL: "chủ: Thread 1", T2: "chờ GIL", Net: "request 1" },
          detail: "Dựng request, gọi hàm `send` là code Python nên vẫn cần GIL. Phần tốn thời gian là chờ server trả lời, không phải phần này.",
        },
        {
          note: "Thread 1 **nhả GIL** ngay khi bắt đầu chờ phản hồi.",
          msgs: [["T1", "GIL", "nhả GIL (chờ I/O)", "ok"]],
          set: { T1: "chờ socket · không GIL", GIL: "trống" },
          good: ["T1"],
          detail: "Glossary ghi \"the GIL is always released when doing I/O\" (https://docs.python.org/3/glossary.html#term-global-interpreter-lock). Thread đang chờ không chạy bytecode nên không cần giữ lock.",
        },
        {
          note: "Thread 2 giành GIL ngay, gửi request của nó rồi cũng nhả GIL để chờ.",
          msgs: [["T2", "GIL", "giành GIL", "ok"], ["T2", "Net", "gửi request"], ["T2", "GIL", "nhả GIL (chờ I/O)", "ok"]],
          set: { T2: "chờ socket · không GIL", GIL: "trống", Net: "request 1, 2" },
          detail: "Thread 2 không phải đợi Thread 1 nhận xong phản hồi, chỉ đợi đoạn ngắn Thread 1 cần GIL để gửi.",
        },
        {
          note: "Cả hai thread cùng chờ I/O, thời gian chờ **chồng lên nhau**.",
          set: { Net: "2 request đang chờ", GIL: "trống · CPU rảnh" },
          good: ["Net"],
          detail: "Lúc này không thread nào giữ GIL. Mạng hoặc đĩa xử lý hai request song song, nên tổng thời gian gần bằng thời gian chờ dài nhất chứ không phải tổng các lần chờ.",
        },
        {
          note: "Phản hồi về Thread 1; nó giành lại GIL để chạy code xử lý kết quả.",
          msgs: [["Net", "T1", "response 1", "ok"], ["T1", "GIL", "giành GIL", "ok"]],
          set: { T1: "giữ GIL · xử lý", GIL: "chủ: Thread 1", Net: "request 2" },
          detail: "Parse dữ liệu trả về là code Python nên cần GIL lại. Nếu phản hồi của Thread 2 về đúng lúc này, Thread 2 chỉ chờ một đoạn ngắn.",
        },
        {
          note: "Phản hồi về Thread 2; nó lấy GIL sau khi Thread 1 xong, và cả hai kết thúc gần như cùng lúc.",
          msgs: [["T1", "GIL", "nhả GIL"], ["Net", "T2", "response 2", "ok"], ["T2", "GIL", "giành GIL", "ok"]],
          set: { T1: "xong", T2: "xong", GIL: "trống", Net: "rảnh" },
          good: ["T1", "T2"],
          detail: "Khi tự chạy khối code của bài (số minh hoạ, tuỳ máy), 4 thread, mỗi thread `time.sleep(0.5)`, mất khoảng 0,50 s thay vì 2 s. Docs threading ghi thread vẫn là mô hình phù hợp \"to run multiple I/O-bound tasks simultaneously\" (https://docs.python.org/3/library/threading.html).",
          lesson: "Thread nhả GIL trong lúc chờ I/O nên các lần chờ chồng lên nhau; multithreading vẫn có ích cho việc I/O-bound dù có GIL.",
        },
      ],
    },
  ],
});
