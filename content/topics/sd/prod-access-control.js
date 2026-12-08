BK.topic({
  id: "prod-access-control",
  track: "sd",
  section: "sd-core",
  title: "Production Access & Break-glass",
  goal: "Cho kỹ sư vào production qua đường có kiểm soát, cấp quyền tạm và ghi audit mọi phiên",
  needs: ["aws-iam", "sec-audit-logging"],
  tldr: {
    t: "Không ai giữ quyền production thường trực: vào qua **một đường có kiểm soát**, quyền **cấp tạm** theo yêu cầu có duyệt, **break-glass** chỉ cho khẩn cấp, và mọi phiên đều ghi audit.",
    why: "Temporary elevated access, còn gọi là just-in-time access, là cách yêu cầu, duyệt và theo dõi một quyền cho một việc cụ thể trong thời gian xác định (https://docs.aws.amazon.com/singlesignon/latest/userguide/temporary-elevated-access.html). Google mô tả mục tiêu xa hơn là bỏ truy cập trực tiếp của người vào production, chỉ đi qua công cụ và tự động hoá (https://google.github.io/building-secure-and-reliable-systems/raw/ch05.html).",
  },
  story: {
    problem: "Cả đội có SSH key vào mọi máy production; một laptop mất là kẻ lạ vào được hết, không ai biết ai đã chạy gì.",
    idea: "Đóng cổng SSH, vào qua một dịch vụ kiểm IAM và ghi phiên, quyền chỉ cấp tạm cho từng việc.",
    tradeoff: "Sửa gấp phải chờ duyệt, và đường khẩn cấp phải được giữ, giám sát, diễn tập riêng.",
  },
  diagrams: [
    {
      src: "content/svg/prod-access-control-jit.svg",
      caption: "Truy cập production just-in-time: yêu cầu kèm ticket, người thứ hai duyệt, role tạm tự hết hạn, phiên được ghi vào kho log riêng.",
      source: "https://docs.aws.amazon.com/singlesignon/latest/userguide/temporary-elevated-access.html",
    },
  ],
  sections: [
    {
      title: "Các đường vào production",
      table: {
        head: ["Cách", "Hoạt động", "Đánh đổi"],
        rows: [
          {
            cells: ["SSH trực tiếp", "Mở cổng SSH, mỗi người giữ key.", "Khó thu hồi key, khó biết ai chạy lệnh gì."],
            why: "AWS nêu cổng SSH mở làm tăng mạnh rủi ro có người chạy lệnh trái phép trên máy (https://docs.aws.amazon.com/systems-manager/latest/userguide/session-manager.html).",
          },
          {
            cells: ["Bastion (jump host)", "Chỉ một máy có cổng SSH mở ra ngoài; vào máy đích đi qua nó.", "Vẫn phải quản lý key, vá và giám sát chính bastion."],
            why: "`ssh -J` kết nối tới jump host trước rồi forward TCP tới máy đích (https://man.openbsd.org/ssh.1). Man page khuyên dùng `-J` thay cho agent forwarding `-A`, vì ai bỏ qua được quyền file trên máy trung gian có thể dùng agent của bạn để xác thực.",
          },
          {
            cells: ["Session Manager", "Máy chỉ cần HTTPS đi ra; người dùng mở phiên bằng quyền IAM.", "Phụ thuộc SSM Agent và dịch vụ của AWS."],
            why: "Session Manager không cần mở cổng inbound, không cần bastion hay SSH key; quyền cấp và thu hồi bằng IAM policy ở một chỗ (https://docs.aws.amazon.com/systems-manager/latest/userguide/session-manager.html). Máy được quản lý phải cho HTTPS port 443 đi ra tới các endpoint của Systems Manager (https://docs.aws.amazon.com/systems-manager/latest/userguide/session-manager-prerequisites.html). Cách viết policy hẹp: xem AWS IAM: Policy, Role & Least Privilege.",
          },
          {
            cells: ["Proxy hoặc API hẹp", "Người gọi công cụ chỉ làm được một nhóm thao tác đã định.", "Phải xây công cụ cho từng loại việc vận hành."],
            why: "Google khuyên tránh giao diện tương tác mở, thiết kế quanh API chức năng nhỏ; proxy chặn được thao tác nguy hiểm, giới hạn tốc độ và ghi log chi tiết hơn (https://google.github.io/building-secure-and-reliable-systems/raw/ch05.html). Xem Zero Trust Architecture.",
          },
        ],
      },
    },
    {
      title: "Một lần truy cập just-in-time",
      intro: "Quyền chỉ tồn tại trong khoảng thời gian của một việc, gắn với lý do.",
      flow: true,
      points: [
        {
          t: "**Yêu cầu có lý do** — người cần quyền gửi yêu cầu gắn với ticket hoặc sự cố đang mở.",
          why: "AWS khuyên gắn mỗi yêu cầu truy cập khẩn cấp với sự cố tương ứng trong hệ thống quản lý sự cố, để theo dõi và phân tích ở một chỗ (https://docs.aws.amazon.com/wellarchitected/latest/security-pillar/sec_permissions_emergency_process.html).",
        },
        {
          t: "**Người thứ hai duyệt** — một người khác xem yêu cầu và có quyền từ chối.",
          why: "Multi-party authorization (MPA) là cách cổ điển để có quyết định truy cập đúng. Google lưu ý công nghệ và văn hoá phải cho phép người duyệt nói không (https://google.github.io/building-secure-and-reliable-systems/raw/ch05.html).",
        },
        {
          t: "**Cấp quyền có hạn** — role hoặc nhóm được gán tạm, tự hết hạn sau thời gian đã định.",
          why: "Quyền tạm giảm rủi ro của một quyết định cấp quyền và giảm ambient authority, tức quyền có sẵn mà không ai đang cần (https://google.github.io/building-secure-and-reliable-systems/raw/ch05.html). Session Manager cho phép cấp quyền vào máy production chỉ trong ca trực (https://docs.aws.amazon.com/systems-manager/latest/userguide/session-manager.html).",
        },
        {
          t: "**Ghi phiên** — ghi ai mở phiên, lúc nào, và lệnh đã chạy vào kho log riêng.",
          why: "CloudTrail ghi các lời gọi API của Session Manager; nội dung phiên gửi được tới S3 hoặc CloudWatch Logs, và EventBridge báo khi phiên bắt đầu hay kết thúc (https://docs.aws.amazon.com/systems-manager/latest/userguide/session-manager.html). Cách giữ log không bị sửa: xem Audit log và log bảo mật.",
        },
        {
          t: "**Hết hạn và rà lại** — quyền tự thu hồi; log phiên được đối chiếu với lý do ban đầu.",
          why: "Quyền tạm tạo một điểm audit tự nhiên: log cho biết rõ ai có quyền vào lúc nào (https://google.github.io/building-secure-and-reliable-systems/raw/ch05.html).",
        },
      ],
    },
    {
      title: "Break-glass",
      points: [
        {
          t: "**Break-glass** là đường vào khẩn cấp vượt qua hệ thống phân quyền thường, ví dụ khi identity provider sập.",
          why: "Google định nghĩa breakglass là cơ chế bỏ qua hoàn toàn hệ thống phân quyền trong tình huống khẩn cấp (https://google.github.io/building-secure-and-reliable-systems/raw/ch05.html). AWS lấy ví dụ IdP sập, hoặc cấu hình federation bị sửa hay chứng chỉ SAML hết hạn.",
        },
        {
          t: "**Không phụ thuộc cùng hệ thống** với đường vào thường, nếu không thì hỏng cùng lúc.",
          why: "AWS gọi đây là anti-pattern. Cách làm đề xuất: account riêng cho truy cập khẩn cấp, role cross-account tạo sẵn, SCP chặn xoá các role đó (https://docs.aws.amazon.com/wellarchitected/latest/security-pillar/sec_permissions_emergency_process.html).",
        },
        {
          t: "**Ghi log mọi lần thử** và alert đội bảo mật khi account khẩn cấp được dùng ngoài sự cố.",
          why: "AWS coi break-glass có thể là cửa hậu nên yêu cầu audit log chi tiết cho cả lần thành công lẫn thất bại, và đối chiếu với sự cố đang mở. Khi về bình thường, credential khẩn cấp được tự xoay (https://docs.aws.amazon.com/wellarchitected/latest/security-pillar/sec_permissions_emergency_process.html).",
        },
        {
          t: "**Diễn tập định kỳ** để chắc đường khẩn cấp còn chạy khi cần.",
          why: "Google yêu cầu đội vận hành production test cơ chế breakglass thường xuyên (https://google.github.io/building-secure-and-reliable-systems/raw/ch05.html). AWS đưa nó vào diễn tập incident response và diễn tập DR (https://docs.aws.amazon.com/wellarchitected/latest/security-pillar/sec_permissions_emergency_process.html). Diễn tập DR: xem DR Drill & Backup Restore Test.",
        },
        {
          t: "**Dùng break-glass thường xuyên** là dấu hiệu đường thường quá chậm hoặc thiếu quyền.",
          why: "Google cảnh báo breakglass có thể thành việc hằng ngày và mất ý nghĩa khẩn cấp. AWS nêu anti-pattern: người dùng lạm dụng đường khẩn cấp vì sửa trực tiếp dễ hơn đi qua pipeline (https://docs.aws.amazon.com/wellarchitected/latest/security-pillar/sec_permissions_emergency_process.html).",
        },
      ],
    },
    {
      title: "Bẫy hay gặp",
      points: [
        {
          t: "**Session Manager không ghi nội dung phiên** khi dùng làm đường hầm SSH hoặc port forwarding.",
          why: "Dữ liệu SSH được mã hoá bên trong kênh TLS, Session Manager chỉ là đường hầm nên không đọc được (https://docs.aws.amazon.com/systems-manager/latest/userguide/session-manager.html). Muốn có log lệnh thì mở phiên shell trực tiếp.",
        },
        {
          t: "**Shell tương tác khó giới hạn và audit** dù đã đi qua bastion hay Session Manager.",
          why: "SSH vào máy mở toàn bộ POSIX API cho người gọi, nên khó hạn chế và audit hành động trong phiên (https://google.github.io/building-secure-and-reliable-systems/raw/ch05.html). Việc lặp lại nên thành công cụ hoặc runbook tự động.",
        },
        {
          t: "**Root account không dùng cho việc hằng ngày**; chỉ là một lựa chọn cho break-glass, với MFA và vault.",
          why: "Nếu dùng root làm break-glass, AWS khuyên mật khẩu mạnh, nhiều thiết bị MFA, cất trong vault doanh nghiệp và audit log của vault để biết ai đã lấy mật khẩu (https://docs.aws.amazon.com/wellarchitected/latest/security-pillar/sec_permissions_emergency_process.html).",
        },
      ],
    },
  ],
  tips: [
    "Hỏi \"kỹ sư vào production thế nào\": nói quyền tạm có duyệt, Session Manager thay SSH, ghi phiên, rồi break-glass có alert.",
  ],
  cards: [
    ["Session Manager thay bastion được nhờ đâu?", "Máy chỉ cần HTTPS đi ra, không cần cổng inbound hay SSH key; quyền kiểm bằng IAM và phiên được ghi log."],
    ["Vì sao đường break-glass không được dùng chung IdP với đường thường?", "IdP sập thì cả hai cùng hỏng, đúng lúc cần đường khẩn cấp nhất."],
    ["Quyền tạm có lợi gì so với quyền thường trực?", "Giảm quyền có sẵn mà không ai cần, giới hạn thời gian rủi ro và tạo điểm audit gắn với lý do."],
  ],
});
