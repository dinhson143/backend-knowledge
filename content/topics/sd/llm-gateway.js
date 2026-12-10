BK.topic({
  id: "llm-gateway",
  track: "sd",
  section: "sd-deep",
  title: "LLM Gateway: routing, fallback, quota",
  goal: "Đặt gateway trước nhiều model: routing, fallback khi 429, hạn mức token theo tenant",
  needs: ["llm-app-architecture", "rate-limiting", "resilience"],
  tldr: {
    t: "**LLM gateway** là một điểm vào cho mọi lời gọi model: xác định tenant, trừ **hạn mức tính bằng token**, chọn backend, chuyển sang backend kế khi gặp 429/529, rồi ghi usage theo tenant.",
    why: "Provider cấp quota theo token mỗi phút (TPM, tokens per minute) cho cả tổ chức hoặc cả deployment, nên một app gọi thẳng có thể dùng hết phần của app khác (https://learn.microsoft.com/en-us/azure/api-management/genai-gateway-capabilities). Gateway là nơi duy nhất thấy mọi request, nên đặt hạn mức, fallback và đo chi phí ở đó thì không phải sửa từng app.",
  },
  story: {
    problem: "Ba team dùng chung một key provider; batch job dùng hết TPM, chatbot nhận 429, không ai biết team nào tốn bao nhiêu.",
    idea: "Đặt gateway trước mọi model: hạn mức token theo tenant, fallback sang deployment khác, ghi số token theo từng tenant.",
    tradeoff: "Thêm một chặng mạng (hop) và một điểm hỏng chung; semantic cache có thể trả câu trả lời sai cho câu hỏi gần giống.",
  },
  diagrams: [
    {
      src: "content/svg/llm-gateway.svg",
      caption: "Sáu bước đánh số như mục Một request đi qua gateway: xác thực và xác định tenant, trừ hạn mức token, tra cache, router chọn backend, chuyển backend khi gặp 429/529 (nét đứt), stream về và ghi usage theo tenant.",
      source: "https://learn.microsoft.com/en-us/azure/architecture/ai-ml/guide/generative-ai-gateway-multiple-models",
    },
  ],
  sections: [
    {
      title: "Một request đi qua gateway",
      intro: "Sáu bước, đánh số như hình. Bước 2 và 3 có thể trả lời ngay mà không gọi model; bước 5 là chỗ fallback.",
      flow: true,
      points: [
        {
          t: "**Xác thực, xác định tenant** — app gọi một endpoint chung bằng key của gateway; gateway tra key đó ra tenant và model alias.",
          why: "Key thật của provider chỉ nằm ở gateway; Azure API Management khuyên gateway dùng managed identity để xác thực với model trên Azure, không cần API key (https://learn.microsoft.com/en-us/azure/api-management/genai-gateway-capabilities). Không có gateway thì log của provider không phân biệt được các client dùng chung một danh tính, nên không tính được chi phí theo team (https://learn.microsoft.com/en-us/azure/architecture/ai-ml/guide/generative-ai-gateway-multiple-models). Model alias là tên logic mà app gọi; gateway dịch nó sang deployment thật, nên đổi model không phải sửa app.",
        },
        {
          t: "**Trừ hạn mức token** — gateway ước lượng token của prompt rồi trừ vào bucket của tenant; hết thì trả 429, không gọi model.",
          why: "Hạn mức đếm bằng token chứ không bằng request, vì hai request có thể chênh nhau rất nhiều token. Policy `llm-token-limit` của Azure API Management đặt TPM, quota theo giờ, ngày hay tháng, hoặc cả hai, trên một counter key bất kỳ; vượt TPM trả 429, vượt quota trả 403 (https://learn.microsoft.com/en-us/azure/api-management/llm-token-limit-policy). Thuật toán bucket được giải thích trong bài Rate Limiting; cách chia công bằng giữa các tenant nằm trong bài Noisy Neighbor & Tenant Quota.",
        },
        {
          t: "**Tra cache** — key cache gồm tenant và prompt; hit thì trả ngay, không tốn token của model.",
          why: "Thiếu tenant trong key thì user này nhận câu trả lời sinh cho user khác. Azure API Management dùng phần tử `vary-by` để chia cache theo user hoặc nhóm user (https://learn.microsoft.com/en-us/azure/api-management/llm-semantic-cache-lookup-policy). Chọn exact hay semantic xem mục Cache: exact và semantic.",
        },
        {
          t: "**Chọn backend** — router chọn deployment theo ưu tiên và weight, bỏ qua backend đang ngắt circuit.",
          why: "Backend pool của Azure API Management hỗ trợ round-robin, weighted và priority; nhóm ưu tiên thấp hơn chỉ được dùng khi mọi backend nhóm cao hơn đã ngắt circuit (https://learn.microsoft.com/en-us/azure/api-management/backends). Nhờ vậy gateway dùng hết capacity đã mua trước, rồi mới tràn sang deployment trả theo lượt dùng, gọi là spillover (https://learn.microsoft.com/en-us/azure/architecture/ai-ml/guide/generative-ai-gateway-multiple-models).",
        },
        {
          t: "**Gọi model, fallback khi quá tải** — gặp 429, 529 hoặc 5xx thì ngắt circuit backend đó theo `retry-after`, rồi chuyển sang backend kế.",
          why: "Azure khuyên không gọi liên tục vào endpoint đang trả 429, mà ngắt circuit trong khoảng `Retry-After` mà response báo (https://learn.microsoft.com/en-us/azure/architecture/ai-ml/guide/generative-ai-gateway-multiple-models). Circuit breaker của Azure API Management chỉ chặn các request sau và trả 503 khi đang ngắt (https://learn.microsoft.com/en-us/azure/api-management/backends). Gửi lại chính request đang lỗi sang backend kế là logic gateway phải tự làm, như model router của Microsoft Foundry làm với lỗi retry được (https://learn.microsoft.com/en-us/azure/foundry/openai/concepts/model-router). Các trạng thái của circuit xem bài Timeout, Retry & Circuit Breaker.",
        },
        {
          t: "**Stream về và ghi usage** — chuyển tiếp từng event SSE ngay khi nhận; stream xong thì ghi số token thật theo tenant.",
          why: "Policy hay bước log nào cần đọc cả body sẽ buffer toàn bộ response, nên user phải chờ hết mới thấy chữ. Vì vậy Azure API Management khuyên tắt `buffer-response` và không log body cho API dùng SSE (https://learn.microsoft.com/en-us/azure/api-management/how-to-server-sent-events). Với Claude, `usage` trong event `message_delta` là số cộng dồn, nên event `message_delta` cuối cho tổng token output (https://platform.claude.com/docs/en/build-with-claude/streaming). Gateway dùng số thật này để chỉnh lại phần đã ước lượng ở bước 2.",
        },
      ],
    },
    {
      title: "Chọn cách routing",
      intro: "Các cách này kết hợp được với nhau, ví dụ priority giữa các nhóm và weight trong một nhóm.",
      table: {
        head: ["Cách", "Làm gì", "Chọn khi"],
        rows: [
          {
            cells: ["Priority và spillover", "Dùng hết deployment ưu tiên 1, hết mới sang ưu tiên 2.", "Đã mua capacity cố định và muốn dùng hết trước."],
            why: "Azure gợi ý mua capacity cố định hơi thiếu so với nhu cầu rồi đặt thêm một deployment trả theo lượt dùng để nhận phần tràn, nhằm không lãng phí capacity bỏ trống (https://learn.microsoft.com/en-us/azure/architecture/ai-ml/guide/generative-ai-gateway-multiple-models).",
          },
          {
            cells: ["Weighted", "Chia request giữa các backend theo tỉ lệ weight.", "Thử model mới trên một phần nhỏ traffic, hoặc chuyển blue-green."],
            why: "Azure API Management nêu weighted cho các tình huống như blue-green deployment (https://learn.microsoft.com/en-us/azure/api-management/backends). Đặt weight nhỏ cho model mới giới hạn số user gặp lỗi nếu model đó trả lời kém.",
          },
          {
            cells: ["Theo task hoặc độ khó", "Prompt dễ sang model nhỏ, prompt khó sang model lớn.", "Nhiều loại việc với yêu cầu chất lượng và chi phí khác nhau."],
            why: "Model router của Microsoft Foundry là một model được huấn luyện để chấm độ khó của từng request rồi chọn model, với ba chế độ Balanced, Quality và Cost. Field `model` trong response cho biết model nào đã trả lời (https://learn.microsoft.com/en-us/azure/foundry/openai/concepts/model-router). Context window thực tế là cái nhỏ nhất trong nhóm model, nên prompt dài có thể lỗi khi rơi vào model nhỏ.",
          },
          {
            cells: ["Session affinity", "Giữ một cuộc hội thoại ở cùng một backend.", "API giữ trạng thái phía server, hoặc muốn trúng prompt cache."],
            why: "Với API có trạng thái, Azure khuyên trả 429 cho client đã gắn với backend thay vì chuyển nó sang backend không có lịch sử hội thoại (https://learn.microsoft.com/en-us/azure/architecture/ai-ml/guide/generative-ai-gateway-multiple-models). Model router dùng session affinity để giữ cuộc hội thoại ở một model, nhờ đó prompt cache tiếp tục hit.",
          },
        ],
      },
      points: [
        {
          t: "**Đổi model là đổi hành vi** — fallback sang model khác thì prompt, tool schema và chất lượng có thể khác, nên chạy bộ eval trước khi bật.",
          why: "Azure nhắc gateway nhiều region phải trỏ tới cùng model và cùng version ở mọi backend (https://learn.microsoft.com/en-us/azure/architecture/ai-ml/guide/generative-ai-gateway-multiple-models). Unified model API (preview) của Azure API Management tự dịch format giữa các provider (https://learn.microsoft.com/en-us/azure/api-management/genai-gateway-capabilities), nhưng dịch format không làm hai model trả lời giống nhau. Cách đo xem bài Eval & tracing cho app LLM.",
        },
      ],
    },
    {
      title: "Lỗi từ provider: gateway làm gì",
      intro: "Lấy Claude API làm ví dụ; provider khác có mã riêng nhưng cùng ý. Phân biệt đúng loại lỗi thì mới biết nên chờ, chuyển backend hay dừng hẳn.",
      table: {
        head: ["Tín hiệu", "Nghĩa", "Gateway nên"],
        rows: [
          {
            cells: ["429 `rate_limit_error` có `retry-after`", "Vượt RPM, ITPM hoặc OTPM, hoặc traffic tăng quá nhanh.", "Ngắt circuit backend đó đúng số giây báo về, chuyển backend kế."],
            why: "Claude API giới hạn số request (RPM), token input (ITPM) và token output (OTPM) mỗi phút, đo bằng token bucket. Traffic tăng quá nhanh cũng nhận 429 với `error_code` là `ramp_limit_exceeded` dù chưa chạm hạn mức (https://platform.claude.com/docs/en/api/rate-limits).",
          },
          {
            cells: ["429 không có `retry-after`", "Chạm spend cap, mức chi tối đa mỗi tháng; `error_code` là `enforced_spend_limit_reached`.", "Không retry; báo người vận hành, chuyển hẳn sang provider khác nếu có."],
            why: "Lỗi này cùng type `rate_limit_error` nhưng retry, kể cả retry tự động của SDK, đều thất bại tới khi tháng mới bắt đầu (https://platform.claude.com/docs/en/api/rate-limits). Gateway phải đọc `error.details.error_code`, không chỉ đọc mã 429.",
          },
          {
            cells: ["529 `overloaded_error`", "API đang quá tải do traffic chung của mọi khách hàng.", "Retry có backoff, hoặc chuyển sang backend khác."],
            why: "Không có `retry-after` thì SDK chờ theo exponential backoff từ 0,5 tới 8 giây; SDK retry lỗi kết nối, timeout, 408, 409, 429 và mọi mã từ 500 trở lên (https://platform.claude.com/docs/en/api/errors).",
          },
          {
            cells: ["`x-should-retry: false`", "Provider báo rằng gửi lại cũng không giúp gì.", "Không retry; trả lỗi kèm request ID để tra cứu."],
            why: "Header `x-should-retry` có thì SDK làm theo nó, kể cả với 500 `api_error` (https://platform.claude.com/docs/en/api/errors). Gateway tự viết cũng nên tôn trọng header này để không tạo thêm tải vô ích.",
          },
          {
            cells: ["Event `error` giữa stream", "Lỗi đến sau khi đã trả 200 và một phần chữ.", "Không fallback ngầm; gửi lỗi cho client xử lý."],
            why: "Stream có thể nhận `overloaded_error` sau khi response đã bắt đầu, và SDK không retry lỗi trong stream (https://platform.claude.com/docs/en/api/errors). Từ đó bài này suy ra: client đã thấy một phần câu trả lời, nên gọi model khác sẽ ghép hai câu trả lời không khớp; fallback chỉ an toàn trước byte đầu tiên.",
          },
          {
            cells: ["400 `invalid_request_error`", "Request sai format, hoặc chạm spend limit do bạn tự đặt.", "Không retry; gửi lại đúng request đó vẫn lỗi."],
            why: "Claude API cũng trả 400 khi usage chạm spend limit do tổ chức hoặc workspace tự đặt (https://platform.claude.com/docs/en/api/errors). Fallback sang backend cùng provider cho lỗi format chỉ nhận thêm một lỗi.",
          },
        ],
      },
    },
    {
      title: "Hạn mức token: chỗ dễ sai",
      points: [
        {
          t: "**Ước lượng trước, chỉnh sau** — token output chỉ biết khi model trả xong, nên nhiều request đồng thời có thể vượt hạn mức tạm thời.",
          why: "Azure API Management ghi rõ: request gần như cùng lúc có thể vượt hạn mức, và chỉ bị chặn từ request sau khi response cho thấy đã vượt. Khi stream, cả token prompt lẫn token output đều là số ước lượng (https://learn.microsoft.com/en-us/azure/api-management/llm-token-limit-policy).",
        },
        {
          t: "**Mỗi gateway đếm riêng** — counter của từng instance hay từng region không tự cộng dồn với nhau.",
          why: "Policy `llm-token-limit` đếm độc lập tại mỗi gateway, kể cả gateway theo region, và không gộp số đếm của cả instance (https://learn.microsoft.com/en-us/azure/api-management/llm-token-limit-policy). Cần con số toàn cục chính xác thì đặt counter ở store chung, đổi lại mỗi request thêm một round-trip; cách làm xem bài Rate Limiting.",
        },
        {
          t: "**Đếm khớp với cách provider đếm** — Claude không tính token đọc từ prompt cache vào ITPM.",
          why: "Chỉ `input_tokens` và `cache_creation_input_tokens` tính vào ITPM; OTPM đếm token output thật, không theo `max_tokens` (https://platform.claude.com/docs/en/api/rate-limits). Gateway đếm theo tổng token input thì chặn tenant sớm hơn mức provider thật sự chặn.",
        },
        {
          t: "**Rate và quota là hai lớp** — TPM chặn burst trong từng phút; quota theo tháng chặn tổng chi phí của tenant.",
          why: "Trong Azure API Management, `token-quota-period` là cửa sổ cố định, bắt đầu từ mốc giờ UTC được làm tròn theo đơn vị đã chọn (https://learn.microsoft.com/en-us/azure/api-management/llm-token-limit-policy). Tenant đều đặn có thể không bao giờ chạm TPM mà vẫn dùng hết ngân sách tháng.",
        },
      ],
    },
    {
      title: "Cache: exact và semantic",
      intro: "Hai loại cache ở gateway trả lại câu trả lời cũ; prompt caching của provider thì không. Nhầm ba loại này dẫn tới chọn sai chỗ tiết kiệm.",
      table: {
        head: ["Loại", "Hit khi", "Rủi ro"],
        rows: [
          {
            cells: ["Exact", "Model, tham số và prompt đã chuẩn hoá giống hệt nhau.", "Ít hit, vì người dùng hiếm khi gõ trùng hoàn toàn."],
            why: "Key là hash của toàn bộ request đã chuẩn hoá, giống mọi response cache khác (xem bài Caching). Quên đưa model hay temperature vào key thì đổi cấu hình rồi mà vẫn trả câu trả lời của cấu hình cũ.",
          },
          {
            cells: ["Semantic", "Embedding của prompt đủ gần một prompt đã cache.", "Có thể trả câu trả lời sai, cũ hoặc không an toàn."],
            why: "Azure API Management cảnh báo đúng ba rủi ro này. `score-threshold` đi từ 0.0 tới 1.0, giá trị thấp hơn đòi prompt giống hơn mới hit; nên bắt đầu khoảng 0.05, trên 0.2 dễ trả nhầm (https://learn.microsoft.com/en-us/azure/api-management/llm-semantic-cache-lookup-policy).",
          },
          {
            cells: ["Prompt caching của provider", "Phần đầu prompt khớp 100% với request trước.", "Không trả câu trả lời cũ; model vẫn sinh output mới."],
            why: "Provider chỉ dùng lại phần xử lý input, nên kết quả vẫn đúng với câu hỏi mới; chi tiết xem bài LLM Apps: RAG & Serving.",
          },
        ],
      },
      points: [
        {
          t: "**Semantic cache cho câu ổn định** — hợp FAQ công khai; tắt cho câu trả lời phụ thuộc user, thời gian hay dữ liệu riêng.",
          why: "Câu \"đơn của tôi đâu\" từ hai user có embedding gần như trùng nhưng đáp án khác nhau. Azure khuyên chia cache bằng `vary-by` theo user, và đặt rate limit ngay sau bước tra cache để backend không bị dồn tải khi cache sập (https://learn.microsoft.com/en-us/azure/api-management/llm-semantic-cache-lookup-policy).",
        },
      ],
    },
  ],
  tips: [
    {
      t: "Khi được hỏi \"provider trả 429 thì sao\", tách rate limit, spend cap và quá tải, rồi nói cách xử lý từng loại.",
      why: "Ba loại cần ba cách: chờ đúng `retry-after`, dừng hẳn, hoặc backoff rồi chuyển backend. Retry mù với spend cap chỉ tốn thêm request mà không bao giờ thành công (https://platform.claude.com/docs/en/api/rate-limits).",
    },
    {
      t: "Vẽ gateway là service stateless nhiều instance; counter và cache đặt ở store chung để gateway không thành điểm hỏng duy nhất.",
      why: "Gateway nằm trên đường đi của mọi lời gọi model, nên nó sập là mọi tính năng AI sập. Azure API Management cũng scale gateway bằng cách thêm scale unit và gateway ở nhiều region (https://learn.microsoft.com/en-us/azure/api-management/genai-gateway-capabilities).",
    },
  ],
  cards: [
    [
      "Vì sao hạn mức cho app LLM đếm bằng token chứ không bằng request?",
      "Provider cấp quota bằng token mỗi phút, và một request dài tốn token gấp nhiều lần request ngắn, nên đếm request không bảo vệ được quota chung.",
    ],
    [
      "Khi nào gateway được chuyển sang backend khác cho cùng một request?",
      "Trước khi gửi byte đầu tiên cho client. Lỗi giữa stream thì báo cho client, vì ghép hai câu trả lời từ hai model sẽ không khớp.",
    ],
    [
      "Giảm `score-threshold` của semantic cache trong Azure API Management thì sao?",
      "Prompt phải giống hơn mới hit: ít hit hơn nhưng ít trả nhầm hơn. Azure gợi ý bắt đầu khoảng 0.05.",
    ],
  ],
});
