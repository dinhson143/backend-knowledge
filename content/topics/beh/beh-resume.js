BK.topic({
  id: "beh-resume",
  track: "beh",
  section: "beh-process",
  title: "Viết CV kỹ sư phần mềm",
  goal: "Viết CV một trang có dòng thành tích đo được, khớp từ khoá tin tuyển và qua được ATS",
  needs: ["beh-star-stories"],
  tldr: {
    t: "CV là **cửa lọc đầu tiên**: một trang, kinh nghiệm mới nhất trước, mỗi dòng là **thành tích có số** chứ không phải nhiệm vụ. Chỉnh từ khoá theo từng tin tuyển để qua **ATS**.",
    why: "ATS (applicant tracking system) là phần mềm nhận và lọc hồ sơ. Tech Interview Handbook dặn dùng một trang, xếp kinh nghiệm theo thời gian ngược và định lượng kết quả khi có thể (https://www.techinterviewhandbook.org/resume/). Lọc CV đứng trước mọi vòng phỏng vấn; xem Quy trình & rubric phỏng vấn.",
  },
  story: {
    problem: "CV hai trang ghi “phụ trách backend, dùng Java, Kafka”, không một con số; người lọc đọc lướt rồi bỏ qua.",
    idea: "Mỗi dòng kể một thành tích: việc bạn làm và kết quả đo được, lấy từ ngân hàng câu chuyện STAR.",
    tradeoff: "Chỉnh CV theo từng tin tuyển tốn thời gian, nhưng một bản chung dễ thiếu từ khoá mà bộ lọc tìm.",
  },
  diagrams: [
    {
      src: "content/svg/beh-resume-star-to-line.svg",
      caption: "Chuyện migration trong ngân hàng STAR thành một dòng CV theo công thức tóm tắt thành tích, hành động, kết quả định lượng.",
      source: "https://www.techinterviewhandbook.org/resume/",
    },
  ],
  sections: [
    {
      title: "Các mục theo thứ tự",
      intro: "Thứ tự Tech Interview Handbook khuyên dùng; người dưới 3 năm kinh nghiệm có thể đưa Học vấn lên đầu.",
      table: {
        head: ["Mục", "Viết gì", "Lưu ý"],
        rows: [
          {
            cells: ["**Tóm tắt**", "Một headline ngắn và một đoạn mở bằng vai trò của bạn.", "Nói vì sao bạn hợp vị trí đang tuyển."],
            why: "Handbook dặn headline dưới 10 từ, đoạn tóm tắt dưới 50 từ, viết chủ động và mở bằng danh từ chỉ vai trò như “Software Engineer” (https://www.techinterviewhandbook.org/resume/).",
          },
          {
            cells: ["**Liên hệ**", "Tên, điện thoại, email cá nhân, thành phố, LinkedIn.", "Không dùng email hay số điện thoại công ty hiện tại."],
            why: "Handbook chỉ cần địa chỉ đủ cho biết bạn ở khu vực nào, và cấm ghi số điện thoại hay email công ty.",
          },
          ["**Kỹ năng**", "Ngôn ngữ, framework, hạ tầng khớp với tin tuyển.", "Đây là chỗ đầu tiên đặt từ khoá."],
          {
            cells: ["**Kinh nghiệm**", "Mới nhất trước; mỗi chỗ ghi công ty, chức danh, mốc tháng/năm.", "Mỗi chỗ vài dòng thành tích mạnh nhất."],
            why: "Handbook ghi mốc dạng MM/YYYY và khuyên nêu vài thành tích mạnh thay vì liệt kê nhiều việc bình thường. Mốc phải khớp lời kể; xem Lý do nghỉ việc & khoảng trống CV.",
          },
          {
            cells: ["**Học vấn**", "Bằng, trường, năm tốt nghiệp.", "GPA chỉ ghi khi cao."],
            why: "Handbook chỉ ghi GPA khi trên 3.50/4.00, và đưa mục này lên trên khi còn đi học hoặc dưới 3 năm kinh nghiệm.",
          },
          {
            cells: ["**Dự án**", "Ít nhất hai dự án, có link xem được như GitHub.", "Hợp với người ít kinh nghiệm hoặc đổi mảng."],
            why: "Handbook dặn ghi ít nhất hai dự án kèm link; giải thưởng chỉ ghi khi liên quan tới công việc.",
          },
        ],
      },
    },
    {
      title: "Viết một dòng thành tích",
      intro: "Bốn bước biến một chuyện STAR thành một dòng CV.",
      flow: true,
      points: [
        {
          t: "**Lấy chuyện từ ngân hàng** — chọn chuyện STAR có kết quả đo được và liên quan vị trí.",
          why: "Phần Result của STAR chính là con số của dòng CV, nên ngân hàng câu chuyện dùng được cho cả CV lẫn vòng behavioral. Xem Khung STAR.",
        },
        {
          t: "**Tóm thành tích** — mở dòng bằng một cụm ngắn nói bạn đạt được gì.",
          why: "Công thức của Tech Interview Handbook: “[tóm tắt thành tích]: [hành động] dẫn tới [kết quả định lượng]” (https://www.techinterviewhandbook.org/resume/). Đặt kết quả ở đầu dòng giúp người đọc lướt thấy ngay (gợi ý của site).",
        },
        {
          t: "**Nêu hành động của bạn** — động từ chủ động, nói phần bạn làm chứ không phải cả team.",
          why: "Dòng “tham gia dự án X” không cho biết bạn làm gì. Interviewer sẽ hỏi phần nào là của bạn, nên dòng CV phải khớp câu trả lời đó (gợi ý của site).",
        },
        {
          t: "**Chốt bằng số** — latency, chi phí, số sự cố hay số user, trước và sau.",
          why: "Handbook dặn định lượng kết quả khi có thể. Số nhạy cảm thì làm tròn hoặc dùng tỉ lệ phần trăm (gợi ý của site).",
        },
      ],
      table: {
        head: ["Dòng yếu", "Dòng mạnh (ví dụ site tự soạn)"],
        rows: [
          ["Phụ trách service thanh toán bằng Java.", "Giảm p99 checkout: tách fraud check sang queue, từ 1,2 s xuống 300 ms."],
          ["Viết migration cho database.", "Hết sự cố migration: thêm checklist và review bắt buộc, 0 sự cố 2 quý."],
          ["Dùng Kafka, Redis, Kubernetes.", "Hết consumer lag: tăng partition và batch, lag từ 3 giờ xuống dưới 1 phút."],
        ],
      },
    },
    {
      title: "Từ khoá và ATS",
      points: [
        {
          t: "Lấy từ khoá bắt buộc và nên có từ tin tuyển, viết đúng chữ của tin.",
          why: "Handbook dặn đặt từ khoá vào Kỹ năng trước, rồi lồng vào Kinh nghiệm và Học vấn (https://www.techinterviewhandbook.org/resume/). Một số ATS tính tần suất từ khoá và suy số năm kinh nghiệm từ chỗ kỹ năng xuất hiện.",
        },
        {
          t: "Ghi tên đầy đủ kèm viết tắt, ví dụ “Continuous Integration (CI)”.",
          why: "Handbook dặn ghi cả tên đầy đủ của viết tắt phổ biến, như Amazon Web Services cho AWS. Ghi cả hai dạng để khớp dù tin tuyển dùng dạng nào (suy luận của site).",
        },
        {
          t: "Ứng tuyển một loại vai trò chung thì gom 3–5 tin tuyển và lấy các từ chung.",
          why: "Handbook dặn chỉnh CV cho từng đơn; với loại vai trò chung, các từ lặp lại ở nhiều tin là từ khoá đáng đặt nhất.",
        },
        {
          t: "Không nhồi từ khoá; mỗi từ khoá nên nằm trong một dòng thành tích thật.",
          why: "Handbook cảnh báo keyword stuffing. Từ khoá không có chuyện đi kèm dễ lộ khi interviewer hỏi sâu (gợi ý của site).",
        },
        {
          t: "Thử dán CV vào file văn bản thuần, tìm chữ mất, ký tự hỏng, mục lộn xộn.",
          why: "Handbook gọi đây là plain text test, vì chữ trích ra được là điều kiện để ATS phân tích CV. Phần nào hỏng khi dán thì nhiều khả năng bộ lọc cũng đọc hỏng (suy luận của site).",
        },
      ],
    },
    {
      title: "Định dạng",
      table: {
        head: ["Hạng mục", "Nên làm"],
        rows: [
          {
            cells: ["Độ dài và file", "Một trang, soạn bằng Word hoặc Google Docs, nộp PDF có chữ chọn được."],
            why: "Handbook dặn không dùng công cụ thiết kế đồ hoạ hay trình tạo CV trực tuyến, và coi chữ trích ra được là điều kiện để phân tích dễ (https://www.techinterviewhandbook.org/resume/).",
          },
          {
            cells: ["Chữ và lề", "Arial, Calibri hoặc Garamond từ cỡ 10; lề 0,5 inch."],
            why: "Handbook dặn không đặt thông tin ở header, footer mà để hết trong thân, và không thêm ký hiệu vào tiêu đề mục. Font lạ có thể biến chữ thành ký tự đặc biệt ATS không đọc được.",
          },
        ],
      },
    },
  ],
  tips: [
    {
      t: "Mỗi dòng trên CV là một câu interviewer có thể hỏi; chỉ ghi điều bạn kể sâu được.",
      why: "Gợi ý của site. Dự án nổi bật trên CV thường thành câu “kể về dự án này”; xem Kể sâu về dự án.",
    },
    {
      t: "Không nộp nhiều vị trí cùng lúc ở một công ty; chọn vị trí hợp nhất.",
      why: "Lời khuyên này có trong Tech Interview Handbook (https://www.techinterviewhandbook.org/resume/). Muốn biết vị trí khác có hợp hơn không thì hỏi ở cuộc gọi đầu; xem Vòng recruiter screen.",
    },
  ],
  cards: [
    [
      "Một dòng thành tích trên CV gồm những phần nào?",
      "Tóm tắt thành tích, hành động của chính bạn, và kết quả định lượng như latency, chi phí hay số sự cố.",
    ],
    [
      "Vì sao phải chỉnh từ khoá theo tin tuyển?",
      "ATS và người lọc tìm đúng chữ trong tin tuyển; CV chung dễ thiếu từ khoá dù bạn có kỹ năng đó.",
    ],
    [
      "Kiểm CV có đọc được bằng ATS không bằng cách nào?",
      "Dán toàn bộ CV vào file văn bản thuần, xem có chữ mất, ký tự hỏng hay mục lộn xộn không.",
    ],
  ],
});
