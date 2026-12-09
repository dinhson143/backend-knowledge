BK.topic({
  id: "wf-fan-out-fan-in",
  track: "sd",
  section: "sd-patterns",
  title: "Fan-out/Fan-in & Scatter-Gather",
  goal: "Chạy nhiều nhánh song song rồi join: chọn điều kiện xong, xử lý nhánh lỗi và nhánh chậm",
  needs: ["wf-chain"],
  tldr: {
    t: "Fan-out chạy nhiều nhánh song song; fan-in là **join** chờ các nhánh rồi gộp. Phần khó nằm ở join: đếm nhánh xong, chọn **điều kiện xong**, xử lý nhánh lỗi.",
    why: "Fan-out chỉ là gửi nhiều message. Join phải giữ state: nhánh nào đã về, còn chờ bao lâu, lỗi thì làm gì.",
  },
  story: {
    problem: "Trang so sánh giá hỏi năm nhà cung cấp; hỏi lần lượt thì chờ bằng tổng năm lần gọi.",
    idea: "Gửi cùng lúc tới cả năm, một aggregator gom câu trả lời theo correlation id rồi trả kết quả.",
    tradeoff: "Thời gian bằng nhánh chậm nhất, và aggregator là chỗ có state cần lưu bền, cần timeout.",
  },
  table: {
    head: ["Điều kiện xong", "Join chờ tới khi", "Hợp khi"],
    rows: [
      {
        cells: ["Wait for all", "Mọi nhánh đã trả lời", "Cần đủ mọi phần để gộp"],
        why: "Chờ đủ mọi câu trả lời rồi mới gộp (https://www.enterpriseintegrationpatterns.com/patterns/messaging/Aggregator.html). Một nhánh treo là cả join treo, nên vẫn cần timeout.",
      },
      {
        cells: ["Time out", "Hết thời gian chờ đặt trước", "Chấp nhận kết quả thiếu"],
        why: "Hết giờ thì quyết định với những gì đã về (https://www.enterpriseintegrationpatterns.com/patterns/messaging/Aggregator.html).",
      },
      {
        cells: ["First best", "Câu trả lời đầu tiên về", "Nhiều nguồn cho cùng một đáp án"],
        why: "Chỉ lấy câu trả lời nhanh nhất, bỏ qua phần còn lại (https://www.enterpriseintegrationpatterns.com/patterns/messaging/Aggregator.html).",
      },
      {
        cells: ["Time out with override", "Hết giờ hoặc có câu đủ tốt", "Đấu giá, báo giá có ngưỡng"],
        why: "Chờ tới hạn, nhưng dừng sớm khi có message đạt điểm tối thiểu (https://www.enterpriseintegrationpatterns.com/patterns/messaging/Aggregator.html).",
      },
      {
        cells: ["External event", "Một sự kiện nghiệp vụ tới", "Đóng sổ theo mốc ngoài"],
        why: "Ví dụ hết phiên giao dịch thì chốt, không phụ thuộc số câu trả lời (https://www.enterpriseintegrationpatterns.com/patterns/messaging/Aggregator.html).",
      },
      {
        cells: ["Quorum N trên M", "Đủ N nhánh thành công", "Ghi nhân bản, bỏ phiếu"],
        why: "Không phải đợi nhánh chậm nhất, mà vẫn đủ phần để kết quả đúng. Cần đếm cả nhánh lỗi để biết khi nào không thể đạt N.",
      },
    ],
  },
  points: [
    {
      t: "**Join đếm thế nào**: Celery poll mỗi giây xem group xong chưa, hoặc với Redis, Memcached thì tăng **counter** sau mỗi task (https://docs.celeryq.dev/en/stable/userguide/canvas.html).",
      why: "Counter đạt bằng số nhánh thì chạy callback ngay, không tốn vòng poll. Counter phải nằm ở kho chung, không trong RAM worker. Celery khuyên tránh chord khi có thể và không để task chờ task khác. Task đứng chờ vẫn chiếm một slot worker; đủ nhiều task chờ thì không còn worker chạy task con và hệ thống kẹt.",
    },
    {
      t: "**Correlation id**: Aggregator là filter có state, phải biết message nào thuộc cùng một lượt (https://www.enterpriseintegrationpatterns.com/patterns/messaging/Aggregator.html).",
      why: "Mỗi nhánh mang id của lượt fan-out và số nhánh dự kiến. Thiếu id thì câu trả lời của hai lượt trộn vào nhau.",
    },
    {
      t: "**Nhánh lỗi**: `Parallel` lỗi thì dừng các nhánh, nhưng Lambda đang chạy vẫn chạy tiếp (https://docs.aws.amazon.com/step-functions/latest/dg/state-parallel.html).",
      why: "Dừng nhánh chỉ là engine thôi chờ, không huỷ được việc đang chạy. AWS khuyên dùng `Wait` để dọn dẹp sau khi Lambda xong.",
    },
    {
      t: "**Chọn chính sách lỗi trước**: fail cả join, bỏ nhánh lỗi và gộp phần còn lại, hay retry riêng nhánh lỗi.",
      why: "Khi một task trong nhóm song song của Celery chord (phần header) lỗi, các task khác vẫn chạy hết. Callback không chạy mà kết thúc bằng lỗi `ChordError`, lỗi này chỉ nêu task lỗi **đầu tiên theo thời gian** (https://docs.celeryq.dev/en/stable/userguide/canvas.html). Cần biết mọi nhánh lỗi thì mỗi nhánh tự ghi kết quả.",
    },
    {
      t: "**Nhánh chậm**: join wait-for-all xong khi nhánh chậm nhất xong; càng nhiều nhánh thì càng dễ gặp một nhánh chậm bất thường.",
      why: "Mỗi nhánh có xác suất chậm nhỏ, nhưng nhân lên nhiều nhánh thì gần như lượt nào cũng dính. Đặt timeout từng nhánh hoặc dùng quorum.",
    },
    {
      t: "**Chi phí đồng bộ**: Temporal mặc định cho tối đa **2.000** activity chờ mỗi workflow (https://docs.temporal.io/workflow-execution/limits); một parent không nên mở quá 1.000 child (https://docs.temporal.io/child-workflows).",
      why: "Mỗi nhánh đang mở chiếm chỗ trong history của workflow cha. Fan-out lớn hơn thì chia tầng hoặc chuyển sang map (xem Map, Chunk & Batch lớn).",
    },
    {
      t: "**Scatter-Gather** có hai kiểu: distribution gửi tới danh sách người nhận biết trước; auction phát qua publish-subscribe cho ai quan tâm (https://www.enterpriseintegrationpatterns.com/patterns/messaging/BroadcastAggregate.html).",
      why: "Auction không biết trước số người trả lời, nên không dùng được wait-for-all; phải dùng timeout.",
    },
  ],
  table2Title: "Cùng ý, khác tên",
  table2: {
    head: ["Nơi", "Fan-out", "Fan-in"],
    rows: [
      ["Enterprise Integration Patterns", "Recipient List, Publish-Subscribe", "Aggregator; cả cặp là Scatter-Gather"],
      ["Celery", "`group`", "`chord` (group + callback)"],
      {
        cells: ["AWS Step Functions", "`Parallel` với `Branches`", "Chờ mọi nhánh, output là mảng"],
        why: "Engine chờ mọi nhánh tới trạng thái kết thúc rồi mới sang `Next` (https://docs.aws.amazon.com/step-functions/latest/dg/state-parallel.html).",
      },
      ["Temporal", "Gọi nhiều activity hoặc child workflow", "Workflow chờ đủ kết quả"],
    ],
  },
  tips: [
    "Vẽ fan-in trong phỏng vấn: nói rõ counter nằm ở đâu, điều kiện xong là gì, timeout bao lâu.",
    "Được hỏi nhánh treo thì sao: timeout từng nhánh, chính sách gộp kết quả thiếu, và dọn việc còn chạy.",
  ],
  cards: [
    ["Vì sao join cần correlation id?", "Aggregator nhận message của nhiều lượt cùng lúc; thiếu id thì không biết câu trả lời nào thuộc lượt nào."],
    ["Khi nào join dùng quorum thay vì wait for all?", "Khi đủ N trên M nhánh là kết quả đúng, như ghi nhân bản: khỏi chờ nhánh chậm nhất, nhưng phải đếm nhánh lỗi."],
    ["`Parallel` lỗi có huỷ được Lambda đang chạy không?", "Không. Engine dừng nhánh nhưng Lambda chạy tới hết; dọn dẹp phải chờ Lambda xong."],
  ],
  related: ["fan-out-join", "queue"],
});
