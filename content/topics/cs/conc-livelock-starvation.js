BK.topic({
  id: "conc-livelock-starvation",
  track: "cs",
  section: "cs-os",
  title: "Livelock, Starvation, Fairness",
  goal: "Nhận ra livelock, thread bị đói và priority inversion",
  needs: ["concurrency"],
  tldr: {
    t: "Ba lỗi \"không tiến triển\" ngoài deadlock: livelock (bận mà chẳng xong), starvation (một thread mãi chờ lượt), priority inversion (ưu tiên cao chờ thấp). **Fairness** chống đói, giảm throughput.",
    why: "Khó thấy hơn deadlock vì CPU vẫn bận hoặc hệ vẫn chạy. Lock mặc định không hứa thứ tự (https://docs.python.org/3/library/threading.html, https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/locks/ReentrantLock.html).",
  },
  story: {
    problem: "Sửa deadlock bằng \"thử lock B, không được thì nhả A thử lại ngay\": CPU 100%, không giao dịch nào xong.",
    idea: "Livelock phá bằng jitter, starvation bằng fair lock/FIFO, priority inversion bằng priority inheritance.",
    tradeoff: "Fair lock chậm hơn rõ dưới tải, jitter làm latency dao động.",
  },
  diagrams: [
    {
      src: "content/svg/conc-livelock-starvation-timelines.svg",
      caption: "Hai thread thử lại cùng nhịp nên không ai xong, còn H chờ lock của L trong khi M chiếm CPU cho tới khi L được mượn ưu tiên của H.",
      source: "https://docs.kernel.org/locking/rt-mutex.html",
    },
  ],
  table: {
    head: ["Lỗi", "CPU", "Trạng thái thread", "Dấu hiệu", "Cách phá"],
    rows: [
      {
        cells: ["Deadlock", "Thấp", "Ngủ, chờ nhau vòng tròn", "Đứng im, thread dump thấy chu trình", "Lock ordering, timeout (bài `concurrency`)"],
        why: "Cần đủ bốn điều kiện Coffman, phá một là hết. Livelock thường là **hậu quả của cách chữa deadlock** bằng thử lại.",
      },
      {
        cells: ["Livelock", "Cao", "Chạy, đổi trạng thái phản ứng nhau", "CPU bận, log lặp \"retry\"", "Jitter, thứ tự cố định, một bên nhường"],
        why: "Cùng quy tắc, cùng nhịp thì va nhau mãi. Ngẫu nhiên làm lệch nhịp nên sớm muộn một bên thắng.",
      },
      {
        cells: ["Starvation", "Bình thường", "Vài thread chờ rất lâu", "p99/max rất cao, trung bình đẹp", "Fair lock, FIFO, aging, tách pool"],
        why: "Hệ vẫn tiến nên trung bình không báo gì. Chỉ p99, max hoặc thời gian chờ lock mới lộ ra.",
      },
      {
        cells: ["Priority inversion", "Bình thường", "Cao chờ lock của thấp, trung bình chạy", "Việc ưu tiên cao nhất vẫn trễ", "Priority inheritance, priority ceiling"],
        why: "Lock không biết ai quan trọng. Thread thấp không được chạy thì không nhả lock cho thread cao.",
      },
    ],
  },
  points: [
    {
      t: "**Livelock từ tryLock**: thread 1 giữ A thử B, thread 2 ngược lại, cùng nhả, lấy lại. Hệ thống: client retry cùng khoảng cố định.",
      why: "Sửa bằng ngủ ngẫu nhiên trước khi thử lại, hoặc lock ordering. Retry storm ở bài `resilience`.",
    },
    {
      t: "**Lock không fair cho chen hàng**: thread vừa tới lấy được lock trước thread đã chờ lâu.",
      why: "Đánh thức đúng người chờ lâu nhất chậm hơn để thread đang chạy lấy luôn, nên throughput cao hơn. Go 1.9 làm `sync.Mutex` \"more fair\" (https://go.dev/doc/go1.9).",
    },
    {
      t: "**Fair lock có giá**: `new ReentrantLock(true)` ưu tiên thread chờ lâu nhất, throughput \"thường thấp hơn nhiều\", đổi lại không bị đói.",
      why: "Fair lock không làm lập lịch thread công bằng, và `tryLock()` không timeout bỏ qua fairness.",
    },
    {
      t: "**Writer bị đói trong read-write lock**: reader mới cứ vào khi đang có reader, số reader không bao giờ về 0.",
      why: "Nhiều cài đặt chặn reader mới khi có writer chờ. Xem Monitor, RW Lock, Spinlock.",
    },
    {
      t: "**Đói trong thread pool và queue**: báo cáo 10 phút chiếm hết worker, request 50 ms chờ phía sau.",
      why: "Tách pool theo loại việc (`thr-thread-pool`) và **aging**: chờ càng lâu càng được nâng ưu tiên.",
    },
    {
      t: "**Priority inheritance**: thread thấp giữ lock tạm mang ưu tiên của thread cao đang chờ, tới khi nhả lock.",
      why: "Tình huống gốc: L giữ lock, H chờ, M chiếm CPU nên L không chạy để nhả lock. Khi L mang ưu tiên của H thì M không chen được. Linux rt-mutex làm vậy (https://docs.kernel.org/locking/rt-mutex.html). POSIX có `PTHREAD_PRIO_INHERIT` và `PTHREAD_PRIO_PROTECT` (https://pubs.opengroup.org/onlinepubs/9799919799/functions/pthread_mutexattr_getprotocol.html).",
    },
    {
      t: "**Mars Pathfinder (1997)**: task thấp giữ mutex bus, task cao chờ, task trung bình chiếm CPU, watchdog reset hệ thống. Sửa bằng bật priority inheritance.",
      why: "Nguồn thứ cấp (https://www.cs.cornell.edu/courses/cs614/1999sp/papers/pathfinder.html). Backend gặp dạng tương tự: job nền bị throttle CPU giữ lock mà request quan trọng cần.",
    },
  ],
  sections: [
    {
      title: "Priority inversion diễn ra thế nào",
      flow: true,
      points: [
        {
          t: "**L (ưu tiên thấp)** lấy lock trước và đang chạy đoạn găng.",
          why: "Lock không biết thread nào quan trọng; ai tới trước thì giữ. Tới đây chưa có gì sai.",
        },
        {
          t: "**H (ưu tiên cao)** tới, cần cùng lock nên phải chờ L nhả.",
          why: "Chờ ngắn thì không sao, vì đoạn găng của L thường ngắn. Vấn đề chỉ xuất hiện khi L không được chạy tiếp.",
        },
        {
          t: "**M (ưu tiên trung bình)** không cần lock nhưng hơn L, nên chiếm CPU; H chờ theo M.",
          why: "Scheduler chạy thread ưu tiên cao nhất đang sẵn sàng, mà H đang chặn nên đó là M. L không chạy thì không nhả lock, nên H thực chất bị M chặn, dù M kém ưu tiên hơn H.",
        },
        {
          t: "**Priority inheritance**: L tạm mang ưu tiên của H, chạy xong đoạn găng, nhả lock cho H.",
          why: "Linux rt-mutex nâng ưu tiên của chủ lock lên bằng thread cao nhất đang chờ (https://docs.kernel.org/locking/rt-mutex.html). POSIX có `PTHREAD_PRIO_INHERIT` cho mutex. Mars Pathfinder năm 1997 bị watchdog reset vì đúng kịch bản này.",
        },
      ],
    },
  ],
  tips: [
    "Kể cách sửa deadlock bằng timeout hay `tryLock` thì nhắc luôn nguy cơ livelock và cách chặn.",
    {
      t: "Phân biệt bằng hai câu hỏi: CPU có bận không, có ai tiến không.",
      why: "Im lặng là deadlock; bận mà không ai tiến là livelock; vài thread mãi chờ trong khi thread khác chạy là starvation.",
    },
  ],
  related: ["deadlock"],
  cards: [
    ["Livelock khác deadlock thế nào?", "Deadlock: ngủ chờ nhau, CPU thấp. Livelock: vẫn chạy, CPU cao, không ai xong."],
    ["Starvation lộ ra ở metric nào?", "Latency p99/max hoặc thời gian chờ lock, không ở trung bình."],
    ["Priority inheritance sửa priority inversion thế nào?", "Thread giữ lock tạm mang ưu tiên của thread cao nhất đang chờ, nên thread trung bình không chen được."],
  ],
});
