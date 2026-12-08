BK.topic({
  id: "change-management",
  track: "sd",
  section: "sd-core",
  title: "Change management trong vận hành",
  goal: "Ghi thay đổi production vào một chỗ, duyệt theo rủi ro và tra lại khi có sự cố",
  needs: ["deployment-safety", "incident-response"],
  tldr: {
    t: "**Change management**: ghi mọi thay đổi production vào một **change log** chung, duyệt theo **mức rủi ro** thay vì qua CAB, freeze có hạn, gặp sự cố thì tra thay đổi gần nhất trước.",
    why: "Google SRE thấy khoảng 70% outage do thay đổi trên hệ thống đang chạy; cách làm tốt là tự động hoá rollout dần, phát hiện lỗi nhanh và rollback an toàn (https://sre.google/sre-book/introduction/). Cách rollout dần: xem Canary analysis và progressive delivery.",
  },
  story: {
    problem: "Sự cố lúc 3 giờ sáng, ai cũng hỏi \"vừa đổi gì\", nhưng deploy, config, flag và migration nằm ở bốn công cụ khác nhau.",
    idea: "Mọi thay đổi để lại một sự kiện có giờ, phạm vi, người làm và cách rollback, tra được ở một chỗ.",
    tradeoff: "Phải gắn bước ghi sự kiện vào mọi pipeline và công cụ, kể cả thao tác tay trên console.",
  },
  diagrams: [
    {
      src: "content/svg/change-management-incident-lookup.svg",
      caption: "Tra change log khi có sự cố: lấy mốc metric bắt đầu xấu, lọc thay đổi trong cửa sổ trước đó, rollback thay đổi rủi ro thấp trước.",
      source: "https://docs.pagerduty.com/ai-automation/aiops/recent-changes",
    },
  ],
  sections: [
    {
      title: "Change log tập trung",
      intro: "Mỗi thay đổi lên production là một bản ghi. Thiếu trường nào thì lúc sự cố phải đi hỏi người.",
      table: {
        head: ["Trường", "Ghi gì"],
        rows: [
          {
            cells: ["Thời điểm", "Lúc bắt đầu và lúc xong, cùng một múi giờ với metric."],
            why: "Đối chiếu với sự cố là so mốc thời gian: thay đổi nằm ngay trước lúc triệu chứng bắt đầu là nghi phạm đầu tiên.",
          },
          {
            cells: ["Phạm vi", "Service, region, phần trăm traffic hoặc nhóm instance bị đổi."],
            why: "Sự cố chỉ ở một region mà thay đổi ở region khác thì loại được ngay. PagerDuty đối chiếu cả thay đổi trên service liên quan, không chỉ service đang lỗi (https://docs.pagerduty.com/ai-automation/aiops/recent-changes).",
          },
          {
            cells: ["Loại", "Deploy, config, feature flag, migration, hạ tầng hay thao tác tay."],
            why: "PagerDuty mô tả change event là thay đổi của service như deploy, build xong, cập nhật cấu hình; change event không tạo alert hay incident (https://docs.pagerduty.com/ai-automation/aiops/recent-changes). Config đổi lúc chạy cũng là một lần deploy: xem Dynamic Config: rollout như deploy.",
          },
          {
            cells: ["Ai và bằng chứng duyệt", "Người hoặc pipeline thực hiện, link review hay ticket."],
            why: "DORA khuyên lưu bằng chứng peer review trên nền tảng phát triển để đáp ứng yêu cầu tách nhiệm vụ (segregation of duties) (https://dora.dev/capabilities/streamlining-change-approval/).",
          },
          {
            cells: ["Cách rollback", "Lệnh hoặc version để quay lại, và có quay lại được không."],
            why: "Migration xoá cột hay email đã gửi cho khách không rollback được, nên ghi rõ để người trực không tốn thời gian thử. Xem Zero-downtime Deployment cho cách giữ rollback khả thi.",
          },
        ],
      },
    },
    {
      title: "Ba loại thay đổi trong công cụ ITSM",
      intro: "Tài liệu ServiceNow chia thay đổi thành ba loại theo rủi ro và độ khẩn.",
      table: {
        head: ["Loại", "Là gì", "Duyệt thế nào"],
        rows: [
          {
            cells: ["Standard", "Thay đổi rủi ro thấp, hay lặp lại, làm theo quy trình có sẵn.", "Được duyệt trước, không cần peer approval hay CAB."],
            why: "ServiceNow: standard change là thay đổi được cho phép trước, rủi ro thấp, tương đối phổ biến; không cần bước duyệt nhóm, peer hay CAB (https://www.servicenow.com/docs/r/it-service-management/change-management/change-types.html).",
          },
          {
            cells: ["Normal", "Mọi thay đổi không phải standard hay emergency.", "Đánh giá, peer hoặc technical approval, rồi CAB cho phép."],
            why: "Quy trình normal của ServiceNow cần hai cấp duyệt trước khi thực hiện (https://www.servicenow.com/docs/r/it-service-management/change-management/change-types.html).",
          },
          {
            cells: ["Emergency", "Thay đổi phải làm ngay, như xử lý sự cố lớn hay vá bảo mật.", "Bỏ qua peer review, đi thẳng tới nhóm CAB ký."],
            why: "ServiceNow cho emergency change bỏ qua review nhóm và peer, chuyển thẳng sang trạng thái Authorization để nhóm CAB ký (https://www.servicenow.com/docs/r/it-service-management/change-management/change-types.html).",
          },
        ],
      },
    },
    {
      title: "Duyệt theo rủi ro thay vì CAB cho mọi thứ",
      points: [
        {
          t: "**CAB không làm giảm lỗi** — nghiên cứu DORA không thấy duyệt bên ngoài làm giảm change fail rate, chỉ thấy giao hàng chậm hơn.",
          why: "Duyệt nặng làm release lớn hơn, thưa hơn, nên rủi ro và tỉ lệ lỗi tăng theo (https://dora.dev/capabilities/streamlining-change-approval/). CAB (change advisory board) là hội đồng duyệt thay đổi tập trung. Cách đo change fail rate: xem Đo hiệu quả giao phần mềm (DORA).",
        },
        {
          t: "**Peer review lúc check-in** — mỗi thay đổi có người thứ hai duyệt, kèm test tự động chạy ngay sau commit.",
          why: "DORA khuyên chuyển sang duyệt bằng peer review bắt buộc lúc check-in, có test tự động phát hiện regression, lỗi hiệu năng và lỗi bảo mật sớm sau commit (https://dora.dev/capabilities/streamlining-change-approval/).",
        },
        {
          t: "**Gắn cờ rủi ro cao** — chỉ thay đổi bị gắn cờ mới qua thêm người duyệt.",
          why: "DORA coi việc đối xử mọi thay đổi như nhau là bẫy: tốn công review cho thay đổi rủi ro thấp. Nên tự phân tích và gắn cờ thay đổi rủi ro cao để soi kỹ hơn (https://dora.dev/capabilities/streamlining-change-approval/).",
        },
        {
          t: "**Khẩn cấp đi đường thường** — quy trình thường đủ nhanh để dùng luôn, không có đường riêng ít ai dùng.",
          why: "DORA khuyên làm quy trình thường đủ nhanh và tin cậy để dùng luôn cho thay đổi khẩn cấp (https://dora.dev/capabilities/streamlining-change-approval/). Quy trình lạ dùng lúc nửa đêm dễ làm sai.",
        },
        {
          t: "**CAB chuyển sang điều phối** — phối hợp giữa các đội, cải tiến quy trình, quyết đánh đổi nghiệp vụ.",
          why: "Đo bằng tỉ lệ thay đổi lên production không cần duyệt tay, chia theo mức rủi ro, và thời gian thay đổi nằm chờ duyệt (https://dora.dev/capabilities/streamlining-change-approval/).",
        },
      ],
    },
    {
      title: "Freeze window",
      points: [
        {
          t: "**Freeze có phạm vi và hạn** — một hệ thống hoặc nhóm nhỏ, vài ngày, có quy trình xin ngoại lệ đã viết rõ.",
          why: "Hướng dẫn kỹ thuật của Bộ Tư pháp Anh chỉ chấp nhận code freeze khi đủ mọi điều kiện (https://technical-guidance.service.justice.gov.uk/documentation/standards/code-freezes.html). Phạm vi là một hệ thống hay nhóm nhỏ do một đội giữ, kéo dài tối đa vài ngày. Quy trình xin ngoại lệ phải được mọi đội liên quan hiểu.",
        },
        {
          t: "**Freeze dồn rủi ro sang sau** — thay đổi bị giữ lại thường ra cùng lúc khi mở băng.",
          why: "Nhiều thay đổi ra liền nhau thì tương tác giữa chúng khó hiểu và sự cố khó gỡ. Đội cũng hay vội đẩy thay đổi ngay trước lúc freeze (https://technical-guidance.service.justice.gov.uk/documentation/standards/code-freezes.html).",
        },
        {
          t: "**Freeze làm chậm sửa sự cố** — bản vá phải qua quy trình ngoại lệ ít dùng, cần người ký có thể vắng.",
          why: "Cùng nguồn: dùng quy trình lạ, kể cả đã viết kỹ, dễ dẫn tới sai; cần chữ ký của một nhóm nhỏ có tên thì sự cố kéo dài khi họ không có mặt.",
        },
        {
          t: "**Freeze theo error budget** khác freeze theo lịch: hết budget thì dừng release tới khi về lại SLO.",
          why: "Đây là freeze do số đo kích hoạt, không do ngày lễ. Xem SLO & Alerting thực chiến.",
        },
      ],
    },
    {
      title: "Tra thay đổi khi có sự cố",
      intro: "Bốn bước nối tiếp, chạy song song với điều phối sự cố.",
      flow: true,
      points: [
        {
          t: "**Lấy mốc triệu chứng** — xác định lúc metric bắt đầu xấu, không phải lúc alert kêu.",
          why: "Alert thường kêu sau một khoảng chờ; lấy mốc alert dễ bỏ sót thay đổi nằm ngay trước triệu chứng.",
        },
        {
          t: "**Lọc change log** theo service lỗi và các service nó phụ thuộc, trong cửa sổ trước mốc đó.",
          why: "PagerDuty dùng hai cách tương quan đơn giản: thay đổi trên chính service trong 24 giờ qua, và thay đổi trên service liên quan (https://docs.pagerduty.com/ai-automation/aiops/recent-changes). Con số 24 giờ là mặc định của sản phẩm đó, không phải quy tắc chung.",
        },
        {
          t: "**Rollback trước, chứng minh sau** — khi thay đổi nghi ngờ rollback được và rủi ro thấp.",
          why: "Google SRE đặt ưu tiên đầu là làm hệ thống chạy tốt nhất có thể, không phải tìm nguyên nhân gốc (https://sre.google/sre-book/effective-troubleshooting/). Vòng chẩn đoán đầy đủ: xem Troubleshooting sự cố production.",
        },
        {
          t: "**Ghi vào postmortem** thay đổi nào gây lỗi và vì sao lớp kiểm tra không bắt được.",
          why: "Hành động sửa nên là thêm kiểm tra tự động hay nâng mức rủi ro cho loại thay đổi đó, không phải thêm bước duyệt tay. DORA coi việc thêm quy trình sau sự cố là bẫy, vì lead time và batch to ra (https://dora.dev/capabilities/streamlining-change-approval/).",
        },
      ],
    },
  ],
  tips: [
    "Hỏi \"giảm sự cố do deploy thế nào\" thì nói rollout dần, peer review kèm test tự động, change log để tra nhanh.",
  ],
  cards: [
    ["Vì sao CAB duyệt mọi thay đổi không làm production an toàn hơn?", "DORA không thấy nó giảm change fail rate; nó làm release chậm, to và rủi ro hơn."],
    ["Vì sao standard change được bỏ qua bước duyệt?", "Nó rủi ro thấp, lặp lại và làm theo quy trình đã được duyệt trước, nên duyệt từng lần chỉ tốn công."],
    ["Vì sao freeze dài làm tăng rủi ro sau khi mở băng?", "Thay đổi bị giữ lại ra liền nhau, tương tác giữa chúng khó hiểu và sự cố khó gỡ."],
  ],
});
