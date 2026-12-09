BK.topic({
  id: "beh-failure-stories",
  track: "beh",
  section: "beh-stories",
  title: "Kể chuyện thất bại & sai lầm",
  goal: "Chọn một sai lầm thật vừa tầm, kể không đổ lỗi và chỉ ra thay đổi lâu dài sau đó",
  needs: ["beh-common-questions"],
  tldr: {
    t: "Chọn **lỗi thật của chính bạn** với hậu quả vừa tầm. Kể theo tinh thần **blameless**: nhận phần của mình, tìm nguyên nhân ở hệ thống, rồi chỉ ra **thay đổi lâu dài**.",
    why: "Amazon mô tả leader tự phê bình công khai, kể cả khi ngượng (Earn Trust, https://www.aboutamazon.com/about-us/leadership-principles). Tech Interview Handbook dặn senior nhận lỗi và kể thay đổi quy trình đã dẫn dắt sau đó (https://www.techinterviewhandbook.org/behavioral-interview-senior-candidates/).",
  },
  story: {
    problem: "Ứng viên kể “thất bại” là làm việc quá chăm, hoặc kể lỗi của đồng nghiệp.",
    idea: "Kể một lỗi thật bạn gây ra, cách bạn sửa ngay, và quy trình đổi ra sao để không lặp lại.",
    tradeoff: "Lỗi quá nhỏ thì không có gì để học; lỗi quá lớn mà không có thay đổi rõ thì làm người nghe lo.",
  },
  sections: [
    {
      title: "Chọn mức hậu quả (site tự soạn)",
      intro: "Không có nguồn chính thức cho các mức này; bảng là cách site gợi ý chọn chuyện.",
      table: {
        head: ["Mức", "Ví dụ", "Dùng được không"],
        rows: [
          {
            cells: ["Quá nhỏ", "Đặt sai tên biến, review bắt được ngay", "Không; không có hậu quả để học"],
            why: "Người hỏi đọc đây là né câu hỏi, giống thất bại giả.",
          },
          {
            cells: ["Vừa", "Deploy lỗi làm một tính năng hỏng vài chục phút", "Tốt nhất; có hậu quả thật và sửa được"],
            why: "Đủ thật để có postmortem và thay đổi quy trình, không đủ lớn để người nghe nghi bạn thiếu cẩn trọng cơ bản.",
          },
          {
            cells: ["Lớn", "Mất dữ liệu khách hàng", "Chỉ khi thay đổi sau đó rất rõ và bạn đã lên cấp từ đó"],
            why: "Chuyện lớn kể được nếu phần sửa gốc và bài học nặng hơn phần sự cố.",
          },
          {
            cells: ["Không phải lỗi của bạn", "Team khác đổi API làm hệ thống bạn hỏng", "Không; câu hỏi chấm bạn, không chấm người khác"],
            why: "Dự án bị huỷ vì lý do kinh doanh cũng thuộc nhóm này: đó không phải sai lầm của bạn.",
          },
        ],
      },
    },
    {
      title: "Kể một chuyện thất bại",
      intro: "Sáu bước theo thứ tự sự việc; phần dài nhất nên là hai bước cuối.",
      flow: true,
      points: [
        {
          t: "**Nói lỗi trong một câu** — bạn đã làm gì sai, dùng “tôi”, không rào trước.",
          why: "Câu mở rõ ràng cho thấy bạn không né. Rào trước nhiều câu làm người nghe chờ phần đổ lỗi.",
        },
        "**Nêu hậu quả có số** — bao nhiêu user, bao lâu, mất gì.",
        {
          t: "**Giảm thiểu ngay** — rollback, báo kênh sự cố, báo người bị ảnh hưởng.",
          why: "Phần này cho thấy bạn xử lý đúng thứ tự khi có sự cố. Xem Incident Response & Postmortem.",
        },
        {
          t: "**Tìm nguyên nhân góp phần** — vì sao lỗi lọt qua được review, test và giám sát.",
          why: "Postmortem blameless tìm nguyên nhân góp phần mà không chỉ trích cá nhân hay team nào, và giả định mọi người có ý tốt (https://sre.google/sre-book/postmortem-culture/).",
        },
        {
          t: "**Thay đổi lâu dài** — checklist, test, alert hoặc công cụ mới chặn được cả lớp lỗi đó.",
          why: "Google SRE viết: không “sửa” được con người, nhưng sửa được hệ thống và quy trình (https://sre.google/sre-book/postmortem-culture/). “Lần sau tôi cẩn thận hơn” không phải thay đổi.",
        },
        {
          t: "**Chứng minh thay đổi hiệu quả** — số sự cố sau đó, hoặc lần thay đổi đã chặn được lỗi tương tự.",
          why: "Người hỏi hay đào “sau đó thế nào?”. Có số hoặc một lần chặn được thật làm chuyện khép lại chắc chắn.",
        },
      ],
    },
    {
      title: "Blameless mà vẫn nhận trách nhiệm",
      table: {
        head: ["Kiểu kể", "Câu ví dụ", "Người nghe thấy gì"],
        rows: [
          ["Đổ lỗi", "“QA không bắt được lỗi của tôi.”", "Không nhận phần của mình"],
          ["Tự trách", "“Tôi quá bất cẩn, lẽ ra phải giỏi hơn.”", "Có nhận lỗi nhưng không sửa gì"],
          {
            cells: ["Blameless, có trách nhiệm", "“Tôi bỏ bước kiểm, quy trình không chặn, nên tôi thêm check tự động.”", "Nhận lỗi và sửa ở hệ thống"],
            why: "Blameless áp cho cách tìm nguyên nhân, không phải để bạn né phần của mình. Trong phỏng vấn, nhận phần mình trước rồi mới nói về hệ thống.",
          },
        ],
      },
    },
  ],
  tips: [
    {
      t: "Trả lời “nếu làm lại bạn làm khác gì?” bằng một thay đổi cụ thể như test, alert hay bước review.",
      why: "Câu đào sâu này gần như luôn theo sau chuyện thất bại. Các câu đào sâu khác: xem Câu hỏi behavioral hay gặp.",
    },
  ],
  cards: [
    [
      "Chuyện thất bại nên có mức hậu quả nào?",
      "Vừa: hậu quả thật, có số, sửa được, và để lại thay đổi quy trình rõ ràng.",
    ],
    [
      "Blameless có nghĩa là không nhận lỗi không?",
      "Không. Bạn vẫn nhận phần mình; blameless là tìm nguyên nhân ở hệ thống thay vì chỉ trích cá nhân.",
    ],
    [
      "Vì sao “lần sau tôi cẩn thận hơn” là kết thúc yếu?",
      "Không có gì đổi ở hệ thống; lỗi tương tự vẫn có thể lọt lần sau, với người khác.",
    ],
  ],
});
