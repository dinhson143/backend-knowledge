BK.topic({
  id: "beh-cross-functional",
  track: "beh",
  section: "beh-stories",
  title: "Làm việc cross-functional",
  goal: "Kể chuyện phối hợp với PM, designer: chung mục tiêu, rõ ai quyết, nói trade-off",
  needs: ["beh-star-stories"],
  tldr: {
    t: "Câu hỏi **cross-functional** chấm cách bạn làm với người không viết code như PM, designer: vào sớm, rõ **ai quyết**, nói trade-off bằng ngôn ngữ người dùng và kinh doanh.",
    why: "Tech Interview Handbook ghi vòng behavioral cấp senior có thể do đối tác XFN (cross-functional, như PM, designer) phỏng vấn, và PM sẽ hỏi về làm việc với đối tác không kỹ thuật (https://www.techinterviewhandbook.org/behavioral-interview-senior-candidates/). Đây là leadership không cần chức danh: bạn không quản lý PM hay designer nhưng vẫn kéo việc tới kết quả.",
  },
  story: {
    problem: "Kỹ sư nhận spec xong mới báo thiết kế không làm kịp, PM phải cắt tính năng sát ngày ra mắt.",
    idea: "Vào từ lúc định hình giải pháp, đưa phương án kỹ thuật kèm chi phí và tác động tới người dùng.",
    tradeoff: "Vào sớm tốn giờ họp; phải chọn việc nào đáng tham gia từ đầu.",
  },
  table: {
    head: ["Đối tác", "Họ chịu trách nhiệm", "Bạn mang tới"],
    rows: [
      {
        cells: ["PM", "Vấn đề cần giải, ưu tiên, mục tiêu kinh doanh.", "Chi phí, rủi ro và phương án rẻ hơn đạt cùng mục tiêu."],
        why: "Quy trình sản phẩm của GitLab giao người chịu trách nhiệm tìm giải pháp cân bằng trải nghiệm, giá trị khách hàng, giá trị kinh doanh và chi phí phát triển (https://handbook.gitlab.com/handbook/product-development/how-we-work/product-development-flow/). Chi phí và rủi ro là phần kỹ sư hiểu rõ nhất. StaffEng mô tả tech lead là đối tác gần của PM, người được gọi đầu tiên khi roadmap phải xếp lại (https://staffeng.com/guides/staff-archetypes/).",
      },
      {
        cells: ["Designer", "Luồng người dùng và trải nghiệm.", "Ràng buộc kỹ thuật sớm: dữ liệu có sẵn, độ trễ, trạng thái lỗi."],
        why: "Cùng trang GitLab dặn designer bàn tác động kỹ thuật với engineering để chắc đề xuất làm được trong thời hạn, và kéo kỹ sư vào “sớm và thường xuyên”. Ví dụ ràng buộc là của site.",
      },
      {
        cells: ["Tech lead, kỹ sư team khác", "Hệ thống và lịch của team họ.", "Thay đổi cần từ họ, báo sớm kèm lý do."],
        why: "Gợi ý của site: việc cần từ team khác phải xếp vào lịch của họ, báo sớm thì họ còn kịp sắp xếp. Báo muộn thường thành tranh chấp ưu tiên giữa hai team.",
      },
    ],
  },
  sections: [
    {
      title: "Mạch một câu chuyện cross-functional",
      intro: "Năm bước theo thứ tự xảy ra trong dự án; cách chia là của site, kể vẫn theo STAR.",
      flow: true,
      points: [
        {
          t: "**Hiểu mục tiêu chung** — hỏi PM chỉ số nào đang cần đổi và vì sao.",
          why: "Biết chỉ số thì bạn đề xuất được phương án rẻ hơn mà vẫn đạt mục tiêu, thay vì chỉ ước lượng spec có sẵn.",
        },
        {
          t: "**Rõ ai quyết** — chốt ai đề xuất, ai duyệt, ai chỉ cần được báo.",
          why: "Không rõ người duyệt thì tranh luận kéo dài vì ai cũng nghĩ mình có phiếu. Khung DACI ở bảng sau là một cách đặt tên các vai trò này.",
        },
        {
          t: "**Đưa phương án kèm trade-off** — mỗi phương án nói tác động lên người dùng, thời hạn và rủi ro.",
          why: "PM và designer chọn theo người dùng và kinh doanh, nên “cần thêm hai tuần cho queue” ít tác dụng hơn “ra mắt đúng hạn nhưng thông báo trễ vài phút”.",
        },
        {
          t: "**Chốt và báo** — ghi quyết định, báo những người bị ảnh hưởng.",
          why: "Quyết định chỉ nằm trong cuộc họp thì team khác bị bất ngờ. Ghi lại quyết định kỹ thuật: xem Design doc & ADR.",
        },
        {
          t: "**Kết quả theo chỉ số chung** — kết thúc bằng chỉ số PM quan tâm, không chỉ chỉ số kỹ thuật.",
          why: "Kết quả nói bằng mục tiêu chung cho thấy bạn làm vì sản phẩm, không chỉ vì phần việc của mình.",
        },
      ],
    },
    {
      title: "DACI: đặt tên vai trò khi quyết định",
      table: {
        head: ["Vai trò", "Là ai"],
        rows: [
          {
            cells: ["Driver", "Người gom stakeholder, thông tin, phạm vi và chốt quyết định đúng hạn."],
            why: "Định nghĩa theo Atlassian Team Playbook (https://www.atlassian.com/team-playbook/plays/daci). Nhận định của site: trong chuyện cross-functional, kỹ sư hay đóng vai Driver cho phần kỹ thuật.",
          },
          {
            cells: ["Approver", "Đúng một người ra quyết định."],
            why: "Atlassian nhấn mạnh chỉ một người, để Approver là người quyết định thật chứ không chỉ đóng dấu.",
          },
          {
            cells: ["Contributors", "Người có chuyên môn, được góp ý nhưng không có phiếu."],
            why: "Atlassian tóm lại: có tiếng nói, không có phiếu.",
          },
          {
            cells: ["Informed", "Người bị ảnh hưởng, được báo sau khi đã quyết."],
            why: "Không có tiếng nói, không có phiếu, nhưng phải được báo.",
          },
        ],
      },
    },
    {
      title: "Bẫy khi kể",
      points: [
        {
          t: "Kể PM hay designer là người sai, bạn là người cứu dự án.",
          why: "Người nghe đoán bạn sẽ kể về họ theo cách đó. Bất đồng và thuyết phục là nhóm câu riêng: xem Ảnh hưởng & bất đồng ở mức senior.",
        },
        {
          t: "Chỉ kể “tôi làm đúng spec được giao”, không có đóng góp vào giải pháp.",
          why: "Câu hỏi này tìm dấu hiệu bạn góp phần định hình việc cần làm, không chỉ thực hiện.",
        },
        "Dùng thuật ngữ kỹ thuật khi kể đoạn nói chuyện với PM, như thể họ phải hiểu.",
      ],
    },
    {
      title: "Câu luyện (site tự soạn)",
      points: [
        "“Kể về lần bạn làm việc với PM khi yêu cầu chưa rõ.”",
        "“Kể về lần bạn phải nói với designer rằng thiết kế khó làm.”",
        "“Bạn giải thích một trade-off kỹ thuật cho người không làm kỹ thuật thế nào?”",
      ],
    },
  ],
  tips: [
    "Mỗi chuyện cross-functional ghi rõ ai là người quyết cuối cùng và bạn đóng vai gì.",
    {
      t: "Chuẩn bị một chuyện bạn đề xuất cắt phạm vi mà vẫn đạt mục tiêu của PM.",
      why: "Gợi ý của site. Chuyện này cho thấy cùng lúc hiểu sản phẩm và hiểu chi phí kỹ thuật.",
    },
  ],
  cards: [
    [
      "Vì sao nên nói trade-off với PM bằng tác động người dùng thay vì chi tiết kỹ thuật?",
      "PM chọn theo người dùng và kinh doanh; nói cùng ngôn ngữ thì họ cân được phương án.",
    ],
    [
      "Trong DACI, có bao nhiêu Approver?",
      "Đúng một người, để có người quyết định thật chứ không phải nhóm cùng đóng dấu.",
    ],
    [
      "“Leadership không chức danh” trong chuyện cross-functional là gì?",
      "Bạn không quản lý PM hay designer nhưng vẫn kéo mọi người tới quyết định và kết quả chung.",
    ],
  ],
});
