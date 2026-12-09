BK.topic({
  id: "beh-lead-without-title",
  track: "beh",
  section: "beh-stories",
  title: "Dẫn dắt dự án không cần chức danh",
  goal: "Kể chuyện IC dẫn một dự án: kickoff, chia việc có chủ, theo dõi mốc và báo tiến độ",
  needs: ["beh-star-stories", "beh-cross-functional"],
  tldr: {
    t: "IC dẫn dự án là làm **DRI**, người chịu trách nhiệm cuối cho kết quả. Chuyện tốt đi qua bốn việc: **kickoff**, chia việc có chủ, theo dõi mốc, **báo tiến độ** đều.",
    why: "IC (individual contributor) là kỹ sư không quản lý người. GitLab định nghĩa DRI là người chịu trách nhiệm cuối cho thành bại của một dự án, có quyền quyết định cuối nhưng phải hỏi ý stakeholder (https://handbook.gitlab.com/handbook/people-group/directly-responsible-individuals/). Tech Interview Handbook xếp “những lần người khác trông vào bạn để định hướng” vào nhóm chuyện leadership (https://www.techinterviewhandbook.org/behavioral-interview/).",
  },
  story: {
    problem: "Ứng viên kể “tôi lead dự án” nhưng chỉ liệt kê việc mình code, không ai khác xuất hiện.",
    idea: "Kể việc bạn khiến nhóm làm: chốt mục tiêu, giao người chủ cho từng phần, phát hiện trễ sớm, báo đúng người.",
    tradeoff: "Dẫn dự án tốn giờ họp và viết; phần code của bạn ít đi, phải chấp nhận để nhóm đi nhanh hơn.",
  },
  sections: [
    {
      title: "Vòng đời dự án bạn dẫn",
      intro: "Năm việc theo thứ tự thời gian; người hỏi hay đào vào lúc dự án trễ hoặc có người không theo kế hoạch.",
      flow: true,
      points: [
        {
          t: "**Kickoff** — chốt với nhóm vì sao làm, làm gì, và thế nào là xong.",
          why: "Atlassian Team Playbook gọi ba phần này là vision, mission và mission tests; mission tests là định nghĩa “xong” chung (https://www.atlassian.com/team-playbook/plays/project-kickoff). Play gợi ý chuẩn bị 30 phút, họp 90 phút, 3–14 người. Thiếu định nghĩa xong thì cuối dự án mỗi người đo một kiểu.",
        },
        {
          t: "**Chia việc có chủ** — mỗi phần việc có đúng một người chịu trách nhiệm và một mốc.",
          why: "GitLab ghi mỗi việc chỉ nên có một người Accountable, thường chính là DRI. Việc hai người cùng chủ dễ thành việc không ai làm. Cách đặt vai khi cần quyết định chung: xem Làm việc cross-functional.",
        },
        {
          t: "**Theo dõi mốc** — so tiến độ thật với kế hoạch theo nhịp cố định, gỡ việc đang bị chặn.",
          why: "GitLab ghi DRI phải nêu được mục tiêu, kiểm tiến độ và đưa, nhận feedback để kịp đổi hướng. Gỡ chặn thường là hỏi team khác, chốt một quyết định treo, hay cắt phạm vi; xem Ưu tiên khi thiếu thời gian.",
        },
        {
          t: "**Báo tiến độ** — gửi bản cập nhật ngắn đều đặn: trạng thái, rủi ro, việc cần người khác quyết.",
          why: "Gợi ý của site: báo đều kể cả khi đúng hạn để stakeholder không phải hỏi. Báo rủi ro sớm còn nhiều lựa chọn hơn báo ở tuần cuối.",
        },
        {
          t: "**Đóng dự án** — đo theo định nghĩa xong đã chốt, chạy retro, bàn giao tài liệu và người vận hành.",
          why: "Đo theo mission tests của kickoff cho phần Result của STAR có số. Bàn giao rõ người vận hành tránh việc hệ thống mới không ai on-call; đây là suy luận của site.",
        },
      ],
    },
    {
      title: "RACI: ai giữ vai nào",
      intro: "GitLab mô tả RACI là cách chia vai phổ biến; khi kể, nói rõ bạn ở vai nào.",
      table: {
        head: ["Vai", "Nghĩa", "Trong chuyện của bạn (gợi ý của site)"],
        rows: [
          {
            cells: ["**Responsible**", "Người trực tiếp làm phần việc.", "Kỹ sư nhận từng phần; có thể có bạn."],
            why: "Định nghĩa theo trang DRI của GitLab: người cần cho lập kế hoạch, thực hiện và hoàn thành việc.",
          },
          {
            cells: ["**Accountable**", "Người chịu trách nhiệm cuối, chỉ một người.", "Thường là bạn khi bạn là DRI của dự án."],
            why: "GitLab ghi mỗi việc chỉ nên có một người Accountable và thường trùng với DRI.",
          },
          {
            cells: ["**Consulted**", "Người được hỏi ý trước khi quyết.", "Tech lead team khác, security, người vận hành."],
            why: "Họ góp ý nhưng không chịu trách nhiệm kết quả. Hỏi họ sớm thì ý kiến phản đối lộ ra lúc còn dễ sửa, thay vì chặn dự án ở bước review cuối.",
          },
          {
            cells: ["**Informed**", "Người được báo tiến độ và quyết định.", "Manager, PM, team phụ thuộc vào hệ thống."],
            why: "Họ không cần tham gia quyết định nhưng cần biết kết quả; đây là người nhận bản cập nhật tiến độ ở mục sau.",
          },
        ],
      },
    },
    {
      title: "Một bản cập nhật tiến độ (gợi ý của site)",
      table: {
        head: ["Phần", "Viết gì"],
        rows: [
          ["Trạng thái", "Đúng hạn, có rủi ro, hay trễ; nói bằng một từ ở dòng đầu."],
          ["Đã xong", "Mốc đã đạt từ lần báo trước, kèm link."],
          {
            cells: ["Rủi ro và việc bị chặn", "Rủi ro mới, ai đang gỡ, hạn gỡ."],
            why: "Rủi ro có người gỡ và hạn thì người đọc biết có cần vào cuộc không. Rủi ro chỉ được liệt kê thì người đọc phải tự hỏi tiếp.",
          },
          {
            cells: ["Cần quyết", "Câu hỏi cụ thể, người cần quyết, hạn cần câu trả lời."],
            why: "Dòng này biến bản cập nhật thành hành động. Không có hạn thì quyết định treo và mốc sau trễ theo.",
          },
        ],
      },
    },
    {
      title: "Bẫy khi kể (gợi ý của site)",
      points: [
        {
          t: "Kể như lịch dự án: tuần một làm gì, tuần hai làm gì, không có quyết định của bạn.",
          why: "Người hỏi chấm lúc bạn chọn: chia việc thế nào, cắt gì khi trễ, xử lý ai trễ việc. Một hai lúc khó là phần chính của chuyện.",
        },
        {
          t: "Nhận công của cả nhóm, hoặc ngược lại nói “team làm” suốt.",
          why: "Tách việc dẫn dắt của bạn khỏi việc người khác làm, ghi công rõ. Xem Khung STAR.",
        },
        {
          t: "Dùng quyền giả: “manager bảo mọi người phải theo tôi”.",
          why: "Câu này chấm dẫn dắt không cần quyền. Kéo người theo bằng dữ liệu, văn bản và lý lẽ; xem Ảnh hưởng & bất đồng ở mức senior.",
        },
        {
          t: "Né chuyện góp ý cho người không báo cáo cho mình.",
          why: "GitLab ghi DRI có thể phải đưa và nhận feedback với người mình không quản lý. Kể bạn góp ý riêng, cụ thể và hướng vào việc; cách góp ý: xem Feedback & học nhanh.",
        },
      ],
    },
  ],
  tips: [
    {
      t: "Mở chuyện bằng quy mô: bao nhiêu người, bao nhiêu team, kéo dài bao lâu.",
      why: "Rubric của Tech Interview Handbook đo scope bằng số người và số team bị ảnh hưởng (https://www.techinterviewhandbook.org/behavioral-interview-rubrics/). Quy mô nói trước giúp người hỏi đặt chuyện vào đúng cấp.",
    },
    {
      t: "Chuẩn bị sẵn một lúc dự án suýt trễ và việc bạn đã làm khi đó.",
      why: "Gợi ý của site: người hỏi hay đào vào lúc khó, vì đó là chỗ thấy cách bạn dẫn dắt.",
    },
  ],
  cards: [
    [
      "Vì sao mỗi phần việc chỉ nên có một người chịu trách nhiệm cuối?",
      "Hai người cùng chủ dễ thành không ai làm; GitLab ghi mỗi việc chỉ một người Accountable, thường là DRI.",
    ],
    [
      "Vì sao kickoff phải chốt định nghĩa “xong”?",
      "Thiếu mission tests thì cuối dự án mỗi người đo một kiểu, và phần Result của chuyện không có số.",
    ],
    [
      "Vì sao báo tiến độ cả khi đang đúng hạn?",
      "Stakeholder không phải hỏi, và rủi ro báo sớm còn nhiều lựa chọn hơn báo ở tuần cuối.",
    ],
  ],
});
