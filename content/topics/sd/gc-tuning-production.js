BK.topic({
  id: "gc-tuning-production",
  track: "sd",
  section: "sd-core",
  title: "Đọc GC log và tinh chỉnh GC",
  goal: "Đọc GC log để biết GC có gây p99 xấu không, rồi đổi đúng một núm chỉnh",
  needs: ["code-memory-gc", "prod-profiling", "prod-leak-hunting"],
  tldr: {
    t: "Chỉnh GC bắt đầu bằng **GC log**. Đọc bốn số: **tốc độ cấp phát**, tần suất GC, pause, **live heap sau GC**; gọi tên triệu chứng rồi đổi một núm trên canary.",
    why: "Mỗi núm GC đổi một tài nguyên lấy tài nguyên khác: Theo tài liệu Go, tăng `GOGC` gấp đôi thì bộ nhớ dôi ra gấp đôi, còn CPU cho GC giảm khoảng một nửa (https://go.dev/doc/gc-guide). G1 cũng vậy: muốn throughput cao hơn thì phải nới mục tiêu pause hoặc cho heap lớn hơn (https://docs.oracle.com/en/java/javase/21/gctuning/garbage-first-garbage-collector-tuning.html). Không có số đo thì không biết mình đang thiếu tài nguyên nào.",
  },
  story: {
    problem: "Vài phút một lần, p99 của API vọt lên 800 ms. Đội đoán GC, thêm năm cờ JVM; p99 đỡ một hôm rồi tệ hơn.",
    idea: "Bật GC log, đặt các lần pause cạnh gai (spike) p99 để xác nhận nghi ngờ, rồi chỉnh theo triệu chứng đọc được trong log.",
    tradeoff: "Mỗi lần chỉ đổi một núm và chờ đủ tải thật, nên chậm hơn đoán mò nhưng biết chắc núm nào có tác dụng.",
  },
  diagrams: [
    {
      src: "content/svg/gc-tuning-production.svg",
      caption: "Quy trình chỉnh GC: bật log, đọc bốn số, đặt cạnh p99, gọi tên triệu chứng, đổi một núm trên canary rồi so trước và sau; live heap tăng mãi là leak, không phải việc của GC.",
      source: "https://docs.oracle.com/en/java/javase/21/gctuning/garbage-first-garbage-collector-tuning.html",
    },
  ],
  sections: [
    {
      title: "Quy trình chỉnh GC trên service đang chạy",
      intro: "Sáu bước khớp với số trên hình. Ba bước đầu chỉ đo; chưa gọi tên được triệu chứng thì chưa đổi cờ nào.",
      flow: true,
      points: [
        {
          t: "**Bật GC log** — mỗi runtime có cờ riêng; ghi ra file có xoay vòng để log không đầy đĩa.",
          why: "JVM từ JDK 9 dùng unified logging (https://openjdk.org/jeps/271): `-Xlog:gc*` thay cho `PrintGCDetails` cũ, ghi ra file và mặc định xoay vòng 5 file, mỗi file khoảng 20 MB (https://docs.oracle.com/en/java/javase/21/docs/specs/man/java.html). Go bật bằng `GODEBUG=gctrace=1`, in một dòng mỗi chu kỳ ra stderr (https://pkg.go.dev/runtime). Node dùng `--trace-gc`, hoặc bật và tắt lúc đang chạy bằng `v8.setFlagsFromString` (https://nodejs.org/en/learn/diagnostics/memory/using-gc-traces).",
        },
        {
          t: "**Rút ra bốn số** — tốc độ cấp phát, tần suất GC, pause p99 và max, live heap sau GC.",
          why: "Tốc độ cấp phát (allocation rate) là số byte app tạo mỗi giây; nó quyết định GC phải chạy dày cỡ nào. Live heap sau GC là phần còn sống, tức sàn bộ nhớ mà không núm GC nào hạ được. Go in cả ba mốc heap trong một dòng: lúc bắt đầu GC, lúc kết thúc, và phần sống (https://pkg.go.dev/runtime).",
        },
        {
          t: "**Đặt pause cạnh gai p99** — gai latency phải trùng thời điểm GC thì mới đổ cho GC.",
          why: "Nếu gai p99 không trùng pause nào, nguyên nhân nằm ở chỗ khác như lock, I/O hay CPU throttle, và chỉnh GC chỉ tốn công. Khi GC không phải thủ phạm, bài Production Profiling chỉ cách tìm điểm nóng. Log cần có timestamp (với `-Xlog`, thêm decoration `uptime` hoặc `time`) để ghép được với metric latency.",
        },
        {
          t: "**Gọi tên triệu chứng** — pause dài, GC chạy dày, hay live heap tăng mãi; mỗi loại có núm riêng.",
          why: "Ba triệu chứng cần ba cách sửa ngược nhau: pause dài cần đổi collector hoặc mục tiêu pause, GC dày cần ít rác hơn hoặc heap rộng hơn, còn live heap tăng mãi là leak. Tăng heap cho một leak chỉ làm OOM đến muộn hơn.",
        },
        {
          t: "**Đổi đúng một núm trên canary** — phần còn lại của fleet giữ cấu hình cũ làm nhóm đối chứng.",
          why: "Đổi nhiều cờ một lúc thì không biết cờ nào có tác dụng, và hai cờ có thể triệt tiêu nhau. Canary nhận traffic thật cùng lúc với nhóm cũ, nên khác biệt giữa hai nhóm không đến từ giờ cao điểm.",
        },
        {
          t: "**So trước và sau** — p99, phần CPU dành cho GC, và RSS so với memory limit của container.",
          why: "Mọi núm đều đổi tài nguyên này lấy tài nguyên kia, nên chỉ nhìn p99 dễ bỏ sót cái giá: heap to hơn làm RSS sát limit và pod bị OOM kill. Chưa đạt thì quay lại bước hai với số đo mới.",
        },
      ],
    },
    {
      title: "Bật GC log trên từng runtime",
      code: {
        lang: "bash",
        lines: [
          ["java -Xlog:gc*:file=/var/log/app/gc-%p.log:time,uptime,level,tags:filecount=5,filesize=20M -jar app.jar", "JVM: %p là PID; xoay vòng 5 file, mỗi file khoảng 20 MB"],
          ["java -Xlog:async -Xlog:gc*:file=gc.log ...", "JVM: ghi log qua thread riêng, không chặn GC khi đĩa chậm"],
          ["GODEBUG=gctrace=1 ./server 2>> gc.log", "Go: một dòng mỗi chu kỳ GC, in ra stderr"],
          ["node --trace-gc server.js", "Node: in mọi sự kiện GC ra console"],
        ],
      },
    },
    {
      title: "Đọc bốn số từ log của từng runtime",
      table: {
        head: ["Số cần đọc", "JVM (`-Xlog:gc*`)", "Go (`gctrace`)", "Node (`--trace-gc`)"],
        rows: [
          {
            cells: ["Pause", "Số ms ở cuối mỗi dòng `Pause Young` hoặc `Pause Full`.", "Số thứ nhất và thứ ba trong cụm `#+#+# ms clock` (hai pha STW).", "Số ms sau cụm heap, ví dụ `0.5 / 0.0 ms`."],
            why: "Go chia chu kỳ thành ba pha: sweep termination (STW), mark và scan chạy đồng thời với app, rồi mark termination (STW), nên số giữa không phải pause. Cột `#%` là phần trăm thời gian cho GC kể từ lúc process chạy (https://pkg.go.dev/runtime). Node ghi loại GC trước số heap: `Scavenge` dọn new space, `Mark-sweep` dọn old space (https://nodejs.org/en/learn/diagnostics/memory/using-gc-traces).",
          },
          {
            cells: ["Live heap sau GC", "Số sau mũi tên, ví dụ `391M->114M`, ở lần GC mixed hoặc Full.", "Số thứ ba trong cụm `#->#-># MB`.", "Số sau mũi tên ở dòng dọn old space."],
            why: "Go ghi ba số: heap lúc bắt đầu GC, lúc kết thúc, và live heap (https://pkg.go.dev/runtime). G1 chỉ dọn old generation ở lần GC mixed hoặc Full, nên số sau GC young còn lẫn rác cũ (https://docs.oracle.com/en/java/javase/21/gctuning/garbage-first-garbage-collector-tuning.html). Node 24 ghi lần dọn old space là `Mark-Compact`; tài liệu Node gọi nó là mark-sweep (https://nodejs.org/en/learn/diagnostics/memory/using-gc-traces).",
          },
          {
            cells: ["Tần suất GC", "Đếm dòng `Pause Young` mỗi phút.", "Số `gc #` tăng bao nhiêu mỗi phút.", "Đếm dòng `Scavenge` mỗi phút."],
            why: "GC young chạy mỗi khi vùng dành cho object mới đầy, nên tần suất của nó tỉ lệ thuận với tốc độ cấp phát. Hai service cùng live heap nhưng tốc độ cấp phát khác nhau sẽ có tần suất GC khác hẳn.",
          },
          {
            cells: ["Tốc độ cấp phát", "Heap trước GC này trừ heap sau GC trước, chia cho khoảng thời gian.", "Mức tăng mỗi giây của metric cộng dồn `/gc/heap/allocs:bytes`.", "Tính như JVM, từ heap used trước và sau hai lần GC liền nhau."],
            why: "Giữa hai lần GC, mọi byte heap tăng thêm đều là cấp phát mới, nên hiệu đó chia thời gian là tốc độ cấp phát. Dòng log JVM `Pause Young (G1 Evacuation Pause) 391M->114M(508M) 13.075ms` cho heap trước, sau và pause (https://docs.oracle.com/en/java/javase/21/gctuning/garbage-collector-implementation1.html). Go có sẵn tổng cộng dồn số byte app cấp phát trong `runtime/metrics` (https://pkg.go.dev/runtime/metrics).",
          },
        ],
      },
    },
  ],
  table: {
    head: ["Triệu chứng đọc được", "Nguyên nhân thường gặp", "Núm chỉnh"],
    rows: [
      {
        cells: ["G1 có pause dài lặp lại, trùng gai p99", "Mục tiêu pause không hợp với tải.", "Hạ `-XX:MaxGCPauseMillis`, hoặc thử ZGC."],
        why: "`MaxGCPauseMillis` của G1 mặc định 200 ms và chỉ là mục tiêu mềm (https://docs.oracle.com/en/java/javase/21/docs/specs/man/java.html). ZGC làm phần việc nặng đồng thời với app, pause dưới một millisecond bất kể heap lớn cỡ nào (https://docs.oracle.com/en/java/javase/21/gctuning/z-garbage-collector2.html).",
      },
      {
        cells: ["Log G1 có `Pause Full (G1 Compaction Pause)`", "Old generation đầy trước khi marking xong.", "Tăng heap, tăng `ConcGCThreads`, hoặc chỉnh IHOP."],
        why: "Full GC thường đi sau các lần GC có `(Evacuation Failure)`, tức không còn chỗ để chép object sống. IHOP (Initiating Heap Occupancy Percent) là ngưỡng chiếm dụng heap để bắt đầu marking; bắt đầu sớm hơn thì marking kịp xong (https://docs.oracle.com/en/java/javase/21/gctuning/garbage-first-garbage-collector-tuning.html).",
      },
      {
        cells: ["Nhiều humongous region, Full GC khi heap chưa đầy", "Không còn dãy region liền nhau đủ chỗ cho object lớn.", "Tăng `-XX:G1HeapRegionSize` hoặc giảm object lớn."],
        why: "G1 gọi object từ nửa region trở lên là humongous và cấp cho nó một dãy region liền nhau (https://docs.oracle.com/en/java/javase/21/gctuning/garbage-first-g1-garbage-collector1.html). Log `gc+heap=info` in `Humongous regions: X->Y` để đếm chúng (https://docs.oracle.com/en/java/javase/21/gctuning/garbage-first-garbage-collector-tuning.html).",
      },
      {
        cells: ["ZGC: thread của app phải đứng chờ GC dọn xong mới cấp phát được", "Heap thiếu chỗ trống cho cấp phát trong lúc GC chạy.", "Tăng `-Xmx` để có headroom."],
        why: "ZGC chạy đồng thời với app, nên heap phải chứa live set cộng chỗ cho cấp phát mới trong lúc GC làm việc; thiếu chỗ thì app dừng chờ GC thu hồi bộ nhớ. `-XX:SoftMaxHeapSize` giữ heap thường ngày nhỏ hơn nhưng vẫn cho vượt tới `-Xmx` để tránh phải chờ. Oracle gọi `-Xmx` là núm quan trọng nhất của ZGC; headroom cần bao nhiêu phụ thuộc tốc độ cấp phát và live set (https://docs.oracle.com/en/java/javase/21/gctuning/z-garbage-collector2.html).",
      },
      {
        cells: ["GC chạy dày, live heap nhỏ và ổn định", "App tạo quá nhiều object sống ngắn.", "Giảm tốc độ cấp phát, hoặc tăng heap hay `GOGC`."],
        why: "Go gợi ý dùng view `alloc_space` của heap profile vì nó tương ứng trực tiếp với tốc độ cấp phát (https://go.dev/doc/gc-guide). Tăng `GOGC` cũng được nhưng trả bằng bộ nhớ, nên kiểm RSS so với limit trước.",
      },
      {
        cells: ["Live heap sau GC tăng mãi, không chững lại", "Leak: code vẫn giữ tham chiếu tới object không còn dùng.", "Không chỉnh GC; so hai heap snapshot."],
        why: "GC chỉ dọn object không còn với tới, nên không núm nào hạ được live heap đang bị giữ. Quy trình tìm chỗ giữ tham chiếu nằm ở bài Săn memory leak trên production.",
      },
    ],
  },
  points: [
    {
      t: "**`GOMEMLIMIT` sát live heap làm GC chạy liên tục**; runtime giới hạn GC khoảng 50% CPU nên app chậm tối đa gấp đôi.",
      why: "Khi live heap gần chạm limit, GC chạy hết chu kỳ này tới chu kỳ khác mà không giải phóng được bao nhiêu; Go gọi đó là thrashing. Giới hạn 50% tính trên cửa sổ `2 * GOMAXPROCS` CPU-giây, nên limit là trần mềm và Go có thể vượt nó (https://go.dev/doc/gc-guide).",
    },
    {
      t: "**Go: pause STW ngắn, nhưng latency vẫn tăng vì GC**; tốc độ cấp phát cao bắt goroutine của app phải phụ GC.",
      why: "Go liệt kê các nguồn latency: pause STW ngắn giữa các pha, GC lấy 25% CPU trong lúc mark, goroutine phụ GC (assist) khi cấp phát nhanh, và goroutine bị dừng để quét root. Các nguồn này hiện trong execution trace (https://go.dev/doc/gc-guide).",
    },
    {
      t: "**G1: đừng cố định young generation bằng `-Xmn` hay `NewRatio`**; làm vậy gần như tắt cơ chế giữ mục tiêu pause.",
      why: "G1 đạt mục tiêu pause chủ yếu bằng cách co giãn kích thước young generation giữa các lần GC. Cố định nó bằng một giá trị thì G1 mất công cụ chính đó (https://docs.oracle.com/en/java/javase/21/gctuning/garbage-first-garbage-collector-tuning.html).",
    },
    {
      t: "**Pause dài do môi trường** — log có `Sys` cao, hoặc `Real` lớn hơn hẳn `User` cộng `Sys`.",
      why: "Log `gc+cpu=info` ghi `User`, `Sys`, `Real` cho mỗi pause. `Sys` cao thường do JVM xin hoặc trả bộ nhớ cho OS, hoặc Transparent Huge Pages; đặt `-Xms` bằng `-Xmx` và `-XX:+AlwaysPreTouch` để dồn việc đó về lúc khởi động. `Real` lớn hơn tổng hai số kia nghĩa là JVM không được cấp đủ CPU (https://docs.oracle.com/en/java/javase/21/gctuning/garbage-first-garbage-collector-tuning.html).",
    },
    {
      t: "**Ghi GC log đồng bộ lên đĩa chậm có thể kéo dài pause**; dùng `-Xlog:async` hoặc đĩa riêng cho log.",
      why: "Mặc định JVM ghi log ngay tại chỗ gọi. Với `-Xlog:async`, một thread riêng xả buffer ra file và lệnh ghi không bao giờ chặn; buffer đầy thì message mới bị bỏ (https://docs.oracle.com/en/java/javase/21/docs/specs/man/java.html). Oracle cũng khuyên tách đĩa log khỏi đĩa có tác vụ nền nặng I/O.",
    },
    {
      t: "**Node gần trần old space thì GC ngày càng dày**; đặt rõ `--max-old-space-size` thấp hơn memory limit của container.",
      why: "Khi bộ nhớ dùng tiến gần trần old space, V8 dành nhiều thời gian hơn cho GC để cố giải phóng (https://nodejs.org/api/cli.html). `--max-old-space-size-percentage` đặt trần theo phần trăm bộ nhớ hệ thống khả dụng. Chừa chỗ cho phần ngoài heap V8: object C++ gắn với JavaScript và vùng nhớ của `ArrayBuffer`, `Buffer` (https://nodejs.org/api/process.html).",
    },
    {
      t: "**JVM trong container mặc định lấy 25% memory limit làm heap tối đa**; heap nhỏ làm GC dày dù máy còn RAM.",
      why: "`-XX:MaxRAMPercentage` mặc định 25 (https://docs.oracle.com/en/java/javase/21/docs/specs/man/java.html). Cách đặt heap khớp limit và chừa phần ngoài heap: xem Rightsizing Pod trên Kubernetes.",
    },
  ],
  tips: [
    "Hỏi \"p99 tăng định kỳ, nghi GC\" thì nói thứ tự: GC log, đối chiếu thời điểm, triệu chứng, một núm trên canary.",
    {
      t: "Nói rõ ZGC generational có từ JDK 21 và là chế độ duy nhất từ JDK 24.",
      why: "JDK 21 cần thêm `-XX:+ZGenerational` (https://openjdk.org/jeps/439); JDK 23 đặt generational làm mặc định (https://openjdk.org/jeps/474); JDK 24 bỏ hẳn chế độ non-generational (https://openjdk.org/jeps/490).",
    },
  ],
  cards: [
    ["Dòng gctrace có `12->14->6 MB`. Số nào là live heap?", "Số thứ ba, 6 MB: phần còn sống sau GC. Hai số đầu là heap lúc bắt đầu và lúc kết thúc GC."],
    ["Live heap ổn định nhưng GC chạy mấy chục lần mỗi giây. Chỉnh gì trước?", "Giảm tốc độ cấp phát ở điểm nóng, hoặc cho heap rộng hơn (`GOGC`, `-Xmx`) nếu RSS còn xa limit."],
    ["Vì sao đặt `GOMEMLIMIT` sát live heap lại làm service chậm?", "GC chạy liên tục mà không dọn được bao nhiêu; runtime chặn GC ở khoảng 50% CPU nên app chậm tới gấp đôi."],
  ],
});
