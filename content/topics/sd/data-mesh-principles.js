BK.topic({
  id: "data-mesh-principles",
  track: "sd",
  section: "sd-tech",
  title: "Data Mesh: bốn nguyên tắc",
  goal: "Phân biệt data mesh với lake tập trung qua bốn nguyên tắc và ba kiểu domain data",
  needs: ["data-lakehouse", "arch-ddd-context-map", "arch-team-topologies"],
  tldr: {
    t: "**Data mesh** chia dữ liệu phân tích theo domain thay vì gom về một lake. Bốn nguyên tắc: domain sở hữu, dữ liệu là sản phẩm, platform tự phục vụ, governance liên bang bằng code.",
    why: "Zhamak Dehghani đưa ra data mesh năm 2019 (https://martinfowler.com/articles/data-monolith-to-mesh.html) và viết rõ bốn nguyên tắc năm 2020 (https://martinfowler.com/articles/data-mesh-principles.html). Bà gọi bốn nguyên tắc là cần và đủ khi đi cùng nhau, vì mỗi nguyên tắc bù cho vấn đề nguyên tắc khác tạo ra. Chia quyền về domain dễ sinh silo, nên cần coi dữ liệu là sản phẩm. Mỗi domain tự làm hạ tầng thì tốn, nên cần platform; domain độc lập thì dữ liệu lệch chuẩn, nên cần governance chung.",
  },
  story: {
    problem: "Mỗi báo cáo mới phải chờ team data trung tâm sửa pipeline chung, trong khi team đó không hiểu nghiệp vụ Order hay Payment.",
    idea: "Team sinh ra dữ liệu tự phát hành nó như một sản phẩm, trên platform chung và theo luật chung chạy tự động.",
    tradeoff: "Phải đầu tư platform và luật chung; tổ chức ít domain trả chi phí này mà gần như không nhận lại gì.",
  },
  diagrams: [
    {
      src: "content/svg/data-mesh-principles-shop.svg",
      caption: "Data mesh của một shop: domain Order và Payment phát hành dữ liệu nguồn qua platform, policy chung chạy tự động, domain tổng hợp và domain Marketing dựng dữ liệu riêng, analyst tìm qua catalog.",
      source: "https://martinfowler.com/articles/data-mesh-principles.html",
    },
  ],
  table: {
    head: ["Nguyên tắc", "Nói gì", "Thiếu nó thì"],
    rows: [
      {
        cells: ["Domain sở hữu dữ liệu", "Team nghiệp vụ gần dữ liệu nhất sở hữu dữ liệu phân tích của mình.", "Team data trung tâm thành hàng đợi chung."],
        why: "Mesh cắt dữ liệu theo đường ranh của tổ chức, tức theo bounded context, chứ không theo công nghệ như lake hay warehouse (https://martinfowler.com/articles/data-mesh-principles.html). Domain giữ trọn dữ liệu, metadata, code biến đổi và policy của mình. Cách vẽ ranh giới domain dùng lại Context Map trong Strategic DDD.",
      },
      {
        cells: ["Dữ liệu là sản phẩm", "Domain phát hành dữ liệu cho team khác như sản phẩm có khách hàng.", "Mỗi domain thành một silo khó tìm, khó tin."],
        why: "Data product là đơn vị kiến trúc nhỏ nhất deploy độc lập được, gồm code, dữ liệu kèm metadata, và hạ tầng chạy nó (https://martinfowler.com/articles/data-mesh-principles.html). Thành công đo bằng thời gian từ lúc cần tới lúc dùng được dữ liệu và độ hài lòng của người dùng. Tiêu chí chi tiết xem Data Product: tiêu chí dùng được.",
      },
      {
        cells: ["Platform tự phục vụ", "Platform chung cho domain tự tạo, chạy và phát hành data product.", "Mỗi domain dựng lại hạ tầng riêng, tốn và lệch nhau."],
        why: "Bài 2020 chia platform thành ba plane: cấp hạ tầng (storage, quyền, query engine), trải nghiệm cho người làm data product (khai báo vòng đời), và giám sát mesh (tìm kiếm, query nhiều product) (https://martinfowler.com/articles/data-mesh-principles.html). Platform không chứa logic nghiệp vụ nào, giống platform team trong Team Topologies & Inverse Conway.",
      },
      {
        cells: ["Governance liên bang chạy bằng code", "Đại diện domain và platform đặt luật chung; platform thực thi luật tự động.", "Dữ liệu các domain không join được, khó tuân thủ pháp lý."],
        why: "Luật chung gồm cách định danh thực thể đi qua nhiều domain (ví dụ một khách hàng), chuẩn liên thông, cách khai SLO, mức nhạy cảm và yêu cầu pháp lý. Domain tự quyết model, cách đo chất lượng và vòng đời dữ liệu của mình (https://martinfowler.com/articles/data-mesh-principles.html). \"Computational\" nghĩa là policy được nhúng vào platform và chạy tự động, không chờ hội đồng duyệt tay.",
      },
    ],
  },
  sections: [
    {
      title: "Dữ liệu chảy qua mesh của một shop",
      intro: "Sáu bước từ lúc domain Order phát hành dữ liệu tới lúc analyst đọc được. Mỗi bước dùng một nguyên tắc, khớp số trên hình.",
      flow: true,
      points: [
        {
          t: "**Order phát hành dữ liệu nguồn** — team Order đẩy event `order_placed` bất biến kèm snapshot theo ngày.",
          why: "Dữ liệu nguồn nên phục vụ dưới dạng log event có timestamp cho mọi người dùng được cấp quyền, cộng snapshot lịch sử gom theo nhịp thay đổi của domain (https://martinfowler.com/articles/data-monolith-to-mesh.html). Không phơi thẳng bảng DB nội bộ: dữ liệu đi ra ngoài service phải bất biến và có schema đánh version, còn dữ liệu bên trong thì đổi tự do (https://www.cidrdb.org/cidr2005/papers/P12.pdf).",
        },
        {
          t: "**Khai báo trên platform** — team khai báo schema, owner, SLO; platform tự cấp storage, pipeline và quyền.",
          why: "Plane trải nghiệm của platform cho người làm data product quản lý vòng đời bằng khai báo, còn plane hạ tầng lo storage, điều phối và kiểm soát truy cập (https://martinfowler.com/articles/data-mesh-principles.html). Không có bước này, team Order phải tự thuê kỹ sư hạ tầng dữ liệu, một kỹ năng hiếm khó nhân bản ở mọi domain.",
        },
        {
          t: "**Policy chung chạy khi phát hành** — platform kiểm tra cột PII đã gắn nhãn và `customer_id` đúng chuẩn chung.",
          why: "PII là dữ liệu định danh cá nhân. Luật chung do nhóm đại diện các domain và platform đặt ra, rồi được viết thành code nhúng vào mỗi data product, nên mỗi lần phát hành đều bị kiểm mà không cần người duyệt (https://martinfowler.com/articles/data-mesh-principles.html). Định danh chung cho khách hàng là thứ cho phép join dữ liệu của Order với Payment ở bước sau.",
        },
        {
          t: "**Domain tổng hợp ghép nhiều nguồn** — domain Khách hàng ghép Order và Payment thành lịch sử mua của khách.",
          why: "Một khái niệm như khách hàng có mảnh nằm ở nhiều hệ thống nguồn. Dữ liệu nguồn của các domain cuối cùng cần được gộp thành một bộ dữ liệu thống nhất theo domain, và việc gộp này nên có một team chịu trách nhiệm (https://martinfowler.com/articles/data-monolith-to-mesh.html). Các domain không cần chung một model khách hàng; chúng chỉ cần chung một mã định danh `customer_id` do governance quy định để join được với nhau.",
        },
        {
          t: "**Domain tiêu dùng dựng dữ liệu** — Marketing biến lịch sử mua thành feature dự đoán khách rời bỏ.",
          why: "Dữ liệu hướng người dùng được nắn cho một nhóm use case cụ thể, và phải dựng lại được từ dữ liệu nguồn khi logic đổi (https://martinfowler.com/articles/data-monolith-to-mesh.html). Nếu team khác cũng cần nó, bộ dữ liệu này có thể thành một domain dùng chung mới.",
        },
        {
          t: "**Tìm qua catalog rồi đọc** — analyst tìm product trên catalog, xin quyền rồi đọc trực tiếp từ domain.",
          why: "Plane giám sát mesh cho tìm và query nhiều data product cùng lúc (https://martinfowler.com/articles/data-mesh-principles.html). Analyst không đi qua team trung tâm; lake hay warehouse, nếu còn, chỉ là một node trong mesh chứ không phải nơi mọi dữ liệu phải chảy vào (https://martinfowler.com/articles/data-monolith-to-mesh.html).",
        },
      ],
    },
    {
      title: "Ba kiểu domain data",
      intro: "Data mesh không phân biệt các kiểu khi áp nguyên tắc, nhưng biết kiểu giúp chọn cách lưu và ai làm owner.",
      table: {
        head: ["Kiểu", "Chứa gì", "Ví dụ trong shop"],
        rows: [
          {
            cells: ["Source-aligned", "Sự kiện nghiệp vụ đúng như hệ thống nguồn sinh ra, chưa nắn cho ai.", "`order_placed` của domain Order, kèm snapshot theo ngày."],
            why: "Đây là lớp nền, lưu lâu dài để sau này dựng được góc nhìn mới từ sự thật gốc (https://martinfowler.com/articles/data-monolith-to-mesh.html). Bài viết cũng yêu cầu dữ liệu nguồn phát hành ra ngoài phải tách khỏi dữ liệu nội bộ của hệ thống nguồn. Suy ra từ đó, một bẫy hay gặp là dùng CDC chép nguyên bảng DB của app làm product. Model đó tối ưu cho transaction chứ không cho phân tích, và khoá consumer vào schema nội bộ.",
          },
          {
            cells: ["Aggregate", "Gộp dữ liệu nhiều domain nguồn quanh một khái niệm dùng chung.", "Lịch sử mua của khách, ghép Order và Payment."],
            why: "Cần khi một khái niệm có mảnh nằm ở nhiều domain nguồn. Bài 2019 đề xuất mã định danh liên bang cho thực thể đi qua nhiều domain, và chấp nhận dữ liệu bị lặp khi mỗi domain nắn lại theo nhu cầu riêng (https://martinfowler.com/articles/data-monolith-to-mesh.html). Bài 2020 thì coi model dữ liệu là việc riêng của từng domain (https://martinfowler.com/articles/data-mesh-principles.html). Suy ra: nên giữ bộ gộp hẹp theo một mục đích. Ôm mọi mặt của khách hàng vào một model là quay lại mô hình dữ liệu chung toàn tổ chức, vừa phức tạp vừa nhanh lỗi thời.",
          },
          {
            cells: ["Consumer-aligned", "Dữ liệu biến đổi cho một nhóm use case cụ thể.", "Feature dự đoán khách rời bỏ cho Marketing."],
            why: "Feature cho model ML thường thuộc kiểu này. Vì dựng lại được từ nguồn, nó có thể đổi nhanh theo use case mà không ảnh hưởng domain nguồn (https://martinfowler.com/articles/data-monolith-to-mesh.html).",
          },
        ],
      },
    },
    {
      title: "Lake tập trung và data mesh",
      intro: "Lỗi tổ chức của lake tập trung đã nói ở Data Lake & Lakehouse: table format. Bảng này chỉ đặt hai cách cạnh nhau.",
      table: {
        head: ["Tiêu chí", "Lake hoặc warehouse tập trung", "Data mesh"],
        rows: [
          {
            cells: ["Chia dữ liệu theo", "Tầng kỹ thuật: nạp, làm sạch, phục vụ.", "Domain nghiệp vụ, theo bounded context."],
            why: "Chia theo tầng kỹ thuật cắt ngang hướng thay đổi, nên thêm một chỉ số cho một domain phải sửa mọi tầng (https://martinfowler.com/articles/data-monolith-to-mesh.html). Chia theo domain giữ thay đổi trong một team.",
          },
          {
            cells: ["Ai chịu chất lượng", "Team data trung tâm, vá ở cuối pipeline.", "Domain sinh ra dữ liệu, cam kết ngay tại nguồn."],
            why: "Bài 2019 đặt việc làm sạch dữ liệu và test tính toàn vẹn tự động ngay lúc tạo data product, do domain chịu trách nhiệm (https://martinfowler.com/articles/data-monolith-to-mesh.html). Lý do dễ thấy: team gần nguồn hiểu ý nghĩa dữ liệu nhất, nên sửa tại nguồn rẻ hơn đoán và vá ở cuối pipeline.",
          },
          {
            cells: ["Đơn vị triển khai", "Cả nền tảng và pipeline dùng chung.", "Từng data product deploy độc lập."],
          },
          {
            cells: ["Vai của lake", "Trung tâm, mọi dữ liệu chảy vào đó.", "Một node trong mesh, nếu còn dùng."],
            why: "Công nghệ lake hay lakehouse vẫn dùng được làm storage của từng data product; cái mất đi là vai trò trung tâm (https://martinfowler.com/articles/data-monolith-to-mesh.html).",
          },
          {
            cells: ["Hợp khi", "Ít domain, ít kiểu dùng dữ liệu.", "Nhiều domain, nhiều nguồn, nhu cầu đổi nhanh."],
            why: "Bài 2019 nói rõ mô hình tập trung vẫn chạy tốt với tổ chức có domain đơn giản và ít kiểu tiêu dùng dữ liệu (https://martinfowler.com/articles/data-monolith-to-mesh.html).",
          },
        ],
      },
    },
    {
      title: "Khi nào không nên dùng và bẫy hay gặp",
      points: [
        {
          t: "**Tổ chức nhỏ, ít domain** — một lake tập trung với vài kỹ sư data rẻ và nhanh hơn mesh.",
          why: "Mesh trả lời bài toán quy mô tổ chức: nhiều nguồn, nhiều người dùng, nhiều use case cùng tăng. Khi chưa có các áp lực đó, chi phí platform và governance không có gì để bù (https://martinfowler.com/articles/data-monolith-to-mesh.html).",
        },
        {
          t: "**Mua công cụ, giữ ownership cũ** — đổi tên lake thành mesh mà team trung tâm vẫn làm hết thì chưa phải mesh.",
          why: "Nguyên tắc đầu tiên là chuyển quyền sở hữu và trách nhiệm chất lượng về domain; đó là thay đổi tổ chức, công nghệ chỉ hỗ trợ (https://martinfowler.com/articles/data-mesh-principles.html). Theo Conway's Law, giữ nguyên cấu trúc team thì kiến trúc dữ liệu cũng giữ nguyên.",
        },
        {
          t: "**Phân quyền khi chưa có platform** — mỗi domain tự dựng stack dữ liệu, tốn gấp bội và không join được.",
          why: "Platform tồn tại để che bớt độ phức tạp khi dựng, chạy và bảo trì data product cho domain team; thiếu nó, chuyển quyền về domain chỉ nhân bản việc hạ tầng ra mọi team (https://martinfowler.com/articles/data-mesh-principles.html).",
        },
        {
          t: "**Governance thành hội đồng duyệt tay** — mọi product chờ một nhóm ký duyệt, lại thành nút cổ chai mới.",
          why: "Bài 2020 đặt governance cũ (một nhóm trung tâm chứng nhận dataset chuẩn) đối lập với governance của mesh: luật chung ít, viết thành code, platform tự áp cho từng product (https://martinfowler.com/articles/data-mesh-principles.html).",
        },
      ],
    },
  ],
  tips: [
    "Hỏi data mesh là gì: nói thay đổi ownership trước, rồi kể bốn nguyên tắc và chỗ chúng bù cho nhau.",
    "Đừng đề xuất mesh cho công ty vài team; nêu điều kiện: nhiều domain, team data trung tâm nghẽn, có người làm platform.",
  ],
  cards: [
    ["Chỉ áp domain ownership mà bỏ ba nguyên tắc kia thì hỏng gì?", "Mỗi domain thành silo khó dùng, tự dựng hạ tầng tốn kém, và dữ liệu lệch chuẩn nên không join được giữa domain."],
    ["Source-aligned khác consumer-aligned ở đâu?", "Source-aligned giữ sự kiện gốc từ hệ thống nguồn, chưa nắn cho ai; consumer-aligned biến đổi cho một nhóm use case và dựng lại được từ nguồn."],
    ["Trong governance liên bang, gì là luật chung và gì do domain tự quyết?", "Chung: định danh thực thể qua domain, chuẩn liên thông, cách khai SLO, mức nhạy cảm. Domain tự quyết model, cách đo chất lượng, vòng đời dữ liệu."],
  ],
});
