BK.sim({
  id: "ctx-switch",
  title: "Context switch giữa hai thread",
  topics: ["os-context-switch", "thr-green-threads"],
  scenario: "Một CPU, hai thread: A đang tính toán, B chờ dữ liệu socket; xem kernel chuyển CPU khi hết time slice, khi chờ I/O, rồi so với chuyển sang process khác.",
  context: "Kernel chuyển CPU theo hai kiểu: **involuntary** (timer ngắt, bị giành CPU) và **voluntary** (task tự nhường vì phải chờ). Theo dõi dòng dưới CPU (ai đang chạy, cache và TLB đang chứa dữ liệu của ai) và hàng Ready dưới Kernel (các task sẵn sàng chạy, chờ tới lượt). Chi phí ẩn nằm ở chỗ cache và TLB vẫn chứa dữ liệu của task cũ, nên task mới chạy chậm lúc đầu.",
  nodes: [
    { id: "A", x: 110, y: 70, label: "Thread A", s: "running" },
    { id: "B", x: 110, y: 230, label: "Thread B", s: "blocked: chờ socket" },
    { id: "CPU", x: 420, y: 70, label: "CPU core", s: "chạy A · cache: A" },
    { id: "K", x: 420, y: 230, label: "Kernel", s: "ready: —" },
    { id: "NIC", x: 700, y: 230, label: "Card mạng" },
    { id: "P", x: 700, y: 70, label: "Process khác", s: "ready" },
  ],
  variants: [
    {
      name: "Hai thread cùng process",
      steps: [
        {
          note: "Card mạng ngắt báo dữ liệu tới socket của B, kernel đưa B vào hàng Ready.",
          msgs: [["NIC", "K", "interrupt: có gói tin"], ["K", "B", "đánh thức", "ok"]],
          set: { B: "ready", K: "ready: B" },
          detail: "B chỉ chuyển từ Blocked sang Ready, chưa chạy. A giữ CPU tới khi hết time slice hoặc tự nhường.",
        },
        {
          note: "A hết time slice, timer interrupt đưa CPU vào kernel.",
          msgs: [["CPU", "K", "timer interrupt", "warn"]],
          set: { A: "bị ngắt", CPU: "trong kernel" },
          detail: "Phần cứng tự lưu một phần thanh ghi của A lên kernel stack và vào kernel mode. Không có timer, một vòng lặp vô tận sẽ giữ CPU mãi.",
        },
        {
          note: "Scheduler chọn B, lưu thanh ghi, PC, stack pointer của A rồi nạp của B.",
          msgs: [["K", "A", "lưu context A"], ["K", "B", "nạp context B", "ok"]],
          set: { A: "ready (involuntary)", B: "running", K: "ready: A", CPU: "chạy B · cache: vẫn A" },
          detail: "Context switch **involuntary**: A không muốn dừng. Cùng process nên **không đổi bảng trang** và TLB vẫn đúng cho B, nhưng cache vẫn chứa dữ liệu của A.",
        },
        {
          note: "B đọc dữ liệu socket và cache miss vì lần đầu chạm dữ liệu này.",
          msgs: [["B", "CPU", "đọc buffer, xử lý"]],
          set: { CPU: "chạy B · cache: A → B" },
          bad: ["CPU"],
          detail: "B phải kéo dữ liệu từ RAM vào cache, nên chạy chậm trong những micro giây đầu. Chi phí này không nằm trong con số \"context switch mất bao lâu\".",
        },
        {
          note: "B gửi phản hồi rồi gọi `read()` chờ request kế tiếp: chưa có dữ liệu, B tự nhường CPU.",
          msgs: [["B", "K", "read() → chờ"], ["K", "A", "nạp context A", "ok"]],
          set: { B: "blocked (voluntary)", A: "running", K: "ready: —", CPU: "chạy A · cache: lẫn A, B" },
          good: ["A"],
          lesson: "Chi phí trực tiếp của context switch nhỏ, còn chi phí lớn là cache và TLB lạnh mà task vừa được chạy phải làm ấm lại.",
          detail: "Context switch **voluntary**: B hết việc, A quay lại và cũng chịu miss vì B đã thay một phần cache. Server có hàng nghìn thread chờ I/O có thể lặp vòng này rất nhiều lần mỗi giây. Đếm số lần switch của cả máy bằng `vmstat` (cột `cs`), của từng process bằng `voluntary_ctxt_switches` và `nonvoluntary_ctxt_switches` trong `/proc/<pid>/status` (https://man7.org/linux/man-pages/man5/proc_pid_status.5.html).",
        },
      ],
    },
    {
      name: "Sang process khác",
      steps: [
        {
          note: "A hết time slice; scheduler chọn một process khác.",
          msgs: [["CPU", "K", "timer interrupt", "warn"], ["K", "A", "lưu context A"]],
          set: { A: "ready", CPU: "trong kernel", K: "ready: A" },
          detail: "Lưu thanh ghi giống hệt trường hợp hai thread, khác biệt nằm ở bước sau.",
        },
        {
          note: "Nạp context của process mới **và đổi bảng trang**.",
          msgs: [["K", "P", "nạp context + đổi page table", "ok"]],
          set: { P: "running", CPU: "chạy P · TLB: bản dịch của A" },
          detail: "P có không gian địa chỉ riêng nên bản dịch trong TLB của A vô nghĩa với nó. Cách đơn giản là xoá TLB; phần cứng có ASID (x86 gọi là PCID) gắn nhãn không gian địa chỉ vào từng mục để khỏi xoá.",
        },
        {
          note: "P chạy: TLB miss, cache miss liên tiếp tới khi ấm lại.",
          msgs: [["P", "CPU", "truy cập bộ nhớ"], ["CPU", "K", "TLB miss → đi page table", "warn"]],
          set: { CPU: "chạy P · TLB + cache lạnh" },
          bad: ["CPU"],
          lesson: "Đổi process đắt hơn đổi thread vì phải đổi bảng trang và chịu TLB lạnh, còn đổi coroutine rẻ nhất vì không cần vào kernel.",
          detail: "Mỗi TLB miss phải đi qua page table trong RAM, thêm vài lần truy cập bộ nhớ cho một lệnh đọc. Vì vậy nhiều process đổi CPU liên tục chạy kém hơn cùng số thread, và kém xa event loop hay goroutine.",
        },
      ],
    },
  ],
});
