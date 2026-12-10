BK.topic({
  id: "ai-claude-models",
  track: "ai",
  section: "ai-claude-api",
  title: "Họ model Claude & cách chọn",
  goal: "Chọn model Claude bằng eval của mình, ghim đúng model ID và đổi kịp trước khi retire",
  needs: [],
  tldr: {
    t: "Claude là họ model chia **tầng** theo năng lực và tốc độ. Chọn tầng bằng **eval trên dữ liệu của bạn**, ghim một model ID và đổi ID trước khi model bị retire.",
    why: "Eval là bộ ca kiểm thử chạy trên prompt và dữ liệu thật của bạn; deprecation là thông báo một model sắp ngừng, retire là lúc model ngừng hẳn. Docs chọn model ghi rằng có một bộ eval tốt là bước quan trọng nhất khi quyết định nâng cấp hay đổi model (https://platform.claude.com/docs/en/about-claude/models/choosing-a-model). Mỗi model ID giữ nguyên model bên dưới suốt đời của ID đó (https://platform.claude.com/docs/en/about-claude/models/model-ids-and-versions), còn model cũ bị retire theo lịch, và sau đó request gọi nó sẽ lỗi (https://platform.claude.com/docs/en/about-claude/model-deprecations).",
  },
  story: {
    problem: "Chọn model theo cảm giác thì hoặc tốn và chậm vô ích, hoặc thiếu năng lực; quên lịch retire thì app ngừng chạy.",
    idea: "Đo các tầng bằng eval của chính mình, ghim ID đã đo, coi deprecation là tín hiệu để đo lại và đổi.",
    tradeoff: "Phải dựng và giữ bộ eval, rồi chạy lại nó mỗi lần có model mới hay model cũ sắp retire.",
  },
  diagrams: [
    {
      src: "content/svg/ai-claude-models.svg",
      caption: "Sáu bước đánh số như mục Chọn và giữ một model: tra Models API, chọn điểm xuất phát, đo bằng eval, ghim ID, đo lại khi model bị deprecated, và lỗi 404 nếu không đổi kịp.",
      source: "https://platform.claude.com/docs/en/about-claude/model-deprecations",
    },
  ],
  sections: [
    {
      title: "Chọn và giữ một model",
      intro: "Chọn model không làm một lần rồi thôi. Sáu bước dưới đây lặp lại mỗi khi Anthropic ra model mới hoặc báo retire model bạn đang dùng.",
      flow: true,
      points: [
        {
          t: "**Tra danh sách model** — Models API trả về model bạn gọi được, kèm tầng, giới hạn token, capability và trạng thái vòng đời.",
          why: "`GET /v1/models` trả mỗi model với `id`, `line`, `max_input_tokens`, `max_tokens`, `capabilities`, `lifecycle` và `retires_at`; mặc định chỉ liệt kê model active và deprecated (https://platform.claude.com/docs/en/api/models/list). Đọc từ API thay vì chép tay một danh sách, vì tên và số phiên bản thay đổi theo từng đợt ra mắt.",
        },
        {
          t: "**Chọn điểm xuất phát** — bắt đầu từ tầng nhỏ rồi nâng khi thiếu, hoặc từ tầng mạnh rồi hạ dần khi đã tối ưu.",
          why: "Docs gọi hai cách này là efficiency-first và capability-first. Cách đầu hợp với prototype, yêu cầu độ trễ chặt và việc đơn giản khối lượng lớn. Cách sau hợp với suy luận phức tạp, việc coi độ chính xác quan trọng hơn chi phí và agent tự chủ cao (https://platform.claude.com/docs/en/about-claude/models/choosing-a-model).",
        },
        {
          t: "**Đo bằng eval của bạn** — chạy prompt và dữ liệu thật trên từng model ứng viên rồi so kết quả.",
          why: "So độ chính xác, chất lượng và cách xử lý các trường hợp biên. Benchmark công khai đo việc của người khác; chỉ eval trên đúng việc của bạn mới cho biết tầng nhỏ có đủ không (https://platform.claude.com/docs/en/about-claude/models/choosing-a-model). Chưa đạt thì thử tăng effort trước khi đổi tầng, vì docs ghi chỉnh effort thường là đòn bẩy tốt hơn đổi model. Cách dựng eval ở bài Eval cho prompt & agent Claude; effort ở bài Thinking & effort.",
        },
        {
          t: "**Ghim model ID** — đặt ID đã đo vào config của từng môi trường, không để code tự chọn \"model mới nhất\".",
          why: "Từ thế hệ 4.6, ID không có ngày như `claude-sonnet-4-6` là chính snapshot (bản model cố định) đó. Anthropic không sửa weights hay cấu hình của một ID đã phát hành, bản cập nhật luôn ra dưới ID mới (https://platform.claude.com/docs/en/about-claude/models/model-ids-and-versions). Nhờ vậy kết quả eval còn đúng chừng nào bạn còn gọi ID đó.",
        },
        {
          t: "**Đo lại khi bị deprecated** — model đã có ngày retire và model thay thế; chạy eval trên model thay thế rồi đổi ID.",
          why: "Với model công bố rộng rãi, Anthropic báo trước ít nhất 60 ngày, ghi trên trang Deprecations và gửi email cho khách hàng đang dùng model đó trên Claude API (https://platform.claude.com/docs/en/about-claude/model-deprecations). Docs cũng cảnh báo model deprecated thường kém ổn định hơn model active, nên đừng đợi sát ngày.",
        },
        {
          t: "**Không đổi kịp thì lỗi** — sau ngày retire, request gọi model đó thất bại; trên Claude API, Messages API trả 404 `not_found_error`.",
          why: "Để tìm chỗ còn gọi model cũ, vào trang Usage của Claude Console, bấm Export và xem file CSV chia usage theo API key và model (https://platform.claude.com/docs/en/about-claude/model-deprecations).",
        },
      ],
    },
    {
      title: "Các tầng model",
      intro: "Tên tầng khá ổn định, còn số phiên bản đổi theo từng đợt ra mắt. Model cụ thể đang có thì xem Models overview hoặc gọi Models API.",
      table: {
        head: ["Tầng (`line`)", "Dành cho", "Độ trễ tương đối"],
        rows: [
          {
            cells: ["Fable", "Suy luận khó và việc agent kéo dài hàng giờ.", "Vừa phải."],
            why: "Docs gọi Fable là model mạnh nhất mở cho mọi khách hàng; chuyển sang Fable khi eval trên Opus ở effort `xhigh` hoặc `max` vẫn chưa đạt (https://platform.claude.com/docs/en/about-claude/models/choosing-a-model).",
          },
          {
            cells: ["Opus", "Agent code chạy lâu và việc tri thức phức tạp.", "Vừa phải."],
            why: "Lúc viết bài (tháng 12/2026), docs khuyên phần lớn workload bắt đầu với model Opus mới nhất (https://platform.claude.com/docs/en/models/overview). Khuyến nghị này có thể đổi khi ra model mới, nên đọc lại trang đó khi chọn.",
          },
          ["Sonnet", "Cân bằng tốc độ và năng lực cho việc code, agent hằng ngày.", "Nhanh."],
          {
            cells: ["Haiku", "Việc khối lượng lớn, cần độ trễ thấp: phân loại, trích xuất, routing.", "Nhanh nhất."],
            why: "Docs cũng gợi ý Haiku cho việc của subagent và ứng dụng thời gian thực (https://platform.claude.com/docs/en/about-claude/models/choosing-a-model).",
          },
          {
            cells: ["Mythos", "Năng lực như Fable, chỉ mở cho tổ chức đã qua chương trình xác minh.", "Docs không ghi."],
            why: "Ví dụ chương trình xác minh là Cyber Verification Program; tổ chức muốn dùng phải đăng ký chương trình phù hợp với use case (https://platform.claude.com/docs/en/models/overview).",
          },
        ],
      },
      points: [
        {
          t: "Đọc trường `line` của Models API để biết tầng, đừng đoán từ chuỗi `id`.",
          why: "Docs ghi `line` có thể là `null` khi model không thuộc tầng nào, và Anthropic có thể thêm tầng mới, nên đừng coi tập giá trị là cố định (https://platform.claude.com/docs/en/models/overview).",
        },
        {
          t: "Mỗi model có trang riêng ghi context window, output tối đa, mốc kiến thức và mức effort mặc định.",
          why: "Các model hiện tại đều nhận text và ảnh, trả text, hỗ trợ tool use; nhưng giới hạn token và mức effort mặc định khác nhau giữa các model (https://platform.claude.com/docs/en/models/overview). Cách đọc system card để biết năng lực và rủi ro ở bài System card, AUP & dữ liệu.",
        },
      ],
    },
    {
      title: "Model ID: ghim thật hay chỉ là alias",
      intro: "Chuỗi bạn gửi trong trường `model` quyết định bạn có được đúng model đã đo hay không. Định dạng phụ thuộc thế hệ model và nền tảng.",
      table: {
        head: ["Dạng ID", "Ví dụ", "Ghim cố định?"],
        rows: [
          {
            cells: ["Không có ngày, từ thế hệ 4.6", "`claude-sonnet-4-6`", "Có: ID này chính là snapshot."],
            why: "Định dạng là `claude-{name}-{major}[-{minor}]`; bản major như Claude Opus 5 bỏ phần minor. Hiểu lầm hay gặp là coi ID không ngày như con trỏ luôn trỏ tới bản tốt nhất; docs nói rõ không phải vậy (https://platform.claude.com/docs/en/about-claude/models/model-ids-and-versions).",
          },
          {
            cells: ["Có ngày snapshot, trước 4.6", "`claude-haiku-4-5-20251001`", "Có."],
            why: "Định dạng là `claude-{name}-{major}-{minor}-{YYYYMMDD}` (https://platform.claude.com/docs/en/about-claude/models/model-ids-and-versions).",
          },
          {
            cells: ["Alias, trước 4.6", "`claude-haiku-4-5`", "Không: alias trỏ tới snapshot có ngày mới nhất của cùng phiên bản minor."],
            why: "Đảm bảo \"model không đổi\" chỉ áp cho model ID, không áp cho alias tiện dụng của các model đời trước (https://platform.claude.com/docs/en/about-claude/models/model-ids-and-versions). Dùng alias trong môi trường thử thì tiện, còn production nên gửi ID có ngày.",
          },
          {
            cells: ["ID trên Amazon Bedrock", "`anthropic.claude-sonnet-4-6`", "Có, nhưng Bedrock tự đặt lịch vòng đời."],
            why: "Trên endpoint `bedrock-runtime`, bạn gửi inference profile ID có tiền tố như `global.` hoặc `us.`. Google Cloud dùng định dạng giống Claude API; model cũ trên bản Google quản lý tách ngày bằng `@` (https://platform.claude.com/docs/en/about-claude/models/model-ids-and-versions). Bảng ID theo từng nền tảng ở https://platform.claude.com/docs/en/models/overview.",
          },
        ],
      },
    },
    {
      title: "Vòng đời của một model",
      intro: "Mỗi model ID, có ngày hay không, có lịch deprecation và retire riêng. Docs dùng bốn trạng thái dưới đây.",
      table: {
        head: ["Trạng thái", "Gọi được không", "Bạn nên làm gì"],
        rows: [
          ["Active", "Được, hỗ trợ đầy đủ.", "Dùng bình thường."],
          {
            cells: ["Legacy", "Được, nhưng không còn được cập nhật.", "Lên kế hoạch thử model mới."],
            why: "Docs ghi model legacy có thể bị deprecate sau này (https://platform.claude.com/docs/en/about-claude/model-deprecations). Trường `lifecycle` của Models API chỉ có ba giá trị `active`, `deprecated`, `retired` (https://platform.claude.com/docs/en/api/models/list).",
          },
          {
            cells: ["Deprecated", "Được, với tổ chức đã có quyền dùng từ trước.", "Chạy eval trên model thay thế, đổi ID trước ngày retire."],
            why: "Models API ghi model deprecated đóng với người dùng mới; `retires_at` là ngày retire dự kiến và có thể bị điều chỉnh. Ngày đã qua mà `lifecycle` vẫn là `deprecated` nghĩa là retire bị trễ, chưa xảy ra (https://platform.claude.com/docs/en/api/models/list).",
          },
          {
            cells: ["Retired", "Không: request lỗi.", "Đổi ID ngay."],
            why: "Model đã retire vẫn nằm trong danh mục làm bản ghi lịch sử nhưng chỉ hiện khi bạn lọc `lifecycle[]=retired` (https://platform.claude.com/docs/en/api/models/list).",
          },
        ],
      },
    },
    {
      title: "Tra Models API",
      intro: "Một lệnh liệt kê model mà API key của bạn gọi được. Response dưới đây chỉ giữ các trường dùng để chọn và theo dõi model.",
      code: {
        lang: "bash",
        lines: [
          "curl https://api.anthropic.com/v1/models \\",
          ["  -H \"anthropic-version: 2026-10-21\" \\", "phiên bản API, xem trang Versioning"],
          "  -H \"Authorization: Bearer $ANTHROPIC_API_KEY\"",
          "",
          ["# {\"data\": [{", "model mới ra đứng đầu danh sách"],
          ["#   \"id\": \"claude-opus-5-5\",", "chuỗi gửi vào trường model"],
          ["#   \"line\": \"opus\",", "tầng; null khi không thuộc tầng nào"],
          ["#   \"lifecycle\": \"active\",", "active, deprecated hoặc retired"],
          ["#   \"retires_at\": null,", "có ngày khi đã lên lịch retire"],
          ["#   \"max_input_tokens\": ..., \"max_tokens\": ...,", "context window và output tối đa"],
          ["#   \"capabilities\": {\"effort\": ..., \"thinking\": ..., ...}", "tính năng model nhận"],
          "# }], \"has_more\": true, \"last_id\": \"...\"}",
        ],
      },
      points: [
        {
          t: "Kiểm tra `capabilities` trước khi bật một tính năng, vì model không hỗ trợ sẽ trả lỗi 400.",
          why: "Ví dụ `thinking.types.disabled` cho biết model có nhận lệnh tắt thinking không, `server_tools` cho biết có nhận web search và code execution không. Kể cả khi `supported` là `true`, request vẫn có thể bị từ chối vì lý do khác, như cài đặt của tổ chức (https://platform.claude.com/docs/en/models/overview).",
        },
        {
          t: "Danh sách trả theo trang, mặc định 20 model; dùng `after_id` hoặc `before_id` để đi tiếp.",
          why: "`limit` nhận từ 1 tới 1000; `has_more`, `first_id`, `last_id` cho biết còn trang nữa không (https://platform.claude.com/docs/en/api/models/list).",
        },
      ],
    },
    {
      title: "Bẫy khi chọn và giữ model",
      points: [
        {
          t: "Cùng một model ID mà hành vi hơi khác đi thường do **hạ tầng phục vụ** đổi, không phải weights đổi.",
          why: "Weights cố định theo ID, nhưng router, classifier an toàn và logic sampling quanh model có thể được cập nhật, gây khác biệt nhỏ có thể thấy được (https://platform.claude.com/docs/en/about-claude/models/model-ids-and-versions). Đây là lý do nên chạy eval hồi quy định kỳ cả khi không đổi ID.",
        },
        {
          t: "Ngày retire trên docs Anthropic chỉ áp cho nền tảng Anthropic vận hành; Bedrock và Google Cloud bản Google quản lý tự đặt lịch.",
          why: "Lịch của Anthropic áp cho Claude API, Claude Platform on AWS, Google Cloud bản Anthropic quản lý và Microsoft Foundry. Dùng nền tảng của đối tác thì xem bảng model của chính nền tảng đó, đừng chỉ chờ email (https://platform.claude.com/docs/en/about-claude/model-deprecations).",
        },
        {
          t: "Đổi model có thể làm vỡ request: model mới có thể từ chối tham số mà model cũ nhận.",
          why: "Ví dụ `temperature`, `top_p`, `top_k` đã bị bỏ từ API version `2026-10-21` và trả lỗi 400 (https://platform.claude.com/docs/en/about-claude/model-deprecations). Mỗi model mới có migration guide liệt kê breaking change; đọc nó trước khi đổi ID (https://platform.claude.com/docs/en/about-claude/models/migration-guide).",
        },
        {
          t: "Ghép hai model, như tầng nhỏ chạy chính và tầng mạnh tư vấn, chỉ đáng làm khi thắng một model đơn ở effort thấp hơn.",
          why: "Docs về tối ưu chi phí và năng lực khuyên quét effort trên model hiện tại trước, vì phần lớn workload dừng ở đó (https://platform.claude.com/docs/en/about-claude/models/optimizing-for-cost-and-intelligence). Mẫu orchestrator–workers ở bài Workflow hay agent: các pattern; các đòn bẩy chi phí khác ở bài Prompt caching, batch & chi phí; chọn model trong Claude Code ở bài Context, model & chi phí phiên.",
        },
      ],
    },
  ],
  tips: [
    {
      t: "Khi bị hỏi \"dùng model nào\", trả lời bằng quy trình: eval trên dữ liệu thật, chỉnh effort, rồi mới đổi tầng.",
      why: "Khuyến nghị model đổi theo mỗi đợt ra mắt, còn quy trình đo rồi ghim ID thì giữ nguyên (https://platform.claude.com/docs/en/about-claude/models/choosing-a-model).",
    },
    "Đặt model ID trong config hoặc biến môi trường, không viết cứng rải rác trong code, để đổi một chỗ khi model bị retire.",
  ],
  cards: [
    [
      "`claude-sonnet-4-6` có tự trỏ sang bản Sonnet mới hơn không?",
      "Không. Từ thế hệ 4.6, ID không có ngày chính là một snapshot cố định; bản mới luôn ra dưới ID mới.",
    ],
    [
      "Model bạn dùng chuyển sang deprecated. Việc đầu tiên nên làm là gì?",
      "Chạy bộ eval của bạn trên model thay thế được khuyến nghị, sửa breaking change, rồi đổi ID trước ngày retire.",
    ],
    [
      "Sau ngày retire, request gọi model đó trên Claude API nhận gì?",
      "Lỗi 404 `not_found_error`; request thất bại chứ không tự chuyển sang model khác.",
    ],
  ],
});
