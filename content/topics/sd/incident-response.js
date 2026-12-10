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
          why: "Chỉ nhóm Operations được thay đổi hệ thống. Nếu người ngoài nhóm tự sửa (freelancing), các thay đổi chồng lên nhau và không ai biết thay đổi nào có tác dụng (https://sre.google/sre-book/managing-incidents/).",
        },
        {
          t: "**Giảm thiểu trước** — dời traffic khỏi cụm hỏng, giảm tải, tắt hệ phụ.",
          why: "Ưu tiên đầu tiên là cho hệ thống chạy lại tốt nhất có thể; log được giữ lại làm bằng chứng cho phân tích sau (https://sre.google/sre-book/effective-troubleshooting/).",
        },
        {
          t: "**Tìm gốc sau** — bắt đầu từ thay đổi gần đây: deploy, cấu hình, tải.",
          why: "Hệ thống đang chạy tốt thường hỏng vì một thay đổi, nên đối chiếu thời điểm lỗi với lịch deploy và sửa cấu hình là đường ngắn nhất (https://sre.google/sre-book/effective-troubleshooting/). Cách ghi và tra thay đổi: xem Change management trong vận hành.",
        },
        {
          t: "**Postmortem không đổ lỗi** khi vượt ngưỡng đặt trước.",
          why: "Ngưỡng gồm ngừng hoặc suy giảm quá mức, mất dữ liệu, on-call phải can thiệp, xử lý quá lâu, giám sát hỏng. Postmortem nhìn nguyên nhân góp phần, không nhìn cá nhân (https://sre.google/sre-book/postmortem-culture/).",
        },
      ],
    },
    {
      title: "Phân mức sự cố (SEV)",
      intro: "Mức nghiêm trọng (severity, viết tắt SEV) đo **tác động** lên khách; số càng nhỏ càng nặng. Định nghĩa sẵn giúp đội khỏi tranh cãi lúc đầu.",
      table: {
        head: ["Mức", "Tiêu chí", "Phản ứng"],
        rows: [
          {
            cells: ["SEV-1", "Nhiều khách bị ảnh hưởng, vi phạm SLA, hoặc lộ dữ liệu khách", "Page IC, báo nội bộ, thông báo công khai"],
            why: "PagerDuty dùng năm mức; SEV-1 gồm cả sự cố kéo dài đến mức vi phạm SLA và lỗ hổng bảo mật làm lộ dữ liệu khách. SEV-1 và SEV-2 là sự cố lớn (major incident), luôn page IC và chạy đủ quy trình (https://docs.pagerduty.com/ops-guides/incident-response-guide/severity-levels). Atlassian dùng ba mức và cũng xếp mất dữ liệu khách vào SEV 1 (https://www.atlassian.com/incident-management/kpis/severity-levels).",
          },
          {
            cells: ["SEV-2", "Lỗi nặng khiến nhiều khách gần như không dùng được sản phẩm", "Page IC, chạy đủ quy trình"],
            why: "Ví dụ của PagerDuty: web app sập hoặc chậm nặng với phần lớn người dùng, hay hệ giám sát dùng để phát hiện sự cố lớn bị hỏng (https://docs.pagerduty.com/ops-guides/incident-response-guide/severity-levels). Không có giám sát thì đội không thấy sự cố khác, nên giám sát hỏng cũng được xếp cao.",
          },
          {
            cells: ["SEV-3", "Mất một phần chức năng hoặc mất dự phòng", "Page khẩn cho đội sở hữu service; rollback nếu do lần deploy gần đây"],
            why: "Service không còn bản dự phòng chưa làm khách thấy lỗi, nhưng lần hỏng tiếp theo sẽ làm khách thấy. Đội theo dõi sát để nâng lên SEV-2 khi tình hình xấu đi, và page IC khi cần phối hợp nhiều người (https://docs.pagerduty.com/ops-guides/incident-response-guide/severity-levels).",
          },
          {
            cells: ["SEV-4", "Cần xử lý nhưng khách vẫn dùng được", "Page mức thấp cho đội sở hữu; xử lý trước việc thường ngày"],
            why: "Ví dụ của PagerDuty: hiệu năng chậm đi, một host trong cluster hỏng, job hoặc cron bị trễ hay lỗi nhưng không ảnh hưởng pipeline gửi thông báo (cùng nguồn).",
          },
          ["SEV-5", "Lỗi giao diện, bug không chặn việc dùng", "Mở ticket, không page"],
        ],
      },
      points: [
        {
          t: "**Chưa chắc thì xếp mức cao hơn**, và không tranh cãi mức giữa lúc đang xử lý.",
          why: "Xếp cao mà sau đó thấy nhẹ hơn thì chỉ tốn thêm vài người; xếp thấp thì sự cố lớn có thể kéo dài mà không có IC điều phối. PagerDuty dặn: đang xử lý thì cứ coi là mức cao nhất, việc xem lại mức để dành cho postmortem (https://docs.pagerduty.com/ops-guides/incident-response-guide/severity-levels).",
        },
        {
          t: "**Severity khác priority** — severity đo tác động, priority đo độ khẩn, tức việc nào cần sửa trước.",
          why: "Hai thước đo thường khớp nhưng có thể lệch. Lỗi chính tả trên tiêu đề trang chủ có severity thấp nhưng priority cao vì ảnh hưởng thương hiệu. App crash có severity cao vì người dùng không làm được việc, nhưng nếu chỉ 0,05% người dùng gặp thì priority có thể xếp sau một sự cố ảnh hưởng rộng hơn (https://www.atlassian.com/incident-management/kpis/severity-levels).",
        },
        {
          t: "**Label `severity` trên alert khác SEV** — label chỉ quyết định gửi page hay mở ticket, còn SEV đo tác động lên khách.",
          why: "Trong Prometheus, `severity` chỉ là một label tự do mà đội tự gắn vào alerting rule (https://prometheus.io/docs/prometheus/latest/configuration/alerting_rules/); Alertmanager dựa vào label này để route alert (xem Alertmanager: route, gom và leo thang). Một host hỏng có thể kích hoạt alert gửi page nhưng theo bảng trên chỉ là SEV-4; ngược lại, SEV-1 có thể bắt đầu từ báo cáo của khách khi chưa có alert nào báo.",
        },
        {
          t: "**Mức quyết định postmortem bắt buộc** — Atlassian bắt buộc postmortem cho SEV 1 và SEV 2, các mức dưới thì tuỳ chọn.",
          why: "Ở Atlassian, đội sở hữu service bị hỏng chịu trách nhiệm viết postmortem và chọn người phụ trách (https://www.atlassian.com/incident-management/handbook/postmortems). Google SRE không dựa vào mức mà dựa vào dấu hiệu cụ thể (mất dữ liệu, on-call phải can thiệp, xử lý quá lâu), xem bước Postmortem ở trên. Nhịp cập nhật cho khách theo từng mức: xem Incident communication & status page.",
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
      ["Operations", "Dùng công cụ để sửa hệ thống", "Chỉ nhóm này được sửa"],
      {
        cells: ["Communication", "Báo tin định kỳ, giữ tài liệu", "Là đầu mối của đội"],
        why: "Giao tiếp cập nhật cho các bên liên quan và giữ tài liệu sự cố luôn mới (cùng nguồn). Nhịp và nội dung tin: xem Incident communication & status page.",
      },
      ["Planning", "Mở bug, sắp bàn giao, ghi thay đổi", "Lo việc dài hơi"],
    ],
  },
  points: [
    {
      t: "**Ba lỗi khi không quản lý**: sự cố bị tập trung kỹ thuật quá hẹp, giao tiếp kém và freelancing.",
      why: "Freelancing là thay đổi không báo trước. Ví dụ một lần deploy chưa kiểm tra mà trưởng nhóm xử lý không biết có thể làm sự cố tệ hơn (https://sre.google/sre-book/managing-incidents/).",
    },
    {
      t: "**Tài liệu trạng thái sự cố** nhiều người cùng sửa, tin quan trọng ở đầu. **Bàn giao** chỉ xong khi người nhận xác nhận rõ.",
      why: "Tài liệu được giữ lại làm nguồn cho postmortem. Bàn giao ngầm để hai người cùng tưởng người kia đang chỉ huy (https://sre.google/sre-book/managing-incidents/).",
    },
    {
      t: "**Postmortem ghi gì** — tác động, giảm thiểu, nguyên nhân gốc, hành động tiếp theo.",
      why: "Bạn không sửa được con người nhưng sửa được hệ thống và quy trình; không sợ bị đổ lỗi thì người ta mới báo sớm. Postmortem chưa được review coi như không tồn tại; bản nháp gửi kỹ sư cấp cao kiểm tra đầy đủ (https://sre.google/sre-book/postmortem-culture/). Theo dõi action item tới khi đóng: xem Postmortem Follow-up & Incident Metrics.",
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
