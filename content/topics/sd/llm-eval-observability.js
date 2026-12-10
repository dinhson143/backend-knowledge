BK.topic({
  id: "llm-eval-observability",
  track: "sd",
  section: "sd-deep",
  title: "Eval & tracing cho app LLM",
  goal: "Dựng eval set và trace cho app LLM để biết một thay đổi prompt hay model có làm hỏng gì",
  needs: ["llm-app-architecture", "search-relevance-eval", "distributed-tracing"],
  tldr: {
    t: "Output của LLM không cố định nên không test bằng assert thường. Dựng **eval set** từ lỗi thật, chấm bằng **grader** và chặn trong CI; ở production, ghi **trace** để tìm ca lỗi mới.",
    why: "Eval set là bộ ca kiểm thử; grader là code, model hoặc người chấm output. Cùng một prompt thường cho kết quả khác nhau, nên Microsoft khuyên đặt một khoảng mục tiêu thay vì một con số duy nhất khi chấm (https://learn.microsoft.com/en-us/azure/architecture/ai-ml/guide/rag/rag-llm-evaluation-phase). Eval chạy offline nên bắt lỗi trước khi user gặp; trace production cho biết user thật hỏi gì, để eval set không lệch khỏi thực tế (https://www.anthropic.com/engineering/demystifying-evals-for-ai-agents). Trace nên ghi theo chuẩn OpenTelemetry GenAI, chi tiết ở mục bên dưới.",
  },
  story: {
    problem: "Team sửa prompt cho bot trả lời ngắn hơn; tuần sau mới biết nửa số câu trả lời mất phần chính sách hoàn tiền.",
    idea: "Giữ bộ ca kiểm thử lấy từ lỗi thật, chạy lại mỗi lần đổi prompt hay model, chỉ deploy khi điểm không tụt.",
    tradeoff: "Phải nuôi eval set liên tục, trả thêm lượt gọi model cho LLM judge, và trace có prompt là dữ liệu nhạy cảm.",
  },
  diagrams: [
    {
      src: "content/svg/llm-eval-observability.svg",
      caption: "Sáu bước đánh số như mục Vòng eval từ trace tới deploy: app ghi trace, chọn ca lỗi vào eval set, chạy lại khi có thay đổi, grader chấm, cổng CI so với baseline, qua cổng mới deploy.",
      source: "https://platform.claude.com/docs/en/test-and-evaluate/develop-tests",
    },
  ],
  sections: [
    {
      title: "Vòng eval từ trace tới deploy",
      intro: "Sáu bước nối thành vòng: trace production nuôi eval set, eval set chặn thay đổi xấu trước khi deploy. Bước 5 là chỗ chặn.",
      flow: true,
      points: [
        {
          t: "**Ghi trace mỗi request** — app tạo span cho mỗi lần gọi model, retrieval và chạy tool, kèm số token và lý do dừng.",
          why: "Chuẩn OpenTelemetry GenAI đặt tên span gọi model là `{gen_ai.operation.name} {gen_ai.request.model}`, ví dụ `chat claude-opus-5-5`, với `gen_ai.usage.input_tokens`, `gen_ai.usage.output_tokens` và `gen_ai.response.finish_reasons` (https://github.com/open-telemetry/semantic-conventions-genai/blob/main/docs/gen-ai/client-inference.md). Không có trace thì khi user báo \"bot trả lời sai\", bạn không biết lỗi do retrieval lấy sai đoạn hay do model đọc sai.",
        },
        {
          t: "**Chọn ca vào eval set** — lấy request bị user chê, request lỗi và các edge case từ trace, ghi input cùng tiêu chí thế nào là đạt.",
          why: "Anthropic gọi mỗi ca là một task, tức một bài test có input và tiêu chí thành công rõ ràng, và nói 20–50 task đơn giản lấy từ lỗi thật đã là khởi đầu tốt (https://www.anthropic.com/engineering/demystifying-evals-for-ai-agents). Eval set phải giống phân bố câu hỏi thật và có cả edge case (https://platform.claude.com/docs/en/test-and-evaluate/develop-tests); nếu chỉ gồm câu dễ, eval luôn xanh mà không nói được gì.",
        },
        {
          t: "**Chạy lại khi có thay đổi** — đổi prompt, model, cách chunk hay tool đều chạy lại cả eval set, mỗi ca vài lần.",
          why: "Mỗi lần chạy một task là một trial; vì output thay đổi giữa các lần chạy nên một trial không đủ để kết luận (https://www.anthropic.com/engineering/demystifying-evals-for-ai-agents). Microsoft khuyên tự động lưu tham số của mỗi lần thử cùng kết quả, để biết thay đổi nào làm điểm tăng hay giảm (https://learn.microsoft.com/en-us/azure/architecture/ai-ml/guide/rag/rag-llm-evaluation-phase).",
        },
        {
          t: "**Chấm bằng grader** — dùng code khi kiểm được bằng luật, LLM judge khi cần phán đoán, và người để kiểm lại judge.",
          why: "LLM judge là một model đọc câu trả lời và chấm theo tiêu chí cho trước. Tài liệu Anthropic khuyên chọn cách chấm nhanh, ổn định và mở rộng được nhất; con người chấm tốt nhất nhưng chậm và tốn, nên tránh khi có thể (https://platform.claude.com/docs/en/test-and-evaluate/develop-tests). Chi tiết từng loại ở bảng Chọn grader bên dưới.",
        },
        {
          t: "**Cổng CI so với baseline** — baseline là điểm của bản đang chạy; thay đổi chỉ được merge khi điểm không thấp hơn baseline quá ngưỡng đã đặt.",
          why: "Regression eval hỏi \"agent còn làm được mọi việc cũ không\" và nên giữ gần 100% đạt. Capability eval đo việc mới, bắt đầu ở điểm thấp để team có chỗ cải thiện (https://www.anthropic.com/engineering/demystifying-evals-for-ai-agents). Vì output dao động, ngưỡng nên là một khoảng chấp nhận được chứ không phải đúng bằng điểm cũ (https://learn.microsoft.com/en-us/azure/architecture/ai-ml/guide/rag/rag-llm-evaluation-phase).",
        },
        {
          t: "**Deploy rồi theo dõi** — sau khi deploy, trace mới cho thấy ca lỗi mà eval set chưa có, và vòng quay lại bước 1.",
          why: "Theo dõi production thấy cách user thật dùng nhưng chỉ phản ứng sau khi user đã gặp lỗi. Eval offline không ảnh hưởng user nhưng tạo cảm giác an toàn giả nếu lệch khỏi cách dùng thật (https://www.anthropic.com/engineering/demystifying-evals-for-ai-agents). Hai thứ bù cho nhau, nên eval set phải được bổ sung liên tục; Microsoft cũng nhắc tài liệu và câu hỏi của khách đổi theo thời gian (https://learn.microsoft.com/en-us/azure/architecture/ai-ml/guide/rag/rag-llm-evaluation-phase).",
        },
      ],
    },
    {
      title: "Chọn grader",
      intro: "Grader là phần logic chấm một khía cạnh của output. Một ca có thể dùng nhiều grader cùng lúc.",
      table: {
        head: ["Grader", "Ví dụ", "Mạnh", "Yếu"],
        rows: [
          {
            cells: ["Code", "So khớp chính xác, kiểm chuỗi có mặt, parse JSON.", "Nhanh nhất, ổn định nhất, chạy được hàng nghìn ca.", "Không chấm được câu trả lời đúng ý mà khác chữ."],
            why: "Tài liệu ví dụ exact match `output == golden_answer` và string match `key_phrase in output` (https://platform.claude.com/docs/en/test-and-evaluate/develop-tests). Hãy đặt câu hỏi sao cho chấm được bằng code khi có thể, ví dụ bắt model trả nhãn trong danh sách cố định.",
          },
          {
            cells: ["LLM judge", "Model khác đọc câu trả lời và rubric, trả `correct`/`incorrect` hoặc điểm 1–5.", "Nhanh, linh hoạt, chấm được giọng văn, độ đầy đủ, groundedness.", "Có thể chấm sai theo cách khó thấy; phải kiểm lại trước khi tin."],
            why: "Tài liệu khuyên ba điều: rubric (bảng tiêu chí chấm) chi tiết và rõ, bắt judge trả kết quả cụ thể như nhãn hay thang điểm, cho judge suy luận trước khi chấm. Nên dùng model khác với model sinh câu trả lời (https://platform.claude.com/docs/en/test-and-evaluate/develop-tests).",
          },
          {
            cells: ["Người", "Chuyên gia nghiệp vụ chấm một mẫu nhỏ.", "Linh hoạt và chất lượng cao nhất.", "Chậm, tốn, không chạy được trong mỗi lần CI."],
            why: "Vai trò chính của người là hiệu chỉnh: LLM judge cần được đối chiếu sát với chuyên gia (https://www.anthropic.com/engineering/demystifying-evals-for-ai-agents). Tài liệu cũng khuyên ưu tiên số lượng: nhiều ca chấm tự động hơi kém chính xác vẫn tốt hơn ít ca chấm tay (https://platform.claude.com/docs/en/test-and-evaluate/develop-tests).",
          },
        ],
      },
    },
    {
      title: "Chấm retrieval và câu trả lời riêng",
      intro: "Điểm thấp có thể do lấy sai tài liệu hoặc do model dùng sai tài liệu đúng. Metric chấm riêng phần retrieval có trong bài Search Relevance & Ranking Metrics.",
      table: {
        head: ["Metric", "Đo gì", "Điểm thấp thì xem"],
        rows: [
          {
            cells: ["Groundedness", "Câu trả lời chỉ dựa trên context được đưa vào, không thêm thông tin ngoài.", "Thiếu dữ liệu, chunk chưa hợp, hoặc prompt."],
            why: "Còn gọi là faithfulness. Groundedness thấp nghĩa là model có thể đang bịa (https://learn.microsoft.com/en-us/azure/architecture/ai-ml/guide/rag/rag-llm-evaluation-phase).",
          },
          {
            cells: ["Completeness", "Câu trả lời đáp đủ mọi phần của câu hỏi.", "Embedding model, cách chunk, cỡ chunk."],
            why: "Microsoft gợi ý dùng LLM tách ý định của câu hỏi, hỏi từng tài liệu có trả lời được ý đó không, lấy tỷ lệ \"có\" rồi bình phương để làm lỗi nổi rõ (https://learn.microsoft.com/en-us/azure/architecture/ai-ml/guide/rag/rag-llm-evaluation-phase).",
          },
          {
            cells: ["Utilization", "Bao nhiêu chunk được đưa vào thực sự góp vào câu trả lời.", "Top-k quá lớn nếu completeness vẫn cao."],
            why: "Đọc cùng completeness: completeness cao mà utilization thấp nghĩa là trả về nhiều chunk thừa, nên giảm top-k (https://learn.microsoft.com/en-us/azure/architecture/ai-ml/guide/rag/rag-llm-evaluation-phase).",
          },
          {
            cells: ["Relevance", "Câu trả lời đúng trọng tâm câu hỏi.", "Chunk có liên quan không, rồi mới tới prompt."],
            why: "Nếu chunk liên quan đã được trả về mà relevance vẫn thấp thì lỗi nằm ở prompt (https://learn.microsoft.com/en-us/azure/architecture/ai-ml/guide/rag/rag-llm-evaluation-phase).",
          },
          {
            cells: ["Correctness", "Câu trả lời đúng sự thật.", "Tài liệu nguồn có sai không, rồi tới prompt."],
            why: "Groundedness cao mà correctness thấp nghĩa là model dựa đúng tài liệu nhưng suy luận sai, ví dụ ghép hai ý rời trong context thành một kết luận sai (https://learn.microsoft.com/en-us/azure/architecture/ai-ml/guide/rag/rag-llm-evaluation-phase).",
          },
        ],
      },
    },
    {
      title: "Trace một request LLM theo OpenTelemetry",
      intro: "Semantic conventions GenAI của OpenTelemetry còn ở trạng thái Development, tên thuộc tính có thể đổi. Khái niệm span, context và sampling có trong bài Distributed Tracing chuyên sâu.",
      table: {
        head: ["Span", "Tên span", "Thuộc tính đáng ghi"],
        rows: [
          {
            cells: ["Gọi model", "`chat claude-opus-5-5`, kind `CLIENT`.", "`gen_ai.provider.name`, `gen_ai.request.model`, token vào và ra, `gen_ai.response.finish_reasons`."],
            why: "`gen_ai.operation.name` và `gen_ai.provider.name` là bắt buộc. Request stream thì ghi thêm `gen_ai.response.time_to_first_chunk`, thời gian tới chunk output đầu tiên (https://github.com/open-telemetry/semantic-conventions-genai/blob/main/docs/gen-ai/client-inference.md).",
          },
          {
            cells: ["Retrieval", "`retrieval`, kind `INTERNAL`.", "Câu query và tài liệu lấy về, chỉ ghi khi chủ động bật (opt-in)."],
            why: "`gen_ai.retrieval.query.text` và `gen_ai.retrieval.documents` đều là Opt-In vì có thể chứa thông tin nhạy cảm (https://github.com/open-telemetry/semantic-conventions-genai/blob/main/docs/gen-ai/retrieval.md). Mỗi tài liệu nên có `id` và `score`; có chúng thì đối chiếu được với chấm retrieval ở mục trên.",
          },
          {
            cells: ["Chạy tool", "`execute_tool {tên tool}`, kind `INTERNAL`.", "`gen_ai.tool.name`, `gen_ai.tool.call.id`; tham số và kết quả chỉ khi opt-in."],
            why: "`gen_ai.tool.call.id` là id do model cấp cho lần gọi đó, nên nối được span tool với khối yêu cầu gọi tool trong output của model (https://github.com/open-telemetry/semantic-conventions-genai/blob/main/docs/gen-ai/execute-tool.md). Vòng lặp gọi tool xem bài LLM Agent: tool use và vòng lặp.",
          },
        ],
      },
    },
    {
      title: "Metric và sampling cho trace LLM",
      points: [
        {
          t: "**Metric latency phía client** — thời gian cả lần gọi model và thời gian tới chunk đầu tiên là histogram tính bằng giây.",
          why: "Tên là `gen_ai.client.inference.duration` và `gen_ai.client.inference.time_to_first_chunk`; metric thứ hai chỉ ghi cho request stream (https://github.com/open-telemetry/semantic-conventions-genai/blob/main/docs/gen-ai/client-inference.md). Label của hai metric này vẫn theo luật cardinality trong bài Observability: log, metric, trace, tức là không gắn user id hay nội dung prompt.",
        },
        {
          t: "**Giữ trace có ích cho eval** — trace lỗi, chậm hay bị user chê là nguồn ca mới, nên quyết định giữ hay bỏ ở cuối trace.",
          why: "Quyết định giữ trace sau khi đã thấy cả trace là tail sampling ở collector, xem bài Distributed Tracing chuyên sâu. Nếu sample ngẫu nhiên ở đầu request, phần lớn ca lỗi hiếm sẽ bị bỏ trước khi kịp vào eval set.",
        },
      ],
    },
    {
      title: "Prompt trong trace là dữ liệu nhạy cảm",
      points: [
        {
          t: "**Mặc định không ghi nội dung** — prompt, input của user và output của model chỉ vào trace khi bạn chủ động bật (opt-in).",
          why: "Spec nói các nội dung này nhạy cảm và thường lớn; instrumentation không nên ghi mặc định nhưng nên có tuỳ chọn bật. Biến môi trường `OTEL_INSTRUMENTATION_GENAI_CAPTURE_CONTENT` mặc định là `NO_CONTENT`, các giá trị khác là `SPAN_ONLY`, `EVENT_ONLY`, `SPAN_AND_EVENT` (https://github.com/open-telemetry/semantic-conventions-genai/blob/main/docs/gen-ai/gen-ai-spans.md).",
        },
        {
          t: "**Tách nội dung ra kho riêng** — lưu prompt ở object storage có quyền truy cập riêng, span chỉ giữ đường dẫn tới nó.",
          why: "Spec cho phép một hook upload nội dung ra kho ngoài rồi ghi tham chiếu vào span qua `gen_ai.input.messages_ref` và `gen_ai.output.messages_ref`. Kho ngoài có quyền truy cập riêng, và hook nên chạy bất kể span có được sample hay không (https://github.com/open-telemetry/semantic-conventions-genai/blob/main/docs/gen-ai/gen-ai-spans.md). Nhờ vậy team vận hành xem được latency mà không cần quyền đọc hội thoại của khách.",
        },
        {
          t: "**Lọc PII trước khi lưu** — che dữ liệu định danh cá nhân (PII) như email, số thẻ trước khi vào kho trace hay eval set.",
          why: "Microsoft liệt kê các nhóm dữ liệu cá nhân cần phát hiện tự động và kiểm soát truy cập chặt, như định danh, thông tin liên lạc, tài chính, sức khoẻ, credential (https://learn.microsoft.com/en-us/azure/architecture/ai-ml/guide/rag/rag-llm-evaluation-phase). Ca lấy từ trace vào eval set sẽ được chạy lại và chia sẻ trong team nhiều lần, nên phải lọc trước.",
        },
      ],
    },
    {
      title: "Bẫy khi làm eval",
      points: [
        {
          t: "**Chấm kết quả, không chấm bước** — kiểm trạng thái cuối, như đơn đã được hoàn tiền chưa, thay vì bắt agent gọi tool đúng thứ tự.",
          why: "Anthropic nhận xét thường nên chấm cái agent tạo ra thay vì con đường nó đi, vì kiểm cứng thứ tự bước sẽ phạt cả cách làm khác nhưng hợp lệ (https://www.anthropic.com/engineering/demystifying-evals-for-ai-agents).",
        },
        {
          t: "**pass@k khác pass^k** — pass@k là có ít nhất một lần đúng trong k lần thử; pass^k là cả k lần đều đúng.",
          why: "pass@k tăng khi k tăng, hợp với việc chỉ cần một lần thành công; pass^k giảm khi k tăng, hợp với agent phục vụ khách hàng cần ổn định (https://www.anthropic.com/engineering/demystifying-evals-for-ai-agents). Báo pass@k cho bot phục vụ khách là đang tô đẹp số.",
        },
        {
          t: "**Đọc transcript, không chỉ nhìn điểm** — mở log đầy đủ của vài trial để xem grader chấm có đúng không.",
          why: "Transcript là bản ghi đầy đủ của một trial: output, các lần gọi tool, kết quả trung gian. Không đọc chúng thì không biết điểm thấp do agent kém hay do grader sai (https://www.anthropic.com/engineering/demystifying-evals-for-ai-agents).",
        },
        {
          t: "**Dùng model khác làm judge** — model chấm nên khác model sinh câu trả lời được chấm.",
          why: "Cả Anthropic và Microsoft đều khuyên chấm bằng model khác với model sinh câu trả lời (https://platform.claude.com/docs/en/test-and-evaluate/develop-tests, https://learn.microsoft.com/en-us/azure/architecture/ai-ml/guide/rag/rag-llm-evaluation-phase).",
        },
      ],
    },
  ],
  tips: [
    {
      t: "Khi được hỏi \"sao biết đổi prompt không làm hỏng gì\", vẽ vòng: trace, eval set, grader, cổng CI.",
      why: "Vòng này trả lời cả hai nửa câu hỏi: eval set bắt lỗi trước khi deploy, còn trace tìm ca lỗi mà eval set chưa có (https://www.anthropic.com/engineering/demystifying-evals-for-ai-agents).",
    },
    {
      t: "Nói rõ chấm retrieval và câu trả lời riêng, và nêu một cặp metric đọc cùng nhau, ví dụ groundedness với correctness.",
      why: "Điểm cuối thấp không nói lỗi ở tầng nào; cặp metric chỉ ra chỗ sửa (https://learn.microsoft.com/en-us/azure/architecture/ai-ml/guide/rag/rag-llm-evaluation-phase).",
    },
  ],
  cards: [
    [
      "Vì sao không viết test LLM bằng assert so chuỗi như code thường?",
      "Output đổi giữa các lần chạy, và câu đúng có thể khác chữ. Dùng eval set chạy nhiều trial, grader phù hợp, ngưỡng là một khoảng.",
    ],
    [
      "Groundedness 0,9 nhưng correctness 0,4 nghĩa là gì?",
      "Model dựa đúng vào tài liệu được đưa nhưng rút ra kết luận sai. Kiểm tài liệu nguồn có sai không, rồi tới prompt.",
    ],
    [
      "Theo chuẩn OpenTelemetry GenAI, prompt có được ghi vào span mặc định không?",
      "Không. Nội dung là opt-in; mặc định `NO_CONTENT`. Có thể lưu ra kho riêng và chỉ để tham chiếu tới nó trong `gen_ai.input.messages_ref`.",
    ],
  ],
});
