BK.topic({
  id: "conc-race-condition",
  track: "cs",
  section: "cs-os",
  title: "Race Condition",
  goal: "Nhận ra check-then-act và phân biệt race condition với data race",
  needs: ["thr-thread-vs-process"],
  tldr: {
    t: "**Race condition**: kết quả phụ thuộc thứ tự chạy xen kẽ. Hai dạng hay gặp: read-modify-write và check-then-act. **Data race** hẹp hơn: cùng ô nhớ, có ghi, không đồng bộ.",
    why: "Race condition là lỗi logic, data race là lỗi đồng bộ bộ nhớ (https://go.dev/ref/mem). Lock từng truy cập sửa được data race, chưa chắc sửa được race condition.",
  },
  story: {
    problem: "Hai người bấm đặt cùng ghế trong vài mili giây: cả hai thấy \"free\", ghế bán hai lần, log không lỗi.",
    idea: "Làm chuỗi kiểm tra rồi hành động **không chen ngang được**: lock trong process, UPDATE có điều kiện giữa nhiều server.",
    tradeoff: "Lock rộng thì đúng nhưng xếp hàng; lock hẹp thì nhanh nhưng dễ lọt khe.",
  },
  table: {
    head: ["Dạng", "Ví dụ", "Vì sao sai", "Sửa"],
    rows: [
      {
        cells: ["Read-modify-write", "`count += 1`", "Cùng đọc 5, cùng ghi 6: lost update", "Lock, atomic increment, Redis `INCR`"],
        why: "Python FAQ ghi `i = i+1` và `D[x] = D[x] + 1` **không** atomic, vì gồm nhiều lệnh bytecode (https://docs.python.org/3/faq/library.html).",
      },
      {
        cells: ["Check-then-act", "`if key not in cache: cache[key] = load()`", "Điều kiện đã sai lúc hành động", "Lock bao cả hai, `UPDATE … WHERE`, `SET NX`"],
        why: "Mỗi bước riêng có thể an toàn, nhưng khoảng giữa thì không. Đây là race condition **không có data race**.",
      },
      {
        cells: ["TOCTOU trên file", "`os.access` rồi `open`", "File bị đổi giữa kiểm tra và mở", "Bỏ kiểm tra, `open` rồi bắt lỗi"],
        why: "Giữa `access` và `open`, kẻ tấn công có thể thay file bằng symlink tới file khác, nên quyền đã kiểm không còn đúng với file được mở. Vì vậy access(2) cảnh báo đây là lỗ hổng bảo mật (https://man7.org/linux/man-pages/man2/access.2.html).",
      },
      {
        cells: ["Race giữa nhiều server", "Hai instance cùng trừ tiền", "Lock trong RAM không thấy process khác", "`FOR UPDATE`, optimistic lock, distributed lock"],
        why: "Không có data race nhưng race condition còn nguyên. Xem `db-isolation-anomalies` và `dist-lock`.",
      },
    ],
  },
  points: [
    {
      t: "**Một core vẫn race.** Scheduler dừng thread giữa hai lệnh máy bất kỳ (`os-context-switch`).",
      why: "Chỉ cần các bước **xen kẽ**, không cần chạy cùng lúc.",
    },
    {
      t: "**GIL không cứu được logic.** Mỗi lệnh bytecode atomic, nhưng `count += 1` hay check-then-act vẫn bị chen.",
      why: "Không chắc thì dùng mutex. Bản free-threaded (3.13+, không mặc định) thì đừng dựa vào GIL (https://docs.python.org/3/faq/library.html).",
    },
    {
      t: "**Data race nguy hiểm hơn sai một con số.** Go có data race thì mất đảm bảo \"chạy như thể tuần tự\".",
      why: "Compiler và CPU được sắp xếp lại truy cập (https://go.dev/ref/mem). Chi tiết ở `conc-memory-model`.",
    },
    {
      t: "**Bốn cách loại bỏ**: atomic hoá cả chuỗi, không chia sẻ (queue/channel), bất biến, đẩy xuống DB/Redis.",
      why: "Race cần dữ liệu chung, có ghi, truy cập đồng thời; mỗi cách bỏ một thứ (https://pkg.go.dev/sync/atomic).",
    },
    {
      t: "**Test hiếm khi bắt được.** Xanh 1.000 lần vẫn có thể sai lần 1.001 dưới tải.",
      why: "`go test -race` chỉ bắt race thực sự xảy ra, tốn 5–10 lần bộ nhớ và 2–20 lần thời gian (https://go.dev/doc/articles/race_detector).",
    },
    {
      t: "**Collection thread-safe vẫn race** với chuỗi `get` rồi `put`. Java có `putIfAbsent`, `computeIfAbsent`; Python thì lock bao cả hai bước.",
      why: "Collection chỉ hứa từng phương thức (https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/ConcurrentHashMap.html). Chọn loại ở `conc-thread-safe-collections` (sắp viết).",
    },
  ],
  sections: [
    {
      title: "Python: sai và sửa",
      table: {
        head: ["Code", "Đúng hay sai", "Vì sao"],
        rows: [
          {
            cells: ["`hits += 1` từ nhiều thread", "Sai: có thể mất lần cộng", "Nhiều lệnh bytecode"],
            why: "Mất bao nhiêu tuỳ phiên bản và tải, nên chạy thử thấy đúng không chứng minh gì.",
          },
          {
            cells: ["`with lock: hits += 1`", "Đúng trong một process", "Lock bao trọn chuỗi"],
            why: "Nhiều worker Gunicorn là nhiều process, mỗi cái một lock riêng.",
          },
          {
            cells: ["`if user_id not in sessions: sessions[user_id] = create()`", "Sai: có thể `create()` hai lần", "Check và act tách rời"],
            why: "Sửa bằng `with lock:` bao cả hai bước. Python không hứa `setdefault` atomic.",
          },
          {
            cells: ["`UPDATE seats … WHERE id = %s AND user_id IS NULL`, kiểm `rowcount == 1`", "Đúng trên nhiều server", "DB check và act trong một lệnh"],
            why: "Chỉ một câu khớp `user_id IS NULL`, câu kia cập nhật 0 dòng và biết mình thua.",
          },
        ],
      },
    },
  ],
  tips: [
    "Review thì tìm mẫu \"đọc, quyết định, ghi\" trên dữ liệu chung và hỏi: giữa đọc và ghi, ai khác có thể ghi?",
    "Bị hỏi thì phân biệt: data race là **bộ nhớ**, race condition là **logic**, kèm ví dụ check-then-act có lock từng bước.",
  ],
  related: ["redis-atomic"],
  cards: [
    ["Ví dụ race condition không có data race?", "Check-then-act mà mỗi bước có lock riêng: khe giữa hai bước vẫn bị chen."],
    ["Vì sao `count += 1` không an toàn dù có GIL?", "Gồm nhiều lệnh bytecode, thread có thể bị đổi giữa chúng."],
    ["Chặn bán ghế hai lần trên nhiều server không cần lock ở app?", "`UPDATE … WHERE user_id IS NULL` rồi kiểm số dòng cập nhật bằng 1."],
  ],
});
