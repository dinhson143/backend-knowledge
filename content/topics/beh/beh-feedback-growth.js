BK.topic({
  id: "beh-feedback-growth",
  track: "beh",
  section: "beh-stories",
  title: "Feedback & học nhanh",
  goal: "Kể chuyện nhận feedback, đưa feedback theo SBI và học nhanh một mảng mới",
  needs: ["beh-star-stories"],
  tldr: {
    t: "Nhóm câu **growth** chấm bạn có tiến bộ liên tục không. Ba loại chuyện: nhận feedback rồi đổi cách làm, đưa feedback theo **SBI**, học nhanh mảng mới để giải việc thật.",
    why: "Tech Interview Handbook hỏi ở mục growth: bạn hiểu điểm mạnh, điểm yếu và hướng phát triển của mình tới đâu, có liên tục cố gắng tiến bộ không (https://www.techinterviewhandbook.org/behavioral-interview-rubrics/). Google re:Work tìm ở người làm IC “emergent leadership”, trong đó có động lực tự phát triển đều đặn (https://rework.withgoogle.com/intl/en/guides/a-guide-to-structured-interviewing-for-better-hiring-practices).",
  },
  story: {
    problem: "Bị hỏi về feedback, ứng viên kể lời khen hoặc góp ý vặt, không có gì thay đổi sau đó.",
    idea: "Kể feedback khó nghe, việc bạn đổi cụ thể, và kết quả đo được của thay đổi đó.",
    tradeoff: "Feedback thật thì lộ điểm yếu thật; chọn điểm yếu đã sửa xong và không phải kỹ năng cốt lõi của vị trí.",
  },
  sections: [
    {
      title: "Nhận feedback",
      intro: "Bốn bước đầu theo hướng dẫn nhận feedback của GitLab, bước cuối site thêm. Chuyện mạnh dừng ở bước cuối: bạn đổi gì và kết quả ra sao.",
      flow: true,
      points: [
        {
          t: "**Lắng nghe hết** — dành chú ý trọn vẹn, chưa giải thích hay phản bác.",
          why: "GitLab viết não người muốn tự vệ khi nhận feedback, nên bước đầu là lắng nghe và tôn trọng (https://handbook.gitlab.com/handbook/people-group/guidance-on-feedback/). Phản bác ngay khiến người góp ý ngại nói lần sau.",
        },
        {
          t: "**Hỏi cho rõ** — xin ví dụ cụ thể; có thể suy nghĩ rồi quay lại hỏi sau.",
          why: "GitLab ghi rõ được phép dành thời gian suy nghĩ rồi mới hỏi. Ví dụ cụ thể biến lời nhận xét chung thành hành vi sửa được.",
        },
        {
          t: "**Cảm ơn thật lòng** — cảm ơn người góp ý trước khi quyết định đồng ý hay không.",
          why: "GitLab ghi “nói cảm ơn và thật lòng”. Cảm ơn không có nghĩa là đồng ý với mọi điểm.",
        },
        {
          t: "**Chọn vài hành động** — chọn thay đổi có tác động lớn nhất, không sửa tràn lan.",
          why: "GitLab nêu bẫy làm quá tay khi phản hồi feedback, và khuyên ưu tiên hành động tác động lớn nhất.",
        },
        {
          t: "**Báo lại kết quả** — kể với người góp ý bạn đã đổi gì và kết quả ra sao.",
          why: "Bước này site tự thêm: nó đóng vòng feedback và cho người chấm thấy thay đổi có thật. Câu đào sâu hay gặp là “người đó giờ thấy bạn thế nào?”.",
        },
      ],
    },
    {
      title: "Đưa feedback: mô hình SBI",
      intro: "**SBI** (Situation-Behavior-Impact) giữ feedback ở hành vi quan sát được, không phán xét con người.",
      table: {
        head: ["Phần", "Nói gì", "Ví dụ ngắn (site tự soạn)"],
        rows: [
          {
            cells: ["Situation", "Khi nào, ở đâu, gắn với một lần cụ thể.", "“Trong buổi review design hôm thứ Ba…”"],
            why: "GitLab định nghĩa Situation là neo vào thời gian và địa điểm (https://handbook.gitlab.com/handbook/people-group/guidance-on-feedback/).",
          },
          {
            cells: ["Behavior", "Hành vi quan sát được, không đoán động cơ.", "“…bạn trả lời thay hai bạn junior ba lần…”"],
            why: "GitLab định nghĩa Behavior là hành vi quan sát được và cách nó được thể hiện. GitLab cũng dặn tránh từ tuyệt đối như “bạn luôn”, “bạn không bao giờ”.",
          },
          ["Impact", "Hành vi đó ảnh hưởng tới bạn hoặc người khác ra sao.", "“…nên họ không nói gì cho tới hết buổi.”"],
          {
            cells: ["Intent (tuỳ chọn)", "Hỏi ý định ban đầu của người kia.", "“Lúc đó bạn định làm gì?”"],
            why: "CCL gọi bản mở rộng này là SBII: hỏi ý định ban đầu để hiểu khoảng cách giữa ý định và tác động (https://www.ccl.org/articles/leading-effectively-articles/closing-the-gap-between-intent-vs-impact-sbii/).",
          },
        ],
      },
    },
    {
      title: "Học nhanh một mảng mới (site tự soạn)",
      intro: "Người chấm muốn nghe phương pháp học, không phải danh sách công nghệ. Năm bước dưới đây là khung kể của site.",
      flow: true,
      points: [
        {
          t: "**Neo vào việc thật** — nói việc cần giải và hạn chót bắt bạn phải học.",
          why: "Tech Interview Handbook mô tả chuyện growth ở junior là một công nghệ muốn học và tiến độ đã đạt. Gắn với việc thật cho thấy bạn học có mục tiêu.",
        },
        {
          t: "**Đọc nguồn chính thức** — tài liệu chính thức, spec, mã nguồn, trước blog và video.",
          why: "Nguồn chính thức nói đúng mặc định và giới hạn của phiên bản bạn dùng. Đây là gợi ý của site.",
        },
        {
          t: "**Dựng thử nhỏ** — làm một bản tối thiểu để kiểm điều vừa đọc.",
          why: "Bản thử nhỏ lộ chỗ hiểu sai sớm và rẻ. Amazon viết leader tò mò về khả năng mới và hành động để khám phá chúng (Learn and Be Curious, https://www.aboutamazon.com/about-us/leadership-principles).",
        },
        {
          t: "**Hỏi người đã biết** — mang câu hỏi cụ thể, kèm thứ bạn đã thử.",
          why: "Câu hỏi kèm thứ đã thử tốn ít thời gian của người được hỏi và cho thấy bạn đã tự làm phần của mình.",
        },
        {
          t: "**Chia sẻ lại** — viết tài liệu ngắn hoặc buổi chia sẻ để team dùng lại.",
          why: "Ở senior, Tech Interview Handbook muốn kỹ năng mới có lợi cho team; ở staff, kỹ năng có thể ảnh hưởng từ hai team. Xem Tín hiệu senior.",
        },
      ],
    },
    {
      title: "Bẫy khi kể",
      points: [
        {
          t: "Kể feedback thực chất là khen (“anh nói tôi làm việc quá chăm”).",
          why: "Người nghe nhận ra đây là né câu hỏi. Chọn feedback làm bạn khó chịu lúc đầu nhưng đúng.",
        },
        {
          t: "Kể đưa feedback như bắt lỗi người khác trước đám đông.",
          why: "Người chấm tìm sự tử tế và cụ thể. Gợi ý của site: feedback sửa sai nói riêng, dựa trên hành vi chứ không dựa trên tính cách.",
        },
        {
          t: "Liệt kê công nghệ đã học mà không có vấn đề cần giải.",
          why: "Danh sách kỹ năng không cho thấy phương pháp học, nên không trả lời được tín hiệu growth.",
        },
      ],
    },
  ],
  tips: [
    "Chuẩn bị một chuyện nhận feedback, một chuyện đưa feedback, một chuyện học nhanh; mỗi chuyện trả lời một kiểu câu hỏi khác.",
    {
      t: "Feedback người khác đưa bạn nên là feedback về hành vi, có ví dụ, có thay đổi đo được.",
      why: "Danh sách câu hay gặp của Tech Interview Handbook có câu “feedback mang tính xây dựng nhất bạn từng nhận là gì?” (https://www.techinterviewhandbook.org/behavioral-interview-questions/).",
    },
  ],
  cards: [
    [
      "SBI gồm ba phần nào?",
      "Situation (lúc nào, ở đâu), Behavior (hành vi quan sát được), Impact (ảnh hưởng tới người khác). SBII thêm Intent: hỏi ý định.",
    ],
    [
      "Chuyện nhận feedback mạnh kết thúc ở đâu?",
      "Ở thay đổi bạn đã làm và kết quả đo được, tốt nhất có báo lại cho người góp ý.",
    ],
    [
      "Kể chuyện học nhanh cần nhấn điều gì?",
      "Phương pháp: neo vào việc thật, đọc nguồn chính thức, dựng thử nhỏ, hỏi đúng người, chia sẻ lại.",
    ],
  ],
});
