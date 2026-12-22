BK.topic({
  id: "ai-architecture-driven",
  track: "ai",
  section: "ai-sdlc",
  title: "Kiến trúc dẫn đường cho agent",
  goal: "Đưa kiến trúc vào repo dạng máy đọc được để agent theo đúng và CI chặn khi phá",
  needs: ["arch-adr-lifecycle", "arch-fitness-functions", "ai-claude-md"],
  tldr: {
    t: "Agent chỉ theo được kiến trúc **viết ra trong repo**: ADR, mô hình C4, rule phụ thuộc. Tài liệu là **context** giúp agent làm đúng; rule trong CI là **cổng** chặn khi vẫn làm sai.",
    why: "Claude Code nói rõ CLAUDE.md và memory chỉ là context, không phải cấu hình bị cưỡng chế; muốn chặn chắc chắn thì phải dùng cơ chế khác như hook (https://code.claude.com/docs/en/memory). Vì vậy cần cả hai lớp: tài liệu giúp agent chọn đúng từ đầu, rule tự động như ArchUnit làm build đỏ khi ranh giới bị phá (https://www.archunit.org/userguide/html/000_Index.html).",
  },
  story: {
    problem: "Agent viết code nhanh nhưng không biết vì sao module A cấm gọi thẳng database, nên mỗi PR xói mòn kiến trúc thêm.",
    idea: "Ghi quyết định và ranh giới thành file agent đọc được, xét tác động trước khi sửa, để rule trong CI chặn vi phạm.",
    tradeoff: "Phải giữ ADR, mô hình và rule khớp với code; tài liệu cũ còn nguy hiểm hơn không có, vì agent tin nó.",
  },
  diagrams: [
    {
      src: "content/svg/ai-architecture-driven.svg",
      caption: "Sáu bước của mục Một thay đổi đi qua kiến trúc; nét đứt là đường quay lại: lỗi trả về agent, hoặc viết ADR mới khi quyết định thật sự đổi.",
      source: "https://www.archunit.org/userguide/html/000_Index.html",
    },
  ],
  sections: [
    {
      title: "Một thay đổi đi qua kiến trúc",
      intro: "Bước 1 do người làm và chốt. Bước 2 tới 5 là việc của agent. Bước 6 là cổng tự động mà agent không được tự nới.",
      flow: true,
      points: [
        {
          t: "**Ghi quyết định thành file** — mỗi quyết định kiến trúc là một ADR đánh số; ranh giới hệ thống vẽ bằng C4.",
          why: "Michael Nygard đề xuất ADR là văn bản ngắn một hai trang, gồm tiêu đề, bối cảnh, quyết định, trạng thái và hệ quả. ADR lưu ngay trong repo, đánh số tăng dần không dùng lại (https://www.cognitect.com/blog/2011/11/15/documenting-architecture-decisions). Mục Consequences chính là thứ agent cần: nó nói quyết định này cấm hoặc buộc điều gì. C4 cho các mức zoom system context, container, component, code và không gắn với ký hiệu hay công cụ nào (https://c4model.com/). Chọn công cụ kiểu diagrams as code thì mô hình nằm trong git và diff được trong PR (https://c4model.com/tooling); cách vẽ ở bài C4 Model: vẽ sơ đồ kiến trúc.",
        },
        {
          t: "**Nạp phần liên quan vào context** — CLAUDE.md trỏ tới ADR và sơ đồ; rule riêng cho từng thư mục chỉ nạp khi agent đụng tới đó.",
          why: "CLAUDE.md có thể kéo file khác vào bằng cú pháp `@path`, nhưng file được import vẫn nạp cùng lúc nên không giảm chi phí context. Claude Code khuyên giữ mỗi CLAUDE.md dưới 200 dòng. Chỉ dẫn chỉ đúng cho một phần codebase nên chuyển sang rule có `paths`, chỉ nạp khi làm việc với file khớp (https://code.claude.com/docs/en/memory). Với kiến trúc, nghĩa là CLAUDE.md gốc chỉ ghi ranh giới lớn và nơi để ADR; ràng buộc của từng module đặt trong rule của module đó.",
        },
        {
          t: "**Xét tác động trước khi sửa** — từ file sắp đổi, tìm mọi module, contract và service phụ thuộc vào nó.",
          why: "Đây là việc của graph phụ thuộc chứ không phải trí nhớ của model. Ví dụ dependency-cruiser có `--affected`: lấy các module đổi so với một git revision cộng mọi module có thể đi tới chúng (https://github.com/sverweij/dependency-cruiser/blob/main/doc/cli.md). Agent đọc danh sách này rồi mới lập kế hoạch, thay vì phát hiện consumer bị vỡ sau khi CI đỏ.",
        },
        {
          t: "**Xếp thứ tự sửa** — mở rộng contract trước, rồi producer, rồi chuyển từng consumer, cuối cùng mới gỡ bản cũ.",
          why: "Martin Fowler gọi cách này là parallel change (expand and contract): thêm giao diện mới cạnh cái cũ, chuyển dần client, chỉ xoá bản cũ khi không còn ai dùng; mỗi pha đều release được (https://martinfowler.com/bliki/ParallelChange.html). Với agent, thứ tự này biến một thay đổi lớn thành nhiều bước nhỏ, bước nào cũng build xanh, nên lỗi lộ ra sớm và dễ khoanh vùng. Rủi ro Fowler cảnh báo là quên pha cuối; ghi bước gỡ bản cũ vào kế hoạch ngay từ đầu.",
        },
        {
          t: "**Agent sửa theo từng bước** — mỗi bước nhỏ, build và test được riêng, đúng thứ tự đã xếp.",
          why: "Agent khám phá codebase dần bằng glob, grep và đọc file khi cần, với CLAUDE.md nạp sẵn từ đầu (https://www.anthropic.com/engineering/effective-context-engineering-for-ai-agents). Bước nhỏ giữ context gọn và cho bước 6 chạy sau mỗi thay đổi, thay vì một lần ở cuối.",
        },
        {
          t: "**Rule kiến trúc chặn trong CI** — import sai tầng, vòng phụ thuộc hay gọi xuyên module làm build đỏ; lỗi quay lại agent.",
          why: "ArchUnit viết rule như unit test JUnit, ví dụ `layeredArchitecture()` với `whereLayer(...).mayOnlyBeAccessedByLayers(...)`, và `slices().matching(...).should().beFreeOfCycles()` bắt vòng phụ thuộc (https://www.archunit.org/userguide/html/000_Index.html). Python có import-linter với các contract layers, forbidden, independence, chạy bằng `lint-imports` (https://import-linter.readthedocs.io/en/stable/). dependency-cruiser trả exit code bằng số vi phạm mức `error`, nên CI tự đỏ (https://github.com/sverweij/dependency-cruiser/blob/main/doc/cli.md). Nếu ranh giới cũ thật sự sai, đường đúng là viết ADR mới rồi đổi rule, không phải để agent nới rule cho qua.",
        },
      ],
    },
    {
      title: "Biến kiến trúc thành thứ máy đọc được",
      intro: "Mỗi loại tài liệu giúp agent một việc khác nhau, và có cách kiểm riêng.",
      table: {
        head: ["Thứ ghi lại", "Agent dùng để", "Kiểm bằng"],
        rows: [
          {
            cells: ["ADR", "Biết vì sao có ràng buộc, không đảo ngược quyết định một cách vô tình.", "Review người; mục hệ quả trỏ tới rule tự động."],
            why: "Nygard viết ADR để người sau không phải chọn giữa chấp nhận mù quáng hay đảo ngược mù quáng một quyết định (https://www.cognitect.com/blog/2011/11/15/documenting-architecture-decisions). Agent chính là người sau đó, chỉ khác là đọc ở mỗi phiên. ADR bị thay thế vẫn giữ lại, đánh dấu superseded; chỉ dẫn agent đọc bản đang hiệu lực. Vòng đời ở bài Vòng đời ADR & Tech Radar.",
          },
          {
            cells: ["Mô hình C4", "Biết service, container nào tồn tại và ai gọi ai.", "So sơ đồ với graph phụ thuộc thật."],
            why: "C4 mô tả hệ thống theo mức zoom nên agent đọc mức container để biết ranh giới deploy, mức component để biết ranh giới trong một service (https://c4model.com/). Lưu dạng text trong git thì sơ đồ đi cùng PR và lệch là thấy (https://c4model.com/tooling).",
          },
          {
            cells: ["CLAUDE.md, rule theo thư mục", "Nhận ràng buộc ngắn ngay lúc làm, đúng phần code đang sửa.", "Không kiểm được: chỉ là hướng dẫn."],
            why: "Hai chỉ dẫn mâu thuẫn thì Claude có thể chọn bừa một cái, nên tài liệu cần rà định kỳ (https://code.claude.com/docs/en/memory). Cách viết ở bài CLAUDE.md, rule & auto memory.",
          },
          {
            cells: ["Rule phụ thuộc", "Nhận lỗi cụ thể khi phá ranh giới, kèm file và import sai.", "Chính nó là cổng trong CI."],
            why: "Rule dạng code là nơi duy nhất ranh giới được cưỡng chế. Phần nền về fitness function và cách đóng băng vi phạm cũ ở bài Fitness Function cho kiến trúc.",
          },
          {
            cells: ["Graph phụ thuộc, code index", "Trả lời ai phụ thuộc vào thứ sắp sửa, trước khi sửa.", "Sinh lại từ code mỗi lần chạy."],
            why: "Đây là vai architecture navigator: agent hỏi graph thay vì đoán. Anthropic lưu ý index dựng sẵn có thể cũ so với code, còn tìm trực tiếp bằng grep thì chậm hơn nhưng luôn mới (https://www.anthropic.com/engineering/effective-context-engineering-for-ai-agents). Graph sinh lại từ code mỗi lần, như `--affected` của dependency-cruiser, tránh được chuyện cũ.",
          },
        ],
      },
    },
    {
      title: "Một contract kiến trúc agent không qua được",
      intro: "import-linter, cấu hình trong `pyproject.toml`. Tầng trên được import tầng dưới, không có chiều ngược lại.",
      code: {
        lang: "toml",
        lines: [
          "[tool.importlinter]",
          "root_package = \"shop\"",
          ["include_external_packages = true", "Cần để cấm package ngoài như sqlalchemy."],
          "",
          "[[tool.importlinter.contracts]]",
          ["name = \"api -> service -> domain\"", "Tên này hiện trong lỗi; đặt sao cho agent đọc là hiểu luật."],
          "type = \"layers\"",
          ["layers = [\"api\", \"service\", \"domain\"]", "Liệt kê từ cao xuống thấp."],
          "containers = [\"shop\"]",
          "",
          "[[tool.importlinter.contracts]]",
          "name = \"Domain không biết hạ tầng\"",
          "type = \"forbidden\"",
          "source_modules = [\"shop.domain\"]",
          ["forbidden_modules = [\"shop.infra\", \"sqlalchemy\"]", "Có thể ghi số ADR sinh ra luật này trong tên contract."],
        ],
      },
      points: [
        {
          t: "**Import gián tiếp cũng tính** — `domain` không được import một module trung gian mà module đó lại import `api`.",
          why: "Contract layers của import-linter tính cả chuỗi import đi qua module không được liệt kê, và áp cho mọi submodule bên trong từng tầng (https://import-linter.readthedocs.io/en/stable/contract_types/layers/). Contract forbidden chỉ cấm được package ngoài khi bật `include_external_packages` (https://import-linter.readthedocs.io/en/stable/contract_types/forbidden/). Agent vì thế không lách được bằng cách thêm một file helper ở giữa.",
        },
      ],
    },
    {
      title: "Bẫy thường gặp",
      points: [
        {
          t: "**Chỉ viết trong CLAUDE.md** — agent thường theo, nhưng không có gì bắt nó theo.",
          why: "Tài liệu memory là context, không phải lớp cưỡng chế; Claude Code khuyên dùng hook `PreToolUse` khi cần chặn một hành động bất kể model quyết định gì (https://code.claude.com/docs/en/memory). Ranh giới quan trọng thì phải có rule trong CI.",
        },
        {
          t: "**Agent sửa rule cho build xanh** — nới contract, thêm ngoại lệ hoặc xoá test kiến trúc.",
          why: "Đây là dạng gian lận kiểm tra đã bàn ở bài Vòng kiểm chứng và reward hacking. Đặt file rule ngoài quyền sửa của agent, chặn bằng hook `PreToolUse` (https://code.claude.com/docs/en/memory), và coi mọi diff vào file rule là việc cần người duyệt kèm ADR.",
        },
        {
          t: "**Tài liệu cũ** — ADR hoặc sơ đồ không còn đúng làm agent tự tin làm sai.",
          why: "Agent không phân biệt được tài liệu cũ với tài liệu đúng. Đánh dấu superseded cho ADR đã bị thay thế, giữ sơ đồ dạng text cạnh code (https://c4model.com/tooling), và ưu tiên thông tin sinh từ code như graph phụ thuộc khi hai nguồn lệch nhau.",
        },
        {
          t: "**Codebase cũ đầy vi phạm** — bật rule thì build đỏ ngay, nên không ai bật.",
          why: "`FreezingArchRule` của ArchUnit ghi vi phạm hiện có vào store, lần sau chỉ báo vi phạm mới; vi phạm đã sửa bị xoá khỏi store nên không quay lại được (https://www.archunit.org/userguide/html/000_Index.html). Agent vẫn bị chặn với code mới trong khi nợ cũ trả dần.",
        },
      ],
    },
  ],
  tips: [
    {
      t: "Trước khi giao việc lớn, bắt agent trả lời: thay đổi này đụng contract nào, ai là consumer, sửa theo thứ tự nào.",
      why: "Ba câu này là bước 3 và 4 của flow. Trả lời sai thì sửa kế hoạch rẻ hơn nhiều so với sửa code đã viết.",
    },
    "Ghi số ADR vào tên rule hoặc thông báo lỗi, để khi build đỏ agent biết đọc ADR nào.",
  ],
  cards: [
    [
      "Vì sao chỉ viết kiến trúc trong CLAUDE.md là chưa đủ?",
      "CLAUDE.md là context, không bị cưỡng chế. Agent có thể vẫn làm sai; chỉ rule chạy trong CI hoặc hook mới chặn được.",
    ],
    [
      "Thứ tự sửa khi một thay đổi đụng contract dùng chung?",
      "Mở rộng contract, sửa producer, chuyển từng consumer, rồi mới gỡ bản cũ. Mỗi bước đều build xanh và release được.",
    ],
    [
      "Rule kiến trúc chặn agent, nhưng ranh giới cũ thật sự sai thì làm gì?",
      "Viết ADR mới thay thế bản cũ, người duyệt, rồi mới đổi rule. Không để agent tự nới rule cho qua build.",
    ],
  ],
});
