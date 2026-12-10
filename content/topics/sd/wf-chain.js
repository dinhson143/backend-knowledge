BK.topic({
  id: "wf-chain",
  track: "sd",
  section: "sd-patterns",
  title: "Chain & Pipeline",
  goal: "Thiết kế chuỗi bước nối tiếp: giữ kết quả trung gian, retry từng bước, scale từng tầng",
  needs: ["pattern-multi-step"],
  tldr: {
    t: "Chain là các bước nối tiếp, output bước trước là input bước sau. Ở mức hệ thống đó là **pipes and filters**: mỗi bước một queue, scale và retry riêng.",
    why: "Tách bước thì bước chậm thêm instance mà không kéo cả luồng. Đổi lại phải tự lo kết quả trung gian, retry trùng và thứ tự.",
  },
  story: {
    problem: "Ảnh tải lên phải kiểm duyệt, resize, đóng watermark, publish; gộp chung một process thì bước resize nặng kéo chậm mọi bước.",
    idea: "Mỗi bước là một filter đọc queue vào, ghi queue ra; message chỉ mang tham chiếu tới ảnh trong blob store.",
    tradeoff: "Thêm queue, thêm deploy, và mỗi bước phải chịu được message trùng hoặc đến sai thứ tự.",
  },
  diagrams: [
    {
      src: "content/svg/wf-chain-pipeline.svg",
      caption: "Pipeline ảnh: mỗi tầng một queue, Resize chạy 3 instance, message chỉ mang tham chiếu tới blob store, queue trước tầng chậm nhất phình ra.",
      source: "https://learn.microsoft.com/en-us/azure/architecture/patterns/pipes-and-filters",
    },
  ],
  table: {
    head: ["Quyết định", "Lựa chọn", "Chọn khi"],
    rows: [
      {
        cells: ["Kết quả trung gian", "Trong payload message", "Kết quả nhỏ, dưới giới hạn broker"],
        why: "Celery `chain` đẩy giá trị trả về của task trước thành tham số task sau (https://docs.celeryq.dev/en/stable/userguide/canvas.html). Đơn giản nhất khi dữ liệu nhỏ.",
      },
      {
        cells: ["Kết quả trung gian", "Claim check: blob store + tham chiếu", "Payload lớn hoặc nhạy cảm"],
        why: "Lưu payload ở kho ngoài, chỉ gửi tham chiếu qua queue; broker tối ưu cho nhiều message nhỏ (https://learn.microsoft.com/en-us/azure/architecture/patterns/claim-check). Phải có người chịu trách nhiệm xoá payload.",
      },
      {
        cells: ["Bước lỗi", "Retry riêng bước đó", "Lỗi tạm thời, bước idempotent"],
        why: "Retry có giới hạn và có delay; message vẫn lỗi thì tách ra chỗ riêng để việc khác chạy tiếp (https://learn.microsoft.com/en-us/azure/architecture/patterns/pipes-and-filters).",
      },
      {
        cells: ["Bước lỗi", "Chạy lại cả chuỗi", "Các bước rẻ, không có side effect"],
        why: "Chạy lại từ đầu chỉ an toàn khi mọi bước đã xong đều làm lại được mà không hại gì.",
      },
      {
        cells: ["Triển khai", "Chung một process", "Các bước nhẹ, scale cùng nhau"],
        why: "Filter chung process dùng chung tài nguyên và cùng dừng khi process chết (https://learn.microsoft.com/en-us/azure/architecture/patterns/pipes-and-filters).",
      },
      ["Triển khai", "Mỗi bước một queue, worker riêng", "Có bước nặng cần scale riêng"],
    ],
  },
  points: [
    {
      t: "**Throughput bằng tầng yếu nhất**: filter, pipe hoặc tài nguyên chung có capacity thấp nhất quyết định tốc độ cả pipeline (https://learn.microsoft.com/en-us/azure/architecture/patterns/pipes-and-filters).",
      why: "Thêm instance cho tầng nghẽn chỉ giúp khi việc chia được và hệ thống phía sau chịu thêm tải.",
    },
    {
      t: "**Backpressure**: việc vào nhanh hơn tầng sau xử lý thì queue phình mãi, nên bắt producer chậm lại.",
      why: "Queue chỉ đỡ được đợt tăng ngắn. Giới hạn việc mỗi tầng nhận cùng lúc, và đo độ dài queue từng tầng để thấy tầng nào nghẽn (https://learn.microsoft.com/en-us/azure/architecture/patterns/pipes-and-filters).",
    },
    {
      t: "**Message trùng**: filter gửi kết quả xong rồi chết trước khi báo hoàn thành thì retry gửi lại kết quả. Mỗi filter phải **idempotent**.",
      why: "Retry bước đóng watermark không được đóng thêm watermark thứ hai. Duplicate detection của broker không thay được idempotency ở filter.",
    },
    {
      t: "**Điểm tiếp tục**: lưu bước nào đã xong để khởi động lại thì chạy tiếp từ đó, không từ đầu (https://learn.microsoft.com/en-us/azure/architecture/patterns/pipes-and-filters).",
      why: "Bước đã có side effect ở hệ thống khác thì không rollback được, chỉ bù được (xem Saga trong Bản đồ Multi-step Processes).",
    },
    {
      t: "**Thứ tự**: instance song song và retry làm message xong lệch thứ tự. Cần thứ tự thì nhóm theo business key ở mọi tầng.",
      why: "Một tầng xử lý song song không theo key là đủ phá thứ tự đã giữ ở tầng trước.",
    },
    {
      t: "**Ngữ cảnh**: filter chạy độc lập nên message phải mang đủ ngữ cảnh, không bắt mỗi tầng đọc state ngoài.",
      why: "Đọc state ngoài thì mỗi tầng tốn một lượt tải và ghi, DB thành tầng nghẽn chung. Mang mọi thứ trong message thì message to.",
    },
    "Gắn một **tracking id** cho mỗi item và ghi vào log mọi tầng, để thấy item kẹt ở bước nào.",
  ],
  table2Title: "Cùng ý, khác tên",
  table2: {
    head: ["Nơi", "Tên gọi", "Kết quả trung gian"],
    rows: [
      ["Enterprise Integration Patterns", "Pipes and Filters", "Message trên channel"],
      {
        cells: ["Celery", "`chain`", "Giá trị trả về, qua broker"],
        why: "Callback chỉ chạy khi task trước thành công (https://docs.celeryq.dev/en/stable/userguide/canvas.html).",
      },
      {
        cells: ["AWS Step Functions", "State nối bằng `Next`", "Output state thành input state sau"],
        why: "Output của state chỉ tới state ngay sau; dữ liệu cần cho bước xa hơn thì lưu vào variables (https://docs.aws.amazon.com/step-functions/latest/dg/concepts-input-output-filtering.html).",
      },
      ["Temporal", "Gọi activity tuần tự trong workflow", "Kết quả ghi vào event history"],
    ],
  },
  tips: [
    "Vẽ chain trong phỏng vấn: ghi rõ queue giữa các bước, tầng nào scale riêng, payload lớn đi qua blob store.",
    "Được hỏi bước giữa lỗi thì sao: nói retry có giới hạn, idempotency, nơi lưu bước đã xong, và chỗ đặt message hỏng.",
  ],
  cards: [
    ["Throughput của pipeline do gì quyết định?", "Tầng có capacity thấp nhất: filter, pipe hoặc tài nguyên dùng chung. Thêm instance chỉ giúp nếu phía sau chịu được."],
    ["Claim check giải quyết gì?", "Payload lớn vượt giới hạn hoặc làm nặng broker. Lưu payload ở kho ngoài, message chỉ mang tham chiếu."],
    ["Vì sao filter phải idempotent?", "Filter có thể gửi kết quả rồi chết trước khi báo xong; retry sẽ gửi lại cùng kết quả."],
  ],
  related: ["queue", "long-task"],
});
