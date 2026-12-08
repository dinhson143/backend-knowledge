BK.topic({
  id: "beh-tech-debt-stories",
  track: "beh",
  section: "beh-stories",
  title: "Kể chuyện trả nợ kỹ thuật",
  goal: "Kể chuyện thuyết phục team đầu tư vào chất lượng bằng số đo trước và sau",
  needs: ["beh-influence-disagreement"],
  tldr: {
    t: "Chuyện nợ kỹ thuật chấm cách bạn **biến nợ thành quyết định đầu tư**: đo lãi đang trả, xin một khoản có giới hạn, rồi **đo lại bằng cùng thước**.",
    why: "Fowler viết người dùng không thấy chất lượng bên trong, nhưng chất lượng bên trong tốt làm tính năng mới nhanh và rẻ hơn (https://martinfowler.com/articles/is-quality-worth-cost.html). Người duyệt cũng không thấy code, nên lý lẽ phải nói bằng thứ họ thấy: thời gian giao, sự cố. Mạch kể dưới đây là gợi ý của site.",
  },
  story: {
    problem: "Ứng viên kể “code quá xấu nên tôi viết lại cả module”, không ai duyệt, không có số trước và sau.",
    idea: "Kể như một khoản đầu tư: lãi đang trả, công bỏ ra, ai đồng ý, thu về được gì.",
    tradeoff: "Chuyện có số cần đo trước khi dọn; team chưa từng đo thì phải dùng số gần đúng.",
  },
  diagrams: [
    {
      src: "content/svg/beh-tech-debt-stories-measure.svg",
      caption: "Trả nợ như một khoản đầu tư: lấy số trước khi dọn, xin khoản có hạn, trả dần mà vẫn release, rồi đo lại bằng cùng thước.",
      source: "https://dora.dev/guides/dora-metrics-four-keys/",
    },
  ],
  sections: [
    {
      title: "Mạch kể một chuyện trả nợ",
      intro: "Năm bước theo thứ tự; người hỏi hay đào vào bước đo và bước xin thời gian.",
      flow: true,
      points: [
        {
          t: "**Gọi tên lãi** — nêu triệu chứng đo được: tính năng ở vùng đó mất thêm bao lâu, gây bao nhiêu sự cố.",
          why: "Fowler gọi cruft là khoảng cách giữa code hiện tại và code lý tưởng; công thêm mỗi lần sửa là tiền lãi. Lãi, gốc và cách phân loại nợ: xem Nợ kỹ thuật & refactor an toàn.",
        },
        {
          t: "**Lấy số trước khi dọn** — chọn một hai thước như change lead time, change fail rate, số page mỗi tuần.",
          why: "DORA định nghĩa change lead time là thời gian từ commit tới production, change fail rate là tỉ lệ deploy cần can thiệp ngay (https://dora.dev/guides/dora-metrics-four-keys/). Không có số trước thì kết quả sau chỉ là cảm giác. Xem Đo hiệu quả giao phần mềm (DORA).",
        },
        {
          t: "**Xin khoản có giới hạn** — nêu phạm vi, thời gian, điều kiện dừng và việc tính năng nào lùi.",
          why: "Khoản nhỏ, có hạn dễ được duyệt hơn “dọn tới khi sạch”, vì người duyệt biết mình mất gì (suy luận của site).",
        },
        {
          t: "**Trả dần mà vẫn giao** — chia việc thành bước nhỏ, mỗi bước vẫn release được.",
          why: "Branch by abstraction cho bản cũ và mới cùng chạy nên trunk luôn build được (https://martinfowler.com/bliki/BranchByAbstraction.html). Người hỏi thường hỏi “trong lúc đó tính năng có bị dừng không”.",
        },
        {
          t: "**Đo lại và báo** — so cùng thước với số ban đầu, nói cả khi kết quả nhỏ hơn kỳ vọng.",
          why: "Gợi ý của site. Kết quả thật, kể cả nhỏ, giữ được lòng tin cho lần xin sau; số đẹp mà không đối chiếu được dễ bị hỏi vặn.",
        },
      ],
    },
    {
      title: "Lấy thời gian trả nợ từ đâu",
      intro: "Ba cách có nguồn; chọn theo nhịp làm việc của team trong câu chuyện.",
      table: {
        head: ["Cách", "Cơ chế", "Hợp khi"],
        rows: [
          {
            cells: ["**Refactor cơ hội**", "Dọn vùng code ngay khi làm tính năng chạm vào nó", "Nợ nằm ở vùng sắp sửa nhiều"],
            why: "Fowler ưu tiên dọn dần khi đi qua; đội refactor tốt hiếm khi cần đợt xếp lịch riêng (https://martinfowler.com/bliki/OpportunisticRefactoring.html).",
          },
          {
            cells: ["**Cool-down định kỳ**", "Khoảng trống giữa các chu kỳ, kỹ sư tự chọn việc", "Team làm theo chu kỳ cố định"],
            why: "Shape Up xếp hai tuần cool-down sau mỗi chu kỳ sáu tuần; kỹ sư dùng nó để sửa bug, thử ý tưởng mới (https://basecamp.com/shapeup/2.2-chapter-08).",
          },
          {
            cells: ["**Error budget hết**", "Dừng release tính năng để dồn sức cho độ tin cậy", "Team đã thống nhất SLO"],
            why: "Google SRE tạm dừng release khi hết budget và dồn nguồn lực cho kiểm thử, phát triển hệ thống (https://sre.google/sre-book/embracing-risk/). Con số chung gỡ chính trị khỏi thương lượng.",
          },
        ],
      },
    },
    {
      title: "Nói với ai bằng ngôn ngữ nào",
      intro: "Cùng một khoản nợ, mỗi người nghe cần một con số khác; ví dụ do site tự soạn.",
      table: {
        head: ["Người nghe", "Họ quan tâm", "Câu ví dụ"],
        rows: [
          ["PM", "Tốc độ giao tính năng", "“Mỗi tính năng ở module thanh toán mất thêm khoảng ba ngày.”"],
          ["Engineering manager", "Sự cố, tải on-call, người nghỉ", "“Hai trong ba sự cố quý này bắt nguồn từ job đối soát cũ.”"],
          {
            cells: ["Lãnh đạo", "Chi phí cơ hội, rủi ro kinh doanh", "“Hai tuần dọn giúp quý sau giao thêm được một tính năng.”"],
            why: "Câu này chỉ nói được khi có số từ bước đo. Không có số thì nói rủi ro cụ thể, đừng hứa con số chưa đo.",
          },
        ],
      },
    },
    {
      title: "Bẫy khi kể",
      points: [
        "Lý do duy nhất là “code xấu”, không có triệu chứng ai cũng thấy như thời gian giao hay sự cố.",

        {
          t: "Kể chất lượng và tốc độ như hai thứ đối lập phải chọn một.",
          why: "Fowler viết lựa chọn chất lượng hay tốc độ là sai với chất lượng bên trong. Ông dẫn State of DevOps Report: team elite cập nhật production nhiều lần mỗi ngày mà tỉ lệ thay đổi gây lỗi thấp hơn hẳn.",
        },
        {
          t: "Chuyện là một lần viết lại toàn bộ, dừng tính năng nhiều tháng.",
          why: "Gợi ý của site. Người chấm sẽ hỏi rủi ro và giá trị bị hoãn; thay dần từng phần dễ bảo vệ hơn, xem Nợ kỹ thuật & refactor an toàn.",
        },
        {
          t: "Tự dọn lén, không ai đồng ý, rồi kể như thành tích.",
          why: "Gợi ý của site. Câu chuyện này chấm khả năng thuyết phục; cách kéo người khác đồng ý: xem Ảnh hưởng & bất đồng ở mức senior.",
        },
      ],
    },
  ],
  tips: [
    {
      t: "Mở bằng một câu có số: xin bao lâu, đổi được gì, ví dụ lead time từ năm ngày xuống hai ngày.",
      why: "Gợi ý của site. Bị cắt ngang thì người nghe vẫn đã có kết quả.",
    },
    {
      t: "Không có dashboard thì dùng số gần đúng: số bug mở, số lần rollback, giờ trực vì vùng đó.",
      why: "Gợi ý của site. Nói rõ cách bạn đếm; số gần đúng có nguồn tốt hơn số đẹp không giải thích được.",
    },
  ],
  cards: [
    [
      "Chuyện trả nợ kỹ thuật chấm điều gì?",
      "Khả năng biến nợ thành quyết định đầu tư: đo lãi, xin khoản có giới hạn, trả dần mà vẫn giao, rồi đo lại.",
    ],
    [
      "Vì sao phải lấy số trước khi dọn?",
      "Không có số ban đầu thì kết quả sau không đối chiếu được, chỉ còn cảm giác “code đẹp hơn”.",
    ],
    [
      "Ba cách lấy thời gian trả nợ có nguồn là gì?",
      "Refactor cơ hội khi làm tính năng, cool-down giữa các chu kỳ, và dừng release khi error budget hết.",
    ],
  ],
});
