BK.topic({
  id: "beh-star-stories",
  track: "beh",
  section: "beh-stories",
  title: "Khung STAR",
  goal: "Kể một câu chuyện theo STAR và có sẵn ngân hàng câu chuyện",
  tldr: {
    t: "Behavioral chấm **hành vi bạn đã làm thật**. Kể theo STAR thêm một câu bài học. Chuẩn bị sẵn **6–8 câu chuyện**, mỗi chuyện gắn nhãn chủ đề.",
    why: "Người hỏi dùng quá khứ để đoán cách bạn làm ở team họ, nên cần chi tiết **bạn làm gì, vì sao** (https://www.techinterviewhandbook.org/behavioral-interview/). Handbook gợi ý 3–5 dự án; con số 6–8 chuyện là gợi ý của site để mỗi nhóm câu hỏi có một chuyện.",
  },
  story: {
    problem: "Kể bối cảnh năm phút, nói “chúng tôi” suốt, kết bằng “rồi cũng xong”; bí câu “kể về thất bại”.",
    idea: "Chọn sẵn chuyện, viết STAR dạng gạch đầu dòng, tập kể thành tiếng khoảng 2 phút.",
    tradeoff: "Mất vài buổi đào trí nhớ và số liệu; kể quá trơn như học thuộc thì mất tự nhiên.",
  },
  diagrams: [
    {
      src: "content/svg/beh-star-stories-time-split.svg",
      caption: "Một câu trả lời STAR chia thời gian thế nào, minh hoạ bằng chuyện migration khoá bảng, so với bản lỗi bối cảnh dài và thiếu kết quả.",
      source: "https://www.techinterviewhandbook.org/behavioral-interview/",
    },
  ],
  sections: [
    {
      title: "Bốn phần của STAR",
      intro: "Kể theo thứ tự S, T, A, R rồi thêm bài học; Action là phần dài nhất.",
      as: "flow",
      flow: true,
      table: {
        head: ["Phần", "Nói gì", "Tỉ trọng gợi ý"],
        rows: [
          {
            cells: ["**S**: Situation", "Bối cảnh gọn: team, hệ thống, quy mô", "~15%"],
            why: "Mỗi câu bối cảnh là một câu không nói về bạn. Bối cảnh dài là lỗi phổ biến nhất.",
          },
          {
            cells: ["**T**: Task", "Trách nhiệm **của bạn**, ràng buộc", "~10%"],
            why: "Tách việc của bạn khỏi việc team. Tự phát hiện và tự nhận việc là tín hiệu ownership mạnh.",
          },
          {
            cells: ["**A**: Action", "Từng bước, **vì sao**, đã loại gì", "~50–60%"],
            why: "Đây là phần được chấm: nói “tôi đề xuất…, vì…” thay vì “team đã…”. Nêu phương án đã loại cho thấy quyết định có cân nhắc.",
          },
          {
            cells: ["**R**: Result", "Kết quả đo được, ảnh hưởng người dùng", "~15%"],
            why: "Con số biến “làm tốt” thành bằng chứng: p99 từ 2 s xuống 300 ms. Không có số thì nêu kết quả quan sát được (team áp dụng quy trình mới).",
          },
          {
            cells: ["(+) Bài học", "Rút ra gì, lần sau làm khác gì", "1–2 câu"],
            why: "Handbook gợi ý thêm Reflection vì nó thể hiện mức senior (https://www.techinterviewhandbook.org/behavioral-interview/). Với câu thất bại, phần này quan trọng ngang Action.",
          },
        ],
      },
    },
    {
      title: "Chọn câu chuyện nào",
      points: [
        {
          t: "Ưu tiên chuyện **tác động lớn**, phức tạp và **bạn tham gia sâu**, trong 2–3 năm gần nhất.",
          why: "Ba tiêu chí của Tech Interview Handbook (https://www.techinterviewhandbook.org/behavioral-interview/). Chuyện bạn đứng ngoài lộ ngay khi bị hỏi “cụ thể bạn làm gì”.",
        },
        {
          t: "**Đa dạng**: ra mắt thành công, thất bại, xung đột, dẫn dắt, việc mơ hồ, học nhanh.",
          why: "Mỗi loại khớp một nhóm câu hỏi (xem Câu hỏi behavioral hay gặp). Thiếu loại nào thì phải ứng biến, thường thiếu kết quả hoặc bài học.",
        },
        {
          t: "Dùng chuyện **thật**, ẩn tên được; không bịa, không nhận công người khác.",
          why: "Câu đào sâu làm lộ chuyện bịa rất nhanh. Nói rõ “tôi làm tròn số” hay “một khách hàng lớn” là đủ.",
        },
        {
          t: "Mới đi làm: dùng đồ án, thực tập, dự án cá nhân, open source.",
          why: "Người hỏi chấm theo kỳ vọng của cấp độ, không đòi quy mô lớn. Xem Behavioral cho new grad và intern.",
        },
      ],
    },
    {
      title: "Ngân hàng câu chuyện: một bảng chéo",
      intro: "Mỗi chuyện một dòng, gắn nhãn chủ đề; trước buổi đọc lướt bảng này thay vì kịch bản. Ví dụ của một kỹ sư backend.",
      table: {
        head: ["Câu chuyện", "Chủ đề trả lời được", "Con số chốt"],
        rows: [
          {
            cells: ["Tách thông báo khỏi đặt hàng bằng queue", "Dự án tự hào, quyết định, ảnh hưởng", "p99 1,8 s → 250 ms"],
            why: "Chuyện kỹ thuật mạnh trả lời cả “dự án khó nhất” lẫn “thuyết phục team”. Bản kể đầy đủ theo sáu phần: xem Kể sâu về dự án.",
          },
          {
            cells: ["Migration khoá bảng, sập checkout 20 phút", "Thất bại, xử lý sự cố, quy trình", "0 sự cố migration trong 2 quý"],
            why: "Lỗi thật của bạn, xử lý có trách nhiệm, thay đổi lâu dài (checklist, review, công cụ chạy online).",
          },
          {
            cells: ["Bất đồng tech lead: cache hay read replica", "Xung đột, dữ liệu, cam kết", "Benchmark 2 ngày chốt được"],
            why: "Phương án bạn không được chọn mà vẫn làm hết sức là điểm cộng.",
          },
          {
            cells: ["Báo cáo đối soát không có spec", "Mơ hồ, chủ động, làm với nghiệp vụ", "Đối soát tay 2 ngày → 2 giờ"],
            why: "Câu mơ hồ chấm việc tự hỏi, chia nhỏ, giao bản đầu sớm thay vì chờ.",
          },
          {
            cells: ["Kèm một bạn mới vào on-call", "Dẫn dắt, giúp người khác, feedback", "Tự on-call sau 3 tuần"],
            why: "Không có chức danh lead vẫn được chấm, nhất là từ mid trở lên.",
          },
          {
            cells: ["Học Kafka 2 tuần để sửa consumer lag", "Học nhanh, áp lực, bug khó", "Lag 3 giờ → dưới 1 phút"],
            why: "Hay nhất khi gắn vấn đề thật và cho thấy cách học: tài liệu chính thức, dựng thử, hỏi đúng người.",
          },
        ],
      },
    },
    {
      title: "Ví dụ mẫu ngắn",
      table: {
        head: ["", "Câu hỏi: \"Kể về một sai lầm của bạn\""],
        rows: [
          {
            cells: ["S", "Migration của tôi khoá bảng đơn hàng, checkout lỗi 20 phút"],
            why: "Migration chạy lâu hơn dự kiến nên request checkout chờ rồi timeout. Hai câu, có số, không kể lịch sử công ty.",
          },
          {
            cells: ["T", "Nhận cả khắc phục lẫn phòng ngừa"],
            why: "Migration do tôi viết và chạy, nên tôi nhận luôn việc để nó không lặp lại. Mục tiêu có số để cuối chuyện đối chiếu: không còn sự cố do migration.",
          },
          {
            cells: ["A", "Rollback, báo sự cố, postmortem, đề xuất checklist migration"],
            why: "Rollback trước, báo kênh sự cố, rồi viết postmortem không đổ lỗi. Đề xuất checklist (cột nullable, backfill theo lô, thêm ràng buộc sau) và review bắt buộc cho migration chạm bảng lớn.",
          },
          {
            cells: ["R", "0 sự cố migration trong 2 quý"],
            why: "Kết quả là quy trình đổi, không chỉ “lần sau cẩn thận hơn”. Với câu thất bại, thay đổi lâu dài là bằng chứng mạnh nhất.",
          },
          {
            cells: ["Bài học", "Chạy thử migration trên dữ liệu cỡ thật trước"],
            why: "Một câu, có thay đổi hành vi về sau; “giao tiếp quan trọng” không thêm thông tin.",
          },
        ],
      },
    },
    {
      title: "Lỗi hay gặp",
      points: [
        {
          t: "Nói “chúng tôi” suốt câu chuyện.",
          why: "Người hỏi chấm **bạn**. Dùng “tôi” cho việc bạn làm, “team” cho việc người khác, ghi công rõ.",
        },
        {
          t: "Bối cảnh quá dài, kết quả không có.",
          why: "2–3 phút là vừa (gợi ý của site); quá 4 phút người nghe mất mạch. Thiếu kết quả thì chuyện không có đích.",
        },
        {
          t: "Đổ lỗi, hoặc “thất bại” thực chất là khoe (“tôi làm việc quá chăm”).",
          why: "Cả hai cho thấy thiếu tự nhìn lại, đúng thứ câu hỏi muốn kiểm.",
        },
        {
          t: "Học thuộc từng chữ.",
          why: "Nghe giả và dễ mất mạch khi bị ngắt. Chỉ thuộc dàn ý và con số. Lỗi ở mức câu trả lời và cả buổi: xem Lỗi hay gặp khi trả lời behavioral.",
        },
      ],
    },
  ],
  tips: [
    {
      t: "Tập kể thành tiếng có hẹn giờ, hoặc nhờ bạn đóng vai người hỏi đào sâu.",
      why: "Nói thành tiếng lộ chỗ lan man và thiếu số; mock interview còn lộ loại chuyện còn thiếu (https://www.techinterviewhandbook.org/behavioral-interview/). Lịch luyện: xem Mock interview theo giai đoạn.",
    },
    {
      t: "Mở đầu bằng một câu tóm tắt (“Lần tôi giảm consumer lag từ 3 giờ xuống dưới 1 phút”) rồi mới vào STAR.",
      why: "Bị cắt ngang giữa chừng thì kết quả quan trọng nhất đã được nói.",
    },
  ],
  cards: [
    [
      "STAR gồm những phần nào, phần nào chiếm nhiều thời gian nhất?",
      "Situation, Task, Action, Result (thêm bài học). Action chiếm khoảng một nửa trở lên vì đó là phần được chấm.",
    ],
    [
      "Vì sao chuẩn bị 6–8 câu chuyện thay vì học đáp án từng câu?",
      "Một chuyện tốt trả lời được nhiều câu; ngân hàng nhỏ, đa dạng loại phủ phần lớn đề mà vẫn kể tự nhiên.",
    ],
    [
      "Kết quả không có con số thì nói gì?",
      "Kết quả quan sát được: team đổi hành vi, sự cố không lặp lại, đội khác áp dụng. Số nhạy cảm làm tròn hoặc ẩn.",
    ],
  ],
});
