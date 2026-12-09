BK.topic({
  id: "beh-influence-disagreement",
  track: "beh",
  section: "beh-stories",
  title: "Ảnh hưởng & bất đồng ở mức senior",
  goal: "Kể chuyện thuyết phục người không báo cáo cho mình và xử lý bất đồng tới quyết định chung",
  needs: ["beh-common-questions", "beh-senior-signals"],
  tldr: {
    t: "**Influence without authority** (ảnh hưởng không cần quyền) là kéo người khác theo bằng văn bản, dữ liệu và prototype. Bất đồng thì nói thẳng; đã chốt thì **disagree and commit**.",
    why: "Amazon ghi rõ: leader phải phản biện tôn trọng khi không đồng ý, kể cả khi khó chịu, và khi quyết định đã chốt thì cam kết hoàn toàn (https://www.aboutamazon.com/about-us/leadership-principles). Tech Interview Handbook xếp xử lý xung đột vào people leadership mà chuyện senior nên phủ (https://www.techinterviewhandbook.org/behavioral-interview-senior-candidates/).",
  },
  story: {
    problem: "Ứng viên senior kể “tôi thuyết phục được team” nhưng thật ra manager ra lệnh hộ.",
    idea: "Kể đường đi của quyết định: hỏi ý sớm, viết doc, thử nhỏ, chốt hạn, rồi cam kết.",
    tradeoff: "Quy trình này chậm hơn tự làm; chỉ đáng dùng cho quyết định khó đảo ngược hoặc chạm nhiều team.",
  },
  diagrams: [
    {
      src: "content/svg/beh-influence-disagreement-decision.svg",
      caption: "Đường đi của một quyết định: hỏi ý sớm, viết doc, thử nhỏ, đặt hạn chốt; bế tắc thì cùng escalate, và nhánh nào cũng kết thúc bằng disagree and commit.",
      source: "https://github.com/rust-lang/rfcs/blob/master/README.md",
    },
  ],
  sections: [
    {
      title: "Từ ý tưởng tới quyết định chung",
      intro: "Sáu bước một chuyện influence tốt thường đi qua. Thiếu bước nào thì người hỏi sẽ đào vào đúng chỗ đó.",
      flow: true,
      points: [
        {
          t: "**Hỏi ý sớm** — trao đổi không chính thức với người bị ảnh hưởng trước khi viết đề xuất đầy đủ.",
          why: "Rust khuyên xin feedback từ developer khác trước, có thể đăng “pre-RFC” ở diễn đàn (https://github.com/rust-lang/rfcs/blob/master/README.md). PEP 1 nói thử ý tưởng công khai trước giúp tác giả đỡ tốn thời gian (https://peps.python.org/pep-0001/).",
        },
        {
          t: "**Viết RFC hoặc design doc** — nêu vấn đề, phương án chọn, phương án bị loại và lý do.",
          why: "PEP 1 yêu cầu ghi ý tưởng bị loại kèm lý do và giao cho tác giả việc ghi lại ý kiến phản đối (https://peps.python.org/pep-0001/). Rust ghi nhận RFC né tránh nhược điểm hay phương án khác thường bị đón nhận kém (https://github.com/rust-lang/rfcs/blob/master/README.md). Xem Design doc & ADR.",
        },
        {
          t: "**Giảm rủi ro bằng thử nhỏ** — prototype, đo thử hoặc rollout một phần để thay tranh luận bằng số liệu.",
          why: "Amazon viết nhiều quyết định có thể đảo ngược và không cần nghiên cứu quá kỹ (Bias for Action, https://www.aboutamazon.com/about-us/leadership-principles). Ý “số liệu thử nhỏ thuyết phục hơn lời nói” là suy luận của site, không phải trích nguồn.",
        },
        {
          t: "**Đặt hạn chốt** — báo trước ngày quyết định để ai phản đối phải lên tiếng trước hạn.",
          why: "Rust có final comment period kéo dài 10 ngày lịch, để mở ít nhất 5 ngày làm việc, và được thông báo rộng (https://github.com/rust-lang/rfcs/blob/master/README.md).",
        },
        {
          t: "**Escalate chung khi bế tắc** — hai bên cùng viết một trang về chỗ bất đồng rồi nhờ người có quyền quyết.",
          why: "Cách làm này site tự soạn. Escalate một quyết định đã được hai bên mô tả công bằng giúp người trên quyết nhanh. Escalate kiểu mách lẻo thì phá quan hệ và người hỏi sẽ nhận ra.",
        },
        {
          t: "**Disagree and commit** — quyết định đã chốt khác ý bạn thì vẫn làm hết sức và không phá ngầm.",
          why: "Amazon viết leader không thoả hiệp chỉ để giữ hoà khí, nhưng khi quyết định đã chốt thì cam kết hoàn toàn (https://www.aboutamazon.com/about-us/leadership-principles).",
        },
      ],
    },
    {
      title: "Công cụ ảnh hưởng: dùng khi nào",
      table: {
        head: ["Công cụ", "Hợp khi", "Không hợp khi"],
        rows: [
          {
            cells: ["Hỏi riêng từng người", "Người phản đối có lo ngại chưa nói ra", "Cần quyết định nhanh trong ngày"],
            why: "Gặp riêng trước giúp hiểu lo ngại thật của từng bên. Đây là gợi ý của site.",
          },
          ["RFC hoặc design doc", "Quyết định khó đảo ngược, chạm nhiều team", "Thay đổi nhỏ, dễ rollback"],
          ["Prototype hoặc đo thử", "Tranh cãi xoay quanh hiệu năng hay độ khả thi", "Tranh cãi về ưu tiên sản phẩm"],
          {
            cells: ["Escalate", "Đã hết cách, hai bên đồng ý mô tả bất đồng", "Chưa nói chuyện trực tiếp với bên kia"],
            why: "Escalate trước khi nói chuyện trực tiếp là tín hiệu xấu về hợp tác (suy luận của site).",
          },
        ],
      },
    },
    {
      title: "Bẫy khi kể",
      points: [
        {
          t: "Kể bên kia sai hoàn toàn, mình đúng hoàn toàn.",
          why: "Người chấm muốn thấy bạn hiểu lý do của bên kia. Chuyện tốt nêu được ít nhất một điểm bên kia đúng.",
        },
        {
          t: "Thắng nhờ chức danh hoặc nhờ cấp trên ép.",
          why: "Đó là dùng quyền, không phải ảnh hưởng. Nếu cuối cùng phải escalate, kể rõ bạn đã thử gì trước.",
        },
        {
          t: "Kết thúc ở “tôi thắng”.",
          why: "Kết thúc tốt là quyết định chung, quan hệ còn tốt, và kết quả đo được sau đó. Chuyện bạn thua rồi commit hết sức cũng là chuyện mạnh.",
        },
      ],
    },
  ],
  tips: [
    {
      t: "Chuẩn bị hai chuyện: một lần bạn thuyết phục được, một lần bạn không thuyết phục được nhưng vẫn commit.",
      why: "Câu đào sâu hay gặp là “nếu team không đồng ý thì sao?”. Chuyện thứ hai trả lời thẳng câu đó.",
    },
    "Nói rõ bao nhiêu người, bao nhiêu team phải đồng ý và ai là người quyết cuối.",
  ],
  cards: [
    [
      "Disagree and commit nghĩa là gì?",
      "Phản biện thẳng và tôn trọng trước khi chốt; khi đã chốt thì làm hết sức, kể cả khi phương án không phải của mình.",
    ],
    [
      "Vì sao design doc nên ghi phương án bị loại?",
      "Người đọc thấy bạn đã cân nhắc lựa chọn khác, và ý đã bị loại không bị đem ra cãi lại.",
    ],
    [
      "Escalate thế nào để không hại quan hệ?",
      "Nói chuyện trực tiếp trước; bế tắc thì hai bên cùng viết bất đồng và cùng nhờ người có quyền quyết.",
    ],
  ],
});
