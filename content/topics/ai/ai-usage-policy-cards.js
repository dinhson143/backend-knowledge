BK.topic({
  id: "ai-usage-policy-cards",
  track: "ai",
  section: "ai-anthropic",
  title: "System card, AUP & dữ liệu",
  goal: "Chọn chế độ lưu dữ liệu, đối chiếu Usage Policy và đọc system card trước khi ra sản phẩm",
  needs: ["ai-claude-models"],
  tldr: {
    t: "Đưa Claude vào sản phẩm cần trả lời ba câu: **dữ liệu được giữ bao lâu**, **use case có bị Usage Policy ràng buộc không**, và **model có rủi ro gì** theo system card.",
    why: "Thời gian lưu phụ thuộc bên xử lý, loại điều khoản, chế độ của organization, workspace và feature trong request (https://platform.claude.com/docs/en/manage-claude/api-and-data-retention). Usage Policy áp cho cả người dùng cuối của sản phẩm tích hợp Claude (https://www.anthropic.com/legal/aup). System card ghi năng lực, kết quả đánh giá an toàn và quyết định triển khai của từng model (https://www.anthropic.com/system-cards).",
  },
  story: {
    problem: "Team bật ZDR rồi gửi hồ sơ khách qua Files API và Batch, không biết hai feature này vẫn lưu dữ liệu.",
    idea: "Đi qua từng lớp quyết định dữ liệu, đối chiếu use case với Usage Policy, đọc system card trước khi chọn model.",
    tradeoff: "Muốn trọn ZDR thì bỏ feature có trạng thái, nên phải tự lưu file và lịch sử ở phía mình.",
  },
  diagrams: [
    {
      src: "content/svg/ai-usage-policy-cards.svg",
      caption: "Sáu bước đánh số như mục Dữ liệu một request được giữ thế nào: bên xử lý, điều khoản, chế độ của organization, workspace, feature và model, rồi ngoại lệ cho mọi chế độ.",
      source: "https://platform.claude.com/docs/en/manage-claude/api-and-data-retention",
    },
  ],
  sections: [
    {
      title: "Dữ liệu một request được giữ thế nào",
      intro: "Sáu lớp dưới đây quyết định prompt và output được giữ bao lâu. Lớp ngoài đặt khung, lớp trong chỉ thu hẹp hoặc thêm ngoại lệ.",
      flow: true,
      points: [
        {
          t: "**Xác định bên xử lý** — Anthropic là bên xử lý trên Claude API, Claude Platform on AWS, Foundry; Bedrock thì cloud provider là bên xử lý.",
          why: "Trang API and data retention chỉ áp khi Anthropic là bên xử lý; Google Cloud có hai dạng, Anthropic managed và Google managed, chỉ dạng đầu theo chính sách của Anthropic (https://platform.claude.com/docs/en/manage-claude/api-and-data-retention). Với Bedrock và Google managed, đọc tài liệu lưu dữ liệu và tuân thủ của chính provider đó.",
        },
        {
          t: "**Xem loại điều khoản** — dữ liệu consumer chỉ được dùng để train khi người dùng bật; commercial thì không train nếu khách chưa đồng ý.",
          why: "Consumer là gói Free, Pro, Max, Ultra: bật cho train thì giữ 5 năm, tắt thì 30 ngày (https://code.claude.com/docs/en/data-usage#data-retention). Với Team, Enterprise và API, mức chuẩn là giữ 30 ngày. Muốn góp dữ liệu để train thì admin phải tự tham gia chương trình như Development Partner Program.",
        },
        {
          t: "**Xem chế độ của organization** — chế độ chuẩn, Legacy ZDR hay HIPAA readiness được đặt ở cấp organization, không theo từng request.",
          why: "ZDR (zero data retention) nghĩa là Anthropic không lưu prompt và response at rest, tức trên ổ đĩa, sau khi trả response; bật theo từng organization qua sales, organization mới không tự kế thừa (https://platform.claude.com/docs/en/manage-claude/api-and-data-retention). HIPAA readiness bật một lần là vĩnh viễn và áp cho cả organization, nên workload không cần HIPAA phải đặt ở một organization khác.",
        },
        {
          t: "**Xem workspace của API key** — mỗi request chạy trong đúng một workspace; workspace quyết định nơi chạy inference và có thể bật lưu 30 ngày.",
          why: "Files, Message Batches, Skills và prompt cache đều thuộc riêng workspace (https://platform.claude.com/docs/en/manage-claude/workspaces#api-keys-and-resource-scoping). `inference_geo` là `\"global\"` (mặc định) hoặc `\"us\"`; workspace đặt `allowed_inference_geos` và `default_inference_geo`. Workspace geo, nơi lưu at rest, chọn lúc tạo và không đổi được (https://platform.claude.com/docs/en/manage-claude/data-residency).",
        },
        {
          t: "**Xem feature và model trong request** — feature có trạng thái như Files, Batch, code execution nằm ngoài ZDR và lưu theo chính sách riêng.",
          why: "Dưới ZDR, API không chặn feature ngoài diện, nên request thành công không chứng minh dữ liệu được bảo vệ (https://platform.claude.com/docs/en/manage-claude/api-and-data-retention#feature-eligibility). Dưới HIPAA readiness, API trả `400 invalid_request_error` cho feature không đủ điều kiện. Một số model là Covered Models, bắt buộc lưu 30 ngày; organization ZDR gọi chúng sẽ bị từ chối nếu workspace chưa bật lưu.",
        },
        {
          t: "**Tính các ngoại lệ chung** — nội dung bị hệ thống trust and safety gắn cờ có thể bị giữ tới 2 năm, kể cả khi có ZDR.",
          why: "Anthropic cũng giữ dữ liệu khi luật yêu cầu, bất kể chế độ nào (https://platform.claude.com/docs/en/manage-claude/api-and-data-retention#retention-regardless-of-arrangement). Claude Code trên Enterprise có ZDR cũng theo đúng ngoại lệ này (https://code.claude.com/docs/en/zero-data-retention#data-retention-for-policy-violations).",
        },
      ],
    },
    {
      title: "Ghim nơi chạy inference",
      intro: "Thêm `inference_geo` vào body của `POST /v1/messages`. Response trả lại nơi inference đã chạy trong `usage.inference_geo`.",
      code: {
        lang: "json",
        lines: [
          "{",
          ["  \"model\": \"<model-id>\",", "lấy id từ Models API hoặc trang models"],
          "  \"max_tokens\": 1024,",
          ["  \"inference_geo\": \"us\",", "\"global\" là mặc định"],
          "  \"messages\": [{ \"role\": \"user\", \"content\": \"Tóm tắt hợp đồng này.\" }]",
          "}",
        ],
      },
      points: [
        {
          t: "Gửi `inference_geo` tới model cũ sẽ nhận lỗi 400; chọn geo nằm ngoài `allowed_inference_geos` của workspace cũng bị lỗi 400.",
          why: "Tham số có từ thế hệ Claude 4.6 trở đi; Bedrock và Google managed chọn vùng qua endpoint hoặc inference profile nên không dùng tham số này (https://platform.claude.com/docs/en/manage-claude/data-residency#model-availability). Rate limit dùng chung cho mọi geo.",
        },
      ],
    },
    {
      title: "Chọn chế độ dữ liệu",
      table: {
        head: ["Chế độ", "Prompt và output", "Bật bằng cách", "Cần nhớ"],
        rows: [
          {
            cells: ["Chuẩn (commercial)", "Lưu theo chính sách chuẩn, mức chuẩn 30 ngày.", "Mặc định, không cần bật.", "Dùng được mọi feature."],
            why: "Mức 30 ngày là con số chuẩn cho Team, Enterprise và API trên trang Data usage (https://code.claude.com/docs/en/data-usage#data-retention). Feature có trạng thái như Files API giữ lâu hơn tới khi bạn xoá hoặc hết hạn.",
          },
          {
            cells: ["Legacy ZDR", "Không lưu at rest sau khi trả response.", "Liên hệ sales, bật cho từng organization.", "Không gọi API thẳng từ trình duyệt được."],
            why: "API từ chối request CORS (gọi từ trang web khác domain) của organization có ZDR, nên phải gọi qua backend (https://platform.claude.com/docs/en/manage-claude/api-and-data-retention). Console, playground và gói consumer nằm ngoài ZDR. EFS ZDR (Enterprise Frontier Safeguards) là chế độ khác, đang beta; chữ ZDR trơn trong docs nghĩa là Legacy ZDR.",
          },
          {
            cells: ["HIPAA readiness", "Được lưu nhưng có mã hoá, kiểm soát truy cập, audit log.", "Admin ký BAA trong Console, hoặc qua sales.", "Bật là vĩnh viễn; API chặn feature không đủ điều kiện."],
            why: "BAA (Business Associate Agreement) là hợp đồng cho phép xử lý PHI, tức thông tin sức khoẻ định danh được cá nhân (https://platform.claude.com/docs/en/manage-claude/api-and-data-retention#hipaa-readiness). Có HIPAA readiness thì không cần thêm ZDR. Không đặt PHI vào JSON schema của structured output, vì schema được cache riêng, không có cùng lớp bảo vệ.",
          },
          {
            cells: ["ZDR cho Claude Code trên Enterprise", "Inference của Claude Code không bị lưu.", "Account team bật sau khi xác nhận đủ điều kiện.", "Tắt cloud session, Remote Control, `/feedback`."],
            why: "Đây là offering riêng, khác Legacy ZDR; Claude Code dùng API key của organization commercial có Legacy ZDR thì thuộc Legacy ZDR (https://code.claude.com/docs/en/zero-data-retention). Chỉ phiên đăng nhập vào đúng organization ZDR mới được phủ; cách ép đăng nhập ở bài Triển khai Claude Code cho tổ chức. Chat trên claude.ai, Cowork và dữ liệu MCP server bên thứ ba vẫn nằm ngoài ZDR.",
          },
        ],
      },
    },
    {
      title: "Feature nào ra ngoài ZDR",
      intro: "Danh sách thay đổi theo thời gian. Trước khi bật feature mới, tra bảng feature eligibility trên trang API and data retention.",
      table: {
        head: ["Feature", "Trong ZDR?", "Dữ liệu còn giữ"],
        rows: [
          {
            cells: ["Messages API, prompt caching, thinking", "Có.", "Cache KV chỉ nằm trong bộ nhớ, bị xoá khi cache hết hạn (TTL)."],
            why: "Prompt caching giữ biểu diễn KV cache và hash mã hoá trong bộ nhớ trong thời gian sống của cache, không lưu prompt hay output (https://platform.claude.com/docs/en/manage-claude/api-and-data-retention#platform-features).",
          },
          {
            cells: ["Structured output, strict tool use", "Có, kèm giới hạn.", "Chỉ JSON schema, cache tới 24 giờ từ lần dùng cuối."],
            why: "Schema được biên dịch thành grammar và cache riêng; prompt và output vẫn không bị lưu (https://platform.claude.com/docs/en/manage-claude/api-and-data-retention#platform-features).",
          },
          {
            cells: ["Batch API", "Không.", "Giữ 29 ngày để xử lý bất đồng bộ."],
            why: "Batch phải lưu job để chạy bất đồng bộ, nên không thể đưa vào ZDR (https://platform.claude.com/docs/en/build-with-claude/batch-processing#data-retention).",
          },
          {
            cells: ["Files API", "Không.", "Giữ tới khi bạn xoá hoặc tới hạn đã đặt."],
            why: "PDF gửi inline trong Messages vẫn nằm trong ZDR và HIPAA; cùng file đó upload qua Files API thì không (https://platform.claude.com/docs/en/manage-claude/api-and-data-retention#platform-features).",
          },
          {
            cells: ["Code execution, programmatic tool calling", "Không.", "Dữ liệu container giữ tới 30 ngày."],
            why: "Web search và web fetch bản mới dùng dynamic filtering chạy trên code execution, nên mặc định cũng ra ngoài ZDR; đặt `\"allowed_callers\": [\"direct\"]` trên tool để tắt (https://platform.claude.com/docs/en/manage-claude/api-and-data-retention#platform-features).",
          },
          {
            cells: ["MCP connector, Agent Skills", "Không.", "Lưu theo chính sách chuẩn."],
          },
          {
            cells: ["Claude Managed Agents", "Không, trừ bản self-hosted.", "Transcript phiên còn tới khi bạn xoá."],
            why: "Session là tài nguyên có trạng thái; bản self-hosted để bạn tự giữ transcript nên được Legacy ZDR (https://platform.claude.com/docs/en/manage-claude/api-and-data-retention#managed-agents-features).",
          },
        ],
      },
    },
    {
      title: "Claude Code: dữ liệu nào rời máy",
      intro: "Prompt và output đi qua mạng, mã hoá TLS 1.2 trở lên. Bảng dưới liệt kê những dữ liệu khác được lưu trên máy hoặc gửi đi.",
      table: {
        head: ["Dữ liệu", "Đi đâu, giữ bao lâu", "Tắt hoặc giới hạn"],
        rows: [
          {
            cells: ["Transcript phiên trên máy", "`~/.claude/projects/`, văn bản thường, mặc định 30 ngày.", "`cleanupPeriodDays`, tối thiểu 1."],
            why: "Đặt `0` làm settings không hợp lệ; muốn giữ lâu thì đặt số lớn như `3650` (https://code.claude.com/docs/en/settings-reference#cleanupperioddays). Transcript là plaintext nên ai đọc được home của bạn cũng đọc được secret từng dán vào.",
          },
          {
            cells: ["Cloud session", "Repo clone vào VM của Anthropic, transcript lưu để quay lại.", "Xoá session; bị tắt dưới ZDR."],
            why: "Credential GitHub lưu mã hoá ở server, không vào VM; mọi traffic ra đi qua proxy để audit (https://code.claude.com/docs/en/data-usage#cloud-execution-data-flow-and-dependencies).",
          },
          {
            cells: ["`/feedback`, `/bug`, `/share`", "Gửi transcript kèm code, giữ 5 năm.", "`DISABLE_FEEDBACK_COMMAND=1`."],
            why: "Trên Bedrock, Google Cloud hoặc khi không có credential Anthropic, report ghi vào `~/.claude/feedback-bundles/` thay vì gửi đi (https://code.claude.com/docs/en/data-usage#telemetry-services).",
          },
          {
            cells: ["Chia sẻ transcript sau survey", "Chỉ gửi khi bạn chọn Yes, giữ tới 6 tháng.", "`CLAUDE_CODE_DISABLE_FEEDBACK_SURVEY=1`."],
            why: "Điểm survey không kèm transcript; bước chia sẻ là câu hỏi riêng sau đó, và dữ liệu này không được dùng để train (https://code.claude.com/docs/en/data-usage#session-quality-surveys).",
          },
          {
            cells: ["Metrics và error report", "Metrics không chứa code, prompt; error report được che secret trước khi gửi.", "`DISABLE_TELEMETRY=1`, `DISABLE_ERROR_REPORTING=1`."],
            why: "`CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC` tắt cùng lúc metrics, error report, feedback và survey (https://code.claude.com/docs/en/data-usage#telemetry-services). Trên Bedrock, Google Cloud, Foundry, metrics và error report mặc định đã tắt; survey thì vẫn bật.",
          },
          {
            cells: ["Kiểm tra domain của WebFetch", "Chỉ gửi hostname tới `api.anthropic.com`.", "`skipWebFetchPreflight: true` trong settings."],
            why: "Kiểm tra này chạy với mọi provider và không bị `CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC` tắt (https://code.claude.com/docs/en/data-usage#webfetch-domain-safety-check). Nếu tắt kiểm tra này, nên thêm luật quyền WebFetch để giới hạn domain Claude được truy cập.",
          },
        ],
      },
    },
    {
      title: "Usage Policy: ba lớp ràng buộc",
      intro: "Usage Policy (AUP, Acceptable Use Policy) áp cho mọi người gửi input tới Claude, kể cả người dùng cuối của sản phẩm bạn tích hợp.",
      table: {
        head: ["Lớp", "Áp khi nào", "Yêu cầu chính"],
        rows: [
          {
            cells: ["Universal Usage Standards", "Mọi người dùng, mọi use case.", "Cấm nhóm hành vi như tấn công hệ thống, vũ khí, lừa đảo."],
            why: "Danh sách gồm các mục \"Do Not\" như xâm nhập hệ thống không được phép, phát triển vũ khí, lan truyền thông tin sai, giám sát trái phép (https://www.anthropic.com/legal/aup). Đọc bản gốc vì mỗi mục có nhiều ví dụ cụ thể.",
          },
          {
            cells: ["High-risk AI Recommendations", "Khuyến nghị về pháp lý, y tế, tài chính, tín dụng, việc làm.", "Người đủ chuyên môn duyệt trước, và báo người nhận rằng có dùng AI."],
            why: "Người duyệt phải có quyền sửa khuyến nghị và chịu trách nhiệm kết quả; người nhận phải được báo AI đã dùng, không cần nêu tên Claude (https://www.anthropic.com/legal/aup). Danh sách lĩnh vực còn gồm bảo hiểm, nhà ở, giáo dục, phúc lợi công.",
          },
          {
            cells: ["High-risk Physical Actions", "Thiết bị di chuyển, dùng lực hoặc điều khiển hệ an toàn.", "Người có thể dừng thiết bị; giới hạn an toàn không phụ thuộc model."],
            why: "Thiết bị phải về trạng thái an toàn khi người can thiệp hoặc mất kết nối tới Anthropic; giới hạn tốc độ, lực, nhiệt độ do controller riêng ép, không dựa vào output model (https://www.anthropic.com/legal/aup).",
          },
          {
            cells: ["Additional Use Case Guidelines", "Chatbot cho khách, sản phẩm cho trẻ vị thành niên, agent.", "Chatbot phải báo người dùng đang nói với AI."],
            why: "Lời báo đặt ít nhất ở đầu mỗi phiên chat hoặc trong giao diện (https://www.anthropic.com/legal/aup). Với agent, bạn chịu trách nhiệm cả hành động agent làm qua tool, trình duyệt hay hệ thống được nối.",
          },
        ],
      },
    },
    {
      title: "Hiểu đúng khi bị chặn",
      points: [
        {
          t: "Safeguard thời gian thực có thể chặn output, nhưng một lần bị chặn **chưa có nghĩa là vi phạm** Usage Policy.",
          why: "Khi nghi vi phạm, Safeguards Team có thể cảnh báo, throttle, giới hạn, tạm khoá hoặc chấm dứt quyền truy cập (https://www.anthropic.com/legal/aup). Lĩnh vực lưỡng dụng như an ninh mạng, khoa học sự sống có chương trình xác minh để được nới safeguard.",
        },
        {
          t: "Usage Policy không cấm theo ngành mà xét cách dùng, nên cùng một ngành có use case tự do và use case bị ràng buộc.",
          why: "Ví dụ app y tế giải thích một bệnh diễn tiến thế nào mà không áp vào hoàn cảnh riêng thì không bị xếp vào high-risk. Chẩn đoán cho từng bệnh nhân thì cần người duyệt và lời báo có AI (https://www.anthropic.com/legal/aup).",
        },
      ],
    },
    {
      title: "Đọc system card",
      intro: "System card là báo cáo Anthropic công bố cùng mỗi model. Tên mục đổi theo từng bản, các nhóm dưới đây lấy từ card gần đây.",
      table: {
        head: ["Phần", "Trả lời câu hỏi", "Đọc khi"],
        rows: [
          {
            cells: ["Training data và knowledge cutoff", "Model học từ nguồn nào, biết tới thời điểm nào.", "Sản phẩm cần thông tin mới."],
            why: "Ví dụ card của Claude Opus 5.5 ghi nguồn dữ liệu, có cả dữ liệu người dùng đã cho phép train, và ngày cutoff (https://www.anthropic.com/claude-opus-5-5-system-card). Quá ngày cutoff thì phải cấp thông tin qua tool hoặc tài liệu trong prompt.",
          },
          {
            cells: ["Capabilities", "Model mạnh tới đâu trên benchmark code, agent, đa ngôn ngữ.", "Chọn model cho tác vụ."],
            why: "Benchmark chỉ là tín hiệu ban đầu; quyết định cuối nên dựa trên eval của chính bạn, như bài Họ model Claude & cách chọn hướng dẫn.",
          },
          {
            cells: ["Safeguards and harmlessness", "Model xử lý yêu cầu độc hại và chủ đề nhạy cảm ra sao.", "Sản phẩm cho người dùng đại chúng."],
            why: "Card của Claude Opus 5.5 chia phần này thành yêu cầu độc hại, an toàn trẻ em, sức khoẻ tâm thần, thiên kiến và integrity (https://www.anthropic.com/claude-opus-5-5-system-card).",
          },
          {
            cells: ["Agentic safety", "Agent có bị lạm dụng, có chống prompt injection không.", "Cho model chạy tool, duyệt web."],
            why: "Mục này đánh giá việc dùng agent cho mục đích xấu và rủi ro prompt injection trong hệ agent (https://www.anthropic.com/claude-opus-5-5-system-card). Thiết kế phòng thủ ở bài Bảo mật agent: prompt injection.",
          },
          {
            cells: ["RSP evaluations", "Model có vượt ngưỡng năng lực nguy hiểm theo RSP không.", "Cần biết vì sao có safeguard."],
            why: "RSP (Responsible Scaling Policy) là chính sách Anthropic gắn biện pháp an toàn với mức năng lực; chi tiết ở bài Constitutional AI & RSP.",
          },
          {
            cells: ["Alignment assessment", "Model có trung thực, có lệch mục tiêu khi tự chạy không.", "Giao việc dài, ít người giám sát."],
            why: "Card của Claude Opus 5.5 xét reward hacking lúc train, hành vi khi dùng nội bộ, hành động phá huỷ, xu hướng vượt sandbox, độ trung thực và hallucination (https://www.anthropic.com/claude-opus-5-5-system-card).",
          },
        ],
      },
      points: [
        {
          t: "Transparency Hub tóm tắt từng model và đăng số liệu thực thi Usage Policy theo từng kỳ.",
          why: "Model Report gồm mô tả, năng lực, use case được phép, phương pháp huấn luyện và kết quả kiểm thử, rồi link tới system card đầy đủ (https://www.anthropic.com/transparency). Số liệu thực thi gồm số tài khoản bị khoá, số lần kháng nghị, báo cáo an toàn trẻ em và yêu cầu pháp lý (https://www.anthropic.com/transparency/system-trust-reporting).",
        },
      ],
    },
  ],
  tips: [
    {
      t: "Bật ZDR xong, rà code tìm Files API, Batch, code execution, MCP connector trước khi tuyên bố không lưu dữ liệu.",
      why: "API không chặn các feature này dưới ZDR, nên chỉ rà code mới phát hiện được (https://platform.claude.com/docs/en/manage-claude/api-and-data-retention#feature-eligibility).",
    },
  ],
  cards: [
    [
      "Organization có ZDR gửi PDF qua Files API. Dữ liệu có được giữ không?",
      "Có. Files API không thuộc ZDR, file còn tới khi xoá hoặc hết hạn. Gửi PDF inline trong Messages thì nằm trong ZDR.",
    ],
    [
      "Dưới ZDR và dưới HIPAA readiness, gọi feature không đủ điều kiện thì khác gì?",
      "HIPAA readiness trả lỗi 400 và chặn request. ZDR không chặn: request chạy, dữ liệu theo chính sách riêng của feature.",
    ],
    [
      "Chatbot dùng Claude để duyệt hoặc từ chối khoản vay cần làm gì theo Usage Policy?",
      "Tín dụng là lĩnh vực high-risk: người đủ chuyên môn duyệt trước khi gửi, báo khách rằng quyết định có dùng AI, và chatbot phải cho biết mình là AI.",
    ],
  ],
});
