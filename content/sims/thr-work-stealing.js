BK.sim({
  id: "thr-work-stealing",
  title: "Go scheduler: runnext, queue riêng, queue chung, lấy trộm",
  topics: ["thr-work-stealing"],
  scenario: "Chương trình Go chạy với GOMAXPROCS=2: P0 sinh nhiều goroutine, P1 hết việc; xem goroutine dịch chuyển giữa các queue thế nào.",
  context: "**P** là quyền chạy code Go, mỗi P có ô `runnext` và một **run queue riêng** tối đa 256 goroutine (G); ngoài ra có một **global queue** chung, có lock. P hết việc tìm theo thứ tự: queue riêng, global queue, rồi lấy trộm từ P khác (https://go.dev/src/runtime/proc.go). Theo dõi dưới mỗi node: `runnext` và số G trong queue.",
  h: 250,
  nodes: [
    { id: "p0", x: 130, y: 170, label: "P0", s: "runnext – · runq 0" },
    { id: "gq", x: 400, y: 60, label: "Global queue", w: 150, s: "0 G" },
    { id: "p1", x: 670, y: 170, label: "P1", s: "rảnh · runq 0" },
  ],
  variants: [
    {
      name: "P rảnh lấy trộm một nửa",
      steps: [
        {
          note: "G0 chạy `go f()` 8 lần; mỗi G mới vào **runnext**, G cũ trong runnext bị đẩy xuống cuối run queue.",
          set: { p0: "runnext G8 · runq G1–G7" },
          detail: "`newproc` gọi `runqput(pp, newg, true)`: G mới chiếm `runnext`, G đang ở đó bị đẩy ra queue thường (https://go.dev/src/runtime/proc.go). Sau 8 lần, G8 ở runnext, G1 tới G7 nằm trong run queue của P0, còn P1 không có gì. Tên hàm và hằng số trong sim lấy theo mã nguồn runtime mà go.dev hiển thị vào tháng 12/2026; đây là chi tiết cài đặt, có thể đổi giữa các phiên bản Go.",
        },
        {
          note: "P1 thấy queue riêng rỗng, hỏi **global queue**: cũng rỗng.",
          msgs: [["p1", "gq", "globrunqgetbatch"], ["gq", "p1", "rỗng", "err"]],
          set: { p1: "queue riêng rỗng" },
          bad: ["p1"],
          detail: "`findRunnable` xem queue riêng trước (không cần lock), rồi global queue (phải lấy `sched.lock`), rồi netpoll, cuối cùng mới đi lấy trộm.",
        },
        {
          note: "P1 **lấy trộm một nửa** run queue của P0: lấy G1–G4, chạy ngay G4.",
          msgs: [["p1", "p0", "runqsteal"], ["p0", "p1", "G1–G4", "ok"]],
          set: { p0: "runnext G8 · runq G5–G7", p1: "chạy G4 · runq G1–G3" },
          good: ["p1"],
          detail: "`runqgrab` lấy `n - n/2` G từ đầu queue, ở đây 7 − 3 = 4. P1 chạy G cuối cùng lấy được, phần còn lại vào queue riêng của P1. `stealWork` thử tối đa 4 vòng qua các P theo thứ tự ngẫu nhiên.",
        },
        {
          note: "G0 chặn khi nhận trên channel; P0 chạy **G8 trong runnext** trước mọi G trong queue.",
          set: { p0: "chạy G8 · runq G5–G7" },
          detail: "`runqget` luôn xem `runnext` trước, rồi mới lấy từ đầu queue. P1 không lấy trộm G8 vì `runnext` của P khác chỉ bị lấy trộm ở vòng thử cuối cùng và chỉ khi run queue của P đó đã rỗng; ở đây P0 vẫn còn G5–G7 (https://go.dev/src/runtime/proc.go).",
        },
        {
          note: "G8 gửi vào channel, đánh thức G0: G0 vào **runnext** của P0, chạy ngay sau G8.",
          set: { p0: "chạy G8 · runnext G0" },
          good: ["p0"],
          detail: "`goready` gọi `ready`, và `ready` gọi `runqput` với `next=true`. G0 dùng tiếp phần time slice còn lại của G8, nên cặp goroutine gửi rồi chờ nhau chạy liền như một khối, không phải xếp cuối queue (https://go.dev/src/runtime/runtime2.go).",
        },
        {
          note: "Hai P cùng có việc; P nào hết việc lại lặp: queue riêng, global queue, lấy trộm, rồi ngủ.",
          set: { p0: "chạy G0 · runq G5–G7", p1: "chạy G4 · runq G1–G3" },
          good: ["p0", "p1"],
          detail: "Không còn một queue chung mọi P phải tranh lock: phần lớn thời gian mỗi P chỉ đụng queue của mình. Lấy trộm thất bại cả 4 vòng thì M nhả P và ngủ tới khi có việc mới.",
          lesson: "Go giữ việc ở queue riêng từng P và chỉ lấy trộm một nửa queue của P khác khi rảnh, nên tải tự cân bằng mà không cần một lock chung.",
        },
      ],
    },
    {
      name: "Queue riêng đầy, tràn sang global",
      steps: [
        {
          note: "Run queue của P0 đã đủ **256 G**, G0 lại chạy `go f()`.",
          set: { p0: "runnext Gx · runq 256 (đầy)", p1: "chạy G khác · runq 0" },
          bad: ["p0"],
          detail: "Run queue của P là mảng vòng cố định `runq [256]guintptr` (https://go.dev/src/runtime/runtime2.go). G mới vào `runnext`, đẩy Gx cũ xuống queue, nhưng queue đã hết chỗ.",
        },
        {
          note: "`runqputslow` chuyển **128 G** đầu queue cùng Gx sang global queue: 129 G.",
          msgs: [["p0", "gq", "128 + 1 G", "warn"]],
          set: { p0: "runnext G mới · runq 128", gq: "129 G" },
          detail: "Chuyển một nửa queue một lần, dưới một lần lấy `sched.lock`, rẻ hơn khoá global queue cho từng G. Queue riêng còn 128 chỗ trống nên vài lần `go` sau lại không cần lock (https://go.dev/src/runtime/proc.go).",
        },
        {
          note: "P1 hết việc, lấy một **lô** từ global queue: 65 G, chạy 1, còn 64 vào queue riêng.",
          msgs: [["p1", "gq", "globrunqgetbatch"], ["gq", "p1", "65 G", "ok"]],
          set: { p1: "chạy 1 G · runq 64", gq: "64 G" },
          good: ["p1"],
          detail: "`globrunqgetbatch` tính cỡ lô là min(128, số G trong global queue, số G / GOMAXPROCS + 1) (https://go.dev/src/runtime/proc.go), nên con số phụ thuộc vào global queue và GOMAXPROCS ngay lúc gọi. Con số 65 ở đây là ví dụ minh hoạ, giả định GOMAXPROCS=2, P1 gọi trước và không ai khác đụng vào global queue: min(128, 129, 129/2 + 1) = 65. Mỗi P lấy khoảng phần chia đều, chừa việc cho P khác; lấy cả lô thì P1 không phải quay lại lock global queue cho từng G.",
        },
        {
          note: "P0 vẫn bận queue riêng, nhưng cứ **61 lượt** lập lịch lại lấy 1 G từ global queue.",
          msgs: [["gq", "p0", "1 G · lượt 61", "ok"]],
          set: { p0: "lượt 61: chạy G từ global", gq: "63 G" },
          good: ["p0"],
          detail: "`findRunnable` kiểm `pp.schedtick%61 == 0` trước khi xem queue riêng. Mã nguồn ghi rõ lý do: không có bước này, hai goroutine liên tục sinh lại nhau có thể chiếm trọn queue riêng, G ở global queue chờ mãi (https://go.dev/src/runtime/proc.go).",
        },
        {
          note: "P1 hết 64 G, lại lấy lô kế từ global queue; global queue cạn dần.",
          msgs: [["p1", "gq", "globrunqgetbatch"], ["gq", "p1", "32 G", "ok"]],
          set: { p1: "chạy 1 G · runq 31", gq: "31 G" },
          good: ["p1"],
          detail: "Cùng giả định như trên (GOMAXPROCS=2, chỉ P0 và P1 đụng vào global queue), lô lần này là min(128, 63, 63/2 + 1) = 32. Global queue là nơi gom việc dư của P quá tải, và được rút cả bởi P rảnh (lấy lô) lẫn P bận (1 G mỗi 61 lượt).",
          lesson: "Queue riêng đầy thì tràn một nửa sang global queue; P rảnh lấy theo lô, P bận vẫn xem global mỗi 61 lượt nên không G nào bị bỏ đói.",
        },
      ],
    },
  ],
});
