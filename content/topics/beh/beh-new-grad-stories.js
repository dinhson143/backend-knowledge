BK.topic({
  id: "beh-new-grad-stories",
  track: "beh",
  section: "beh-stories",
  title: "Behavioral cho new grad và intern",
  goal: "Biến đồ án, kỳ thực tập và open source thành câu chuyện STAR có phần việc riêng và kết quả",
  needs: ["beh-star-stories"],
  tldr: {
    t: "New grad và intern được chấm theo **kỳ vọng cấp junior**: một task là đủ scope. Lấy chuyện từ **đồ án, thực tập, open source**, nhấn phần việc của bạn và kết quả.",
    why: "Rubric của Tech Interview Handbook mô tả chuyện mức junior là thay đổi trong phần việc của mình, bất đồng chi tiết implement với một đồng nghiệp (https://www.techinterviewhandbook.org/behavioral-interview-rubrics/). Trang tuyển dụng của Amazon Ads viết ví dụ từ dự án đại học, thậm chí thời đi học, đều cho thấy năng lực (https://advertising.amazon.com/careers/re-exploring-careers/amazon-interview-preparation).",
  },
  story: {
    problem: "Sinh viên nghĩ mình “chưa có kinh nghiệm” nên trả lời chung chung hoặc kể bài tập theo đề bài của thầy.",
    idea: "Đào lại đồ án, thực tập, đóng góp open source; tách phần việc của mình và tìm bằng chứng đo được.",
    tradeoff: "Chuyện nhỏ dễ nghe tầm thường; phải bù bằng quyết định rõ và bài học cụ thể.",
  },
  table: {
    head: ["Nguồn chuyện", "Tín hiệu mạnh nhất", "Bằng chứng nên có"],
    rows: [
      {
        cells: ["**Đồ án nhóm**", "Chia việc, xử lý bất đồng, giữ deadline.", "Phần bạn làm theo commit, kết quả demo hoặc điểm."],
        why: "Câu trả lời mẫu của Tech Interview Handbook mở đầu bằng “tôi là trưởng nhóm một đồ án” (https://www.techinterviewhandbook.org/behavioral-interview/). Đồ án nhóm có đủ người, mốc và xung đột nên khớp nhiều nhóm câu hỏi.",
      },
      {
        cells: ["**Kỳ thực tập**", "Học nhanh, nhận feedback, giao việc thật cho người dùng thật.", "Thứ đã lên production, feedback của mentor."],
        why: "Danh sách câu hỏi của Handbook có “Kể về kỳ thực tập của bạn” và “Ngoài kiến thức kỹ thuật, bạn học được gì khi thực tập?” (https://www.techinterviewhandbook.org/behavioral-interview-questions/). Câu sau chờ bài học về cách làm việc, không phải tên công nghệ.",
      },
      {
        cells: ["**Open source**", "Giao tiếp bằng văn bản, nhận review, làm theo quy ước dự án.", "Link issue, pull request và thảo luận công khai."],
        why: "Open Source Guide viết mọi đóng góp open source đều công khai, và đóng góp lớn nên mở issue hỏi trước khi làm (https://opensource.guide/how-to-contribute/). Người hỏi kiểm được nên chuyện có sức nặng hơn lời kể.",
      },
      {
        cells: ["**Dự án cá nhân**", "Tự học, động lực, đi tới bản chạy được.", "Repo, bản demo, số người dùng nếu có."],
        why: "Gợi ý của site: dự án tự làm không ai giao nên trả lời tốt câu động lực và học nhanh. Thiếu người khác tham gia nên ít dùng được cho câu xung đột.",
      },
      {
        cells: ["**CLB, hackathon, việc làm thêm**", "Dẫn dắt, phối hợp, làm dưới áp lực thời gian.", "Quy mô sự kiện, vai trò, kết quả cụ thể."],
        why: "Open Source Guide nêu việc tổ chức người và giải quyết xung đột là kỹ năng lãnh đạo luyện được ngoài code. Ý áp cho CLB, hackathon là suy luận của site.",
      },
    ],
  },
  sections: [
    {
      title: "Từ trải nghiệm tới câu chuyện",
      intro: "Bốn bước soạn một chuyện; cách chia là gợi ý của site, khi kể vẫn theo STAR.",
      flow: true,
      points: [
        {
          t: "**Liệt kê nguồn** — ghi mọi đồ án, kỳ thực tập, đóng góp, CLB trong hai ba năm gần nhất.",
          why: "Nhớ lại trước khi lọc giúp không bỏ sót chuyện tốt. Tech Interview Handbook viết người hỏi muốn nghe một thử thách gần đây (https://www.techinterviewhandbook.org/behavioral-interview/).",
        },
        {
          t: "**Gắn nhóm câu hỏi** — mỗi chuyện ghi nhóm nó trả lời được: xung đột, thất bại, học nhanh, dẫn dắt.",
          why: "Một chuyện đồ án tốt thường trả lời được hai ba nhóm. Nhóm nào chưa có chuyện thì quay lại bước liệt kê; danh sách nhóm ở Câu hỏi behavioral hay gặp.",
        },
        {
          t: "**Tách phần của bạn** — viết riêng việc bạn đề xuất, quyết định và tự làm, khác với việc cả nhóm làm.",
          why: "Câu đào sâu “cụ thể bạn làm gì” làm lộ chuyện bạn đứng ngoài. Lịch sử commit, issue và tin nhắn nhóm giúp nhớ lại chính xác.",
        },
        {
          t: "**Tìm bằng chứng** — một con số hoặc kết quả quan sát được: thời gian chạy, số người dùng, lỗi giảm.",
          why: "Amazon Ads khuyên nói cụ thể cả scope lẫn tác động. Không có số thì kết quả quan sát được cũng đủ, ví dụ nhóm dùng tiếp script bạn viết.",
        },
      ],
    },
    {
      title: "Câu hỏi riêng cho new grad và intern",
      intro: "Câu lấy từ danh sách công khai của Tech Interview Handbook; cột cách trả lời là gợi ý của site.",
      table: {
        head: ["Câu hỏi", "Người hỏi muốn nghe", "Cách trả lời"],
        rows: [
          {
            cells: ["“Dự án khó nhất trong hay ngoài trường 6 tháng qua?”", "Cách bạn tiếp cận vấn đề khó.", "Chọn chuyện có quyết định kỹ thuật, kể ngõ cụt và lúc đổi hướng."],
            why: "Câu này có trong danh sách của Airbnb trên Handbook. Mạch kể vấn đề khó: xem Kể chuyện bug khó & kiên trì.",
          },
          {
            cells: ["“Ngoài kỹ thuật, bạn học được gì khi thực tập?”", "Bài học về cách làm việc với người khác.", "Một thói quen mới cụ thể, có ví dụ bạn đã áp dụng lại."],
            why: "Câu này có trong danh sách của Slack trên Handbook. Ví dụ hợp: viết mô tả pull request rõ hơn sau review, hỏi sớm khi bị chặn.",
          },
          {
            cells: ["“Điều bạn không muốn lặp lại từ kỳ thực tập?”", "Bạn tự nhìn lại mà không đổ lỗi.", "Một điều trung tính và điều bạn tìm ở vị trí mới."],
            why: "Câu này có trong danh sách của Airbnb trên Handbook. Chê mentor hay công ty cũ là bẫy giống câu vì sao nghỉ việc; xem Lý do nghỉ việc & khoảng trống CV.",
          },
        ],
      },
    },
    {
      title: "Bẫy hay gặp (gợi ý của site)",
      points: [
        {
          t: "Kể đồ án như bài tập: “thầy giao đề, nhóm làm theo đề”, không có quyết định nào của bạn.",
          why: "Behavioral chấm hành vi bạn chọn. Chọn công nghệ, chia việc, xử lý thành viên trễ việc là chỗ có quyết định để kể.",
        },
        {
          t: "Đổ lỗi bạn cùng nhóm không làm việc trong chuyện xung đột.",
          why: "Người hỏi nghe bạn đã làm gì để nhóm vẫn tới đích: hỏi lý do, chia lại việc, báo người hướng dẫn. Kể thành chuyện than phiền thì mất điểm hợp tác.",
        },
        {
          t: "Liệt kê công nghệ thay cho vấn đề và kết quả.",
          why: "Tên framework không phải hành vi. Chuyện học nhanh cần vấn đề thật và cách bạn học; xem Feedback & học nhanh.",
        },
        {
          t: "Chuyện quá lớn so với vai trò thật: nhận cả hệ thống của công ty thực tập là của mình.",
          why: "Câu đào sâu lộ ngay. Nói đúng phạm vi task của bạn, rồi nêu tác động của task đó lên hệ thống lớn hơn.",
        },
      ],
    },
  ],
  tips: [
    "Gắn link repo hoặc pull request đáng kể nhất vào CV để người hỏi tự xem trước buổi (gợi ý của site).",
    {
      t: "Chuẩn bị ít nhất một chuyện không từ đồ án cho câu xung đột hay thất bại.",
      why: "Gợi ý của site: mọi chuyện cùng một đồ án làm người hỏi thấy trải nghiệm hẹp. Kỳ thực tập hoặc việc làm thêm cho bối cảnh khác.",
    },
  ],
  cards: [
    [
      "Vì sao new grad không cần chuyện quy mô lớn?",
      "Người hỏi chấm theo kỳ vọng junior: một task trong phần việc của mình là đủ scope, nên đồ án, thực tập, open source đều dùng được.",
    ],
    [
      "Vì sao chuyện open source có sức nặng?",
      "Issue, pull request và thảo luận đều công khai nên người hỏi kiểm được phần bạn làm và cách bạn giao tiếp.",
    ],
    [
      "Vì sao phải tách phần của bạn khỏi việc cả nhóm?",
      "Behavioral chấm hành vi của bạn; câu đào sâu “cụ thể bạn làm gì” sẽ lộ ngay nếu bạn chỉ đứng ngoài.",
    ],
  ],
});
