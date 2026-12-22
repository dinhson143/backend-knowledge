BK.topic({
  id: "agentic-memory",
  track: "ai",
  section: "ai-agentic",
  title: "Memory của agent: ngắn hạn, dài hạn",
  goal: "Thiết kế memory cho agent: nhớ gì, ghi lúc nào, đọc lại và sửa ra sao",
  needs: ["agentic-harness-anatomy", "ai-context-management"],
  tldr: {
    t: "Memory ngắn hạn giữ một thread; memory dài hạn sống qua nhiều thread, chia theo **namespace**. Thiết kế nó là chọn nhớ gì, ghi lúc nào, đọc lại ra sao, ai sửa note sai.",
    why: "LangGraph định nghĩa memory ngắn hạn là state của một thread, được checkpointer lưu để tiếp tục bất cứ lúc nào; memory dài hạn nằm trong store, gọi lại được từ thread bất kỳ (https://docs.langchain.com/oss/python/concepts/memory). Cách checkpoint và resume một thread thuộc bài Agent chạy bền: checkpoint, resume. Google ADK chia tương tự: session và state là memory ngắn hạn của một cuộc chat, còn MemoryService là kho có thể tìm kiếm qua nhiều cuộc chat (https://adk.dev/sessions/memory/).",
  },
  story: {
    problem: "Agent quên sở thích người dùng sau mỗi phiên, hoặc nhớ quá nhiều note cũ và sai mà vẫn tin.",
    idea: "Ghi ra store ngoài context, gộp định kỳ, và chỉ nạp một chỉ mục nhỏ; phần còn lại thì tìm khi cần.",
    tradeoff: "Phải chạy thêm job nền và chấm điểm truy xuất, và note sai sẽ lan sang các phiên sau.",
  },
  diagrams: [
    {
      src: "content/svg/agentic-memory.svg",
      caption: "Sáu bước đánh số khớp mục Vòng đời một mẩu memory: ghi transcript, ghi note trong lượt, job nền đọc transcript, gộp và sửa note, phiên mới nạp chỉ mục, tìm phần còn lại theo điểm.",
      source: "https://www.anthropic.com/engineering/components-of-agent-memory",
    },
  ],
  sections: [
    {
      title: "Vòng đời một mẩu memory",
      intro: "Sáu bước đi từ lúc agent làm việc tới lúc phiên sau dùng lại điều đã học. Bước 1–4 là đường ghi, bước 5–6 là đường đọc.",
      flow: true,
      points: [
        {
          t: "**Ghi transcript** — mọi tin nhắn, tool call và kết quả của phiên được lưu nguyên vào một log sự kiện có thể tìm kiếm.",
          why: "Bài của Anthropic về các thành phần memory xếp transcript ở tầng thấp nhất: đầy đủ nhất nhưng không nạp vào context (https://www.anthropic.com/engineering/components-of-agent-memory). Transcript là bằng chứng gốc để job nền đối chiếu ở bước 4; thiếu nó thì note sai không còn gì để sửa theo.",
        },
        {
          t: "**Ghi note ngay trong lượt** — agent gọi tool memory để lưu fact hoặc luật vừa kiểm chứng, ngay khi đang làm việc (hot path).",
          why: "Ghi trong hot path giúp memory dùng được ngay và có thể báo cho người dùng biết đã lưu gì, nhưng làm tăng latency và agent phải cân giữa việc ghi memory với việc chính (https://docs.langchain.com/oss/python/concepts/memory). Bài của Anthropic thấy để model tự chọn điều đáng nhớ hiệu quả hơn ép luật cứng từ trước; luật \"chỉ ghi lỗi\" làm giảm phần lợi mà memory mang lại (https://www.anthropic.com/engineering/components-of-agent-memory).",
        },
        {
          t: "**Job nền đọc transcript** — khi hết phiên hoặc theo lịch, một job chạy async đọc transcript để trích fact mới.",
          why: "Ghi nền không thêm latency cho app và tách logic memory khỏi logic chính. Cái giá là chọn trigger và tần suất: cập nhật thưa thì thread khác chưa thấy context mới (https://docs.langchain.com/oss/python/concepts/memory). Google ADK làm việc này bằng `add_session_to_memory` cho một session đã xong, có thể gắn vào callback chạy sau agent (https://adk.dev/sessions/memory/).",
        },
        {
          t: "**Gộp và sửa memory** — job gộp note trùng, sửa note sai theo transcript, dựng hồ sơ hoặc wiki, và đẩy chi tiết xuống tầng dưới.",
          why: "Anthropic gọi bước này là consolidation (\"dreaming\"): đối chiếu note với transcript, sửa lỗi, dựng wiki và vá link gãy (https://www.anthropic.com/engineering/components-of-agent-memory). Trong một thử nghiệm của bài, phiên dùng note đã sửa đi tới đích còn phiên giữ note sai thì không. Dịch vụ memory có quản lý như Memory Bank của Google cũng trích thông tin rồi hợp nhất với memory sẵn có (https://adk.dev/sessions/memory/).",
        },
        {
          t: "**Nạp chỉ mục lúc mở phiên** — phiên mới chỉ đưa vào context một tầng nhỏ: hồ sơ ngắn hoặc chỉ mục có link xuống tầng dưới.",
          why: "Tầng trên cùng được nạp mỗi phiên nên phải giữ tương đối nhỏ; chi tiết nằm ở tầng dưới, để lại link (https://www.anthropic.com/engineering/components-of-agent-memory). Google ADK có tool `preload_memory` cho kiểu nạp sẵn này, nhưng chạy ở đầu mỗi lượt chứ không chỉ đầu phiên (https://adk.dev/sessions/memory/). Giới hạn nạp của auto memory trong Claude Code nằm ở bài CLAUDE.md, rule & auto memory; memory tool của Claude API ở bài Quản lý context cho agent tự viết.",
        },
        {
          t: "**Tìm phần còn lại khi cần** — agent gọi tool tìm trong namespace của mình, rồi chỉ đưa vài memory điểm cao nhất (top-k) vào context.",
          why: "Google ADK có tool `load_memory` để agent tự gọi khi thấy context cũ có ích, dựa trên `search_memory` của MemoryService (https://adk.dev/sessions/memory/). Cách chấm điểm nằm ở mục Đọc lại: nạp sẵn, tìm, chấm điểm, paging. Kỹ thuật embedding và chỉ mục vector thuộc bài Vector Search & ANN.",
        },
      ],
    },
    {
      title: "Bốn loại memory theo CoALA",
      intro: "Phạm vi (một thread hay nhiều thread) và tầng lưu (chỉ mục, note, transcript) nói memory nằm ở đâu. CoALA phân loại theo nội dung memory giữ.",
      table: {
        head: ["Loại", "Giữ gì", "Ví dụ ở agent"],
        rows: [
          {
            cells: ["Working", "Thông tin đang dùng cho chu kỳ quyết định hiện tại.", "Context window của lượt đang chạy."],
            why: "CoALA định nghĩa working memory là thông tin đang hoạt động, sẵn dùng cho chu kỳ quyết định hiện tại (https://arxiv.org/abs/2309.02427). Ba loại còn lại là memory dài hạn; ghi vào chúng là hành động \"learning\", đọc ra là \"retrieval\".",
          },
          {
            cells: ["Episodic", "Trải nghiệm từ các chu kỳ trước.", "Lần chạy cũ, đưa lại làm ví dụ few-shot."],
            why: "CoALA nói trải nghiệm lưu trong episodic memory có thể được truy xuất lại làm ví dụ và nền cho suy luận (https://arxiv.org/abs/2309.02427). LangChain ghi nhận cách làm phổ biến là few-shot prompting từ các lần chạy cũ (https://docs.langchain.com/oss/python/concepts/memory).",
          },
          {
            cells: ["Semantic", "Kiến thức về thế giới và về chính agent.", "Fact về người dùng: ngôn ngữ, dự án, sở thích."],
            why: "Với agent, semantic memory thường là fact về người dùng để cá nhân hoá các lần tương tác sau (https://docs.langchain.com/oss/python/concepts/memory).",
          },
          {
            cells: ["Procedural", "Cách làm việc: trọng số model, code agent, prompt.", "Luật trong system prompt được agent tự chỉnh dần."],
            why: "CoALA nói ghi vào procedural memory rủi ro hơn hẳn episodic hay semantic, vì dễ gây bug hoặc cho agent lách ý định của người thiết kế (https://arxiv.org/abs/2309.02427). LangChain nhận xét agent thường sửa prompt của chính nó hơn là sửa trọng số hay code (https://docs.langchain.com/oss/python/concepts/memory).",
          },
        ],
      },
    },
    {
      title: "Ghi trong lượt hay ghi nền",
      intro: "Hai đường ghi không loại trừ nhau; nhiều hệ dùng cả hai cho các loại fact khác nhau.",
      table: {
        head: ["Đường ghi", "Được gì", "Mất gì", "Chọn khi"],
        rows: [
          {
            cells: ["Trong lượt (hot path)", "Memory có ngay ở lượt sau; báo được người dùng.", "Thêm latency; agent vừa làm việc vừa lo ghi.", "Người dùng nói rõ \"hãy nhớ điều này\"."],
            why: "Hai ưu điểm và hai nhược điểm lấy từ docs memory của LangChain (https://docs.langchain.com/oss/python/concepts/memory). Agent phải tự quyết điều gì đáng ghi giữa lúc làm việc chính, nên chất lượng note phụ thuộc vào model.",
          },
          {
            cells: ["Nền (async)", "Không thêm latency; logic memory tách khỏi app.", "Thread khác thấy fact mới muộn; phải chọn trigger.", "Trích fact và gộp trùng từ nhiều phiên."],
            why: "Cập nhật quá thưa làm thread khác thiếu context mới, còn quyết định khi nào kích hoạt việc tạo memory là một bài toán riêng (https://docs.langchain.com/oss/python/concepts/memory). Một trigger đơn giản là cuối phiên, ví dụ callback chạy sau agent trong Google ADK (https://adk.dev/sessions/memory/).",
          },
        ],
      },
    },
    {
      title: "Đọc lại: nạp sẵn, tìm, chấm điểm, paging",
      intro: "Bốn cách đưa memory trở lại context. Chúng kết hợp được: nạp sẵn chỉ mục, phần còn lại thì tìm và chấm điểm.",
      table: {
        head: ["Cách", "Cơ chế", "Hợp khi"],
        rows: [
          {
            cells: ["Nạp sẵn", "Harness chèn hồ sơ hoặc chỉ mục vào context đầu mỗi phiên.", "Memory nhỏ, lượt nào cũng cần."],
            why: "Google ADK gọi đây là `preload_memory` và chạy nó tự động ở đầu mỗi lượt, không chỉ đầu phiên (https://adk.dev/sessions/memory/). Tầng này phải nhỏ vì nó chiếm context ở mọi lượt (https://www.anthropic.com/engineering/components-of-agent-memory).",
          },
          {
            cells: ["Agent gọi tool tìm", "Agent tự quyết lúc tìm và câu hỏi tìm.", "Memory lớn, chỉ một phần liên quan."],
            why: "Tool `load_memory` của Google ADK cho agent gọi khi thấy context cũ có ích (https://adk.dev/sessions/memory/). `InMemoryMemoryService` mặc định của ADK chỉ khớp keyword và không lưu bền, hợp để làm bản thử; Memory Bank thì tìm theo nghĩa (semantic search).",
          },
          {
            cells: ["Chấm điểm ba yếu tố", "Điểm bằng tổng độ mới, độ quan trọng và độ liên quan.", "Memory dạng dòng sự kiện dài theo thời gian."],
            why: "Generative Agents tính độ mới bằng hàm giảm mũ (hệ số 0,995) theo thời gian kể từ lần truy xuất cuối (https://arxiv.org/abs/2304.03442). Độ quan trọng do LLM chấm từ 1 tới 10 lúc tạo memory; độ liên quan là cosine similarity giữa hai embedding. Cả ba được chuẩn hoá về khoảng từ 0 tới 1 rồi cộng với trọng số bằng nhau; memory điểm cao nhất vừa context thì được đưa vào prompt.",
          },
          {
            cells: ["Paging kiểu hệ điều hành", "Agent tự gọi hàm để chuyển dữ liệu giữa context và kho ngoài.", "Hội thoại hoặc tài liệu dài hơn context window."],
            why: "MemGPT chia context thành system instructions, working context và một FIFO queue tin nhắn; ngoài context có recall storage giữ toàn bộ lịch sử và archival storage (https://arxiv.org/abs/2310.08560). Paper lấy ví dụ: tới 70% context thì hệ thống cảnh báo để model lưu điều quan trọng. Tới 100% thì đẩy ra số tin nhắn bằng khoảng 50% context và tóm tắt đệ quy; tin bị đẩy vẫn đọc lại được qua hàm.",
          },
        ],
      },
    },
    {
      title: "Hồ sơ hay collection",
      intro: "Semantic memory lưu được theo hai dạng; chọn dạng nào thì quyết định luôn cách cập nhật và cách xử lý fact mâu thuẫn.",
      table: {
        head: ["Dạng", "Là gì", "Mạnh", "Yếu"],
        rows: [
          {
            cells: ["Hồ sơ (profile)", "Một tài liệu JSON duy nhất, cập nhật liên tục.", "Đọc nhanh; một fact chỉ có một chỗ.", "Tài liệu càng lớn, cập nhật càng dễ sai."],
            why: "LangChain mô tả profile là một tài liệu JSON gồm các cặp key–value bạn chọn cho domain; khi nó lớn dần, việc cập nhật dễ lỗi (https://docs.langchain.com/oss/python/concepts/memory). Fact mới ghi đè fact cũ ngay tại chỗ, nên mâu thuẫn được xử lý lúc ghi.",
          },
          {
            cells: ["Collection", "Nhiều tài liệu nhỏ, hẹp, được thêm dần.", "Dễ sinh note; ít mất thông tin hơn.", "Sửa hoặc xoá một mục khó hơn."],
            why: "LangChain nói collection thường cho recall cao hơn ở bước sau, nhưng cập nhật hay xoá phần tử trong danh sách khó hơn (https://docs.langchain.com/oss/python/concepts/memory). Hai note mâu thuẫn có thể cùng tồn tại, nên bước gộp ở job nền phải phát hiện và chọn một.",
          },
        ],
      },
    },
    {
      title: "Memory hỏng thế nào",
      points: [
        {
          t: "**Ghi quá nhiều** — agent lưu mọi thứ thấy được thì memory thành đống file khó tìm và không giúp tiến xa hơn.",
          why: "Trong thử nghiệm của Anthropic, một model cũ ghi 413 file memory trong 225 thư mục, nhưng tiến được ít hơn model mới dùng ít file hơn hẳn (https://www.anthropic.com/engineering/components-of-agent-memory). Note là một dự đoán rằng điều đó sẽ quan trọng lần sau; ghi tràn lan nghĩa là dự đoán tệ.",
        },
        {
          t: "**Note sai vẫn được tin** — phiên sau đọc một note sai và hành động theo nó như theo một fact đã kiểm chứng.",
          why: "Bài của Anthropic ghi nhận một note sai được tin và làm theo ở phiên sau; bước gộp đối chiếu với transcript đã sửa được lỗi này (https://www.anthropic.com/engineering/components-of-agent-memory). Ghi kèm cách đã kiểm chứng luật giúp phiên sau đánh giá note còn đáng tin không.",
        },
        {
          t: "**Nhiều agent ghi đè một trang** — các agent đồng thời sửa một bảng chung làm rơi fact của nhau.",
          why: "Khi nhiều agent cùng ghi một bảng, kết quả chỉ giữ 41 trên 57 fact (72%); khi mỗi hợp đồng có trang riêng do một agent viết, kết quả giữ đủ 57 trên 57 (https://www.anthropic.com/engineering/components-of-agent-memory). Đây cùng là bài toán lost update của ghi đồng thời, nên luật đơn giản nhất là mỗi trang một người ghi.",
        },
        {
          t: "**Tóm điều khoản vào bảng chung** — điều khoản quan trọng nên được trích nguyên văn vào trang riêng, không tóm thành ô trong bảng.",
          why: "Cách sửa trong cùng thử nghiệm gồm hai luật đi cùng nhau: mỗi hợp đồng một trang do một agent viết, và trích nguyên văn điều khoản thay vì tóm vào bảng chung (https://www.anthropic.com/engineering/components-of-agent-memory).",
        },
        {
          t: "**Memory phình to** — wiki do agent dựng có thể lớn hơn chính tài liệu gốc, và để lại link trỏ tới trang không có.",
          why: "Ở một tác vụ, wiki lớn gấp 1,77 lần tài liệu nguồn (203 KB so với 115 KB); một lượt gộp thứ hai đã vá chín link trỏ tới trang không tồn tại (https://www.anthropic.com/engineering/components-of-agent-memory). Khi đó đọc wiki còn tốn hơn đọc thẳng tài liệu gốc, nên tầng tóm gọn mất lý do tồn tại.",
        },
        {
          t: "**Memory bị đầu độc** — nội dung độc hại được ghi vào memory thì tiếp tục điều khiển agent ở mọi phiên sau.",
          why: "OWASP xếp Memory & Context Poisoning là ASI06 trong danh sách rủi ro cho ứng dụng agentic, với nhận xét memory bị đầu độc định hình lại hành vi rất lâu sau lần tương tác đầu (https://genai.owasp.org/2025/12/09/owasp-top-10-for-agentic-applications-the-benchmark-for-agentic-security-in-the-age-of-autonomous-ai/). Cách phòng thuộc bài Bản đồ rủi ro agent: OWASP Agentic.",
        },
      ],
    },
    {
      title: "Tách tenant và xoá dữ liệu",
      points: [
        {
          t: "**Namespace theo tenant và user** — mọi lần ghi và tìm đều kèm namespace, để agent của user này không đọc được memory của user khác.",
          why: "LangGraph lưu mỗi memory là một tài liệu JSON dưới một namespace (như thư mục) và một key (như tên file) (https://docs.langchain.com/oss/python/concepts/memory). Đặt tenant và user vào namespace thì ranh giới nằm ở tầng lưu trữ, không phụ thuộc vào việc model có làm theo lời dặn hay không.",
        },
        {
          t: "**Xoá theo namespace** — khi người dùng yêu cầu xoá, xoá cả note, hồ sơ, wiki và transcript trong namespace của họ.",
          why: "Memory dài hạn nằm ở nhiều tầng, và job gộp sao chép fact từ transcript lên note và wiki. Chỉ xoá một tầng thì lần gộp sau có thể dựng lại fact đã xoá từ transcript. CoALA cũng ghi nhận việc sửa và xoá memory (\"unlearning\") ở agent còn ít được nghiên cứu (https://arxiv.org/abs/2309.02427).",
        },
      ],
    },
  ],
  tips: [
    {
      t: "Hỏi thiết kế memory thì trả lời bốn câu: nhớ gì, ghi lúc nào, đọc lại ra sao, ai sửa note sai.",
      why: "Bốn câu này phủ đúng các quyết định mà framework để lại cho bạn: LangGraph và Google ADK cho store và API tìm, nhưng không quyết thay chính sách ghi, gộp và quên.",
    },
    {
      t: "Nói với model memory dùng để làm gì thay vì ép quy trình ghi từng bước; vẫn giữ luật cứng ở tầng lưu trữ.",
      why: "Anthropic thấy để model tự đánh giá điều đáng nhớ hiệu quả hơn luật cố định; model cũ hơn thì cần nhắc rõ việc đọc memory và kiểm giả thuyết (https://www.anthropic.com/engineering/components-of-agent-memory). Namespace và quyền ghi là luật hệ thống, không phải lời dặn.",
    },
  ],
  cards: [
    ["Memory ngắn hạn và dài hạn khác nhau ở đâu?", "Ngắn hạn là state của một thread, lưu bằng checkpointer. Dài hạn nằm trong store theo namespace, đọc được từ thread bất kỳ."],
    ["Vì sao ghi procedural memory rủi ro nhất?", "Nó đổi chính cách agent làm việc, như prompt hay code, nên dễ gây bug hoặc cho agent lách ý người thiết kế."],
    ["Nhiều agent cùng ghi một trang memory thì hỏng gì, sửa ra sao?", "Fact của nhau bị ghi đè và rơi mất. Cho mỗi trang một người ghi và trích nguyên văn điều khoản quan trọng."],
  ],
});
