BK.topic({
  id: "sd-practice-method",
  track: "sd",
  section: "sd-framework",
  title: "Cách luyện đề System Design",
  goal: "Luyện một đề theo vòng tự giải, so đáp án, tự chấm rồi mock để dùng được khi phỏng vấn",
  needs: ["problem-families", "sd-interview-rubric"],
  tldr: {
    t: "Học nền trước, rồi luyện **chủ động**: tự giải đề trên bảng vẽ, chỉ mở đáp án khi đã làm xong, ghi lỗi theo rubric, cuối cùng **mock** nói to trước người thật.",
    why: "Hello Interview cho rằng tự làm giúp nhớ gấp khoảng 10 lần so với đọc hay xem thụ động (https://www.hellointerview.com/learn/system-design/in-a-hurry/how-to-prepare). Họ cũng nêu lỗi hay gặp là đọc rất nhiều mà khi phỏng vấn không áp dụng được (https://www.hellointerview.com/learn/system-design/in-a-hurry/introduction).",
  },
  story: {
    problem: "Đọc hết lời giải mẫu vẫn đứng hình khi phải tự vẽ trước interviewer trong 45 phút.",
    idea: "Tự giải trước, so đáp án sau, rồi luyện nói to có giờ với người đóng vai interviewer.",
    tradeoff: "Tự giải chậm và khó chịu hơn đọc; mỗi đề kỹ tốn cả buổi thay vì vài phút.",
  },
  sections: [
    {
      title: "Vòng luyện một đề",
      intro: "Sáu bước nối nhau; mở đáp án trước bước ba là biến bài luyện thành đọc thụ động.",
      flow: true,
      points: [
        {
          t: "**Chọn đề theo độ khó** — bắt đầu đề dễ, rồi rải đều qua các họ đề.",
          why: "Danh sách chính của Hello Interview có 32 đề: 4 Easy, 16 Medium, 12 Hard (https://www.hellointerview.com/learn/system-design/in-a-hurry/how-to-prepare). Rải theo họ để không chỉ giỏi một dạng. Xem Nhận dạng họ đề System Design.",
        },
        {
          t: "**Đọc requirement, tự giải có giờ** — vẽ trên giấy hoặc bảng vẽ ảo theo khung sáu bước.",
          why: "Hello Interview gợi ý tự làm trên bảng vẽ ảo như Excalidraw hoặc công cụ guided practice của họ. Bấm giờ theo buổi 45–60 phút là site đề xuất. Xem Khung trả lời System Design.",
        },
        {
          t: "**Làm xong mới mở đáp án** — so từng bước: FR, entity, API, HLD, deep dive.",
          why: "Hello Interview dặn chỉ đọc đáp án sau khi đã tự làm. So theo bước cho biết bạn lệch từ đâu, không chỉ lệch ở kết quả.",
        },
        {
          t: "**Ghi lỗi theo bốn trục rubric** — chép chỗ thiếu vào sổ lỗi, gắn với trục bị trượt.",
          why: "Bước này do site tự soạn. Sổ lỗi theo trục cho thấy bạn hay trượt cùng một kiểu, như kẹt một chỗ hay quên nói cách hỏng. Xem Tiêu chí chấm vòng System Design.",
        },
        {
          t: "**Giải lại đề đã sai** — vài ngày sau, làm lại từ đầu mà không xem đáp án.",
          why: "Site đề xuất bước này: làm lại khi đã quên lời giải mới kiểm được bạn hiểu hay chỉ nhớ.",
        },
        {
          t: "**Mock với người thật** — nói to trước người đóng vai interviewer, có bấm giờ.",
          why: "Hello Interview nhấn mạnh giải thích design thành lời dưới áp lực thời gian là kỹ năng riêng, đọc không luyện được. Họ gợi ý mock với người làm ở công ty bạn nhắm tới.",
        },
      ],
    },
    {
      title: "Lịch chuẩn bị theo tình huống",
      table: {
        head: ["Tình huống", "Nên làm"],
        rows: [
          {
            cells: ["Mới học System Design", "Dành khoảng 3–4 tuần: học nền trước, luyện đề sau."],
            why: "Nền gồm khung trả lời, core concept, key technology và common pattern (https://www.hellointerview.com/learn/system-design/in-a-hurry/introduction).",
          },
          {
            cells: ["Đã có kinh nghiệm", "Có thể chuẩn bị dưới một tuần, dồn thời gian vào luyện đề."],
            why: "Hello Interview khuyên đọc theo thứ tự nhưng bỏ qua phần đã nắm vững (https://www.hellointerview.com/learn/system-design/in-a-hurry/introduction).",
          },
          {
            cells: ["Còn rất ít thời gian", "Học khung trả lời, lướt key technology, phần còn lại cho core concept."],
            why: "Thứ tự ưu tiên này lấy từ trang Introduction của Hello Interview.",
          },
          {
            cells: ["Chưa kịp chuẩn bị", "Hỏi recruiter dời lịch phỏng vấn."],
            why: "Hello Interview nêu recruiter thường muốn bạn có cơ hội đỗ cao hơn là phỏng vấn sớm.",
          },
        ],
      },
    },
    {
      title: "Bẫy khi luyện",
      points: [
        {
          t: "**Đọc nhiều mà không tự vẽ** — biết đáp án không có nghĩa trình bày được trong giờ.",
          why: "Đọc cho cảm giác đã hiểu; chỉ khi tự vẽ mới lộ chỗ không biết bước tiếp theo.",
        },
        {
          t: "**Học thuộc HLD mẫu** — interviewer hỏi vì sao và trade-off là lời giải thuộc lòng lộ ngay.",
          why: "Interviewer hỏi lý do và trade-off để bắt câu trả lời học thuộc (https://www.hellointerview.com/learn/system-design/in-a-hurry/introduction).",
        },
        {
          t: "**Chỉ luyện đề quen** — đề lạ mới kiểm khả năng xếp họ và tự dẫn bài.",
          why: "Phỏng vấn thật hay ghép hai ba họ trong một đề, nên cần luyện cả đề chưa gặp.",
        },
      ],
    },
  ],
  tips: [
    "Luyện nói to cả khi giải một mình; câu nói không tròn là chỗ hiểu chưa chắc.",
    "Ghi lại bước đang làm khi hết giờ; bước hay bị trễ là chỗ cần nói gọn hơn ở lần sau.",
  ],
  cards: [
    ["Khi nào mới mở đáp án mẫu?", "Khi đã tự giải xong có bấm giờ; mở sớm biến bài luyện thành đọc thụ động."],
    ["Vì sao cần mock dù đã giải nhiều đề?", "Giải thích design thành lời dưới áp lực thời gian là kỹ năng riêng, đọc và tự giải không luyện được."],
    ["Còn rất ít thời gian thì học gì trước?", "Khung trả lời, lướt key technology, phần còn lại cho core concept."],
  ],
});
