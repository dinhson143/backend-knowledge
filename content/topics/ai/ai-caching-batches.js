BK.topic({
  id: "ai-caching-batches",
  track: "ai",
  section: "ai-claude-api",
  title: "Prompt caching, batch & chi phí",
  goal: "Đặt cache breakpoint đúng chỗ, đo tỉ lệ hit và chuyển việc không gấp sang batch",
  needs: ["ai-messages-api", "caching"],
  tldr: {
    t: "**Prompt caching** dùng lại phần đầu giống hệt nhau của các request, nên rẻ và nhanh hơn. **Message Batches API** xử lý bất đồng bộ trong tối đa 24 giờ với nửa giá chuẩn.",
    why: "API lưu kết quả xử lý của prefix (tools, rồi system, rồi messages, tới block có `cache_control`) và request sau có prefix y hệt thì đọc lại thay vì tính lại (https://platform.claude.com/docs/en/build-with-claude/prompt-caching). Batch tính mọi token bằng 50% giá chuẩn, đổi lại kết quả không về ngay (https://platform.claude.com/docs/en/build-with-claude/batch-processing). Bài này nói phía app tự gọi API; Claude Code tự lo cache trong phiên của nó, xem bài Context, model & chi phí phiên.",
  },
  story: {
    problem: "App gửi cùng system prompt và tài liệu dài ở mọi request, nên trả phí và chờ xử lý lại phần giống hệt nhau.",
    idea: "Đánh dấu phần đầu ổn định để API dùng lại kết quả đã xử lý; việc không cần trả lời ngay thì gom vào batch.",
    tradeoff: "Cache đòi prefix giống từng ký tự và hết hạn nhanh; batch đổi độ trễ lấy chi phí thấp.",
  },
  diagrams: [
    {
      src: "content/svg/ai-caching-batches.svg",
      caption: "Bước 1–6 như mục Một request đi qua prompt cache (đặt breakpoint, hash prefix, tra ngược, miss thì ghi, hit thì đọc, đọc usage), bước 7–10 như mục Vòng đời một batch.",
      source: "https://platform.claude.com/docs/en/build-with-claude/prompt-caching",
    },
  ],
  sections: [
    {
      title: "Một request đi qua prompt cache",
      intro: "Prefix là toàn bộ phần đầu của request tính tới breakpoint (chỗ đánh dấu cuối phần được cache). Sáu bước dưới đây là bước 1 tới 6 trên sơ đồ.",
      flow: true,
      points: [
        {
          t: "**Đặt breakpoint** — đánh `cache_control` lên block cuối cùng của phần không đổi giữa các request.",
          why: "Cache chỉ được ghi tại breakpoint. Đặt `\"cache_control\": {\"type\": \"ephemeral\"}` ở cấp cao nhất của request thì API tự đặt breakpoint vào block cuối có thể cache và dời nó theo hội thoại; cách này không có trên Amazon Bedrock. Breakpoint nằm trên block đổi mỗi lần (timestamp, câu hỏi của user) thì mỗi request ghi một entry mới và không bao giờ hit (https://platform.claude.com/docs/en/build-with-claude/prompt-caching).",
        },
        {
          t: "**Ghép prefix theo thứ tự** — API lấy tools, rồi system, rồi messages, tới hết block có breakpoint.",
          why: "Hit đòi prefix giống 100%, kể cả chữ và ảnh, nên đổi một ký tự trong system làm mọi thứ phía sau phải xử lý lại (https://platform.claude.com/docs/en/build-with-claude/prompt-caching). Vì vậy phần ít đổi nhất (định nghĩa tool) đứng đầu, phần đổi nhiều nhất (tin nhắn mới) đứng cuối.",
        },
        {
          t: "**Tra ngược tìm entry** — API xét breakpoint rồi lùi từng block, tối đa 20 vị trí, tìm entry mà request trước đã ghi.",
          why: "Tìm thấy entry gọi là hit, không thấy là miss. Nhờ tra ngược, lượt hội thoại mới vẫn hit entry của lượt trước dù breakpoint đã dời xuống. Trên Claude API, một dãy `tool_use` liên tiếp tính là một vị trí, một dãy `tool_result` cũng vậy (https://platform.claude.com/docs/en/build-with-claude/prompt-caching). Hai request cách nhau hơn 20 block thì entry cũ nằm ngoài tầm tra, cần thêm breakpoint ở giữa.",
        },
        {
          t: "**Miss thì ghi** — API xử lý đủ prefix rồi ghi entry tại breakpoint; số token này nằm trong `cache_creation_input_tokens`.",
          why: "Ghi cache đắt hơn input thường: 1,25 lần giá input gốc với TTL 5 phút và 2 lần với TTL 1 giờ. Prompt ngắn hơn ngưỡng tối thiểu thì không được cache và API không báo lỗi; ngưỡng tuỳ model và được liệt kê trên trang docs (https://platform.claude.com/docs/en/build-with-claude/prompt-caching).",
        },
        {
          t: "**Hit thì đọc** — request có prefix giống hệt đọc lại entry, tính vào `cache_read_input_tokens`, và TTL được tính lại.",
          why: "Đọc cache chỉ bằng một phần nhỏ giá input gốc; hệ số cụ thể tuỳ model. TTL đo từ lúc request đọc hoặc ghi entry bắt đầu, và mỗi lần hit làm mới TTL mà không tốn thêm. Entry chỉ dùng được sau khi response đầu tiên bắt đầu, nên các request gửi đồng thời trước lúc đó đều miss (https://platform.claude.com/docs/en/build-with-claude/prompt-caching).",
        },
        {
          t: "**Đọc usage** — phần sau breakpoint xử lý bình thường và nằm trong `input_tokens`; response trả cả ba trường token.",
          why: "`input_tokens` chỉ là phần sau breakpoint cuối, không phải toàn bộ input. Cả `cache_creation_input_tokens` và `cache_read_input_tokens` bằng 0 nghĩa là prompt không được cache, thường vì ngắn hơn ngưỡng tối thiểu (https://platform.claude.com/docs/en/build-with-claude/prompt-caching).",
        },
      ],
    },
    {
      title: "Ví dụ: cache một tài liệu dài",
      intro: "App hỏi đáp trên một hợp đồng dài. Chỉ dẫn và hợp đồng nằm trong system, breakpoint ở block hợp đồng; câu hỏi đổi mỗi request nên nằm sau.",
      code: {
        lang: "json",
        lines: [
          "{",
          ["  \"model\": \"claude-sonnet-5-5\",", "tên model đổi theo thời gian; xem Models API"],
          "  \"max_tokens\": 1024,",
          "  \"system\": [",
          ["    { \"type\": \"text\", \"text\": \"Bạn trả lời dựa trên hợp đồng dưới đây.\" },", "không đổi giữa các request"],
          "    {",
          "      \"type\": \"text\",",
          ["      \"text\": \"<toàn văn hợp đồng>\",", "phải dài hơn ngưỡng tối thiểu của model"],
          ["      \"cache_control\": { \"type\": \"ephemeral\", \"ttl\": \"1h\" }", "bỏ ttl thì mặc định 5 phút"],
          "    }",
          "  ],",
          "  \"messages\": [",
          ["    { \"role\": \"user\", \"content\": \"Điều khoản phạt nằm ở đâu?\" }", "sau breakpoint: tính vào input_tokens"],
          "  ]",
          "}",
        ],
      },
      points: [
        {
          t: "Request đầu ghi cache nên `cache_creation_input_tokens` lớn; request sau trong TTL có `cache_read_input_tokens` lớn và `input_tokens` chỉ bằng câu hỏi.",
          why: "Cú pháp `cache_control` trên content block và trường `ttl` lấy theo docs prompt caching (https://platform.claude.com/docs/en/build-with-claude/prompt-caching). Danh sách model và tên chính xác đổi theo thời gian; kiểm tra trên trang Models overview (https://platform.claude.com/docs/en/models/overview) hoặc Models API.",
        },
      ],
    },
    {
      title: "Chọn cách đặt breakpoint",
      table: {
        head: ["Cách", "Làm gì", "Chọn khi"],
        rows: [
          {
            cells: ["Automatic: `cache_control` ở cấp request", "API tự đặt breakpoint vào block cuối và dời theo hội thoại.", "Hội thoại nhiều lượt có prefix lớn dần."],
            why: "Breakpoint tự động chiếm một trong bốn slot. Block cuối đã có `cache_control` explicit cùng TTL thì automatic không làm gì; khác TTL, hoặc đã dùng đủ bốn slot explicit, thì API trả lỗi 400 (https://platform.claude.com/docs/en/build-with-claude/prompt-caching).",
          },
          {
            cells: ["Một breakpoint explicit", "Đặt `cache_control` trên block ổn định cuối cùng.", "Đa số trường hợp: phần tĩnh đứng trước, phần đổi đứng sau."],
            why: "Docs ghi rằng trong đa số trường hợp, một breakpoint ở cuối phần tĩnh là đủ, vì mọi request sau đều đọc cùng một entry (https://platform.claude.com/docs/en/build-with-claude/prompt-caching).",
          },
          {
            cells: ["Nhiều breakpoint, tối đa 4", "Mỗi lớp có entry riêng nên đổi lớp sau không mất lớp trước.", "Các lớp đổi theo nhịp khác nhau."],
            why: "Ví dụ trong docs: tool gần như không đổi, còn context đổi hằng ngày. Bản thân breakpoint không tốn thêm phí; chỉ phần ghi và đọc cache được tính (https://platform.claude.com/docs/en/build-with-claude/prompt-caching).",
          },
        ],
      },
    },
    {
      title: "Chọn TTL",
      table: {
        head: ["TTL", "Ghi cache", "Chọn khi"],
        rows: [
          ["5 phút (mặc định)", "Đắt hơn input thường một chút.", "Prompt được dùng lại dày hơn mỗi 5 phút."],
          {
            cells: ["1 giờ: `\"ttl\": \"1h\"`", "Đắt hơn ghi 5 phút.", "Dùng lại cách nhau 5 tới 60 phút, hoặc batch có context chung."],
            why: "Trộn hai TTL trong một request thì entry TTL dài phải đứng trước entry TTL ngắn (https://platform.claude.com/docs/en/build-with-claude/prompt-caching). Batch có thể chạy lâu hơn 5 phút nên docs batch khuyên dùng TTL 1 giờ cho context chung (https://platform.claude.com/docs/en/build-with-claude/batch-processing).",
          },
        ],
      },
    },
    {
      title: "Vì sao cache trượt",
      intro: "Bảng tra theo triệu chứng. Mọi dòng đều quy về một luật: prefix tới breakpoint phải giống hệt request trước và còn trong TTL.",
      table: {
        head: ["Nguyên nhân", "Hậu quả", "Sửa"],
        rows: [
          {
            cells: ["Prompt ngắn hơn ngưỡng tối thiểu của model.", "Hai trường cache trong usage đều bằng 0.", "Gom thêm nội dung tĩnh vào prefix, hoặc bỏ cache."],
            why: "Ngưỡng tuỳ model và đổi theo thế hệ model; API xử lý không cache và không báo lỗi (https://platform.claude.com/docs/en/build-with-claude/prompt-caching).",
          },
          {
            cells: ["Timestamp hay id request nằm trước breakpoint.", "Mỗi request ghi entry mới, không bao giờ đọc.", "Dời phần đổi xuống sau breakpoint cuối."],
            why: "Block đổi theo request làm hash của prefix không bao giờ khớp (https://platform.claude.com/docs/en/build-with-claude/prompt-caching).",
          },
          {
            cells: ["Đổi định nghĩa tool.", "Mất cache cả tools, system và messages.", "Giữ danh sách và thứ tự tool cố định."],
            why: "Tools đứng đầu prefix, nên đổi tools làm hỏng mọi thứ phía sau (https://platform.claude.com/docs/en/build-with-claude/prompt-caching).",
          },
          {
            cells: ["Bật tắt web search, citations hoặc đổi `speed`.", "Mất cache system và messages; tools vẫn giữ.", "Chốt các tuỳ chọn này từ đầu hội thoại."],
            why: "Bảng invalidation trong docs liệt kê ba thay đổi này cùng một mức ảnh hưởng (https://platform.claude.com/docs/en/build-with-claude/prompt-caching).",
          },
          {
            cells: ["Đổi `tool_choice`, thêm hoặc bớt ảnh.", "Mất cache phần messages.", "Giữ cố định trong một hội thoại."],
            why: "Tools và system vẫn đọc được từ cache; chỉ phần messages phải xử lý lại (https://platform.claude.com/docs/en/build-with-claude/prompt-caching).",
          },
          {
            cells: ["Đổi tham số thinking hoặc `output_config.effort`.", "Mất cache messages; tools và system tuỳ model.", "Chọn thinking và effort một lần cho cả hội thoại."],
            why: "Cấu hình thinking được render vào prompt, nên đổi chế độ hay budget có thể làm hỏng cả system và tools (https://platform.claude.com/docs/en/build-with-claude/prompt-caching). Khái niệm effort ở bài Thinking & effort.",
          },
          {
            cells: ["Hai request cách nhau lâu hơn TTL.", "Entry hết hạn, request sau ghi lại từ đầu.", "Dùng TTL 1 giờ, hoặc giữ nhịp gọi dày hơn."],
          },
          {
            cells: ["Gửi đồng thời nhiều request cùng prefix mới.", "Mọi request đều miss và cùng ghi cache.", "Gửi một request trước, hoặc làm nóng cache trước (pre-warm) bằng `max_tokens: 0`."],
            why: "Entry chỉ có sau khi response đầu tiên bắt đầu. Request `max_tokens: 0` ghi cache rồi trả về ngay với `content` rỗng và không tính output token; nó bị từ chối khi kèm `stream: true`, extended thinking, structured output hoặc `tool_choice` ép tool (https://platform.claude.com/docs/en/build-with-claude/prompt-caching).",
          },
          {
            cells: ["Key JSON trong `tool_use` đổi thứ tự khi serialize.", "Prefix khác dù nội dung cùng nghĩa.", "Serialize với thứ tự key cố định."],
            why: "Docs nêu ví dụ Swift và Go có thể xáo thứ tự key khi chuyển sang JSON, làm hỏng cache (https://platform.claude.com/docs/en/build-with-claude/prompt-caching).",
          },
        ],
      },
    },
    {
      title: "Đo tỉ lệ hit",
      points: [
        {
          t: "**Tổng input** bằng `cache_read_input_tokens` cộng `cache_creation_input_tokens` cộng `input_tokens`.",
          why: "Với tài liệu 200 nghìn token đã cache và câu hỏi 50 token, `input_tokens` chỉ là 50 dù tổng input là 200.050 token (https://platform.claude.com/docs/en/api/rate-limits). Lấy riêng `input_tokens` làm tổng sẽ đánh giá sai cả chi phí lẫn độ lớn prompt.",
        },
        {
          t: "**Tỉ lệ hit** bằng `cache_read_input_tokens` chia tổng input; theo dõi riêng cho từng loại prompt.",
          why: "Trang Usage trong Claude Console có biểu đồ tỉ lệ token input đọc từ cache để chỉnh chiến lược cache (https://platform.claude.com/docs/en/api/rate-limits). Gộp mọi loại prompt vào một con số thì một endpoint miss liên tục sẽ bị che.",
        },
        {
          t: "Token đọc từ cache **không tính vào ITPM**, nên cache tốt còn tăng throughput thực tế trong cùng rate limit.",
          why: "ITPM (input tokens per minute) mặc định chỉ đếm `input_tokens` và `cache_creation_input_tokens`. Docs lấy ví dụ: hạn 2 triệu ITPM với tỉ lệ hit 80% xử lý được khoảng 10 triệu token input mỗi phút (https://platform.claude.com/docs/en/api/rate-limits). Lỗi 429 và retry ở bài Messages API: request, stream & lỗi.",
        },
        {
          t: "Cache không bao giờ dùng chung giữa các organization; trên Claude API còn tách theo workspace.",
          why: "Trên Google Cloud và Bedrock, cache chỉ tách theo organization (https://platform.claude.com/docs/en/build-with-claude/prompt-caching). Hai workspace gọi cùng prompt trên Claude API vì thế mỗi bên tự ghi cache riêng.",
        },
      ],
    },
    {
      title: "Vòng đời một batch",
      intro: "Batch hợp với việc không cần trả lời ngay: eval, phân loại, trích xuất hàng loạt. Bốn bước dưới đây là bước 7 tới 10 trên sơ đồ.",
      flow: true,
      points: [
        {
          t: "**Tạo batch** — gửi danh sách request tới `POST /v1/messages/batches`, mỗi request gồm `custom_id` riêng và `params` như Messages API.",
          why: "`custom_id` dài 1 tới 64 ký tự, chỉ gồm chữ, số, gạch ngang và gạch dưới. Một batch tối đa 100.000 request hoặc 256 MB, tuỳ cái nào chạm trước. API kiểm `params` bất đồng bộ và chỉ báo lỗi validation khi cả batch kết thúc (https://platform.claude.com/docs/en/build-with-claude/batch-processing).",
        },
        {
          t: "**Chờ xử lý** — batch ở trạng thái `in_progress`; gọi endpoint retrieve định kỳ (poll) tới khi `processing_status` là `ended`.",
          why: "Đa số batch xong trong dưới 1 giờ; request chưa chạy sau 24 giờ thì bị `expired`. Batch đã gửi không sửa được: muốn đổi thì gọi endpoint cancel, trạng thái qua `canceling` rồi `ended` và có thể còn kết quả của phần đã chạy (https://platform.claude.com/docs/en/build-with-claude/batch-processing).",
        },
        {
          t: "**Đọc kết quả** — stream file JSONL từ `results_url`, ghép mỗi dòng về request gốc bằng `custom_id`.",
          why: "Kết quả có thể về khác thứ tự gửi. Mỗi dòng mang một trong bốn loại: `succeeded`, `errored`, `canceled`, `expired`; ba loại sau không bị tính phí. Kết quả tải được trong 29 ngày kể từ lúc tạo batch (https://platform.claude.com/docs/en/build-with-claude/batch-processing).",
        },
        {
          t: "**Gửi lại phần hỏng** — sửa request lỗi validation, rồi gửi chúng cùng phần `expired` và lỗi server trong một batch mới.",
          why: "`errored` gồm cả request sai (`invalid_request_error`) lẫn lỗi server, và mẫu code trong docs tách hai loại này (https://platform.claude.com/docs/en/build-with-claude/batch-processing). Gửi lại nguyên request sai thì lại hỏng, còn lỗi server và `expired` thường chỉ cần gửi lại.",
        },
      ],
    },
    {
      title: "Batch: giới hạn và bẫy",
      points: [
        {
          t: "Gần như mọi request Messages API đều batch được, kể cả vision, tool use, hội thoại nhiều lượt và extended thinking.",
          why: "Mỗi request trong batch xử lý độc lập nên có thể trộn nhiều loại trong một batch. Server tool như web search, code execution cũng được hỗ trợ (https://platform.claude.com/docs/en/build-with-claude/batch-processing).",
        },
        {
          t: "Request có `stream: true`, `speed`, `fallbacks` hoặc `max_tokens: 0` bị trả lỗi validation.",
          why: "Kết quả batch về dưới dạng một file chứ không stream, và fast mode chỉ có nghĩa với gọi đồng bộ. Entry cache ghi bằng pre-warm trong batch có thể hết hạn trước khi request sau chạy. Async tools cũng không dùng được trong batch (https://platform.claude.com/docs/en/build-with-claude/batch-processing).",
        },
        {
          t: "Cache trong batch chỉ là **best-effort** (cố gắng chứ không cam kết hit); dùng TTL 1 giờ cho context chung để tăng tỉ lệ hit.",
          why: "Request trong batch chạy đồng thời và không theo thứ tự, nên tỉ lệ hit thường từ 30% tới 98% tuỳ traffic. Giảm giá của batch và của cache cộng dồn với nhau (https://platform.claude.com/docs/en/build-with-claude/batch-processing).",
        },
        {
          t: "Batch có rate limit riêng: số request mỗi phút tới endpoint và số request đang chờ trong processing queue.",
          why: "Các hạn này dùng chung cho mọi model, và batch không chịu ramp limit (https://platform.claude.com/docs/en/api/rate-limits). Batch thuộc về một workspace và có thể vượt nhẹ spend limit của workspace vì chạy đồng thời với throughput cao (https://platform.claude.com/docs/en/build-with-claude/batch-processing).",
        },
      ],
    },
    {
      title: "Đòn bẩy chi phí và độ trễ",
      intro: "Bảng so sánh các cách giảm chi phí hoặc độ trễ khi app tự gọi API. Mỗi dòng ghi cái giảm được và cái phải trả.",
      table: {
        head: ["Đòn bẩy", "Giảm", "Đánh đổi"],
        rows: [
          {
            cells: ["Prompt caching", "Chi phí và thời gian xử lý phần prefix lặp lại.", "Phải giữ prefix ổn định; ghi cache đắt hơn input thường."],
            why: "Docs ghi cache giảm đáng kể thời gian xử lý và chi phí cho prompt có phần lặp lại (https://platform.claude.com/docs/en/build-with-claude/prompt-caching). Cache này dùng lại phần xử lý prefix chứ không dùng lại câu trả lời; cache câu trả lời ở tầng gateway thuộc bài LLM Gateway: routing, fallback, quota.",
          },
          {
            cells: ["Message Batches API", "Chi phí mọi token còn 50% giá chuẩn.", "Kết quả có thể mất tới 24 giờ."],
            why: "Giảm giá áp cho input, output và các loại token đặc biệt (https://platform.claude.com/docs/en/build-with-claude/batch-processing).",
          },
          {
            cells: ["Model nhỏ và nhanh hơn", "Độ trễ và chi phí mỗi token.", "Có thể sai ở việc khó."],
            why: "Docs độ trễ khuyên chọn model hợp việc trước tiên (https://platform.claude.com/docs/en/test-and-evaluate/strengthen-guardrails/reduce-latency). Cách chọn ở bài Họ model Claude & cách chọn.",
          },
          {
            cells: ["Effort thấp hơn", "Token suy luận và độ trễ.", "Chất lượng giảm ở việc khó."],
            why: "Docs chi phí gợi ý chạy effort thấp rồi chỉ chạy lại các case hỏng ở effort cao (https://platform.claude.com/docs/en/about-claude/models/optimizing-for-cost-and-intelligence). Chi tiết ở bài Thinking & effort.",
          },
          {
            cells: ["Prompt gọn, output ngắn, đặt `max_tokens`", "Token vào, token ra và độ trễ.", "`max_tokens` có thể cắt ngang câu trả lời."],
            why: "Xin giới hạn theo số câu hay số đoạn hiệu quả hơn số từ, vì model đếm token chứ không đếm từ (https://platform.claude.com/docs/en/test-and-evaluate/strengthen-guardrails/reduce-latency).",
          },
          {
            cells: ["Streaming", "Thời gian user chờ thấy token đầu tiên.", "Không giảm tổng token nên không giảm chi phí."],
            why: "Streaming cải thiện độ phản hồi mà user cảm nhận, đo bằng TTFT (time to first token) (https://platform.claude.com/docs/en/test-and-evaluate/strengthen-guardrails/reduce-latency).",
          },
          {
            cells: ["Dọn context của agent", "Token mỗi lượt khi agent chạy dài.", "Agent mất chi tiết cũ."],
            why: "Docs chi phí liệt kê context editing và compaction như một đòn bẩy (https://platform.claude.com/docs/en/about-claude/models/optimizing-for-cost-and-intelligence). Cách làm ở bài Quản lý context cho agent tự viết.",
          },
        ],
      },
    },
  ],
  tips: [
    {
      t: "Xếp request từ ít đổi tới hay đổi: tool, chỉ dẫn, tài liệu, lịch sử, rồi tin nhắn mới sau breakpoint cuối.",
      why: "Prefix so từ đầu, nên một thay đổi ở lớp trên làm mất cache của mọi lớp dưới (https://platform.claude.com/docs/en/build-with-claude/prompt-caching).",
    },
    {
      t: "Trước khi gửi batch lớn, chạy vài request mẫu qua Messages API để bắt sớm lỗi cấu trúc request.",
      why: "Batch chỉ báo lỗi validation khi cả batch đã kết thúc, có thể sau nhiều giờ (https://platform.claude.com/docs/en/build-with-claude/batch-processing).",
    },
  ],
  cards: [
    [
      "System 5.000 token đã cache, câu hỏi 50 token, request hit. `input_tokens` là bao nhiêu?",
      "Khoảng 50. `input_tokens` chỉ đếm phần sau breakpoint; phần system nằm trong `cache_read_input_tokens`.",
    ],
    [
      "Gửi 20 request đồng thời cùng một prefix mới; cả 20 đều ghi cache. Vì sao?",
      "Entry chỉ dùng được sau khi response đầu tiên bắt đầu. Gửi một request trước, hoặc pre-warm bằng `max_tokens: 0`, rồi mới gửi phần còn lại.",
    ],
    [
      "Kết quả batch về khác thứ tự gửi. Ghép về request gốc bằng gì?",
      "Bằng `custom_id`: mỗi request đặt một giá trị riêng, và mỗi dòng kết quả mang lại đúng giá trị đó.",
    ],
  ],
});
