BK.topic({
  id: "beh-project-deep-dive",
  track: "beh",
  section: "beh-stories",
  title: "Kể sâu về dự án",
  goal: "Vẽ lại kiến trúc dự án đã làm, nêu trade-off và số liệu",
  needs: ["beh-star-stories"],
  tldr: {
    t: "“Dự án tự hào nhất” là system design **về hệ thống thật của bạn**. Chuẩn bị 6 phần: quy mô, kiến trúc, vai trò, **2–3 quyết định** kèm trade-off, kết quả, sai lầm.",
    why: "Người hỏi đào tới giới hạn hiểu biết của bạn, nên ai đứng ngoài sẽ hụt ở “vì sao không dùng X”. Với senior, họ tìm thêm khung ra quyết định và phạm vi ảnh hưởng (https://www.techinterviewhandbook.org/behavioral-interview-senior-candidates/).",
  },
  story: {
    problem: "Làm hai năm mà chỉ kể được danh sách công nghệ; hỏi “vì sao Kafka” thì đáp “vì team đã dùng”.",
    idea: "Coi dự án là bài system design đã có đáp án: vẽ lại, tự trả lời mọi câu “vì sao”, ôn số chính.",
    tradeoff: "Phải đào lại dashboard, ticket cũ; phần không do bạn quyết thì nói rõ; ẩn tên, làm tròn số.",
  },
  table: {
    head: ["Phần", "Nói gì", "Câu người hỏi sẽ đào"],
    rows: [
      {
        cells: ["1. Bối cảnh & quy mô", "Làm gì cho ai; người dùng, request/giây, team", "“Tải cao điểm bao nhiêu?”"],
        why: "Số quy mô cho biết bài toán khó tới đâu, như capacity estimation (xem `numbers`). Số team hay khối lượng giao dịch thể hiện scope.",
      },
      {
        cells: ["2. Kiến trúc", "Khối chính, luồng một request, phần bạn làm", "“Service này chết thì sao?”"],
        why: "Sơ đồ 5–8 khối là bản đồ cho cả buổi. Vẽ quá chi tiết từ đầu thì mất giờ và lộ phần không nắm.",
      },
      {
        cells: ["3. Vai trò của bạn", "Sở hữu phần nào, quyết gì, làm với ai", "“Ai quyết định chỗ này?”"],
        why: "Người chấm đánh giá **bạn**. Nói thẳng “phần billing team khác làm, tôi chỉ biết interface” đáng tin hơn đoán.",
      },
      {
        cells: ["4. Quyết định kỹ thuật", "Chọn gì, loại gì, vì sao, mất gì", "“Vì sao không dùng X?”"],
        why: "Mẫu trả lời: ràng buộc lúc đó, các phương án, tiêu chí, chọn, cái giá. Nói được cái giá (“phải tự lo idempotency”) mới là hiểu trade-off.",
      },
      {
        cells: ["5. Kết quả", "Trước/sau có số: latency, chi phí, sự cố", "“Đo bằng gì?”"],
        why: "Senior nên đặt kết quả kinh doanh lên trước, không giấu ở cuối (https://www.techinterviewhandbook.org/behavioral-interview-senior-candidates/).",
      },
      {
        cells: ["6. Sai lầm & nếu làm lại", "Quyết định chưa tốt, sự cố, sẽ đổi gì", "“Phần nào bạn chưa hài lòng?”"],
        why: "Tự nói ra trước cho thấy bạn nhìn hệ thống trung thực; bị hỏi mới thừa nhận thì kém hơn nhiều.",
      },
    ],
  },
  sections: [
    {
      title: "Các con số nên thuộc về hệ thống của bạn",
      points: [
        {
          t: "**Tải**: request/giây trung bình và cao điểm; tỉ lệ đọc/ghi; message/giây qua queue.",
          why: "50 request/giây thì cần Kafka hay một bảng làm queue là đủ? Không biết số thì không bảo vệ được lựa chọn.",
        },
        {
          t: "**Dữ liệu**: kích thước DB, tốc độ tăng, bảng lớn nhất, thời gian giữ.",
          why: "Index, sharding, archive đều dựa vào số này (xem `sharding`, `indexing`).",
        },
        "**Chất lượng**: p50/p99 latency API chính, mục tiêu availability, tỉ lệ lỗi, sự cố mỗi quý, tần suất deploy.",
        "**Con người**: team bao nhiêu người, dự án bao lâu, bạn tham gia giai đoạn nào.",
      ],
    },
    {
      title: "Ví dụ khung: chuyển gửi thông báo sang queue",
      table: {
        head: ["Phần", "Ghi chú chuẩn bị (gạch đầu dòng, không viết văn)"],
        rows: [
          {
            cells: ["Bối cảnh", "~200 request/giây cao điểm, p99 1,8 s"],
            why: "Mỗi đơn gửi email + push, timeout giờ cao điểm. Team 5 người, tôi đề xuất và làm chính.",
          },
          {
            cells: ["Kiến trúc", "API → PostgreSQL + outbox → relay → queue → worker"],
            why: "Đơn và outbox ghi cùng transaction; worker email/push gọi nhà cung cấp ngoài. Phần tôi làm: outbox, relay, worker.",
          },
          {
            cells: ["Quyết định 1", "Outbox thay vì gửi queue sau commit"],
            why: "Tránh dual write: commit xong mà gửi queue lỗi là mất thông báo. Giá: thêm bảng và một relay phải vận hành.",
          },
          {
            cells: ["Quyết định 2", "At-least-once + idempotency key ở worker"],
            why: "Không cố đạt exactly-once; phải lưu key đã xử lý. Nhà cung cấp push không hỗ trợ key nên chấp nhận hiếm khi trùng.",
          },
          {
            cells: ["Kết quả", "p99 1,8 s → 250 ms; 0 timeout"],
            why: "Email provider sập 30 phút mà đặt hàng không ảnh hưởng, thông báo gửi bù tự động. Đo bằng dashboard latency và số message trong DLQ.",
          },
          {
            cells: ["Nếu làm lại", "Cảnh báo độ trễ outbox từ đầu"],
            why: "Tuần đầu relay chậm mà không ai biết, khách nhận email trễ 15 phút.",
          },
        ],
      },
    },
    {
      title: "Khi bị hỏi tới chỗ bạn không biết",
      points: [
        {
          t: "Nói rõ ranh giới: “Phần đó team hạ tầng làm, tôi biết nó cung cấp X; nếu đoán thì tôi nghĩ họ dùng Y vì Z.”",
          why: "Chạm giới hạn là bình thường. Đoán có lý lẽ cho thấy cách nghĩ; bịa thì mất điểm cả phần đã đúng.",
        },
        {
          t: "“Giờ bạn thiết kế khác thế nào?” là lời mời làm system design: nêu ràng buộc đã đổi rồi mới đề xuất.",
          why: "Nói “tôi sẽ dùng microservices” mà không nêu ràng buộc nào đổi thì nghe như chạy theo xu hướng.",
        },
      ],
    },
    {
      title: "Bảo mật thông tin",
      points: [
        {
          t: "Ẩn tên khách hàng, hệ thống nội bộ, số kinh doanh nhạy cảm; làm tròn hoặc dùng tỉ lệ (“giảm 85%”).",
          why: "Kể bí mật chỗ cũ khiến họ lo bạn cũng làm vậy với họ. Kiến trúc tổng quát và trade-off thì kể thoải mái.",
        },
      ],
    },
  ],
  tips: [
    "Mỗi dự án lớn một trang ghi chú: sơ đồ, 5 con số, 3 quyết định, 1 sai lầm; tập vẽ kiến trúc trong 2 phút.",
    {
      t: "Chọn dự án mà bạn **ra quyết định**, không nhất thiết là dự án nổi tiếng nhất.",
      why: "Dự án lớn mà bạn làm phần nhỏ thì dễ bị đào trúng chỗ không biết.",
    },
  ],
  cards: [
    [
      "Sáu phần nên chuẩn bị cho một dự án là gì?",
      "Bối cảnh & quy mô, kiến trúc, vai trò, 2–3 quyết định kèm trade-off, kết quả đo được, sai lầm & nếu làm lại.",
    ],
    [
      "Trả lời “vì sao chọn X” thế nào cho tốt?",
      "Ràng buộc → các phương án → tiêu chí → chọn X → cái giá. “Vì team đã dùng” chỉ là một ràng buộc.",
    ],
    [
      "Bị hỏi tới phần mình không làm thì sao?",
      "Nói rõ ranh giới, nêu điều biết về interface, nếu đoán thì nói là đoán và có lý lẽ. Không bịa.",
    ],
  ],
});
