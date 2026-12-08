BK.topic({
  id: "arch-characteristics",
  track: "arch",
  section: "arch-main",
  title: "Architecture Characteristics & Trade-off",
  goal: "Chọn vài đặc tính kiến trúc ưu tiên, viết thành scenario đo được và nói rõ đánh đổi",
  needs: ["system-architecture"],
  tldr: {
    t: "**Architecture characteristic** (các \"-ility\": scalability, availability, security) là yêu cầu phi chức năng kiến trúc phải đạt. Chọn **vài đặc tính ưu tiên**, viết thành **scenario đo được**, rồi nói rõ đánh đổi.",
    why: "arc42 gợi ý gom yêu cầu chất lượng theo nhóm của ISO 25010:2023 (hoặc Q42) và cụ thể hoá chúng thành quality scenario đo được (https://docs.arc42.org/section-10/). Các đặc tính kéo nhau: Azure Well-Architected liệt kê, ví dụ, replica tăng reliability nhưng thêm chi phí, latency và bề mặt tấn công (https://learn.microsoft.com/en-us/azure/well-architected/reliability/tradeoffs).",
  },
  story: {
    problem: "Đề ghi \"nhanh, an toàn, dễ mở rộng\"; khi hai mục tiêu đụng nhau, không ai biết chọn bên nào.",
    idea: "Xếp hạng vài đặc tính theo mục tiêu nghiệp vụ, viết mỗi đặc tính thành scenario có số đo, rồi so phương án.",
    tradeoff: "Ưu tiên đặc tính này là chấp nhận đặc tính khác kém đi; phải nói ra và ghi lại.",
  },
  diagrams: [
    {
      src: "content/svg/arch-characteristics-atam-scenario.svg",
      caption: "Năm bước phân tích trade-off rút gọn từ ATAM, với bước viết scenario mở rộng thành sáu phần cho ví dụ một zone chết.",
      source: "https://docs.arc42.org/section-10/",
    },
  ],
  table: {
    head: ["Đặc tính (ISO 25010)", "Câu hỏi nó trả lời", "Sub-characteristic"],
    rows: [
      {
        cells: ["Performance efficiency", "Có xong trong thời gian và throughput yêu cầu không?", "Time behaviour, resource utilization, capacity."],
        why: "ISO 25010 định nghĩa performance efficiency là mức sản phẩm thực hiện chức năng trong giới hạn thời gian và throughput đã định (https://iso25000.com/en/iso-25000-standards/iso-25010).",
      },
      {
        cells: ["Reliability", "Có chạy đúng chức năng trong điều kiện và thời gian định trước không?", "Faultlessness, availability, fault tolerance, recoverability."],
        why: "Availability là một sub-characteristic của reliability: hệ hoạt động và truy cập được khi cần dùng (https://iso25000.com/en/iso-25000-standards/iso-25010). Xem High Availability & Redundancy.",
      },
      {
        cells: ["Security", "Dữ liệu có chỉ tới đúng người được phép không?", "Confidentiality, integrity, non-repudiation, accountability, authenticity, resistance."],
        why: "Resistance nghĩa là sản phẩm vẫn hoạt động khi đang bị tấn công (https://iso25000.com/en/iso-25000-standards/iso-25010).",
      },
      {
        cells: ["Maintainability", "Có sửa được nhanh mà không gây lỗi mới không?", "Modularity, reusability, analysability, modifiability, testability."],
        why: "Modularity: hệ gồm các thành phần rời, đổi một thành phần ít ảnh hưởng thành phần khác (https://iso25000.com/en/iso-25000-standards/iso-25010). Xem Coupling, Cohesion & Connascence.",
      },
      {
        cells: ["Flexibility", "Có thích nghi khi yêu cầu, môi trường hay tải đổi không?", "Adaptability, scalability, installability, replaceability."],
        why: "Trong mô tả ISO 25010 trên iso25000.com, scalability nằm dưới flexibility: xử lý tải tăng hoặc giảm bằng cách điều chỉnh capacity (https://iso25000.com/en/iso-25000-standards/iso-25010).",
      },
      {
        cells: ["Compatibility", "Có chạy chung và trao đổi dữ liệu với hệ khác không?", "Co-existence, interoperability."],
        why: "Interoperability: trao đổi thông tin với sản phẩm khác và dùng được thông tin đó (https://iso25000.com/en/iso-25000-standards/iso-25010).",
      },
    ],
  },
  sections: [
    {
      title: "Viết đặc tính thành quality attribute scenario",
      intro: "\"Phải highly available\" không kiểm được. Scenario sáu phần biến nó thành tiêu chí nghiệm thu có số đo.",
      table: {
        head: ["Phần", "Là gì", "Ví dụ: một zone chết"],
        rows: [
          {
            cells: ["Source", "Thực thể gây ra sự kiện: user, hệ khác, sự cố.", "Hạ tầng cloud."],
            why: "arc42 mô tả dạng dài theo SEI và Bass et al.: source, stimulus, environment, artifact, response, response measure (https://docs.arc42.org/section-10/).",
          },
          ["Stimulus", "Sự kiện hoặc điều kiện hệ phải xử lý.", "Một availability zone mất kết nối."],
          {
            cells: ["Environment", "Điều kiện vận hành lúc sự kiện tới.", "Giờ cao điểm."],
            why: "Cùng một sự kiện có thể cần phản ứng khác khi hệ đang quá tải, nên environment là một phần của yêu cầu.",
          },
          ["Artifact", "Phần hệ thống bị tác động.", "Service đặt hàng và database của nó."],
          ["Response", "Hệ làm gì khi sự kiện xảy ra.", "Chuyển traffic sang zone còn lại, giữ đơn đã xác nhận."],
          {
            cells: ["Response measure", "Con số hoặc tiêu chí để kiểm đạt hay không.", "Tỉ lệ lỗi về dưới ngưỡng trong vài phút, không mất đơn."],
            why: "arc42 coi quality scenario là tiêu chí nghiệm thu, nên phải cụ thể và đo được (https://docs.arc42.org/section-10/). Con số trong cột ví dụ là minh hoạ, mỗi hệ tự chọn.",
          },
        ],
      },
    },
    {
      title: "Phân tích trade-off khi chọn kiến trúc",
      intro: "Năm bước rút gọn từ ATAM của SEI: đi từ mục tiêu nghiệp vụ tới quyết định có ghi lý do.",
      flow: true,
      points: [
        {
          t: "**Lấy business driver** — hỏi mục tiêu nghiệp vụ nào kéo kiến trúc: ra mắt nhanh, chịu đỉnh tải, tuân thủ luật.",
          why: "ATAM bắt đầu bằng phần trình bày business driver trước khi xem kiến trúc (https://www.sei.cmu.edu/library/architecture-tradeoff-analysis-method-collection/). Đặc tính không gắn với driver nào thì không có lý do để trả giá cho nó.",
        },
        {
          t: "**Xếp hạng vài đặc tính** — chọn ít đặc tính quan trọng nhất, không đòi tối đa mọi \"-ility\".",
          why: "ATAM dựng utility tree: mô hình phân cấp các yêu cầu kiến trúc, cụ thể hoá thành scenario rồi xếp ưu tiên (https://www.sei.cmu.edu/library/architecture-tradeoff-analysis-method-collection/). Không xếp hạng thì khi hai đặc tính đụng nhau không còn tiêu chí để chọn.",
        },
        {
          t: "**Viết scenario đo được** — mỗi đặc tính ưu tiên thành một scenario có response measure.",
          why: "Scenario được ghi kèm stimulus và response, nên mỗi phương án được thử trên cùng một bài kiểm (https://www.sei.cmu.edu/library/architecture-tradeoff-analysis-method-collection/).",
        },
        {
          t: "**Thử từng phương án trên scenario** — ghi rủi ro và chỗ một quyết định kéo đặc tính này lên, đặc tính kia xuống.",
          why: "Bước phân tích của ATAM cho ra risk, non-risk, sensitivity point và tradeoff point; các risk gom thành risk theme nối với business driver bị đe doạ (https://www.sei.cmu.edu/library/architecture-tradeoff-analysis-method-collection/).",
        },
        {
          t: "**Ghi lại quyết định** — viết ADR nêu đặc tính đã hy sinh, rồi gắn fitness function cho đặc tính ưu tiên.",
          why: "Lý do không được ghi lại thì người sau dễ đảo quyết định mà không biết cái giá. Xem Design doc & ADR. Xem Fitness Function cho kiến trúc.",
        },
      ],
    },
    {
      title: "Cặp đánh đổi hay gặp",
      intro: "Năm dòng đầu lấy từ trang reliability tradeoffs của Azure Well-Architected; mỗi dòng một cơ chế.",
      table: {
        head: ["Muốn tăng", "Đặc tính bị kéo xuống", "Cơ chế"],
        rows: [
          {
            cells: ["Reliability bằng replica, backup", "Security", "Mỗi replica, bản backup là thêm bề mặt tấn công phải bảo vệ."],
            why: "Security ưu tiên bề mặt nhỏ và gọn; replica và giải pháp DR làm bề mặt lớn ra và cần thêm kiểm soát riêng (https://learn.microsoft.com/en-us/azure/well-architected/reliability/tradeoffs).",
          },
          {
            cells: ["Reliability bằng replica", "Cost", "Chịu được nhiều node chết cùng lúc hơn cần nhiều replica hơn."],
            why: "Azure ghi số replica tăng theo số node hỏng đồng thời cần chịu, nên chi phí tăng theo (https://learn.microsoft.com/en-us/azure/well-architected/reliability/tradeoffs).",
          },
          {
            cells: ["Reliability bằng nhiều zone, region", "Performance efficiency", "Ghi có replication và gọi xuyên zone thêm latency."],
            why: "Replication thêm latency cho thao tác ghi tin cậy; đặt thành phần qua nhiều availability zone thêm network latency giữa chúng (https://learn.microsoft.com/en-us/azure/well-architected/reliability/tradeoffs). Xem Multi-region & DR.",
          },
          {
            cells: ["Reliability bằng over-provisioning", "Performance efficiency, cost", "Capacity dư nằm không khi tải bình thường."],
            why: "Autoscaling không tức thì nên cần giữ dư để hấp thụ burst; phần không dùng đi ngược mục tiêu performance efficiency (https://learn.microsoft.com/en-us/azure/well-architected/reliability/tradeoffs).",
          },
          {
            cells: ["Reliability bằng thêm thành phần", "Operational excellence", "Thêm thành phần là thêm cấu hình, nguồn log và tracing khó hơn."],
            why: "Azure ghi pattern reliability thêm nguồn dữ liệu cần quản lý, làm distributed tracing và observability phức tạp hơn (https://learn.microsoft.com/en-us/azure/well-architected/reliability/tradeoffs).",
          },
          {
            cells: ["Consistency khi có network partition", "Availability", "Giữ strong consistency thì phải từ chối một phần request."],
            why: "Khi mạng bị chia, node không liên lạc được với đa số phải chọn: trả lời bằng dữ liệu có thể cũ, hoặc từ chối để giữ consistency. Xem CAP & Consistency Models.",
          },
        ],
      },
    },
  ],
  tips: [
    {
      t: "Phỏng vấn: hỏi đặc tính nào quan trọng nhất trước khi vẽ, rồi nói rõ mình hy sinh đặc tính nào.",
      why: "Người phỏng vấn chấm cách bạn lý giải đánh đổi; một thiết kế không nói mình kém ở đâu thường là chưa nghĩ tới.",
    },
    "Đừng nói \"scalable, highly available\" suông; gắn mỗi đặc tính với một con số như p99 latency hay RPO.",
  ],
  cards: [
    ["Vì sao không tối đa mọi \"-ility\"?", "Chúng kéo nhau: replica tăng reliability nhưng thêm cost, latency và bề mặt tấn công. Phải xếp hạng vài đặc tính."],
    ["Quality attribute scenario gồm gì?", "Source, stimulus, environment, artifact, response, response measure; phần cuối là con số để kiểm đạt hay không."],
    ["ATAM cho ra kết quả gì?", "Risk, non-risk, sensitivity point, tradeoff point, và risk theme nối mỗi rủi ro với business driver."],
  ],
});
