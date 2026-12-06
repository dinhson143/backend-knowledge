BK.topic({
  id: "deep-dive-tradeoffs",
  track: "sd",
  section: "sd-framework",
  title: "Trình bày Deep Dive & Trade-off",
  goal: "Dẫn một deep dive từ bottleneck có số tới phương án đã chọn, nói rõ được gì và mất gì",
  needs: ["delivery", "problem-families"],
  tldr: {
    t: "Mỗi deep dive là một vòng: **nêu bottleneck có số** (thành phần giới hạn cả hệ), đưa hai ba phương án từ đơn giản tới mạnh, chọn một kèm **trade-off**, nói nó hỏng thế nào.",
    why: "Deep dive dùng khoảng 10 phút cuối để đáp ứng NFR, xử lý edge case và bottleneck, và trả lời câu hỏi đào sâu của interviewer (https://www.hellointerview.com/learn/system-design/in-a-hurry/delivery). Vòng năm bước dưới đây do site tự soạn theo cấu trúc bad, good, great của các đề.",
  },
  story: {
    problem: "Liệt kê công nghệ mà không nói vì sao chọn thì interviewer không thấy được tư duy thiết kế.",
    idea: "Gắn mỗi quyết định với một bottleneck đo được và một cái giá phải trả.",
    tradeoff: "Một deep dive kỹ tốn vài phút, nên chỉ làm kỹ hai ba chỗ quan trọng nhất.",
  },
  sections: [
    {
      title: "Một vòng deep dive",
      intro: "Năm bước nối nhau; bỏ bước đầu thì phương án không có lý do, bỏ bước cuối thì thiếu phần senior.",
      flow: true,
      points: [
        {
          t: "**Nêu bottleneck có số** — chỉ vào thành phần trên HLD và con số làm nó quá tải.",
          why: "Ví dụ \"bảng posts nhận 50k ghi/s, vượt sức một node\". Con số lấy từ NFR hoặc ước lượng, nên chỉ ước lượng khi nó đổi thiết kế. Xem Back-of-the-envelope Estimation.",
        },
        {
          t: "**Đưa hai ba phương án** — từ cách ngây thơ tới cách tốt rồi tốt nhất, mỗi cách một câu.",
          why: "Đây là cấu trúc bad, good, great của phần Deep Dives trong các đề trên site. Nói cách ngây thơ trước cho thấy bạn biết vì sao nó hỏng.",
        },
        {
          t: "**Chọn một và nói trade-off** — được gì, mất gì, khi nào phải đổi sang cách khác.",
          why: "Interviewer kiểm solution design bằng cách hỏi lý do, nghi ngờ câu trả lời và yêu cầu so sánh trade-off (https://www.hellointerview.com/learn/system-design/in-a-hurry/introduction).",
        },
        {
          t: "**Nói cách nó hỏng** — thành phần mới chết hay chậm thì hệ thống làm gì, dữ liệu có mất không.",
          why: "Cache, queue, lock thêm vào đều có thể hỏng; không nói thì design mới chỉ đúng khi mọi thứ chạy tốt.",
        },
        {
          t: "**Dừng và mời interviewer hỏi** — tóm một câu rồi hỏi họ muốn đào tiếp chỗ nào.",
          why: "Lỗi hay gặp là nói lấn interviewer; họ có thể đang tìm tín hiệu cụ thể và việc nói lấn bị trừ điểm giao tiếp (https://www.hellointerview.com/learn/system-design/in-a-hurry/delivery).",
        },
      ],
    },
    {
      title: "Trade-off hay bị hỏi",
      intro: "Mỗi dòng là một lựa chọn hai phía; trả lời bằng điều kiện chọn, không bằng \"tuỳ\".",
      table: {
        head: ["Lựa chọn", "Nghiêng về phía đầu khi", "Nghiêng về phía sau khi"],
        rows: [
          {
            cells: ["Strong hay eventual consistency", "Sai một lần là mất tiền hoặc bán trùng.", "Dữ liệu cũ vài giây không ai để ý."],
            why: "Một hệ thường trộn cả hai theo từng loại dữ liệu: đặt vé strong, danh sách sự kiện eventual. Xem CAP & Consistency Models.",
          },
          {
            cells: ["Tính trước hay tính lúc đọc", "Đọc nhiều hơn ghi rất nhiều, cần đọc nhanh.", "Ghi nhiều, hoặc phần lớn kết quả tính trước không ai đọc."],
            why: "Fan-out on write là tính trước, fan-out on read là tính lúc đọc; feed thường lai hai cách. Xem Scaling Reads.",
          },
          {
            cells: ["Sync hay async", "Người gọi cần kết quả ngay để đi tiếp.", "Việc chậm, được phép xong sau, cần chịu được bên nhận chết."],
            why: "Async qua queue tách vòng đời hai bên nhưng thêm độ trễ và phải xử lý trùng. Xem Sync vs Async Communication.",
          },
          {
            cells: ["Push hay pull tới client", "Cần cập nhật trong vài giây, nhiều client cùng xem.", "Cập nhật thưa, chấp nhận trễ bằng chu kỳ poll."],
            why: "Push giữ kết nối mở nên phải định tuyến sự kiện tới đúng server giữ kết nối. Xem Realtime Updates.",
          },
          {
            cells: ["Pessimistic hay optimistic lock", "Xung đột dày trên cùng một dòng.", "Xung đột hiếm, retry rẻ."],
            why: "Optimistic retry liên tục khi xung đột dày; pessimistic giữ lock và kết nối trong lúc chờ. Xem Database Locking.",
          },
          {
            cells: ["Đếm chính xác hay gần đúng", "Số dùng để tính tiền hoặc đối soát.", "Số chỉ để hiển thị hoặc xếp hạng, cần ít bộ nhớ."],
            why: "Cấu trúc xác suất đổi một sai số nhỏ lấy bộ nhớ rất nhỏ. Xem Probabilistic Data Structures.",
          },
        ],
      },
    },
    {
      title: "Theo cấp độ",
      points: [
        {
          t: "**Mid-level** cần làm tốt phần cơ bản, chưa bắt buộc đi thật sâu.",
          why: "Hello Interview mô tả mid-level có thể làm tốt phần cơ bản nhưng chưa đi sâu (https://www.hellointerview.com/learn/system-design/in-a-hurry/introduction).",
        },
        {
          t: "**Senior** đi nhanh qua phần cơ bản, tự nêu bottleneck và dẫn deep dive.",
          why: "Mức chủ động dẫn deep dive tăng theo cấp độ, nhưng vẫn phải chừa chỗ cho interviewer hỏi (https://www.hellointerview.com/learn/system-design/in-a-hurry/delivery). Xem Tín hiệu senior. Interviewer chấm cả buổi theo bốn trục. Xem Tiêu chí chấm vòng System Design.",
        },
      ],
    },
  ],
  tips: [
    "Chọn deep dive từ NFR đã chốt, không từ công nghệ bạn thích: mỗi NFR có số là một ứng viên deep dive.",
    "Nói trade-off bằng câu \"được X, mất Y, đổi khi Z\" để interviewer thấy điều kiện chọn.",
  ],
  cards: [
    ["Bước đầu của một deep dive là gì?", "Chỉ vào thành phần trên HLD và con số làm nó quá tải; không có số thì phương án thiếu lý do."],
    ["Vì sao nói cả phương án ngây thơ trước?", "Cho thấy bạn hiểu vì sao nó hỏng, làm lý do cho phương án tốt hơn."],
    ["Trả lời \"strong hay eventual\" thế nào cho đủ?", "Nêu điều kiện theo loại dữ liệu: tiền, vé thì strong; danh sách, lượt thích thì eventual."],
  ],
});
