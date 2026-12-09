BK.topic({
  id: "conc-parallelism-amdahl",
  track: "cs",
  section: "cs-os",
  title: "Concurrency, Parallelism & Amdahl",
  goal: "Ước lượng tăng tốc khi thêm core bằng định luật Amdahl",
  needs: ["thr-io-vs-cpu-bound"],
  tldr: {
    t: "**Concurrency** là cấu trúc chương trình thành nhiều việc độc lập; **parallelism** là chạy cùng lúc trên nhiều core. Định luật Amdahl: phần tuần tự quyết định trần tăng tốc.",
    why: "Thêm vô hạn core thì phần song song về 0, còn phần tuần tự nguyên vẹn. Tăng tốc tối đa là 1 chia phần tuần tự (https://cvw.cac.cornell.edu/parallel/efficiency/amdahls-law).",
  },
  story: {
    problem: "Job batch chạy 8 core mất 10 phút; mua máy 64 core, chỉ còn 6 phút.",
    idea: "Đo phần tuần tự trước (đọc input, gộp kết quả, lock chung), rồi mới tính có đáng thêm core.",
    tradeoff: "Cắt phần tuần tự thường phải đổi thiết kế, khó hơn nhiều so với thêm máy.",
  },
  diagrams: [
    {
      src: "content/svg/conc-parallelism-amdahl.svg",
      caption: "Đường tăng tốc Amdahl với p = 50, 90, 95, 99% đều tiến sát trần 1/(1 − p) khi thêm core nhưng không bao giờ vượt.",
      source: "https://cvw.cac.cornell.edu/parallel/efficiency/amdahls-law",
    },
  ],
  table: {
    head: ["Phần song song p", "8 core", "64 core", "Vô hạn core"],
    rows: [
      { cells: ["50%", "1,8×", "2,0×", "2×"], why: "Công thức: S(N) = 1 / ((1 − p) + p/N). Nửa chương trình tuần tự thì không bao giờ quá 2×." },
      { cells: ["90%", "4,7×", "8,8×", "10×"], why: "10% tuần tự đã đủ để 64 core chỉ nhanh chưa tới 9 lần." },
      { cells: ["95%", "5,9×", "15,4×", "20×"], why: "Từ 8 lên 64 core (gấp 8) chỉ nhanh thêm khoảng 2,6 lần." },
      { cells: ["99%", "7,5×", "39,3×", "100×"], why: "Chỉ phần song song rất lớn mới đáng dùng nhiều core." },
    ],
  },
  points: [
    {
      t: "**Concurrency không cần nhiều core**, parallelism thì cần. Event loop một thread có concurrency, không có parallelism.",
      why: "Go tự gọi là ngôn ngữ concurrent, không phải parallel: goroutine là cách cấu trúc, chạy song song hay không do số core (https://go.dev/doc/effective_go).",
    },
    {
      t: "**Phần tuần tự ẩn**: lock chung, ghi vào một file, đọc input bằng một thread, bước gộp kết quả, khởi động process.",
      why: "Lock chung là phần tuần tự: mọi core xếp hàng qua nó. Càng nhiều CPU, cấu trúc dùng chung có lock càng chậm (https://pages.cs.wisc.edu/~remzi/OSTEP/cpu-sched-multi.pdf).",
    },
    {
      t: "**Thực tế còn tệ hơn Amdahl.** Thêm core thêm chi phí: đồng bộ, cache line nhảy giữa core, chia việc và gom kết quả.",
      why: "Amdahl giả định phần song song chia đều không tốn gì. Đo thật thì đường tăng tốc có thể đi ngang, thậm chí đi xuống khi thêm core.",
    },
    {
      t: "**Gustafson nhìn ngược lại**: có thêm core thì người ta làm bài lớn hơn, nên tăng tốc giới hạn chủ yếu bởi số core.",
      why: "Amdahl giữ cỡ bài cố định; Gustafson giữ thời gian cố định và tăng cỡ bài (https://cvw.cac.cornell.edu/parallel/efficiency/amdahls-law).",
    },
    {
      t: "**Python: thread không cho parallelism với việc CPU-bound** trên bản build có GIL; dùng `ProcessPoolExecutor`.",
      why: "Process có interpreter riêng nên chạy được trên nhiều core; giá là chi phí gửi dữ liệu giữa process (https://docs.python.org/3/library/concurrent.futures.html). Xem GIL & Free-threading.",
    },
    {
      t: "**Đặt số worker CPU-bound bằng số core process được dùng**, không phải số core của cả máy.",
      why: "Go mặc định `GOMAXPROCS` theo số CPU logic, CPU affinity và, trên Linux từ Go 1.25, quota cgroup (https://pkg.go.dev/runtime). Python 3.13+ có `os.process_cpu_count()`, nhỏ hơn số core máy khi bị giới hạn CPU affinity, và là số worker mặc định của `ProcessPoolExecutor` (https://docs.python.org/3/library/os.html).",
    },
  ],
  sections: [
    {
      title: "Tính trần tăng tốc",
      code: {
        lang: "python",
        lines: [
          "def amdahl(p, n):",
          ["    return 1 / ((1 - p) + p / n)", "p: phần chạy song song được, n: số core."],
          "",
          "def needed_parallel(target, n):",
          ["    return (1 - 1 / target) / (1 - 1 / n)", "Giải ngược: muốn nhanh `target` lần trên n core thì p phải bao nhiêu."],
          "",
          "assert round(amdahl(0.95, 8), 1) == 5.9",
          "assert round(amdahl(0.95, 64), 1) == 15.4",
          "assert amdahl(0.5, 10**9) < 2",
          ["p = needed_parallel(32, 64)", "Muốn 32× trên 64 core cần hơn 98% chạy song song."],
          "assert 0.98 < p < 0.99",
          "for p in (0.5, 0.9, 0.95, 0.99):",
          "    print(p, [round(amdahl(p, n), 1) for n in (8, 64)])",
        ],
      },
    },
  ],
  tips: [
    "Bị hỏi \"gấp đôi core có nhanh gấp đôi không?\" thì hỏi lại phần tuần tự bao nhiêu, rồi tính bằng công thức Amdahl.",
    "Ở mức hệ thống cũng vậy: một database chung hay một lock phân tán là phần tuần tự của cả cụm máy.",
  ],
  cards: [
    ["Concurrency khác parallelism thế nào?", "Concurrency là cấu trúc nhiều việc xen kẽ; parallelism là chạy cùng lúc trên nhiều core. Có cái này không chắc có cái kia."],
    ["90% chạy song song thì tăng tốc tối đa bao nhiêu?", "10 lần, dù thêm bao nhiêu core: 1 / 0,1."],
    ["Vì sao đo thật thường kém hơn Amdahl?", "Thêm core thêm chi phí đồng bộ, cache line qua lại giữa core, chia và gom việc."],
  ],
});
