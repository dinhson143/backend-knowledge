BK.topic({
  id: "beh-mentoring",
  track: "beh",
  section: "beh-stories",
  title: "Mentoring & phát triển người khác",
  goal: "Kể chuyện mentoring có mục tiêu, cách làm và kết quả đo được của người được mentor",
  needs: ["beh-star-stories"],
  tldr: {
    t: "Chuyện **mentoring** tốt nói về **một người cụ thể**: mục tiêu của họ, bạn đã làm gì, và sau đó **họ tự làm được gì**. Kết quả là tiến bộ của người kia.",
    why: "Hello Interview lấy “develops others” làm ví dụ cho các signal interviewer phải chấm (https://hellointerview.substack.com/p/how-behavioral-interviews-really). Tech Interview Handbook xếp mentoring vào people leadership (https://www.techinterviewhandbook.org/behavioral-interview-senior-candidates/). Chuyện chỉ có thành tích của bạn thì interviewer không thấy signal phát triển người khác.",
  },
  story: {
    problem: "“Tôi mentor ba bạn junior” không có tên ai, không có mục tiêu, không biết họ khá lên ra sao.",
    idea: "Chọn một người, nêu mục tiêu ban đầu, cách bạn giúp và việc thật họ tự làm được sau đó.",
    tradeoff: "Tiến bộ của một người có nhiều nguyên nhân; phải nói rõ phần nào nhờ bạn.",
  },
  table: {
    head: ["Vai trò", "Làm gì", "Ví dụ trong chuyện"],
    rows: [
      {
        cells: ["Mentor", "Chia sẻ kinh nghiệm và góc nhìn của mình.", "Review design doc cùng, giải thích vì sao chọn phương án."],
        why: "GitLab định nghĩa quan hệ mentor là cơ hội học từ kinh nghiệm, nền tảng và góc nhìn của người khác (https://handbook.gitlab.com/handbook/people-group/learning-and-development/mentor/). Cột ví dụ là của site.",
      },
      {
        cells: ["Sponsor", "Dùng ảnh hưởng của mình để mở cơ hội cho người khác.", "Đề cử người đó dẫn một tính năng hay trình bày kết quả."],
        why: "GitLab trích Harvard Business Review: mentor có kiến thức và chia sẻ với bạn, sponsor có quyền lực và dùng nó cho bạn (https://handbook.gitlab.com/handbook/company/culture/inclusion/dib-sponsorship/). Chuyện có cả hai vai thường mạnh hơn.",
      },
    ],
  },
  sections: [
    {
      title: "Một vòng mentoring",
      intro: "Năm bước từ lúc nhận người tới lúc họ tự làm; đây là phần A trong STAR.",
      flow: true,
      points: [
        {
          t: "**Đặt mục tiêu bằng chữ** — người được mentor tự viết mục tiêu và cách đo thành công.",
          why: "GitLab dặn mentee viết mục tiêu, trả lời “đo thành công thế nào”, và để mục tiêu của mentee dẫn quan hệ. Mục tiêu do bạn áp đặt thì khó kể là người kia tiến bộ.",
        },
        {
          t: "**Hẹn lịch đều** — ví dụ hai tuần một lần, mỗi lần 30–45 phút, mentee chuẩn bị nội dung.",
          why: "Lịch này là gợi ý của GitLab; mentee là người chịu trách nhiệm chương trình mỗi buổi. Gặp đều giúp mục tiêu được xem lại thường xuyên.",
        },
        {
          t: "**Lộ trình học có thứ tự** — đi từ nền tảng tới việc thật, không ném vào ticket ngay.",
          why: "Google SRE book khuyên lộ trình học tích luỹ và có thứ tự, và coi “trial by fire” bằng việc vặt như triage ticket là anti-pattern (https://sre.google/sre-book/accelerating-sre-on-call/).",
        },
        {
          t: "**Kiểm tiến bộ** — giao câu hỏi hoặc việc nhỏ, bạn xem lại trước khi sang phần sau.",
          why: "SRE book gợi ý checklist học on-call, và cấp quyền production theo từng bậc khi người học hoàn thành từng phần checklist.",
        },
        {
          t: "**Giao dần trách nhiệm** — họ quan sát bạn làm, rồi đổi vai để bạn quan sát họ.",
          why: "SRE book mô tả shadow on-call: người mới nhận bản sao page, ban đầu chỉ giờ hành chính. Bước cuối là “reverse shadow”: người mới làm primary, người cũ chỉ theo dõi mà không thay đổi gì.",
        },
      ],
    },
    {
      title: "Đo bằng gì (ví dụ của site)",
      intro: "Không có chuẩn chung; chọn dấu hiệu gắn với mục tiêu đã viết ở bước đầu.",
      table: {
        head: ["Mục tiêu", "Dấu hiệu đo được"],
        rows: [
          {
            cells: ["Người mới vào việc nhanh", "Thời gian tới PR đầu tiên được merge."],
            why: "So với người vào trước đó trong cùng team mới có ý nghĩa; nói rõ bạn so với ai.",
          },
          ["Tự trực on-call", "Từ shadow lên primary sau bao nhiêu ca, có cần gọi hỗ trợ không."],
          ["Thiết kế tốt hơn", "Design doc qua review với ít vòng sửa lớn hơn trước."],
          {
            cells: ["Lên cấp hoặc nhận scope lớn hơn", "Được giao dẫn một tính năng, hoặc được thăng cấp."],
            why: "Thăng cấp có nhiều nguyên nhân; kể phần bạn góp vào, như đề cử hay giúp chuẩn bị, không nhận hết công.",
          },
          ["Lan ra team", "Người được mentor bắt đầu mentor người khác."],
        ],
      },
    },
    {
      title: "Bẫy khi kể",
      points: [
        {
          t: "Kể bạn làm thay phần khó, người kia chỉ xem.",
          why: "Câu chuyện thành chuyện bạn giỏi, không phải chuyện người kia tiến bộ.",
        },
        "Chỉ có số buổi gặp, không có thay đổi nào ở người được mentor.",
        {
          t: "Kể mentoring như việc thêm ngoài giờ, không gắn với mục tiêu của team.",
          why: "Ở cấp senior, mentoring được tính vì nó làm cả team mạnh hơn; xem Tín hiệu senior.",
        },
      ],
    },
    {
      title: "Câu luyện (site tự soạn)",
      points: [
        "“Kể về một người bạn đã giúp phát triển. Sau đó họ làm được gì?”",
        "“Bạn onboard một người mới vào hệ thống phức tạp thế nào?”",
        "“Kể về lần mentoring của bạn không hiệu quả và bạn đã đổi gì.”",
      ],
    },
  ],
  tips: [
    "Gọi người được mentor bằng vai trò và cấp độ, như “bạn junior mới vào team thanh toán”, không cần tên thật.",
    {
      t: "Chuẩn bị một chuyện mentoring không thành công.",
      why: "Gợi ý của site. Chuyện đó cho thấy bạn đo kết quả thật và biết đổi cách làm.",
    },
  ],
  cards: [
    [
      "Kết quả của một chuyện mentoring nên là gì?",
      "Việc thật người được mentor tự làm được sau đó, gắn với mục tiêu ban đầu; không phải thành tích của bạn.",
    ],
    [
      "Mentor và sponsor khác nhau thế nào?",
      "Mentor chia sẻ kiến thức và kinh nghiệm; sponsor dùng ảnh hưởng của mình để mở cơ hội cho người kia.",
    ],
    [
      "Vì sao “trial by fire” là cách đào tạo kém?",
      "Người mới chỉ phản ứng với việc vặt, không có lộ trình học có thứ tự nên khó hiểu hệ thống từ nền tảng.",
    ],
  ],
});
