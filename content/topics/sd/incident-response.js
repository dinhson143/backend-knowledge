BK.topic({
  id: "incident-response",
  track: "sd",
  section: "sd-core",
  title: "Incident Response & Postmortem",
  goal: "Điều phối sự cố theo vai trò, giảm thiểu trước khi sửa gốc, viết postmortem không đổ lỗi",
  needs: ["observability"],
  tldr: {
    t: "Khi có sự cố: tuyên bố sớm, chia **vai trò** rõ (command, operations, communication, planning), **giảm thiểu trước, tìm gốc sau**, rồi viết postmortem không đổ lỗi.",
    why: "Sự cố thiếu người điều phối thường hỏng vì mọi người cùng sửa, không ai báo tin, thay đổi không báo trước làm tệ hơn (https://sre.google/sre-book/managing-incidents/).",
  },
  story: {
    problem: "Hai giờ sáng, năm kỹ sư cùng vào kênh chat, mỗi người thử một cách sửa, không ai biết ai làm gì.",
    idea: "Một người giữ bức tranh chung, chỉ một nhóm được sửa hệ thống, và mọi thứ ghi vào một tài liệu sống.",
    tradeoff: "Cần tập trước và chấp nhận giao phần sửa cho người khác thay vì tự làm.",
  },
  diagrams: [
    {
      src: "content/svg/incident-response-roles.svg",
      caption: "Luồng xử lý sự cố: tuyên bố sớm, Incident Command phân vai, giảm thiểu trước, tìm gốc sau, rồi viết postmortem.",
      source: "https://sre.google/sre-book/managing-incidents/",
    },
  ],
  sections: [
    {
      title: "Năm bước khi có sự cố",
      flow: true,
      points: [
        {
          t: "**Tuyên bố sớm** — khi cần đội thứ hai, khách đã thấy, hoặc một giờ tập trung chưa giải được.",
          why: "Google SRE đặt ba tiêu chí này. Tuyên bố sớm rồi đóng nhanh rẻ hơn dựng khung xử lý sự cố khi vấn đề đã kéo dài nhiều giờ (https://sre.google/sre-book/managing-incidents/).",
        },
        {
          t: "**IC phân vai** — Operations, Communication, Planning; vai chưa giao thì IC giữ.",
          why: "Chỉ nhóm Operations được sửa hệ thống. Người tự sửa ngoài nhóm (freelancing) làm các thay đổi chồng lên nhau và khó biết cái nào có tác dụng (https://sre.google/sre-book/managing-incidents/).",
        },
        {
          t: "**Giảm thiểu trước** — dời traffic khỏi cụm hỏng, giảm tải, tắt hệ phụ.",
          why: "Ưu tiên đầu tiên là cho hệ thống chạy lại tốt nhất có thể; log được giữ lại làm bằng chứng cho phân tích sau (https://sre.google/sre-book/effective-troubleshooting/).",
        },
        {
          t: "**Tìm gốc sau** — bắt đầu từ thay đổi gần đây: deploy, cấu hình, tải.",
          why: "Hệ thống đang chạy tốt thường hỏng vì một thay đổi, nên đối chiếu thời điểm lỗi với lịch deploy và sửa cấu hình là đường ngắn nhất (https://sre.google/sre-book/effective-troubleshooting/).",
        },
        {
          t: "**Postmortem không đổ lỗi** khi vượt ngưỡng đặt trước.",
          why: "Ngưỡng gồm ngừng hoặc suy giảm quá mức, mất dữ liệu, on-call phải can thiệp, xử lý quá lâu, giám sát hỏng. Postmortem nhìn nguyên nhân góp phần, không nhìn cá nhân (https://sre.google/sre-book/postmortem-culture/).",
        },
      ],
    },
  ],
  table: {
    head: ["Vai trò", "Việc chính", "Ràng buộc"],
    rows: [
      {
        cells: ["Incident Command", "Giữ bức tranh chung, phân việc, gỡ vướng", "Nắm vai chưa giao"],
        why: "Người chỉ huy giữ mọi vị trí mà họ chưa giao (https://sre.google/sre-book/managing-incidents/).",
      },
      {
        cells: ["Operations", "Dùng công cụ để sửa hệ thống", "Chỉ nhóm này được sửa"],
        why: "Nhóm vận hành là nhóm duy nhất được thay đổi hệ thống trong sự cố (cùng nguồn).",
      },
      {
        cells: ["Communication", "Báo tin định kỳ, giữ tài liệu", "Là đầu mối của đội"],
        why: "Giao tiếp cập nhật cho các bên liên quan và giữ tài liệu sự cố luôn mới (cùng nguồn). Nhịp và nội dung tin: xem Incident communication & status page.",
      },
      ["Planning", "Mở bug, sắp bàn giao, ghi thay đổi", "Lo việc dài hơi"],
    ],
  },
  points: [
    {
      t: "**Tuyên bố sự cố sớm** khi cần đội thứ hai, khách thấy sự cố, hoặc một giờ phân tích tập trung vẫn chưa giải được.",
      why: "Để vấn đề lớn dần hàng giờ rồi mới tuyên bố là lỗi phổ biến (https://sre.google/sre-book/managing-incidents/).",
    },
    {
      t: "**Giảm thiểu trước, tìm gốc sau**: chuyển traffic khỏi cụm hỏng, giảm tải, tắt hệ phụ; giữ log làm bằng chứng cho phân tích sau.",
      why: "Mục tiêu là làm hệ thống chạy tốt nhất có thể trong hoàn cảnh hiện tại, không phải hiểu ngay nguyên nhân (https://sre.google/sre-book/effective-troubleshooting/).",
    },
    {
      t: "**Kiểm tra thay đổi gần đây** đầu tiên: deploy, sửa cấu hình, thay đổi tải là nguyên nhân thường gặp.",
      why: "Hệ thống đang chạy tốt có xu hướng tiếp tục chạy tốt cho tới khi có tác động bên ngoài, nên thay đổi gần đây là chỗ khởi đầu hiệu quả (https://sre.google/sre-book/effective-troubleshooting/). Cách ghi và tra thay đổi: xem Change management trong vận hành.",
    },
    {
      t: "**Ba lỗi khi không quản lý**: sự cố bị tập trung kỹ thuật quá hẹp, giao tiếp kém và freelancing.",
      why: "Freelancing là thay đổi không báo trước. Ví dụ một lần deploy chưa kiểm tra mà trưởng nhóm xử lý không biết có thể làm sự cố tệ hơn (https://sre.google/sre-book/managing-incidents/).",
    },
    {
      t: "**Tài liệu trạng thái sự cố** nhiều người cùng sửa, tin quan trọng ở đầu. **Bàn giao** chỉ xong khi người nhận xác nhận rõ.",
      why: "Tài liệu được giữ lại làm nguồn cho postmortem. Bàn giao ngầm để hai người cùng tưởng người kia đang chỉ huy (https://sre.google/sre-book/managing-incidents/).",
    },
    {
      t: "**Postmortem không đổ lỗi** ghi tác động, giảm thiểu, nguyên nhân gốc, hành động tiếp theo; nhìn nguyên nhân góp phần, không nhìn cá nhân.",
      why: "Bạn không sửa được con người nhưng sửa được hệ thống và quy trình; không sợ bị đổ lỗi thì người ta mới báo sớm (https://sre.google/sre-book/postmortem-culture/). Theo dõi action item tới khi đóng: xem Postmortem Follow-up & Incident Metrics.",
    },
    {
      t: "**Ngưỡng viết postmortem** đặt trước: ngừng hoặc suy giảm quá ngưỡng, mất dữ liệu, on-call can thiệp, xử lý lâu, giám sát lỗi.",
      why: "Postmortem chưa được review coi như không tồn tại; bản nháp gửi kỹ sư cấp cao kiểm tra đầy đủ (https://sre.google/sre-book/postmortem-culture/).",
    },
  ],
  tips: [
    "Trả lời \"15 phút đầu\" theo thứ tự: tuyên bố và giao vai, giảm thiểu, kiểm tra thay đổi gần đây, rồi tìm gốc.",
  ],
  cards: [
    ["Vì sao chỉ nhóm Operations được sửa hệ thống trong sự cố?", "Chặn freelancing: thay đổi không phối hợp có thể làm sự cố tệ hơn, và không ai biết thay đổi nào gây ra hiệu ứng."],
    ["Postmortem tốt có gì?", "Tác động, giảm thiểu, nguyên nhân gốc, hành động tiếp theo; không đổ lỗi và có người review."],
    ["Khi nào tuyên bố sự cố?", "Cần đội thứ hai, khách hàng thấy lỗi, hoặc một giờ phân tích vẫn chưa giải được."],
  ],
});
