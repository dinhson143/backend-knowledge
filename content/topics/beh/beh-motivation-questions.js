BK.topic({
  id: "beh-motivation-questions",
  track: "beh",
  section: "beh-stories",
  title: "Câu hỏi động lực & định hướng",
  goal: "Trả lời “vì sao công ty này” và “5 năm nữa” bằng lý do cụ thể nối với chuyện của bạn",
  needs: ["beh-common-questions", "beh-company-values"],
  tldr: {
    t: "Câu hỏi động lực kiểm bạn có **lý do thật, cụ thể** chọn vị trí này. Trả lời bằng 2–3 điều về sản phẩm hay bài toán, mỗi điều **nối với việc bạn đã làm**.",
    why: "Rubric của Tech Interview Handbook có mục Motivation: ứng viên tốt tự có động lực và say mê công nghệ, sản phẩm có tác động thật (https://www.techinterviewhandbook.org/behavioral-interview-rubrics/). Con số 2–3 lý do và cách nối với chuyện là gợi ý của site.",
  },
  story: {
    problem: "Ứng viên trả lời “công ty lớn, môi trường tốt, nhiều cơ hội học hỏi”, câu dùng được cho mọi nơi.",
    idea: "Đọc nguồn chính thức của công ty, chọn vài điều cụ thể, nối mỗi điều với kinh nghiệm hoặc điều bạn muốn làm.",
    tradeoff: "Tìm hiểu kỹ tốn thời gian cho từng công ty; chỉ đáng làm sâu với công ty bạn thật sự muốn vào.",
  },
  table: {
    head: ["Câu hỏi", "Người hỏi kiểm gì", "Khung trả lời (gợi ý của site)"],
    rows: [
      {
        cells: ["**“Vì sao công ty này?”**", "Bạn đã tìm hiểu và có lý do riêng.", "Điều cụ thể về sản phẩm hay bài toán, nối với kinh nghiệm của bạn."],
        why: "Câu này đứng đầu danh sách câu hay gặp của Tech Interview Handbook (https://www.techinterviewhandbook.org/behavioral-interview-questions/). Với Airbnb, Handbook ghi thích du lịch hay khen công ty tăng trưởng có thể là câu tốt, nhưng nên cho thấy mối gắn bó sâu với sản phẩm.",
      },
      {
        cells: ["**“Vì sao rời chỗ cũ?”**", "Bạn hướng tới điều gì, không chạy trốn.", "Câu trả lời ngắn, trung thực, hướng về vị trí mới."],
        why: "Câu này có chủ đề riêng; xem Lý do nghỉ việc & khoảng trống CV.",
      },
      {
        cells: ["**“5 năm nữa bạn ở đâu?”**", "Hướng phát triển của bạn khớp với vị trí.", "Một hướng kỹ năng hoặc scope, bước đầu chính là vị trí này."],
        why: "Handbook ghi câu này cho vài công ty như Stripe, Stack Overflow, nhưng không đưa cách trả lời. Khung ở cột bên là gợi ý của site.",
      },
      {
        cells: ["**“Bạn tìm gì ở vị trí tiếp theo?”**", "Điều bạn cần có khớp với điều team có.", "Hai ba tiêu chí thật: loại bài toán, cách làm việc, cơ hội học."],
        why: "Handbook ghi câu “Why Lyft? What are you looking for in the next role?”. Tiêu chí thật còn giúp bạn tự đánh giá team; xem Vòng hiring manager & team match.",
      },
    ],
  },
  sections: [
    {
      title: "Soạn câu “vì sao công ty này”",
      intro: "Bốn bước theo thứ tự; cách chia là gợi ý của site.",
      flow: true,
      points: [
        {
          t: "**Đọc nguồn chính thức** — sản phẩm, blog kỹ thuật, trang giá trị và tin tuyển của đúng team.",
          why: "Trang tuyển dụng của Amazon Ads khuyên hiểu Leadership Principles, văn hoá của Amazon, công việc của tổ chức và tìm hiểu người sẽ phỏng vấn mình (https://advertising.amazon.com/careers/re-exploring-careers/amazon-interview-preparation). Cách đọc trang giá trị: xem Gắn chuyện vào giá trị công ty.",
        },
        {
          t: "**Chọn 2–3 điều cụ thể** — một bài toán kỹ thuật, một đặc điểm sản phẩm, một cách làm việc bạn muốn có.",
          why: "Điều cụ thể cho thấy bạn đã tìm hiểu; câu chung như “công ty lớn” không phân biệt bạn với ứng viên khác. Tránh lý do chỉ về lương, phúc lợi hay thương hiệu.",
        },
        {
          t: "**Nối với bạn** — mỗi điều gắn với việc bạn đã làm hoặc điều bạn muốn làm tiếp.",
          why: "Câu nối biến lời khen công ty thành lý do bạn hợp vị trí. Ví dụ: team làm hệ thống thanh toán nhiều region, bạn từng xử lý idempotency cho cổng thanh toán.",
        },
        {
          t: "**Tập nói dưới một phút** — nói thành tiếng, cắt phần khen chung, giữ phần nối.",
          why: "Câu động lực không cần STAR nên dễ lan man. Bản ngắn dùng lại được ở recruiter screen; xem Vòng recruiter screen.",
        },
      ],
    },
    {
      title: "Câu “5 năm nữa”",
      intro: "Không nguồn công khai nào đưa đáp án chuẩn; các ý dưới đây là gợi ý của site.",
      points: [
        {
          t: "Nói **hướng**, không nói chức danh: sâu hơn một mảng kỹ thuật, hoặc mở rộng scope ra nhiều team.",
          why: "Chức danh và thang cấp khác nhau giữa các công ty, nên hứa một chức danh dễ nghe xa thực tế. Hướng IC lên cao có nhiều kiểu; xem Tín hiệu staff & hiring committee.",
        },
        {
          t: "Nối hướng đó với vị trí đang tuyển: vài năm đầu ở đây là bước đầu tiên.",
          why: "Người hỏi lo bạn đi sớm hoặc vị trí không khớp mong muốn. Câu nối trả lời đúng mối lo đó.",
        },
        {
          t: "Chưa chắc hướng thì nói thật điều bạn muốn thử, kèm cách bạn sẽ tìm ra.",
          why: "Câu “tôi chưa biết” bỏ lửng nghe thiếu suy nghĩ; nói rõ điều đang cân nhắc thì vẫn cho thấy bạn tự định hướng.",
        },
        {
          t: "Tránh câu làm người hỏi lo: muốn mở công ty riêng sớm, muốn đổi hẳn sang mảng khác.",
          why: "Câu đó có thể thật, nhưng nói ở buổi phỏng vấn khiến người hỏi đoán bạn sẽ không ở lâu.",
        },
      ],
    },
  ],
  tips: [
    {
      t: "Chuẩn bị câu hỏi ngược có thật cho công ty; đó cũng là bằng chứng động lực.",
      why: "Amazon Ads viết câu hỏi chu đáo về vị trí và tổ chức cho thấy động lực thật với cơ hội. Danh sách câu hỏi ngược: xem Tự giới thiệu & hỏi ngược.",
    },
    "Không nói sai về sản phẩm của họ: kiểm lại tên, tính năng, thị trường trước buổi (gợi ý của site).",
  ],
  cards: [
    [
      "Vì sao phải nối mỗi lý do với việc bạn đã làm?",
      "Câu nối biến lời khen công ty thành bằng chứng bạn hợp vị trí, thay vì chỉ cho thấy bạn đọc trang giới thiệu.",
    ],
    [
      "Vì sao câu “5 năm nữa” nên nói hướng, không nói chức danh?",
      "Chức danh khác nhau giữa các công ty nên dễ nghe xa thực tế; hướng nối với vị trí trả lời đúng mối lo bạn đi sớm.",
    ],
    [
      "Vì sao câu “công ty lớn, nhiều cơ hội học hỏi” yếu?",
      "Dùng được cho mọi công ty nên không cho thấy bạn đã tìm hiểu hay có lý do riêng.",
    ],
  ],
});
