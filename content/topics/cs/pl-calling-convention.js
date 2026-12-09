BK.topic({
  id: "pl-calling-convention",
  track: "cs",
  section: "cs-lang",
  title: "Calling Convention & Stack Frame",
  goal: "Đọc được stack frame và biết vì sao profiler cần frame pointer để dựng call stack",
  needs: ["os-memory-layout", "pl-linking-loading"],
  tldr: {
    t: "**Calling convention** quy định tham số đi qua thanh ghi nào và thanh ghi nào phải giữ nguyên qua lời gọi. Mỗi lời gọi dựng một **stack frame** chứa return address và biến cục bộ.",
    why: "Code do nhiều compiler và thư viện tạo ra gọi nhau được vì cùng theo một ABI (Application Binary Interface). Linux x86-64 theo psABI của System V (https://gitlab.com/x86-psabis/x86-64-abi); Windows x64 có quy ước riêng (https://learn.microsoft.com/en-us/cpp/build/x64-calling-convention).",
  },
  story: {
    problem: "Flame graph của `perf` đứt quãng, hoặc gọi hàm C qua FFI làm hỏng bộ nhớ mà không báo lỗi.",
    idea: "Mọi hàm theo cùng luật đặt tham số, giữ thanh ghi và dựng frame, nên debugger và profiler đi ngược được chuỗi lời gọi.",
    tradeoff: "Bỏ frame pointer cho thêm một thanh ghi và bớt lệnh, nhưng unwind stack phải dựa vào bảng phụ, chậm và dễ sai hơn.",
  },
  diagrams: [
    {
      src: "content/svg/pl-calling-convention-stack-frame.svg",
      caption: "Frame của callee có return address ở `8(%rbp)` và `rbp` cũ ở `0(%rbp)`, nên các `rbp` cũ nối thành chuỗi cho profiler đi ngược call stack.",
      source: "https://gitlab.com/x86-psabis/x86-64-abi",
    },
  ],
  table: {
    head: ["Khía cạnh", "System V x86-64 (Linux)", "Windows x64"],
    rows: [
      {
        cells: ["Tham số nguyên và con trỏ", "Sáu thanh ghi đầu: `rdi`, `rsi`, `rdx`, `rcx`, `r8`, `r9`.", "Bốn thanh ghi đầu: `rcx`, `rdx`, `r8`, `r9`."],
        why: "Tham số dư đi qua stack. Tham số float dùng `xmm0` tới `xmm7` ở System V (https://gitlab.com/x86-psabis/x86-64-abi), còn Windows dùng `xmm0` tới `xmm3` theo đúng vị trí tham số (https://learn.microsoft.com/en-us/cpp/build/x64-calling-convention).",
      },
      {
        cells: ["Giá trị trả về", "`rax`, thêm `rdx` nếu cần; float ở `xmm0`.", "`rax`; float và vector ở `xmm0`."],
        why: "Struct quá lớn thì caller cấp vùng nhớ và truyền địa chỉ như tham số ẩn đầu tiên (`rdi` ở System V, `rcx` ở Windows). Callee trả lại chính địa chỉ đó trong `rax`.",
      },
      {
        cells: ["Callee-saved: hàm được gọi phải giữ", "`rbx`, `rbp`, `r12` tới `r15`, cùng `rsp`.", "`rbx`, `rbp`, `rdi`, `rsi`, `rsp`, `r12` tới `r15`, `xmm6` tới `xmm15`."],
        why: "Thanh ghi còn lại là caller-saved: callee được ghi đè tự do. Caller muốn giữ giá trị qua lời gọi thì tự lưu vào frame của mình. Chú ý `rdi` và `rsi` thuộc callee ở System V nhưng phải giữ ở Windows.",
      },
      {
        cells: ["Vùng stack đặc biệt", "**Red zone** 128 byte ngay dưới `rsp`.", "**Shadow space** đủ chỗ cho bốn tham số thanh ghi (32 byte)."],
        why: "Signal và interrupt handler không được ghi vào red zone, nên leaf function dùng nó làm cả frame mà không chỉnh `rsp`. Ở Windows, caller luôn cấp shadow space cho bốn tham số, kể cả khi callee nhận ít hơn; callee dùng nó để lưu tham số thanh ghi khi cần.",
      },
      {
        cells: ["Căn lề stack", "16 byte ngay trước lệnh `call`.", "16 byte ở mọi chỗ ngoài prolog và epilog."],
        why: "Sau `call`, `rsp` trỏ vào return address và `rsp + 8` là bội số của 16 (https://gitlab.com/x86-psabis/x86-64-abi). Leaf function ở Windows được miễn luật này.",
      },
    ],
  },
  sections: [
    {
      title: "Một lời gọi hàm trên Linux x86-64",
      intro: "Năm bước dưới đây dựng rồi gỡ một frame có frame pointer. Bỏ frame pointer thì bước 3 biến mất.",
      flow: true,
      points: [
        {
          t: "**Caller đặt tham số** — sáu tham số nguyên đầu vào thanh ghi, phần dư ghi lên stack, `rsp` căn 16 byte.",
          why: "Bảng thanh ghi của psABI gán `rdi` cho tham số thứ nhất tới `r9` cho tham số thứ sáu (https://gitlab.com/x86-psabis/x86-64-abi). Tham số trên stack nằm ở `16(%rbp)` trở lên khi nhìn từ frame của callee.",
        },
        {
          t: "**`call` lưu return address** — CPU đẩy địa chỉ lệnh kế tiếp lên stack rồi nhảy vào hàm.",
          why: "Lệnh `ret` cuối hàm lấy lại địa chỉ này để quay về. Ghi tràn buffer trên stack có thể đè lên nó và đổi nơi hàm quay về. Xem Memory Safety & Undefined Behavior.",
        },
        {
          t: "**Prolog dựng frame** — `push %rbp` rồi `mov %rsp, %rbp`: `rbp` thành mốc cố định của frame.",
          why: "Trong hình stack frame của psABI, `0(%rbp)` là `rbp` cũ của caller và `8(%rbp)` là return address. Các `rbp` cũ nối các frame thành danh sách liên kết, nên profiler đọc lần lượt là ra cả call stack.",
        },
        {
          t: "**Cấp chỗ cục bộ** — trừ `rsp` để chứa biến cục bộ và thanh ghi callee-saved mà hàm định dùng.",
          why: "Hàm phải lưu `rbx`, `r12` tới `r15` trước khi ghi đè và khôi phục trước khi trả về. Leaf function có thể đặt dữ liệu tạm trong red zone thay vì trừ `rsp`.",
        },
        {
          t: "**Epilog và `ret`** — khôi phục thanh ghi đã lưu, trả `rsp` và `rbp` về như cũ, rồi `ret` về caller.",
          why: "Kết quả đã nằm sẵn trong `rax` hoặc `xmm0` trước khi `ret`. Caller tiếp tục chạy với `rsp` đúng như trước lệnh `call`.",
        },
      ],
    },
  ],
  points: [
    {
      t: "**GCC bỏ frame pointer từ `-O1`**: `rbp` thành thanh ghi thường để code nhanh hơn một chút.",
      why: "`-fomit-frame-pointer` bật mặc định ở `-O1` trở lên (https://gcc.gnu.org/onlinedocs/gcc/Optimize-Options.html). psABI ghi cách này bớt hai lệnh ở prolog và epilog, thêm một thanh ghi đa dụng.",
    },
    {
      t: "**`perf record --call-graph`** có ba cách unwind: `fp` mặc định, `dwarf`, `lbr`; binary bỏ frame pointer thì `fp` cho call graph sai.",
      why: "Tài liệu `perf` khuyên dùng `dwarf` cho binary bỏ frame pointer (https://man7.org/linux/man-pages/man1/perf-record.1.html). Chế độ `dwarf` chép 8192 byte stack mỗi mẫu theo mặc định, nên tốn CPU và dung lượng hơn `fp`.",
    },
    {
      t: "**Fedora 38 bật lại frame pointer** cho package C/C++ để `perf` và tracer eBPF dựng call stack rẻ và tin cậy.",
      why: "Cờ mặc định thêm `-fno-omit-frame-pointer` và `-mno-omit-leaf-frame-pointer` (https://fedoraproject.org/wiki/Changes/fno-omit-frame-pointer). Đo của đề xuất: build kernel bằng GCC chậm 2,4%, Blender khoảng 2%, CPython 1 tới 10%, Redis và openssl không đáng kể.",
    },
    {
      t: "**Windows x64 unwind bằng bảng**: mỗi hàm không phải leaf có dữ liệu `pdata` và `xdata` mô tả cách gỡ frame.",
      why: "Prolog và epilog bị giới hạn chặt để bảng mô tả được việc unwind ở bất kỳ lệnh nào; exception handler dùng bảng này (https://learn.microsoft.com/en-us/cpp/build/x64-calling-convention). Leaf function không cần bảng vì unwind chỉ là giả lập `ret`.",
    },
    {
      t: "**Go 1.17 truyền tham số qua thanh ghi** trên amd64 thay vì qua stack: nhanh khoảng 5%, binary nhỏ khoảng 2%.",
      why: "Áp cho `linux/amd64`, `darwin/amd64`, `windows/amd64` (https://go.dev/doc/go1.17). Stack trace khi panic in từng tham số, nhưng giá trị chỉ nằm trong thanh ghi có thể không chính xác.",
    },
    {
      t: "**FFI phải khai đúng chữ ký**: Python `ctypes` mặc định coi hàm C trả `int` và không kiểm số tham số khi thiếu `argtypes`.",
      why: "`ctypes` không tự biết calling convention hay chữ ký của hàm; gọi sai có thể hỏng bộ nhớ hoặc làm Python crash (https://docs.python.org/3/library/ctypes.html). Hàm trả con trỏ 64 bit mà không đặt `restype` thì kết quả bị đọc như `int`.",
    },
  ],
  tips: [
    "Flame graph đứt đoạn: kiểm binary có frame pointer không, rồi đổi sang `perf record --call-graph dwarf`.",
  ],
  cards: [
    ["Caller-saved khác callee-saved thế nào?", "Callee-saved thì hàm được gọi phải khôi phục trước khi trả về. Caller-saved thì callee được ghi đè; caller tự lưu nếu cần."],
    ["Vì sao bỏ frame pointer làm profiler khó dựng call stack?", "Không còn chuỗi `rbp` cũ nối các frame, nên profiler phải dùng bảng DWARF hoặc phần cứng như LBR để unwind."],
    ["Red zone là gì?", "128 byte dưới `rsp` trên System V x86-64 mà handler không được ghi; leaf function dùng làm frame không cần chỉnh `rsp`."],
  ],
});
