BK.topic({
  id: "beh-company-values",
  track: "beh",
  section: "beh-stories",
  title: "Gắn chuyện vào giá trị công ty",
  goal: "Đọc bộ giá trị công khai của công ty đích và gắn mỗi giá trị với chuyện có sẵn",
  needs: ["beh-common-questions"],
  tldr: {
    t: "Nhiều công ty chấm behavioral theo **bộ giá trị công khai** của họ. Đọc trang chính thức, gắn mỗi giá trị với 1–2 chuyện trong ngân hàng, rồi kể bằng **hành vi cụ thể**.",
    why: "Tech Interview Handbook ghi phần lớn công ty công nghệ lớn dùng giá trị công ty để chấm ứng viên ở vòng behavioral (https://www.techinterviewhandbook.org/behavioral-interview/). Amazon nói quy trình phỏng vấn của họ được thiết kế để xem ứng viên hợp và áp dụng được Leadership Principles tới đâu (https://www.aboutamazon.com/news/workplace/amazon-leadership-principles-interview).",
  },
  story: {
    problem: "Ứng viên vào vòng Amazon với ba chuyện hay, nhưng không chuyện nào cho thấy Dive Deep hay Frugality.",
    idea: "Lấy danh sách giá trị từ trang chính thức, lập bảng chéo giá trị với chuyện, rồi lấp ô trống.",
    tradeoff: "Ép chuyện cho khớp tên giá trị dễ nghe gượng; mỗi chuyện chỉ nên nhấn một, hai giá trị.",
  },
  sections: [
    {
      title: "Từ trang giá trị tới câu trả lời",
      flow: true,
      points: [
        {
          t: "**Lấy bản gốc** — đọc trang giá trị chính thức của công ty, không dùng bản tóm tắt của blog.",
          why: "Bản tóm tắt bên thứ ba hay thiếu giá trị hoặc diễn giải sai. Ví dụ, trang của Amazon hiện liệt kê 16 Leadership Principles (https://www.aboutamazon.com/about-us/leadership-principles). Danh sách có thể đổi, nên đọc bản hiện hành trước mỗi đợt phỏng vấn (suy luận của site).",
        },
        {
          t: "**Tách thành hành vi** — mỗi giá trị đổi thành một việc người khác nhìn thấy bạn làm.",
          why: "Ví dụ Dive Deep: Amazon mô tả leader bám chi tiết, kiểm tra thường xuyên, hoài nghi khi số liệu và giai thoại lệch nhau. Hành vi suy ra: bạn từng tự mở dữ liệu thô và thấy số liệu nói khác điều mọi người tin (gợi ý của site).",
        },
        {
          t: "**Gắn chuyện** — mỗi giá trị cần ít nhất một chuyện trong ngân hàng; ô trống thì tìm thêm chuyện thật.",
          why: "Amazon khuyên chuẩn bị nhiều ví dụ cho mỗi Leadership Principle (https://www.aboutamazon.com/news/workplace/amazon-leadership-principles-interview). Ngân hàng chuyện và bảng chéo: xem Khung STAR.",
        },
        {
          t: "**Kể bằng hành vi** — theo STAR, nói “tôi”, có kết quả đo được; không đọc lại tên giá trị.",
          why: "Amazon dặn dùng STAR, nói “tôi” thay vì “chúng tôi” khi kể thành tích, và kết quả có số làm ví dụ mạnh hơn (https://www.aboutamazon.com/news/workplace/amazon-leadership-principles-interview). Người chấm tự nhận ra giá trị từ hành vi; câu “tôi rất customer obsessed” không phải bằng chứng.",
        },
      ],
    },
    {
      title: "Amazon: giá trị và chuyện backend khớp",
      intro: "Cột giữa diễn lại ý trang chính thức; cột phải là gợi ý của site cho kỹ sư backend.",
      table: {
        head: ["Leadership Principle", "Trang chính thức nói", "Chuyện backend khớp"],
        rows: [
          {
            cells: ["**Customer Obsession**", "Bắt đầu từ khách hàng rồi làm ngược lại.", "Đổi thiết kế API vì đo thấy client gọi lỗi nhiều."],
            why: "Câu mở đầu của nguyên tắc này (https://www.aboutamazon.com/about-us/leadership-principles). Chuyện tốt nêu bạn biết khách hàng gặp gì bằng dữ liệu hay phản hồi nào, không chỉ “tôi quan tâm người dùng”.",
          },
          {
            cells: ["**Dive Deep**", "Bám chi tiết, hoài nghi khi số liệu và giai thoại lệch nhau.", "Tự đọc log, trace để tìm gốc một lỗi ai cũng đoán sai."],
            why: "Trang chính thức còn ghi không việc gì là quá nhỏ với leader (https://www.aboutamazon.com/about-us/leadership-principles). Cách thu hẹp lỗi quan trọng hơn con lỗi; xem Câu hỏi behavioral hay gặp.",
          },
          {
            cells: ["**Bias for Action**", "Nhiều quyết định đảo ngược được, không cần nghiên cứu quá lâu.", "Bật feature flag cho 1% traffic thay vì chờ review dài."],
            why: "Trang chính thức nói Amazon coi trọng rủi ro có tính toán. Chuyện mạnh nêu vì sao quyết định đó đảo ngược được, tức đường rollback cụ thể.",
          },
          {
            cells: ["**Frugality**", "Làm được nhiều hơn với ít hơn; ràng buộc sinh ra sáng tạo.", "Giảm số instance bằng cache hoặc batch, giữ nguyên latency."],
            why: "Trang chính thức ghi không có điểm cộng cho việc tăng headcount, ngân sách hay chi phí cố định (https://www.aboutamazon.com/about-us/leadership-principles). Nói kết quả bằng tài nguyên tiết kiệm, không cần con số tiền.",
          },
          {
            cells: ["**Are Right, A Lot**", "Tìm góc nhìn khác và cố bác bỏ niềm tin của chính mình.", "Chạy benchmark để thử giả thuyết của mình trước khi đề xuất."],
            why: "Câu then chốt là “work to disconfirm their beliefs” (https://www.aboutamazon.com/about-us/leadership-principles). Chuyện có lần bạn đổi ý nhờ dữ liệu là bằng chứng tốt nhất.",
          },
          {
            cells: ["**Deliver Results**", "Giao đúng chất lượng, đúng hạn; gặp trở ngại vẫn không bỏ cuộc.", "Giao migration đúng hạn dù mất một tuần vì sự cố."],
            why: "Trang chính thức nói leader tập trung vào đầu vào then chốt của công việc. Cắt phạm vi để kịp hạn: xem Ưu tiên khi thiếu thời gian.",
          },
        ],
      },
    },
    {
      title: "Công ty khác: đọc trang giá trị nào",
      table: {
        head: ["Công ty", "Trang công khai liệt kê", "Trang có nói dùng để phỏng vấn?"],
        rows: [
          {
            cells: ["Amazon", "16 Leadership Principles", "Có: phỏng vấn được thiết kế quanh các nguyên tắc này."],
            why: "Danh sách đầy đủ nằm ở https://www.aboutamazon.com/about-us/leadership-principles. Bài hướng dẫn phỏng vấn của Amazon nói ứng viên cần kể kinh nghiệm qua các nguyên tắc này (https://www.aboutamazon.com/news/workplace/amazon-leadership-principles-interview).",
          },
          {
            cells: ["Netflix", "8 giá trị, như Judgment, Candor, Courage, Curiosity", "Trang chỉ nhắc Inclusion khi nói về trải nghiệm phỏng vấn."],
            why: "Tám giá trị trên trang văn hoá: Selflessness, Judgment, Candor, Creativity, Courage, Inclusion, Curiosity, Resilience (https://jobs.netflix.com/culture).",
          },
          {
            cells: ["Meta", "6 giá trị, như “Move fast”, “Focus on long-term impact”", "Không thấy câu nào nói dùng để chấm phỏng vấn."],
            why: "Sáu giá trị trên trang văn hoá: Move fast, Build awesome things, Be direct and respect your colleagues, Focus on long-term impact, Live in the future, Meta, Metamates, me (https://www.metacareers.com/culture). Vẫn nên đọc, vì câu hỏi về động lực thường chạm tới chúng (suy luận của site).",
          },
        ],
      },
    },
    {
      title: "Bẫy khi gắn chuyện",
      points: [
        {
          t: "Nhắc tên giá trị thay cho hành vi: “Tôi luôn ownership.”",
          why: "Người chấm ghi lại việc bạn làm, không ghi khẩu hiệu. Tên giá trị chỉ nên xuất hiện nếu interviewer hỏi thẳng.",
        },
        {
          t: "Một chuyện kể cho mọi giá trị.",
          why: "Cùng một vòng nhiều người phỏng vấn, chuyện lặp làm hồ sơ mỏng; xem mẹo ở Câu hỏi behavioral hay gặp.",
        },
        {
          t: "Bịa hoặc phóng đại chuyện cho đủ ô trong bảng.",
          why: "Câu đào sâu (“cụ thể bạn làm gì”, “số đó đo thế nào”) làm lộ chuyện bịa. Ô trống thì dùng chuyện gần nhất và nói rõ phần nào khớp.",
        },
      ],
    },
  ],
  tips: [
    "Thêm một cột “giá trị” vào bảng chéo ngân hàng chuyện cho từng công ty đích (gợi ý của site).",
    {
      t: "Hỏi recruiter vòng behavioral chấm theo bộ giá trị nào.",
      why: "Gợi ý của site. Trang giá trị công khai không phải lúc nào cũng là bảng chấm thật; recruiter biết rõ hơn.",
    },
  ],
  cards: [
    [
      "Vì sao phải đọc trang giá trị chính thức thay vì bản tóm tắt?",
      "Bản tóm tắt hay thiếu hoặc diễn giải sai; danh sách có thể đổi. Amazon hiện liệt kê 16 Leadership Principles.",
    ],
    [
      "Kể chuyện cho Dive Deep thì nhấn vào đâu?",
      "Bạn tự xuống chi tiết: đọc log, dữ liệu thô, thấy số liệu lệch với điều mọi người tin và tìm ra gốc.",
    ],
    [
      "Amazon dặn ứng viên kể chuyện thế nào?",
      "Theo STAR, nói “tôi” thay vì “chúng tôi”, kết quả có số, và chuẩn bị nhiều ví dụ cho mỗi nguyên tắc.",
    ],
  ],
});
