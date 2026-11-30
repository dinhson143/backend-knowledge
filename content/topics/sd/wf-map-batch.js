BK.topic({
  id: "wf-map-batch",
  track: "sd",
  section: "sd-patterns",
  title: "Map, Chunk & Batch lớn",
  goal: "Chạy cùng các bước cho hàng triệu phần tử: chia chunk, giới hạn song song, fault tolerance",
  needs: ["wf-fan-out-fan-in"],
  tldr: {
    t: "Map là fan-out theo dữ liệu: **splitter** tách danh sách, mỗi phần tử chạy cùng các bước, **aggregator** gom. Batch lớn cần chunk, trần song song, ngưỡng lỗi.",
    why: "Một triệu phần tử thì một triệu message, một triệu nhánh trong history. Không gom và không giới hạn thì engine hoặc hệ thống phía sau gục.",
  },
  story: {
    problem: "Mỗi đêm xử lý file CSV hàng triệu dòng; một dòng hỏng không được làm hỏng cả lượt chạy.",
    idea: "Đọc file từ object store, gom dòng thành batch, chạy batch song song có trần, cho phép một tỉ lệ lỗi.",
    tradeoff: "Phải chọn cỡ batch, trần song song và ngưỡng lỗi; dòng lỗi phải có chỗ lưu để chạy lại.",
  },
  diagrams: [
    {
      src: "content/svg/wf-map-batch-distributed-map.svg",
      caption: "Distributed Map gom 1.130 phần tử thành 12 batch, chỉ cho 4 child chạy cùng lúc, ghi kết quả theo trạng thái và so phần tử lỗi với ngưỡng.",
      source: "https://docs.aws.amazon.com/step-functions/latest/dg/state-map-distributed.html",
    },
  ],
  table: {
    head: ["Núm chỉnh", "Làm gì", "Đặt sai thì"],
    rows: [
      {
        cells: ["Cỡ chunk / batch", "Gom nhiều phần tử vào một message", "Quá nhỏ tốn overhead, quá lớn retry đắt"],
        why: "Celery `chunks` chia 1000 phần tử thành 100 task, mỗi task xử lý tuần tự 10 phần tử, để bớt overhead messaging (https://docs.celeryq.dev/en/stable/userguide/canvas.html).",
      },
      {
        cells: ["Trần song song", "Số nhánh chạy cùng lúc", "Đè sập hệ thống phía sau"],
        why: "`MaxConcurrency` bỏ trống hoặc 0 là không giới hạn; AWS khuyên không vượt capacity của service phía sau như Lambda (https://docs.aws.amazon.com/step-functions/latest/dg/state-map-distributed.html).",
      },
      {
        cells: ["Ngưỡng lỗi", "Số hoặc phần trăm phần tử được lỗi", "Một dòng hỏng làm hỏng cả lượt"],
        why: "`ToleratedFailurePercentage` mặc định 0: một child lỗi là Map Run lỗi. Vượt ngưỡng thì trả `States.ExceedToleratedFailureThreshold` (https://docs.aws.amazon.com/step-functions/latest/dg/state-map-distributed.html).",
      },
      {
        cells: ["Nơi để input", "Truyền mảng hoặc đọc từ object store", "Vượt giới hạn payload"],
        why: "Inline Map giới hạn input 256 KiB; Distributed Map đọc thẳng từ S3 như file CSV, JSON, danh sách object (https://docs.aws.amazon.com/step-functions/latest/dg/state-map.html).",
      },
      {
        cells: ["Nơi để kết quả", "Trả mảng hoặc ghi ra object store", "Output quá lớn, lượt chạy lỗi"],
        why: "Output vượt 256 KiB thì execution lỗi `States.DataLimitExceeded`; `ResultWriter` ghi kết quả ra S3 (https://docs.aws.amazon.com/step-functions/latest/dg/input-output-resultwriter.html).",
      },
    ],
  },
  points: [
    {
      t: "**Map khác chunks trong Celery**: `map` gửi **một** message và chạy tuần tự; `chunks` chia thành nhiều task, mỗi task một nhóm phần tử (https://docs.celeryq.dev/en/stable/userguide/canvas.html).",
      why: "`group` một task mỗi phần tử thì song song tối đa nhưng overhead tối đa. `chunks` nằm giữa hai cực.",
    },
    {
      t: "**Inline hay distributed**: inline chạy trong workflow cha, tối đa 40 lượt song song; distributed mỗi lượt là child workflow, tới 10.000 song song (https://docs.aws.amazon.com/step-functions/latest/dg/state-map.html).",
      why: "Inline dồn history vào cha, giới hạn 25.000 entry; child có history riêng nên cha không phình. Đây là cách chia tầng để fan-out lớn.",
    },
    {
      t: "**Batch trong child**: `ItemBatcher` gom nhiều phần tử vào một child workflow; cỡ batch cân giữa số phần tử và thời gian xử lý (https://docs.aws.amazon.com/step-functions/latest/dg/input-output-itembatcher.html).",
      why: "1130 phần tử với tối đa 100 mỗi batch thành 12 batch. Ít child hơn thì ít overhead khởi tạo hơn.",
    },
    {
      t: "**Phần tử hỏng**: retry có giới hạn rồi tách ra chỗ riêng như DLQ, để phần còn lại chạy tiếp (https://learn.microsoft.com/en-us/azure/architecture/patterns/pipes-and-filters).",
      why: "Một phần tử luôn lỗi mà retry mãi thì chiếm slot song song và chặn cả lượt.",
    },
    {
      t: "**Chạy lại phần lỗi**: `ResultWriter` tách kết quả theo trạng thái; `FAILED_n.json` dùng để khôi phục, `PENDING_n.json` là phần chưa chạy (https://docs.aws.amazon.com/step-functions/latest/dg/input-output-resultwriter.html).",
      why: "Lượt hàng triệu phần tử không nên chạy lại từ đầu vì vài dòng lỗi. Ghi rõ phần nào xong, phần nào lỗi.",
    },
    {
      t: "**Retry ở mức Map** áp cho mọi child, không riêng child lỗi, và tạo Map Run mới (https://docs.aws.amazon.com/step-functions/latest/dg/state-map-distributed.html).",
      why: "Muốn retry từng phần tử thì đặt `Retry` trên state bên trong child. Mỗi phần tử phải idempotent vì có thể chạy lại.",
    },
    {
      t: "**Map-reduce**: map xử lý từng phần tử độc lập, reduce gộp kết quả; reduce là fan-in nên có mọi vấn đề của join.",
      why: "Kết quả lớn thì ghi ra object store rồi reduce đọc từ đó, không dồn qua payload của engine.",
    },
  ],
  table2Title: "Cùng ý, khác tên",
  table2: {
    head: ["Nơi", "Tách", "Xử lý từng phần", "Gom"],
    rows: [
      ["Enterprise Integration Patterns", "Splitter", "Filter cho từng message", "Aggregator"],
      {
        cells: ["Celery", "`chunks`, `map`, `starmap`", "Task", "`chord` callback"],
        why: "Splitter tách message gộp thành từng message cho mỗi phần tử hoặc nhóm phần tử (https://www.enterpriseintegrationpatterns.com/patterns/messaging/Sequencer.html).",
      },
      ["AWS Step Functions", "`ItemReader`, `ItemBatcher`", "Child workflow", "Mảng output hoặc `ResultWriter`"],
      {
        cells: ["Temporal", "Workflow cha chia việc", "Child workflow, activity", "Workflow cha"],
        why: "Một parent mở 1.000 child, mỗi child 1.000 activity, là cách chạy cỡ một triệu activity (https://docs.temporal.io/child-workflows).",
      },
    ],
  },
  tips: [
    "Đề batch lớn: nói input nằm ở object store, cỡ batch, trần song song theo capacity phía sau, ngưỡng lỗi, chỗ lưu phần lỗi.",
    "Được hỏi một triệu phần tử: không fan-out phẳng; chia tầng bằng child workflow và gom phần tử thành batch.",
  ],
  cards: [
    ["Vì sao phải đặt trần song song cho map?", "Không giới hạn thì engine bắn hết cùng lúc và đè sập service phía sau. Trần đặt theo capacity phía sau."],
    ["Ngưỡng lỗi mặc định của Distributed Map là bao nhiêu?", "0 phần trăm: một child lỗi hoặc timeout là cả Map Run lỗi."],
    ["Khi nào dùng Distributed thay vì Inline Map?", "Dữ liệu vượt 256 KiB, history vượt 25.000 entry, hoặc cần quá 40 lượt song song."],
  ],
  related: ["queue", "long-task"],
});
