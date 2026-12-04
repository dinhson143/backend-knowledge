BK.topic({
  id: "beh-leaving-gaps",
  track: "beh",
  section: "beh-stories",
  title: "Lý do nghỉ việc & khoảng trống CV",
  goal: "Trả lời trung thực câu hỏi nghỉ việc, layoff, khoảng trống CV và đổi ngành trong vài câu",
  needs: ["beh-common-questions"],
  tldr: {
    t: "Trả lời bằng **ba câu thật**: chuyện gì đã xảy ra, bạn đã làm gì, vì sao muốn vị trí này. Không nói xấu chỗ cũ, không sửa mốc thời gian.",
    why: "Ở Mỹ, nhà tuyển dụng có thể hỏi hoặc kiểm lịch sử làm việc; muốn thuê công ty làm background check thì phải có đồng ý bằng văn bản của bạn (https://consumer.ftc.gov/articles/employer-background-checks-and-your-rights). IEEE Spectrum khuyên không nói dối, nhưng cũng không cần kể hết mọi chi tiết (https://spectrum.ieee.org/ace-this-tricky-interview-question). Khung ba câu là gợi ý của site.",
  },
  story: {
    problem: "Bị hỏi “vì sao nghỉ”, ứng viên kể năm phút về sếp cũ, hoặc nói vòng vo về khoảng trống tám tháng.",
    idea: "Viết sẵn ba câu cho tình huống của mình: sự thật, việc đã làm, hướng tới vị trí mới.",
    tradeoff: "Ngắn quá nghe như giấu chuyện; dài quá kéo cả cuộc nói chuyện về chỗ cũ.",
  },
  sections: [
    {
      title: "Ba câu cho mọi tình huống",
      flow: true,
      points: [
        {
          t: "**Sự thật** — một câu trung tính: nghỉ chủ động, bị layoff, hay nghỉ để chăm gia đình.",
          why: "Câu trung tính không đổ lỗi và không xin lỗi. Người nghe chỉ cần biết chuyện gì đã xảy ra; chi tiết riêng tư như bệnh tình không phải kể (gợi ý của site).",
        },
        {
          t: "**Việc đã làm** — điều bạn làm hoặc học được trong giai đoạn đó, có kết quả cụ thể.",
          why: "Câu này đổi “khoảng trống” thành “giai đoạn có việc”: khoá học, dự án cá nhân, đóng góp open source, việc tự do. Không có gì đáng kể thì nói ngắn và sang câu ba (gợi ý của site).",
        },
        {
          t: "**Hướng tới** — vì sao vị trí này là bước tiếp theo hợp lý, nối với chuyện đã kể.",
          why: "IEEE Spectrum khuyên nói về nơi bạn đang hướng tới hơn là nơi bạn rời đi (https://spectrum.ieee.org/ace-this-tricky-interview-question). Câu này kéo cuộc nói chuyện về vị trí đang tuyển.",
        },
      ],
    },
    {
      title: "Từng tình huống",
      table: {
        head: ["Tình huống", "Nói gì", "Tránh"],
        rows: [
          {
            cells: ["**Nghỉ chủ động**", "Điều bạn muốn có mà chỗ cũ không có: bài toán, quy mô, mảng.", "Kể lỗi của sếp hoặc team cũ."],
            why: "Nói xấu chỗ cũ khiến người nghe đoán bạn sẽ nói vậy về họ; xem hàng Động lực ở Câu hỏi behavioral hay gặp.",
          },
          {
            cells: ["**Bị layoff**", "Nói thẳng là layoff, phạm vi cắt giảm, rồi thành tích trước đó.", "Nói như đã tự nghỉ, hoặc kể dài về công ty."],
            why: "Đợt cắt giảm theo team hay dự án, không theo hiệu suất từng người, thì nói rõ điều đó. Kèm một kết quả có số để người nghe thấy năng lực của bạn (gợi ý của site).",
          },
          {
            cells: ["**Bị cho nghỉ vì không hợp**", "Nhận phần của mình, nói đã thay đổi gì sau đó.", "Phủ nhận, hoặc đổ hết lỗi cho người khác."],
            why: "Cùng tinh thần với kể chuyện thất bại: nhận lỗi, chỉ ra thay đổi lâu dài. Xem Kể chuyện thất bại & sai lầm.",
          },
          {
            cells: ["**Khoảng trống CV**", "Tự nêu lý do một câu, rồi việc đã làm và hiện đã sẵn sàng.", "Che khoảng trống bằng cách chỉ ghi năm."],
            why: "Khảo sát toàn cầu LinkedIn (3/2022): 51% người tuyển dụng dễ liên hệ hơn với ứng viên nói rõ bối cảnh khoảng nghỉ, 52% hiring manager muốn ứng viên tự nhắc tới nó (https://news.linkedin.com/2022/march/new-way-to-represent-career-breaks-on-linkedin). LinkedIn có mục career break trong phần Experience.",
          },
          {
            cells: ["**Đổi ngành, đổi mảng**", "Kỹ năng mang sang được, việc đã làm để lấp phần thiếu.", "Chê ngành cũ, hoặc giả vờ đã có kinh nghiệm."],
            why: "Gợi ý của site. Người tuyển lo bạn thiếu nền mảng mới, nên bằng chứng tốt nhất là dự án thật trong mảng mới, kể cả dự án cá nhân.",
          },
          {
            cells: ["**Nhiều chỗ làm ngắn**", "Lý do chung của các lần đổi, và vì sao lần này muốn ở lâu.", "Giải thích từng chỗ một cách phòng thủ."],
            why: "Gợi ý của site. Người tuyển lo bạn sẽ đi sớm; nêu lý do chung một lần (hợp đồng, startup đóng cửa) gọn hơn kể từng chỗ.",
          },
        ],
      },
    },
    {
      title: "Trung thực đến đâu",
      points: [
        {
          t: "Không sửa ngày tháng, chức danh hay lý do nghỉ trên CV và trong lời kể.",
          why: "Lịch sử làm việc nằm trong những thứ nhà tuyển dụng có thể kiểm (https://consumer.ftc.gov/articles/employer-background-checks-and-your-rights). Lời kể lệch với kết quả kiểm làm mất niềm tin hơn chính khoảng trống.",
        },
        {
          t: "Được giữ chi tiết riêng tư; “nghỉ vì việc gia đình, nay đã ổn” là đủ.",
          why: "Không nói dối khác với kể hết: IEEE Spectrum viết bạn không nên nói dối nhưng không cần minh bạch hoàn toàn (https://spectrum.ieee.org/ace-this-tricky-interview-question). Phần “nay đã ổn” trả lời điều người tuyển thật sự lo.",
        },
        {
          t: "Ghi mốc trên CV dạng tháng/năm, khớp với lời kể.",
          why: "Tech Interview Handbook ghi ngày bắt đầu, kết thúc theo dạng MM/YYYY và xếp kinh nghiệm theo thứ tự thời gian ngược (https://www.techinterviewhandbook.org/resume/). Chỉ ghi năm để giấu khoảng trống dễ bị hỏi lại (suy luận của site).",
        },
      ],
    },
  ],
  tips: [
    "Tập nói ba câu thành tiếng dưới 30 giây; nói trôi thì người nghe tự chuyển sang câu khác (gợi ý của site).",
    {
      t: "Recruiter screen thường hỏi câu này sớm; chuẩn bị bản 1 câu và bản 3 câu.",
      why: "Gợi ý của site. Câu hỏi về lý do nghỉ có trong danh sách câu hay gặp của Tech Interview Handbook (https://www.techinterviewhandbook.org/behavioral-interview-questions/). Xem Vòng recruiter screen.",
    },
  ],
  cards: [
    [
      "Ba câu trả lời “vì sao bạn nghỉ” gồm gì?",
      "Sự thật trung tính, việc bạn đã làm hoặc học trong giai đoạn đó, và vì sao vị trí này là bước tiếp theo.",
    ],
    [
      "Bị layoff thì nói thế nào?",
      "Nói thẳng là layoff và phạm vi cắt giảm, không nói như tự nghỉ, rồi chuyển sang một thành tích có số.",
    ],
    [
      "Trung thực có nghĩa phải kể hết chuyện riêng không?",
      "Không. Không sửa sự thật như ngày tháng, lý do; chi tiết riêng tư như sức khoẻ có thể giữ lại.",
    ],
  ],
});
