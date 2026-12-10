BK.topic({
  id: "deterministic-simulation-testing",
  track: "sd",
  section: "sd-core",
  title: "Deterministic Simulation & Jepsen",
  goal: "Tìm bug concurrency và consistency bằng simulation có seed và kiểm history kiểu Jepsen",
  needs: ["chaos-engineering", "linearizability"],
  tldr: {
    t: "**Deterministic simulation testing** chạy cả cluster trong một process với clock, network, disk giả; mọi lựa chọn ngẫu nhiên đi từ **seed**. **Jepsen** tiêm lỗi vào hệ thật rồi kiểm history với consistency model.",
    why: "FoundationDB mô phỏng cả cluster trong một process single-thread, và determinism cho phép lặp lại hoàn hảo một lần chạy (https://apple.github.io/foundationdb/testing.html). Jepsen ghi lúc bắt đầu và kết thúc của mỗi thao tác, rồi checker phân tích history đó (https://github.com/jepsen-io/jepsen). Hai cách bổ sung nhau: simulation tìm bug sớm trong code, Jepsen kiểm bản build thật.",
  },
  story: {
    problem: "Bug mất dữ liệu chỉ xuất hiện khi partition đúng lúc leader đổi, một lần trong vài nghìn lần chạy, không tái hiện được.",
    idea: "Cho mọi nguồn bất định đi qua một seed để lặp lại đúng lần chạy hỏng, và kiểm kết quả bằng checker thay vì mắt.",
    tradeoff: "Code phải tách I/O và thời gian ra sau abstraction; checker có thể hết bộ nhớ hoặc bỏ sót anomaly.",
  },
  diagrams: [
    {
      src: "content/svg/deterministic-simulation-testing-jepsen.svg",
      caption: "Một vòng Jepsen: control node dựng cluster, generator sinh thao tác, nemesis tiêm lỗi, history ghi lại rồi checker kiểm.",
      source: "https://github.com/jepsen-io/jepsen",
    },
  ],
  table: {
    head: ["Cách", "Chạy gì", "Tái hiện bug", "Tìm được"],
    rows: [
      {
        cells: ["Deterministic simulation", "Code thật trong một process, I/O giả.", "Cùng seed và commit cho cùng lần chạy.", "Bug logic và concurrency rất hiếm."],
        why: "TigerBeetle VOPR chỉ cần seed và Git commit để phát lại đúng lần chạy hỏng (https://github.com/tigerbeetle/tigerbeetle/blob/main/docs/internals/vopr.md). Đổi lại, simulation chỉ thấy lỗi mà mô hình giả của nó tạo ra được.",
      },
      {
        cells: ["Jepsen", "Bản build thật trên nhiều node thật.", "Không chắc; dựa vào history đã ghi.", "Vi phạm consistency của hệ đã deploy."],
        why: "Jepsen là chương trình Clojure chạy trên control node, dùng SSH dựng các DB node (https://github.com/jepsen-io/jepsen). Suy ra: vì kiểm bản build thật như hộp đen, nó chạm được cả lỗi cấu hình, thư viện và hệ điều hành.",
      },
      {
        cells: ["Chaos engineering", "Production hoặc staging với traffic thật.", "Không phải mục tiêu; đo bằng metric steady state.", "Điểm yếu resilience ở tầng hệ thống."],
        why: "Chaos engineering đo metric khách thấy chứ không kiểm từng thao tác có đúng consistency model không. Xem Chaos Engineering & Fault Injection.",
      },
    ],
  },
  sections: [
    {
      title: "Làm code chạy deterministic",
      intro: "Simulation chỉ lặp lại được khi mọi nguồn bất định bị thay bằng bản giả điều khiển bởi seed.",
      table: {
        head: ["Nguồn bất định", "Thay bằng"],
        rows: [
          {
            cells: ["Clock và timer", "Clock giả do simulator điều khiển, tua nhanh được thời gian."],
            why: "TigerBeetle stub clock, network và disk, nên VOPR tăng tốc thời gian tuỳ ý (https://github.com/tigerbeetle/tigerbeetle/blob/main/docs/internals/vopr.md). Trang safety của TigerBeetle ghi tốc độ khoảng 1000 lần thời gian thật (https://docs.tigerbeetle.com/concepts/safety/).",
          },
          {
            cells: ["Network", "Hàng message giả có thể trễ, đảo thứ tự, mất hoặc bị partition."],
            why: "VOPR có thể drop và reorder packet, partition network (https://github.com/tigerbeetle/tigerbeetle/blob/main/docs/internals/vopr.md). FoundationDB thêm swizzle-clogging: nghẽn lần lượt kết nối của một tập node ngẫu nhiên rồi gỡ theo thứ tự ngẫu nhiên (https://apple.github.io/foundationdb/testing.html).",
          },
          {
            cells: ["Disk", "Storage giả có thể chậm, đầy hoặc trả dữ liệu hỏng."],
            why: "VOPR làm hỏng lần đọc và ghi đĩa (https://github.com/tigerbeetle/tigerbeetle/blob/main/docs/internals/vopr.md). FoundationDB mô phỏng hiệu năng đĩa và khả năng ổ đầy (https://apple.github.io/foundationdb/testing.html).",
          },
          {
            cells: ["Thread scheduling và random", "Một luồng event loop; mọi số ngẫu nhiên lấy từ PRNG khởi tạo bằng seed."],
            why: "FoundationDB chạy simulation trong một process single-thread (https://apple.github.io/foundationdb/testing.html). Seed còn quyết định tham số tiêm lỗi, nên mỗi seed là một kịch bản lỗi khác (https://github.com/tigerbeetle/tigerbeetle/blob/main/docs/internals/vopr.md).",
          },
        ],
      },
    },
    {
      title: "Seed tìm ra lost update",
      intro: "Hai client cùng đọc rồi ghi `x + 1`; mạng giả giao message theo thứ tự do seed chọn. Chạy bằng Python 3.",
      code: {
        lang: "python",
        lines: [
          "import random",
          "",
          ["def run(seed):", "mỗi seed là một kịch bản"],
          ["    rng = random.Random(seed)", "nguồn ngẫu nhiên duy nhất"],
          "    x = 0",
          ["    inbox = [(\"a\", \"read\"), (\"b\", \"read\")]", "mạng giả"],
          "    seen = {}",
          "    while inbox:",
          ["        client, op = inbox.pop(rng.randrange(len(inbox)))", "seed chọn message giao trước"],
          "        if op == \"read\":",
          "            seen[client] = x",
          "            inbox.append((client, \"write\"))",
          "        else:",
          "            x = seen[client] + 1",
          "    return x",
          "",
          "for seed in range(100):",
          "    if run(seed) != 2:",
          ["        print(\"lost update, seed =\", seed)", "in: seed = 1"],
          ["        assert run(seed) == run(seed)", "cùng seed, cùng kết quả"],
          "        break",
        ],
      },
    },
    {
      title: "Một vòng Jepsen test",
      flow: true,
      points: [
        {
          t: "**Dựng cluster** — control node SSH vào các DB node, cài và khởi động bản build cần kiểm.",
          why: "Mỗi test có phần `os` và `db` dạng plug-in để cài đặt hệ cần kiểm trên các DB node (https://github.com/jepsen-io/jepsen).",
        },
        {
          t: "**Sinh thao tác đồng thời** — generator đưa read, write, CAS hoặc transaction cho nhiều process.",
          why: "Mỗi process thực hiện thao tác qua client riêng của nó (https://github.com/jepsen-io/jepsen). Workload list-append ghi phần tử duy nhất vào list, nên một lần đọc lộ ra thứ tự các lần ghi (https://github.com/jepsen-io/elle).",
        },
        {
          t: "**Tiêm lỗi bằng nemesis** — partition, đổi clock, kill process trong lúc client vẫn chạy.",
          why: "Nemesis là client đặc biệt không gắn với node nào. Ví dụ `partition-random-halves` chia mạng thành hai nửa ngẫu nhiên khi nhận `:start` và nối lại khi nhận `:stop` (https://github.com/jepsen-io/jepsen/blob/main/doc/tutorial/05-nemesis.md).",
        },
        {
          t: "**Ghi history** — mỗi thao tác có lúc bắt đầu, lúc kết thúc và kết quả ok, fail hoặc chưa rõ.",
          why: "Checker của Jepsen hiểu thao tác bị crash có thể đã hoặc chưa xảy ra; chỉ trả `:fail` khi biết chắc thao tác không xảy ra (https://github.com/jepsen-io/jepsen/blob/main/doc/tutorial/05-nemesis.md). Knossos gọi kết quả chưa rõ là `info`, ví dụ khi timeout (https://github.com/jepsen-io/knossos). Suy ra: ghi nhầm thành fail làm checker suy luận trên giả định sai.",
        },
        {
          t: "**Chạy checker** — Knossos kiểm linearizability, Elle kiểm anomaly của transaction isolation.",
          why: "Knossos tìm cách chứng minh history không linearizable với một model như register hay mutex (https://github.com/jepsen-io/knossos). Elle tìm các anomaly G0, G1, G2 theo định nghĩa của Adya (https://github.com/jepsen-io/elle). Các model consistency xem Linearizability & Consistency Models.",
        },
      ],
    },
  ],
  points: [
    {
      t: "**Checker có giới hạn**: Knossos có thể trả `:unknown` khi hết bộ nhớ; Elle có thể bỏ sót anomaly.",
      why: "Elle không complete vì kết quả transaction có thể không quan sát được, và vì kiểm serializability là NP-complete nên Elle chỉ suy luận trong thời gian tuyến tính hoặc log-tuyến tính (https://github.com/jepsen-io/elle). Knossos ghi `:unknown` nghĩa là không phân tích xong, ví dụ do hết bộ nhớ (https://github.com/jepsen-io/knossos). Giữ history ngắn và nhiều lần chạy.",
    },
    {
      t: "**Simulation cần chạy rất nhiều seed**: bug hiếm chỉ lộ ra sau hàng nghìn kịch bản.",
      why: "FoundationDB chạy hàng chục nghìn simulation mỗi đêm (https://apple.github.io/foundationdb/testing.html). TigerBeetle chạy VOPR liên tục trên 1024 core (https://docs.tigerbeetle.com/concepts/safety/).",
    },
    {
      t: "**I/O và thời gian phải qua abstraction** để simulator thay được; codebase gọi thẳng clock, socket thì khó thêm sau.",
      why: "Suy luận từ cách VOPR stub clock, network và disk: code gọi thẳng system clock hay socket sẽ thoát khỏi seed và mất tính lặp lại.",
    },
  ],
  tips: [
    {
      t: "Phỏng vấn hỏi \"làm sao biết hệ phân tán của bạn đúng\": nêu consistency model, cách tiêm lỗi và checker đọc history.",
      why: "Unit test và integration test hiếm khi gặp đúng thứ tự xen kẽ của partition, timeout và đổi leader.",
    },
  ],
  cards: [
    [
      "Vì sao simulation phải chạy single-thread?",
      "Scheduler của hệ điều hành không do seed điều khiển; một luồng event loop thì thứ tự sự kiện chỉ phụ thuộc seed.",
    ],
    [
      "Vì sao Jepsen dùng workload list-append?",
      "Mỗi lần ghi thêm phần tử duy nhất, nên một lần đọc lộ ra thứ tự version, giúp Elle suy luận mạnh hơn register.",
    ],
  ],
});
