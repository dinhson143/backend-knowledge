BK.topic({
  id: "outage-case-studies",
  track: "sd",
  section: "sd-core",
  title: "Học từ sự cố công khai",
  goal: "Kể sự cố công khai theo kiểu hỏng và chỉ ra lớp chặn đã thiếu",
  needs: ["postmortem-followup", "deployment-safety", "failure-mode-analysis"],
  tldr: {
    t: "Postmortem công khai cho thấy sự cố lớn hiếm khi do một lỗi. Một thao tác nhỏ gặp **lớp chặn bị thiếu**, rồi **đường phục hồi chưa từng chạy** làm sự cố kéo dài.",
    why: "Postmortem là bản phân tích sau sự cố do chính công ty viết, gồm diễn biến, nguyên nhân và việc sửa. Mỗi bản dưới đây chỉ ra một tool hoặc cơ chế thiếu giới hạn; S3, GitLab, Facebook, Roblox và DynamoDB còn cho thấy bước phục hồi chậm hơn dự kiến. Knight Capital đã có ở Feature flag trong vận hành; Cloudflare 11/2025 và Google Cloud 6/2025 đã có ở Dynamic Config: rollout như deploy.",
  },
  story: {
    problem: "Đội tự viết runbook và safeguard chỉ từ sự cố của mình, nên chỉ chặn được những kiểu hỏng đã gặp.",
    idea: "Đọc postmortem gốc của công ty khác, xếp theo kiểu hỏng, rồi hỏi hệ của mình có lớp chặn đó chưa.",
    tradeoff: "Postmortem do công ty tự viết, chỉ kể phần họ muốn công bố; bối cảnh của họ có thể khác hệ của bạn.",
  },
  diagrams: [
    {
      src: "content/svg/outage-case-studies.svg",
      caption: "Race condition trong automation DNS của DynamoDB tháng 10/2025: một Enactor chậm ghi đè plan cũ, Enactor kia dọn đúng plan đó nên bản ghi DNS của endpoint region thành rỗng.",
      source: "https://aws.amazon.com/message/101925/",
    },
  ],
  table: {
    head: ["Sự cố", "Kiểu hỏng", "Lớp chặn bị thiếu", "Đọc cách sửa ở"],
    rows: [
      {
        cells: ["AWS S3 us-east-1, 2/2017", "Lệnh trong playbook (kịch bản vận hành) bị gõ sai input, xoá quá nhiều server.", "Tool không giới hạn tốc độ xoá và mức công suất tối thiểu.", "Change management trong vận hành."],
        why: "Người vận hành định xoá vài server của một subsystem mà quy trình billing dùng, nhưng input sai xoá luôn server của index (metadata mọi object) và placement (cấp chỗ cho PUT). AWS thừa nhận tool cho phép xoá quá nhiều công suất quá nhanh (https://aws.amazon.com/message/41926/). Tool được sửa để xoá chậm hơn và không cho subsystem nào xuống dưới mức công suất tối thiểu.",
      },
      {
        cells: ["GitLab.com, 1/2017", "Xoá nhầm dữ liệu primary; backup chính hỏng, chỉ còn snapshot làm cho staging.", "Restore test định kỳ và người chịu trách nhiệm cho backup.", "DR Drill & Backup Restore Test."],
        why: "Kỹ sư định xoá dữ liệu trên secondary `db2` nhưng chạy trên primary `db1`; khoảng 300 GB mất trước khi kịp dừng (https://about.gitlab.com/blog/postmortem-of-database-outage-of-january-31/). Script `pg_dump` dùng bản 9.2 cho database 9.6 nên backup hỏng, và email báo lỗi bị từ chối vì thiếu DMARC. GitLab restore từ một LVM snapshot làm cho staging khoảng 6 giờ trước sự cố. Thiết kế nhiều lớp backup xem Backup Strategy & Immutable Backup.",
      },
      {
        cells: ["Facebook, 10/2021", "Lệnh bảo trì cắt toàn bộ backbone; DNS tự rút route BGP.", "Audit tool chặn lệnh có bug; đường vào để sửa cũng đi qua mạng hỏng.", "BGP, Routing & Anycast."],
        why: "Lệnh định đo dung lượng backbone còn trống lại ngắt mọi kết nối giữa các data center; audit tool lẽ ra chặn lệnh này nhưng có bug (https://engineering.fb.com/2021/10/05/networking-traffic/outage-details/). DNS server của Facebook rút quảng bá BGP khi không thấy data center, nên vẫn chạy mà internet không tìm tới được. Cả mạng truy cập chính lẫn out-of-band (đường quản trị tách riêng) đều sập, nên kỹ sư phải tới tận data center.",
      },
      {
        cells: ["Roblox, 10/2021", "Consul, nơi service tìm nhau (service discovery), nghẽn dưới tải vì tính năng mới.", "Cluster Consul tách riêng cho service quan trọng; telemetry độc lập.", "Cell-based & Static Stability."],
        why: "Roblox nâng Consul 1.9 lên 1.10 để dùng tính năng streaming; dưới tải đọc ghi cao, streaming gây tranh chấp trên một Go channel và chặn ghi (https://about.roblox.com/newsroom/2022/01/roblox-return-to-service-10-28-10-31-2021). Roblox dùng Consul cho service discovery, health check, session lock và KV store. Nomad (lập lịch container) và Vault (secret) cũng phụ thuộc Consul, nên khi Consul hỏng thì không lập lịch được container mới và không lấy được secret. Sự cố kéo dài 73 giờ. BoltDB lưu Raft log của Consul cũng gặp vấn đề hiệu năng: log store 4,2 GB chỉ chứa 489 MB dữ liệu thật.",
      },
      {
        cells: ["AWS DynamoDB us-east-1, 10/2025", "Race condition trong automation DNS để lại bản ghi rỗng.", "Plan cũ không bị chặn khi ghi đè plan mới hơn.", "Metastable Failures."],
        why: "Lỗi DNS bắt đầu lúc 23:48 PDT ngày 19/10 (https://aws.amazon.com/message/101925/). Khi DynamoDB hồi, DWFM của EC2 (hệ quản lý mọi máy chủ vật lý bên dưới) phải lập lại hàng loạt lease (quyền quản lý có thời hạn với từng máy chủ vật lý). Nó rơi vào congestive collapse: quá tải tới mức không tiến được bước nào, dù lỗi DNS đã hết. Đây đúng là một vòng metastable. AWS tắt automation DNS này trên toàn cầu cho tới khi sửa xong race.",
      },
      {
        cells: ["CrowdStrike Channel File 291, 7/2024", "Content update đẩy ra không theo vòng và làm máy Windows crash.", "Rollout content theo vòng có canary; bounds check khi đọc input.", "Wave Deployment & Bake Time."],
        why: "Template Type IPC khai báo 21 input, nhưng code sensor chỉ truyền 20 (https://www.crowdstrike.com/wp-content/uploads/2024/08/Channel-File-291-Incident-Root-Cause-Analysis-08.06.2024.pdf). Mọi test và bản content trước đều dùng wildcard ở input thứ 21 nên không chạm lỗi. Ngày 19/7/2024 một bản content so khớp thật trên input 21, sensor đọc ngoài mảng và làm hệ thống crash. Content là cấu hình nên rollout như code, xem Dynamic Config: rollout như deploy.",
      },
    ],
  },
  sections: [
    {
      title: "Giải phẫu race DNS của DynamoDB",
      intro: "Sáu bước, mỗi thành phần đều làm đúng việc của nó. Sự cố nằm ở thứ tự hai Enactor chạm cùng một bản ghi.",
      flow: true,
      points: [
        {
          t: "**Planner sinh plan mới** — mỗi plan là danh sách load balancer và weight cho endpoint, có số phiên bản.",
          why: "DNS Planner theo dõi sức khoẻ và công suất load balancer rồi sinh plan theo phiên bản; DNS Enactor chạy dự phòng (redundant) ở ba AZ và áp plan lên Route 53 bằng transaction (https://aws.amazon.com/message/101925/). Ba Enactor độc lập giúp chịu được một AZ hỏng, nhưng cũng tạo khả năng chạy đồng thời trên cùng endpoint.",
        },
        {
          t: "**Enactor A chậm** — nó đã kiểm plan của mình mới hơn bản đang áp, rồi kẹt vì retry trên nhiều endpoint.",
          why: "Phép kiểm \"plan này mới hơn không\" chỉ đúng tại lúc kiểm. A chậm bất thường nên giữa lúc kiểm và lúc ghi, trạng thái trên Route 53 đã đổi (https://aws.amazon.com/message/101925/). Suy ra: đây là dạng check-then-act, khi kiểm và ghi không nằm trong cùng một thao tác nguyên tử.",
        },
        {
          t: "**Enactor B áp plan mới nhất** — B nhận plan sau, áp nhanh lên Route 53 rồi bắt đầu cleanup.",
          why: "Cleanup xoá các plan cũ hơn nhiều so với plan B vừa áp, một việc dọn dẹp hợp lý khi chỉ có một Enactor ghi (https://aws.amazon.com/message/101925/).",
        },
        {
          t: "**A ghi đè plan cũ** — A cuối cùng áp plan cũ lên endpoint region, đè mất plan mới của B.",
          why: "Phép kiểm phiên bản của A đã lỗi thời nên không chặn được lần ghi này (https://aws.amazon.com/message/101925/). Suy ra: điều kiện phiên bản phải được kiểm lại ngay lúc ghi, không chỉ lúc bắt đầu, thì mới chặn được kiểu ghi đè này.",
        },
        {
          t: "**Cleanup xoá plan đang dùng** — B xoá plan cũ đó, nên endpoint region còn bản ghi DNS rỗng.",
          why: "Plan bị xoá đang là plan active, nên mọi IP của `dynamodb.us-east-1.amazonaws.com` biến mất (https://aws.amazon.com/message/101925/). Trạng thái lệch còn chặn mọi Enactor áp plan sau, nên cần người vận hành sửa tay.",
        },
        {
          t: "**Lỗi lan sang dịch vụ khác** — mọi client gọi DynamoDB qua endpoint này đều lỗi DNS, kể cả hệ nội bộ của EC2.",
          why: "DWFM của EC2 mất lease vì không kiểm được trạng thái qua DynamoDB; NLB sau đó gặp health check chập chờn và tự failover AZ (https://aws.amazon.com/message/101925/). AWS thêm velocity control để giới hạn công suất một NLB được tự rút khi health check lỗi.",
        },
      ],
    },
    {
      title: "Bốn câu hỏi khi đọc một postmortem",
      intro: "Trả lời đủ bốn câu thì kể được sự cố và nói được \"nếu là tôi thì làm khác gì\". Ví dụ lấy từ S3 năm 2017.",
      table: {
        head: ["Câu hỏi", "Câu trả lời với S3 2017"],
        rows: [
          {
            cells: ["Điều gì kích hoạt?", "Một input gõ sai khi chạy lệnh xoá server trong playbook."],
            why: "Câu này chỉ cho biết điểm bắt đầu. Người gõ sai không phải nguyên nhân đáng sửa, vì lần sau người khác cũng gõ sai được (https://aws.amazon.com/message/41926/).",
          },
          {
            cells: ["Vì sao lan rộng?", "Tool cho xoá quá nhiều công suất, chạm cả index và placement."],
            why: "Placement phụ thuộc index, nên mất index là mất cả GET, LIST, PUT, DELETE trong region (https://aws.amazon.com/message/41926/).",
          },
          {
            cells: ["Vì sao phục hồi chậm?", "Index và placement phải restart toàn phần, việc nhiều năm chưa làm ở region lớn."],
            why: "S3 đã lớn lên nhiều nên restart kèm kiểm tra tính toàn vẹn (integrity) lâu hơn dự kiến; index nhận lại GET lúc 12:26 PST, placement hồi lúc 13:54 (https://aws.amazon.com/message/41926/).",
          },
          {
            cells: ["Sửa gì để cả lớp lỗi không lặp lại?", "Giới hạn tool, rà mọi tool tương tự, chia index thành cell nhỏ hơn."],
            why: "AWS không dừng ở sửa một tool: họ rà các tool vận hành khác xem có thiếu safeguard tương tự không. Họ cũng đẩy sớm việc chia index thành cell để thu hẹp phạm vi ảnh hưởng (blast radius) (https://aws.amazon.com/message/41926/). Cách chia cell xem Cell-based & Static Stability.",
          },
        ],
      },
    },
    {
      title: "Mẫu lặp lại giữa các sự cố",
      points: [
        {
          t: "**Công cụ để sửa phụ thuộc vào thứ đang hỏng** nên đội trực mất khả năng nhìn hoặc can thiệp đúng lúc cần.",
          why: "Console cập nhật Service Health Dashboard của AWS phụ thuộc S3 nên không đổi được trạng thái (https://aws.amazon.com/message/41926/). DNS của Facebook mất làm hỏng tool nội bộ dùng để điều tra (https://engineering.fb.com/2021/10/05/networking-traffic/outage-details/). Telemetry của Roblox phụ thuộc Consul đang hỏng (https://about.roblox.com/newsroom/2022/01/roblox-return-to-service-10-28-10-31-2021).",
        },
        {
          t: "**Đường phục hồi hiếm khi chạy** sẽ chậm hoặc hỏng đúng ngày cần nó.",
          why: "S3 chưa restart toàn phần index nhiều năm (https://aws.amazon.com/message/41926/). GitLab nhận rằng không ai sở hữu backup nên không ai test restore (https://about.gitlab.com/blog/postmortem-of-database-outage-of-january-31/). Facebook có storm drill (diễn tập cắt cả service, data center hay region) nhưng chưa từng diễn tập mất toàn bộ backbone (https://engineering.fb.com/2021/10/05/networking-traffic/outage-details/). Cách diễn tập xem DR Drill & Backup Restore Test.",
        },
        {
          t: "**Bật lại mọi thứ cùng lúc** có thể gây sập lần hai, nên mở tải theo bậc.",
          why: "Facebook lo bật lại toàn bộ làm điện năng và cache chịu đợt tăng vọt (https://engineering.fb.com/2021/10/05/networking-traffic/outage-details/). Roblox dùng DNS steering để cho một nhóm người chơi chọn ngẫu nhiên vào trước, rồi mở thêm khoảng 10% mỗi bậc (https://about.roblox.com/newsroom/2022/01/roblox-return-to-service-10-28-10-31-2021). DWFM của EC2 rơi vào congestive collapse khi lập lại lease; AWS bổ sung việc giới hạn tốc độ nhận việc theo độ dài queue (https://aws.amazon.com/message/101925/).",
        },
        {
          t: "**Lỗi tiềm ẩn chờ một input hiếm** nên test xanh và nhiều lần deploy thành công chưa chứng minh được gì.",
          why: "Lỗi 21 với 20 input của CrowdStrike lọt qua mọi test vì test dùng wildcard ở input thứ 21 (https://www.crowdstrike.com/wp-content/uploads/2024/08/Channel-File-291-Incident-Root-Cause-Analysis-08.06.2024.pdf). Race của DynamoDB cần một Enactor chậm bất thường mới lộ (https://aws.amazon.com/message/101925/). Tính năng streaming của Consul đã bật vài tháng trên một phần service mà chưa gây lỗi (https://about.roblox.com/newsroom/2022/01/roblox-return-to-service-10-28-10-31-2021).",
        },
        {
          t: "**Automation cũng cần giới hạn tốc độ và phạm vi** như người vận hành.",
          why: "Tool của S3 được sửa để không xuống dưới mức công suất tối thiểu (https://aws.amazon.com/message/41926/). NLB được thêm velocity control cho việc tự rút công suất, còn automation DNS của DynamoDB bị tắt toàn cầu tới khi sửa xong (https://aws.amazon.com/message/101925/). Giới hạn quyền của người vận hành xem Production Access & Break-glass.",
        },
      ],
    },
  ],
  tips: [
    {
      t: "Được hỏi \"bạn sẽ làm khác gì\", nêu lớp chặn cho cả kiểu lỗi, không chỉ sửa đúng dòng lệnh đã gây sự cố.",
      why: "GitLab chọn tập trung vào khôi phục và cho kỹ sư thấy rõ đang ở host nào, thay vì chỉ cấm lệnh (https://about.gitlab.com/blog/postmortem-of-database-outage-of-january-31/). Cách kể sự cố của chính bạn xem Kể chuyện incident production.",
    },
    "Dẫn sự cố bằng postmortem gốc của chính công ty, kèm tháng năm, để mọi con số bạn nêu đều kiểm lại được.",
  ],
  cards: [
    [
      "Vì sao S3 năm 2017 mất khoảng bốn giờ mới hồi hẳn, dù chỉ do một input gõ sai?",
      "Index và placement phải restart toàn phần, việc nhiều năm chưa làm ở region lớn, và kiểm tra tính toàn vẹn lâu hơn dự kiến.",
    ],
    [
      "Lỗi CrowdStrike Channel File 291 lọt qua test bằng cách nào?",
      "Template khai báo 21 input nhưng sensor truyền 20; mọi test trước dùng wildcard ở input 21 nên không đọc tới nó.",
    ],
    [
      "Ba sự cố nào cho thấy tool để sửa phụ thuộc vào thứ đang hỏng?",
      "Dashboard trạng thái AWS phụ thuộc S3, tool nội bộ Facebook phụ thuộc DNS, telemetry Roblox phụ thuộc Consul.",
    ],
  ],
});
