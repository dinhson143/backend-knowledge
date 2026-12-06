BK.topic({
  id: "beh-answer-mistakes",
  track: "beh",
  section: "beh-stories",
  title: "Lỗi hay gặp khi trả lời behavioral",
  goal: "Nhận ra và sửa lỗi làm câu trả lời behavioral mất điểm dù chuyện có thật và hay",
  needs: ["beh-star-stories", "beh-common-questions"],
  tldr: {
    t: "Câu trả lời behavioral hay mất điểm vì **lệch câu hỏi**, **thiếu số và chi tiết**, chuyện **dưới tầm cấp độ**, hoặc một chuyện dùng cho mọi câu.",
    why: "Amazon liệt kê sáu lỗi hay gặp, gồm thiếu dữ liệu, nói “we”, ít ví dụ và không hỏi lại (https://www.aboutamazon.com/news/workplace/amazon-jobs-interview-mistakes). Tech Interview Handbook ghi senior chỉ được tuyển khi có tín hiệu ở mức senior (https://www.techinterviewhandbook.org/behavioral-interview-rubrics/). Lỗi cơ bản về STAR như bối cảnh dài, học thuộc: xem Khung STAR.",
  },
  story: {
    problem: "Ứng viên có chuyện thật và hay nhưng vẫn rớt, vì chuyện không trả lời đúng điều interviewer cần chấm.",
    idea: "Rà mỗi câu trả lời theo một danh sách lỗi: đúng câu hỏi chưa, có số chưa, đủ sâu chưa, đúng tầm cấp độ chưa.",
    tradeoff: "Sửa quá kỹ làm câu trả lời trơn như học thuộc; chỉ sửa lỗi lặp lại qua nhiều buổi luyện.",
  },
  sections: [
    {
      title: "Lỗi trong một câu trả lời",
      intro: "Mỗi dòng là một lỗi độc lập; đọc cột giữa để tự nhận ra khi nghe lại bản ghi âm.",
      table: {
        head: ["Lỗi", "Người chấm thấy gì", "Sửa"],
        rows: [
          {
            cells: ["**Lệch câu hỏi**", "Chuyện hay nhưng không chứa tín hiệu câu hỏi tìm.", "Câu đầu nối thẳng câu hỏi; câu mơ hồ thì hỏi lại."],
            why: "Amazon khuyên hỏi làm rõ khi cần, vì hiểu đúng điều interviewer muốn biết có thể quyết định thành bại. Câu nào chấm tín hiệu nào: xem Câu hỏi behavioral hay gặp.",
          },
          {
            cells: ["**Thiếu số**", "Nghe “cải thiện nhiều”, “nhanh hơn hẳn” mà không có mức trước và sau.", "Nêu số trước và sau; không có số thì nêu feedback cụ thể."],
            why: "Amazon yêu cầu thay câu chung chung bằng thông tin cụ thể, đo được, chi tiết. Họ chấp nhận kết quả định tính nếu có feedback cụ thể để kể.",
          },
          {
            cells: ["**Không đủ sâu**", "Hỏi thêm một tầng thì ứng viên không nhớ ai làm gì, vì sao.", "Chuẩn bị sẵn chi tiết sâu hơn bản kể một tầng."],
            why: "Một lãnh đạo tuyển dụng của Amazon gọi việc không đi đủ sâu là “big miss” của nhiều ứng viên; họ muốn biết con số, ai làm dự án và kết quả bạn giao (https://www.aboutamazon.com/news/workplace/recruiters-offer-their-best-tips-for-interviewing-at-amazon).",
          },
          {
            cells: ["**Không nói vì sao**", "Chỉ có chuỗi việc đã làm, không có lý do hay phương án đã loại.", "Mỗi bước chính thêm một câu “vì…” và phương án bỏ."],
            why: "Handbook ghi interviewer tìm bạn làm gì, vì sao làm, và các phương án khác là gì (https://www.techinterviewhandbook.org/behavioral-interview/).",
          },
          {
            cells: ["**Trả lời giả định**", "Câu “kể về một lần” nhận về “tôi sẽ…” thay vì chuyện đã xảy ra.", "Kể chuyện thật gần nhất và nói rõ gần ở chỗ nào."],
            why: "Handbook gọi Action là hành vi lặp lại được, thứ mà vòng này lấy tên. Câu giả định không cho thấy hành vi đã làm; đây là suy luận của site. Khi thiếu chuyện khớp: xem Câu hỏi behavioral hay gặp.",
          },
        ],
      },
    },
    {
      title: "Lỗi trong cả buổi",
      intro: "Các lỗi này chỉ lộ khi nhìn cả buổi hoặc cả vòng onsite, không lộ trong từng câu.",
      table: {
        head: ["Lỗi", "Người chấm thấy gì", "Sửa"],
        rows: [
          {
            cells: ["**Một chuyện cho mọi câu**", "Các interviewer nghe lại cùng một thành tích.", "Chuẩn bị một, hai chuyện cho mỗi nhóm câu hoặc mỗi giá trị."],
            why: "Amazon khuyên có nhiều ví dụ sâu và khác nhau, vì lặp một thành tích không cho thấy chiều sâu kinh nghiệm. Họ gợi ý một, hai thành tích cho mỗi Leadership Principle.",
          },
          {
            cells: ["**Chuyện dưới tầm cấp độ**", "Ứng viên senior kể chuyện chỉ chạm việc của riêng mình.", "Chọn chuyện có scope khớp cấp đang ứng tuyển."],
            why: "Handbook: senior chỉ được tuyển khi có tín hiệu ở mức senior; staff thiếu scope thì có thể chỉ được tuyển ở senior. Scope từng cấp: xem Tín hiệu senior.",
          },
          {
            cells: ["**Chê người khác**", "Kể bất đồng thành chuyện đồng nghiệp hay công ty cũ tệ.", "Kể dữ kiện, ghi nhận lý lẽ phía kia, nói phần của bạn."],
            why: "Handbook ghi công ty không muốn tuyển “brilliant jerk”, người giỏi mà không làm việc được với ai. Amazon Earn Trust yêu cầu đối xử tôn trọng (https://atoz.amazon/en-us/discover/leadership-principles).",
          },
          {
            cells: ["**Không hỏi gì**", "Buổi kết thúc mà ứng viên không hỏi lại câu nào.", "Chuẩn bị câu hỏi về điều bạn thật sự quan tâm."],
            why: "Amazon coi phỏng vấn là trao đổi hai chiều và xếp bỏ lỡ cơ hội hỏi vào sáu lỗi hay gặp. Câu hỏi ngược: xem Tự giới thiệu & hỏi ngược.",
          },
        ],
      },
    },
  ],
  tips: [
    {
      t: "Bị ngắt giữa chừng thì trả lời đúng câu vừa được hỏi, đừng cố kể nốt dàn ý.",
      why: "Amazon ghi câu trả lời nên từ 4 phút trở xuống; chỗ chưa rõ interviewer sẽ hỏi tiếp, và đó là cơ hội thêm thông tin. Câu ngắt thường là tín hiệu họ cần thứ khác.",
    },
    {
      t: "Ghi âm một buổi luyện, rồi đếm số câu nói về việc của bạn và số con số.",
      why: "Gợi ý của site. Đếm cho thấy lỗi thiếu số và lỗi “we” mà cảm giác lúc nói không thấy. Cách luyện: xem Mock interview theo giai đoạn.",
    },
  ],
  cards: [
    [
      "Chuyện thật và hay nhưng vẫn mất điểm, thường vì sao?",
      "Lệch câu hỏi, thiếu số, không đủ sâu khi bị hỏi tiếp, hoặc scope dưới tầm cấp đang ứng tuyển.",
    ],
    [
      "Hỏi “kể về một lần…” mà chưa từng gặp tình huống đó thì sao?",
      "Không trả lời giả định; kể chuyện thật gần nhất và nói rõ nó gần tình huống được hỏi ở điểm nào.",
    ],
    [
      "Vì sao dùng một chuyện cho mọi câu là lỗi?",
      "Cả vòng chỉ thấy một thành tích nên thiếu dữ kiện về chiều sâu; mỗi nhóm câu nên có chuyện riêng.",
    ],
  ],
});
