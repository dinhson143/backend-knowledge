BK.sim({
  id: "addr-translate",
  title: "Address translation: TLB, page table, page fault",
  topics: ["os-virtual-memory"],
  scenario: "Chương trình truy cập địa chỉ ảo `0x7f3a2c41` (trang `0x7f3a2`, offset `0xc41`): xem bốn ca TLB hit, TLB miss, ghi lần đầu và trang nằm trong swap.",
  context: "Với trang 4 KB, 12 bit thấp (`0xc41`) là offset giữ nguyên, chỉ số trang ảo cần dịch. Đếm số lần phải đi tới RAM hay đĩa trong mỗi ca: đó là chi phí.",
  h: 470,
  nodes: [
    { id: "TLB", x: 130, y: 60, label: "TLB" },
    { id: "PT", x: 670, y: 60, label: "Page table (RAM)" },
    { id: "CPU", x: 400, y: 210, label: "CPU (đọc/ghi)" },
    { id: "RAM", x: 130, y: 350, label: "RAM: khung trang" },
    { id: "K", x: 670, y: 350, label: "Kernel" },
    { id: "D", x: 400, y: 425, label: "Swap (đĩa)", w: 110 },
  ],
  variants: [
    {
      name: "TLB hit",
      steps: [
        {
          note: "CPU tra trang ảo `0x7f3a2` trong TLB: có.",
          msgs: [["CPU", "TLB", "0x7f3a2?"], ["TLB", "CPU", "khung 0x1b07, quyền rw", "ok"]],
          set: { TLB: "hit ✓" },
          detail: "TLB so song song trong phần cứng, trả khung vật lý kèm quyền. Ghi vào trang chỉ đọc vẫn bị chặn dù TLB hit.",
        },
        {
          note: "Ghép khung + offset thành địa chỉ vật lý `0x1b07c41`, đọc dữ liệu.",
          msgs: [["CPU", "RAM", "đọc 0x1b07c41"], ["RAM", "CPU", "giá trị", "ok"]],
          set: { CPU: "xong: 1 lần đọc RAM" },
          good: ["CPU"],
          lesson: "TLB hit: dịch địa chỉ gần như miễn phí, chỉ tốn một lần đọc dữ liệu.",
          detail: "Nhờ locality, đọc liên tiếp trong cùng trang 4 KB chỉ miss TLB lần đầu.",
        },
      ],
    },
    {
      name: "TLB miss",
      steps: [
        {
          note: "TLB không có bản dịch cho `0x7f3a2`.",
          msgs: [["CPU", "TLB", "0x7f3a2?"], ["TLB", "CPU", "miss", "warn"]],
          set: { TLB: "miss" },
          detail: "Thường gặp khi truy cập rải trên vùng nhớ lớn (hash table nhiều GB, duyệt mảng theo cột) hoặc sau context switch.",
        },
        {
          note: "Phần cứng tự duyệt page table nhiều cấp (page walk): mỗi cấp tốn một lần đọc bộ nhớ.",
          msgs: [["CPU", "PT", "cấp 1 → 2 → 3 → 4"], ["PT", "CPU", "PTE: khung 0x1b07, present", "ok"]],
          set: { PT: "tối đa 4 lần đọc RAM" },
          bad: ["PT"],
          detail: "x86-64 Linux hỗ trợ page table 4 cấp (48 bit) và 5 cấp (57 bit) (https://docs.kernel.org/arch/x86/x86_64/mm.html); 4 cấp nghĩa là 4 lần đọc bộ nhớ trước khi đọc dữ liệu thật. Mục page table có thể nằm trong cache CPU nên không phải lần nào cũng chạm RAM.",
        },
        {
          note: "Nạp bản dịch vào TLB rồi đọc dữ liệu.",
          msgs: [["CPU", "TLB", "nạp mục mới"], ["CPU", "RAM", "đọc 0x1b07c41"], ["RAM", "CPU", "giá trị", "ok"]],
          set: { TLB: "có 0x7f3a2", CPU: "xong: ~5 lần đọc bộ nhớ" },
          lesson: "TLB miss đắt vì phải đi page table; huge page (2 MB) phủ vùng lớn hơn 512 lần mỗi mục nên giảm miss.",
          detail: "Lần sau đọc trong cùng trang sẽ hit. Nếu TLB đầy, một mục cũ bị đẩy ra.",
        },
      ],
    },
    {
      name: "Page fault: ghi lần đầu",
      steps: [
        {
          note: "Vừa `malloc` 1 GB rồi **ghi** vào trang chưa từng chạm: TLB miss, PTE không present.",
          msgs: [["CPU", "TLB", "0x7f3a2?"], ["TLB", "CPU", "miss", "warn"], ["CPU", "PT", "tra"], ["PT", "CPU", "không present", "err"]],
          set: { PT: "vùng hợp lệ, chưa có khung" },
          detail: "`malloc` lớn chỉ map vùng ảo, chưa cấp khung nào nên RSS chưa tăng. Chỉ **đọc** thì Linux gắn trang số 0 dùng chung, ghi mới cấp khung riêng (https://docs.kernel.org/admin-guide/mm/concepts.html).",
        },
        {
          note: "CPU báo page fault; kernel thấy địa chỉ hợp lệ, quyền đúng nên cấp một khung trống.",
          msgs: [["CPU", "K", "page fault", "warn"], ["K", "RAM", "lấy khung trống, ghi 0"], ["K", "PT", "PTE → khung 0x2c10, present", "ok"]],
          set: { K: "minor fault", RAM: "khung 0x2c10 mới", PT: "present" },
          detail: "Đây là **minor fault**: không I/O, chỉ tốn thời gian chạy handler. Địa chỉ ngoài vùng đã map hoặc sai quyền thì kernel gửi `SIGSEGV`.",
        },
        {
          note: "Kernel trả về; CPU chạy lại đúng lệnh ghi đó.",
          msgs: [["K", "CPU", "chạy lại lệnh", "ok"], ["CPU", "RAM", "ghi 42", "ok"]],
          set: { CPU: "xong (chậm hơn: có fault)", RAM: "khung 0x2c10: dirty" },
          good: ["CPU"],
          lesson: "Page fault không phải lỗi: kernel cấp RAM lười khi trang được ghi, nên RSS tăng theo trang dùng chứ không theo `malloc`.",
          detail: "Chương trình không biết có fault. Copy-on-write sau `fork` dùng cùng cơ chế: ghi vào trang chung thì fault, kernel chép trang rồi cho ghi.",
        },
      ],
    },
    {
      name: "Page fault: trang ở swap",
      steps: [
        {
          note: "Kernel đã đẩy trang này ra swap vì thiếu RAM; giờ chương trình đọc lại nó.",
          msgs: [["CPU", "TLB", "0x7f3a2?"], ["TLB", "CPU", "miss", "warn"], ["CPU", "PT", "tra"], ["PT", "CPU", "không present, ở swap", "err"]],
          set: { PT: "PTE ghi vị trí trên swap" },
          detail: "Kernel ghi vị trí trên đĩa vào chính PTE (bit present = 0) để biết đọc lại ở đâu.",
        },
        {
          note: "CPU báo page fault; nếu RAM hết khung trống, kernel đẩy một trang khác ra trước, rồi đọc trang này từ đĩa.",
          msgs: [["CPU", "K", "page fault", "warn"], ["K", "RAM", "đẩy trang khác ra"], ["K", "D", "đọc trang (I/O)"], ["D", "K", "… chờ đĩa …", "warn"]],
          set: { K: "major fault ⏳", D: "đang đọc" },
          bad: ["K", "CPU"],
          detail: "**Major fault**: thread chờ I/O; ví dụ trong OSTEP lấy RAM khoảng 100 ns và HDD khoảng 10 ms, tức một lần đọc đĩa đắt hơn khoảng 100.000 lần (https://pages.cs.wisc.edu/~remzi/OSTEP/vm-beyondphys-policy.pdf); SSD nhanh hơn HDD nhưng vẫn là I/O. Thiếu RAM kéo dài thì trang vừa đẩy ra lại bị cần ngay: thrashing.",
        },
        {
          note: "Trang về RAM, cập nhật PTE, chạy lại lệnh.",
          msgs: [["D", "RAM", "dữ liệu trang", "ok"], ["K", "PT", "present, khung 0x3a01", "ok"], ["K", "CPU", "chạy lại lệnh", "ok"]],
          set: { CPU: "xong: chậm nhiều bậc", PT: "present" },
          lesson: "Major fault làm latency tăng vọt, nên hãy theo dõi `si`/`so` trong `vmstat`, service cần latency thấp phải đủ RAM.",
          detail: "Request chạm trang bị swap chậm bất thường, nên swap lộ ra ở p99 trước khi thấy ở trung bình.",
        },
      ],
    },
  ],
});
