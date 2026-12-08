BK.topic({
  id: "incident-communication",
  track: "sd",
  section: "sd-core",
  title: "Incident communication & status page",
  goal: "Báo tin sự cố cho khách và nội bộ đúng nhịp, đúng nội dung, qua status page và kênh riêng",
  needs: ["incident-response"],
  tldr: {
    t: "Một người giữ vai **Communication Lead**, báo tin theo **mẫu soạn sẵn** cho từng nhóm người nghe. Mỗi cập nhật nói tác động, phạm vi, đang làm gì và **giờ cập nhật kế**.",
    why: "Google SRE workbook gọi Communication Lead là bộ mặt công khai của đội xử lý sự cố, trong khi IC và Ops lo giảm thiểu (https://sre.google/workbook/incident-response/). Im lặng bị hiểu là không ai đang xử lý. Vai trò và điều phối: xem Incident Response & Postmortem.",
  },
  story: {
    problem: "Hệ thống sập 40 phút, status page vẫn xanh, khách mở hàng trăm ticket và giám đốc hỏi thẳng kỹ sư đang sửa.",
    idea: "Tách người báo tin khỏi người sửa, đăng tin sớm theo mẫu và hẹn trước giờ cập nhật kế.",
    tradeoff: "Đăng sớm khi chưa rõ phạm vi, và phải chuẩn bị mẫu, đường duyệt, danh sách liên hệ từ trước.",
  },
  diagrams: [
    {
      src: "content/svg/incident-communication-timeline.svg",
      caption: "Nhịp tin nhắn ra ngoài trong một sự cố 3 giờ: tin đầu trong 5 phút, cập nhật 20 phút một lần trong hai giờ đầu, và trạng thái status page đi kèm.",
      source: "https://docs.pagerduty.com/ops-guides/incident-response-guide/external-comms",
    },
  ],
  sections: [
    {
      title: "Nhịp tin nhắn ra ngoài",
      intro: "Theo hướng dẫn vận hành của PagerDuty: năm loại tin, tin sau dựa trên những gì tin trước đã biết.",
      flow: true,
      points: [
        {
          t: "**Tin đầu tiên** — báo đang điều tra và sẽ có phạm vi sớm, trong 5 phút sau khi mở incident call.",
          why: "PagerDuty khuyên các tin này soạn mẫu hoàn toàn để đăng nhanh (https://docs.pagerduty.com/ops-guides/incident-response-guide/external-comms). Tin đầu không cần biết nguyên nhân.",
        },
        {
          t: "**Tin phạm vi** — tác động lên khách, thành phần hay tính năng bị ảnh hưởng, region bị ảnh hưởng.",
          why: "Đăng trong 5 phút sau tin đầu, khi đã biết một phần phạm vi (https://docs.pagerduty.com/ops-guides/incident-response-guide/external-comms).",
        },
        {
          t: "**Cập nhật định kỳ** — ít nhất 20 phút một lần trong hai giờ đầu, và ngay khi tác động thay đổi.",
          why: "Mỗi tin nói tác động hay phạm vi đổi gì, đã bắt đầu khôi phục hay giảm thiểu chưa, và khi nào có tin kế (https://docs.pagerduty.com/ops-guides/incident-response-guide/external-comms).",
        },
        {
          t: "**Sự cố dài** — quá hai giờ thì thưa tin hơn, nhưng vẫn hẹn giờ cập nhật kế.",
          why: "PagerDuty dặn không quyết định chuyển sang nhịp sự cố dài trong giờ đầu (https://docs.pagerduty.com/ops-guides/incident-response-guide/external-comms).",
        },
        {
          t: "**Tin đóng** — xác nhận đã khôi phục hoàn toàn, nói rõ có mất hay hỏng dữ liệu không.",
          why: "Chỉ đăng khi Incident Commander đã xác nhận khôi phục hoàn toàn (https://docs.pagerduty.com/ops-guides/incident-response-guide/external-comms). Không đóng rõ ràng thì người ngoài cho là sự cố vẫn đang diễn ra (https://sre.google/workbook/incident-response/).",
        },
      ],
    },
    {
      title: "Trạng thái sự cố trên status page",
      intro: "Bốn trạng thái của Atlassian Statuspage, đi theo thứ tự trong một sự cố.",
      table: {
        head: ["Trạng thái", "Nghĩa là"],
        rows: [
          {
            cells: ["Investigating", "Đã thấy triệu chứng nhưng chưa biết nguyên nhân."],
            why: "Định nghĩa của bốn trạng thái lấy từ tài liệu Statuspage (https://support.atlassian.com/statuspage/docs/create-an-incident).",
          },
          ["Identified", "Đã tìm ra nguyên nhân và đang sửa."],
          ["Monitoring", "Đã sửa, đang chờ triệu chứng hết hẳn."],
          ["Resolved", "Nguyên nhân đã bị loại bỏ, hệ thống chạy lại đầy đủ."],
        ],
      },
      points: [
        {
          t: "**Trạng thái component** có năm mức: Operational, Under Maintenance, Degraded Performance, Partial Outage, Major Outage.",
          why: "Statuspage tự tính trạng thái tổng của trang từ trạng thái từng component (https://support.atlassian.com/statuspage/docs/top-level-status-and-incident-impact-calculations). Nên chia component theo tính năng khách thấy để khách tự biết mình có bị ảnh hưởng không.",
        },
        {
          t: "**Gửi thông báo cho subscriber** chỉ bật được khi incident đánh dấu ít nhất một component bị ảnh hưởng.",
          why: "Gắn component vào incident giữ trạng thái component và tin cập nhật khớp nhau (https://support.atlassian.com/statuspage/docs/create-an-incident).",
        },
      ],
    },
    {
      title: "Mỗi nhóm người nghe cần gì",
      intro: "Nhóm người nghe và điều họ cần lấy từ Google SRE; cột kênh là gợi ý, trừ email cho lãnh đạo.",
      table: {
        head: ["Người nghe", "Cần biết", "Kênh gợi ý"],
        rows: [
          {
            cells: ["Lãnh đạo công ty", "Mức độ lớn của sự cố và tác động nghiệp vụ.", "Email hoặc thread tóm tắt định kỳ."],
            why: "Google SRE book mô tả thread email giữ lãnh đạo nắm trạng thái tổng quát mà không ngập trong chi tiết; vai giao tiếp gửi cập nhật định kỳ, thường qua email (https://sre.google/sre-book/managing-incidents/).",
          },
          {
            cells: ["Đội phụ thuộc", "Khi nào dịch vụ của họ dùng lại được đầy đủ.", "Kênh nội bộ của sự cố."],
            why: "Ví dụ sự cố storage trong SRE workbook: các đội dùng storage cần biết khi nào storage dùng lại được (https://sre.google/workbook/incident-response/).",
          },
          {
            cells: ["Toàn bộ khách", "Có sự cố, ảnh hưởng tính năng nào, khi nào có tin kế.", "Status page."],
            why: "SRE workbook nói khách bên ngoài cần được báo chủ động, không đợi họ hỏi (https://sre.google/workbook/incident-response/).",
          },
          {
            cells: ["Khách có ticket hoặc hợp đồng hỗ trợ cao", "Chi tiết hơn, cách tạm tránh, mốc thời gian.", "Đội hỗ trợ hoặc account team."],
            why: "SRE workbook tách nhóm khách có ticket vì họ cần thêm chi tiết và workaround. PagerDuty gửi cập nhật riêng cho khách có hợp đồng hỗ trợ premium qua Customer Liaison hoặc account team (https://docs.pagerduty.com/ops-guides/incident-response-guide/external-comms).",
          },
        ],
      },
    },
    {
      title: "Chuẩn bị trước sự cố",
      points: [
        {
          t: "**Hai, ba mẫu tin sẵn dùng** — người trực biết cách gửi mà không phải hỏi ai.",
          why: "SRE workbook khuyên chuẩn bị hai hoặc ba mẫu và chắc người on-call biết gửi; PagerDuty thêm mẫu cho sự cố dài, ảnh hưởng hẹp, hay sự cố tự hết ngay (https://sre.google/workbook/incident-response/; https://docs.pagerduty.com/ops-guides/incident-response-guide/external-comms).",
        },
        {
          t: "**Tiêu chí đăng công khai** — số sản phẩm và khách bị ảnh hưởng, mức nặng, mức khách nhận ra.",
          why: "PagerDuty thêm một tiêu chí: khách có thể muốn chuẩn bị phương án dự phòng của họ (https://docs.pagerduty.com/ops-guides/incident-response-guide/external-comms).",
        },
        {
          t: "**Đường duyệt bài công khai** — ai viết, ai duyệt, ai đăng blog hay thông cáo, quyết từ trước.",
          why: "SRE workbook dặn tính trước cách soạn, review, duyệt và phát hành bài blog hay thông cáo báo chí (https://sre.google/workbook/incident-response/).",
        },
        {
          t: "**Status page không chạy chung hạ tầng** với hệ thống nó báo trạng thái.",
          why: "Nếu status page dùng chung region, DNS hay tài khoản cloud thì nó sập cùng lúc với sự cố nó cần báo.",
        },
      ],
    },
  ],
  tips: [
    "Hỏi \"báo khách thế nào\" thì nói: Communication Lead riêng, tin đầu trong vài phút, nhịp cố định, luôn hẹn giờ tin kế.",
  ],
  cards: [
    ["Vì sao mỗi tin cập nhật phải hẹn giờ tin kế?", "Im lặng bị hiểu là không ai xử lý; có giờ hẹn thì khách và nội bộ chờ thay vì hỏi dồn."],
    ["Vì sao chưa chuyển sang Resolved ngay khi vừa sửa xong?", "Đã sửa nhưng triệu chứng có thể chưa hết; Monitoring là lúc chờ xác nhận khôi phục hoàn toàn."],
    ["Vì sao tách Communication Lead khỏi người sửa?", "Người sửa tập trung giảm thiểu; người báo tin giữ nhịp cập nhật và trả lời câu hỏi, không ai phải im lặng."],
  ],
});
