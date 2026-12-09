BK.topic({
  id: "conc-thread-safe-collections",
  track: "cs",
  section: "cs-os",
  title: "Thread-safe Collections",
  goal: "Chọn concurrent map, copy-on-write hay dữ liệu immutable",
  needs: ["conc-atomic-cas"],
  tldr: {
    t: "Collection **thread-safe** chỉ bảo đảm **từng lời gọi** không làm hỏng cấu trúc. Chuỗi `get` rồi `put` vẫn race; dùng method gộp như `computeIfAbsent`, hoặc lock bao cả chuỗi.",
    why: "Mỗi method atomic riêng, nhưng khoảng giữa hai lời gọi thì không. Đây là check-then-act của `conc-race-condition`.",
  },
  story: {
    problem: "Đổi `HashMap` sang `ConcurrentHashMap`, đếm số request theo user vẫn hụt dưới tải.",
    idea: "Gộp đọc-sửa-ghi vào một lời gọi atomic của collection, hoặc đổi cấu trúc cho hợp tỉ lệ đọc/ghi.",
    tradeoff: "Concurrent collection đổi đảm bảo toàn cục (`size`, duyệt nhất quán) lấy throughput.",
  },
  diagrams: [
    {
      src: "content/svg/conc-thread-safe-collections-get-put.svg",
      caption: "Hai thread tự ghép `get` rồi `put` trên map thread-safe vẫn mất một lần đếm, còn `merge` gộp cả ba bước vào một lời gọi atomic.",
      source: "https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/ConcurrentHashMap.html",
    },
  ],
  table: {
    head: ["Cách", "Đọc", "Ghi", "Hợp khi"],
    rows: [
      {
        cells: ["Wrapper đồng bộ (`synchronizedMap`)", "Một lock chung", "Một lock chung", "Ít contention, cần đơn giản"],
        why: "Duyệt qua iterator vẫn phải tự `synchronized` trên wrapper; quên thì hành vi không xác định (https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/Collections.html).",
      },
      {
        cells: ["Concurrent map (`ConcurrentHashMap`)", "Không chặn", "Không lock cả bảng", "Nhiều thread đọc ghi nhiều key"],
        why: "Đọc chạy chồng lên ghi và thấy lần ghi đã **xong** gần nhất của key đó (https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/ConcurrentHashMap.html).",
      },
      {
        cells: ["Copy-on-write (`CopyOnWriteArrayList`)", "Không lock, duyệt trên snapshot", "Chép cả mảng", "Duyệt rất nhiều, sửa rất ít"],
        why: "Mỗi lần sửa tạo mảng mới; iterator giữ mảng cũ nên không bao giờ ném `ConcurrentModificationException` (https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/CopyOnWriteArrayList.html).",
      },
      {
        cells: ["Immutable + thay tham chiếu", "Không lock", "Tạo bản mới, CAS tham chiếu", "Cấu hình, bảng định tuyến"],
        why: "Reader luôn thấy trọn bản cũ hoặc bản mới; nhiều writer thì cần vòng CAS (`conc-atomic-cas`).",
      },
      {
        cells: ["Không chia sẻ (queue, mỗi thread một bản)", "Riêng từng thread", "Gửi qua queue rồi gộp", "Đếm, gom kết quả"],
        why: "Không có dữ liệu chung thì không có race; xem `conc-producer-consumer`.",
      },
    ],
  },
  points: [
    {
      t: "**Dùng method gộp, không tự ghép `get` + `put`.** Java: `computeIfAbsent`, `merge`, `putIfAbsent`, `replace(k, cũ, mới)`.",
      why: "`computeIfAbsent` gọi hàm đúng một lần nếu key vắng; hàm phải ngắn và không sửa map vì có thể chặn thread khác (https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/ConcurrentHashMap.html).",
    },
    {
      t: "**`size()` của concurrent map chỉ là ước lượng** khi đang có ghi đồng thời. Đừng dùng nó làm điều kiện.",
      why: "`putAll`, `clear` cũng không atomic cả khối; reader có thể thấy một nửa.",
    },
    {
      t: "**Iterator concurrent map: weakly consistent**: không ném lỗi, nhưng có thể thấy hoặc không thấy thay đổi xảy ra lúc đang duyệt.",
      why: "Muốn ảnh chụp nhất quán thì cần lock chung hoặc copy-on-write.",
    },
    {
      t: "**`ConcurrentHashMap` cấm `null`** làm key và value, nên `get` trả `null` nghĩa chắc chắn là không có key.",
      why: "Cho phép `null` thì phải gọi thêm `containsKey`, lại thành check-then-act.",
    },
    {
      t: "**Go: map thường không an toàn cho ghi đồng thời.** Dùng map + `sync.Mutex`; `sync.Map` chỉ cho hai trường hợp hẹp.",
      why: "`sync.Map` tối ưu cho key ghi một lần đọc nhiều, hoặc mỗi goroutine sửa nhóm key riêng (https://pkg.go.dev/sync).",
    },
    {
      t: "**Python: thao tác đơn trên `list`, `dict` an toàn, thao tác ghép thì không.** `d[k] = d[k] + 1`, `if lst: lst.pop()` đều race.",
      why: "Trang thread safety của bản free-threaded ghi rõ: nhiều lần truy cập và vòng lặp duyệt không bao giờ atomic (https://docs.python.org/3/builtins/threadsafety.html).",
    },
    {
      t: "**Đếm cực nóng: chia ô.** `LongAdder` trong `ConcurrentHashMap` hoặc mỗi core một bộ đếm, cộng lại khi đọc.",
      why: "Chia ô bớt contention trên một ô nhớ, đổi lại giá trị đọc chỉ gần đúng (https://pages.cs.wisc.edu/~remzi/OSTEP/threads-locks-usage.pdf).",
    },
  ],
  sections: [
    {
      title: "Python: đếm theo key có lock, duyệt trên bản sao",
      code: {
        lang: "python",
        lines: [
          "import threading",
          "",
          "def run(incr, n_threads=8, n=20000):",
          "    ts = [threading.Thread(target=incr, args=(n,)) for _ in range(n_threads)]",
          "    for t in ts: t.start()",
          "    for t in ts: t.join()",
          "",
          "counts, lock = {}, threading.Lock()",
          "",
          "def incr_safe(n):",
          "    for _ in range(n):",
          ["        with lock:", "Lock bao cả đọc và ghi: một bước không chen được."],
          "            counts[\"k\"] = counts.get(\"k\", 0) + 1",
          "",
          "run(incr_safe)",
          "assert counts[\"k\"] == 8 * 20000",
          "",
          ["snap = dict(counts)", "Duyệt trên bản sao, như trang thread safety khuyên với `dict`."],
          "for k, v in snap.items():",
          "    print(k, v)",
        ],
      },
    },
  ],
  tips: [
    "Chọn theo tỉ lệ đọc/ghi: ghi hiếm thì copy-on-write hoặc immutable, ghi nhiều thì concurrent map.",
  ],
  cards: [
    ["Vì sao `ConcurrentHashMap` vẫn có thể đếm sai?", "Code tự ghép `get` rồi `put`; giữa hai lời gọi thread khác chen vào. Dùng `merge` hoặc `computeIfAbsent`."],
    ["Copy-on-write hợp khi nào?", "Duyệt nhiều hơn sửa rất nhiều, ví dụ danh sách listener; mỗi lần sửa chép cả mảng."],
    ["Duyệt `synchronizedList` cần gì thêm?", "Tự `synchronized` trên chính list trong suốt vòng lặp; wrapper chỉ khoá từng lời gọi."],
  ],
});
