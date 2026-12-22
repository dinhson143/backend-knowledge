BK.topic({
  id: "agentic-open-vs-hosted",
  track: "ai",
  section: "ai-agentic",
  title: "Model mở hay model qua API cho agent",
  goal: "Chọn model tự host, model qua API hay cách lai cho agent theo dữ liệu, license, tool call",
  needs: ["agentic-cost-roi"],
  tldr: {
    t: "Chọn theo năm tiêu chí: dữ liệu có được rời hạ tầng không, license của weights, chất lượng tool calling trên eval của bạn, sức chứa GPU, và ai trực vận hành.",
    why: "Model mở (open-weight) là model công bố weights để bạn tự chạy, ví dụ trên vLLM; model qua API chạy ở hạ tầng nhà cung cấp. Khi tự host, tool calling không có sẵn: bạn phải bật đúng parser và chat template cho họ model (https://docs.vllm.ai/en/stable/features/tool_calling/). Cách lai đặt một gateway ở giữa để mỗi loại việc đi tới backend hợp với nó.",
  },
  story: {
    problem: "Đội chọn model theo bảng xếp hạng, rồi agent tự host gọi tool sai định dạng hoặc dữ liệu nhạy cảm bị gửi ra ngoài.",
    idea: "Quyết bằng ràng buộc của chính mình, đo tool calling trên eval riêng, và cho phép lai qua gateway.",
    tradeoff: "Tự host giữ dữ liệu và chủ động phiên bản, đổi lại bạn phải lo GPU, parser, nâng cấp và người trực.",
  },
  diagrams: [
    {
      src: "content/svg/agentic-open-vs-hosted.svg",
      caption: "Sáu bước đánh số khớp mục \"Một lời gọi tool trên đường lai\": gateway chọn nhánh, nhánh tự host có thêm chat template và tool parser, cùng một bộ eval chấm cả hai nhánh.",
      source: "https://docs.vllm.ai/en/stable/features/tool_calling/",
    },
  ],
  sections: [
    {
      title: "Một lời gọi tool trên đường lai",
      intro: "Sáu bước, đánh số như hình. Bước 3 và 4 chỉ do bạn cấu hình khi tự host; với model qua API, nhà cung cấp làm sẵn.",
      flow: true,
      points: [
        {
          t: "**Gửi request kèm tools** — harness gọi một endpoint chung, gửi messages cùng danh sách tool theo một format API.",
          why: "Server của vLLM cài các API tương thích OpenAI như Chat Completions và Responses, và cả Messages API của Anthropic (https://docs.vllm.ai/en/stable/serving/online_serving/). Nhờ vậy cùng một đoạn code harness gọi được cả model tự host lẫn model qua API, chỉ khác base URL.",
        },
        {
          t: "**Gateway chọn backend** — gateway route việc có dữ liệu nhạy cảm sang model tự host, việc còn lại sang model qua API.",
          why: "Microsoft nêu gateway có thể gom model tự host và dịch vụ AI của bên khác sau cùng một API, rồi route theo use case, chi phí hay hiệu năng (https://learn.microsoft.com/en-us/azure/architecture/ai-ml/guide/generative-ai-gateway-multiple-models). Route theo độ nhạy của dữ liệu là cách áp dụng nguyên lý đó; khi cần data residency, hướng dẫn trên khuyên không dùng một gateway chung vắt qua ranh giới địa chính trị. Cơ chế alias, fallback và quota nằm ở bài \"LLM Gateway: routing, fallback, quota\".",
        },
        {
          t: "**Chat template ghép tools vào prompt** — vLLM dùng chat template của model để viết tools và tin nhắn thành prompt.",
          why: "Docs vLLM ghi một số model đã fine-tune cho chat nhưng không kèm chat template, và khi thiếu template thì mọi request chat đều lỗi (https://docs.vllm.ai/en/stable/serving/online_serving/). Với tool calling, vLLM có sẵn template đã chỉnh cho vài họ model, ví dụ `examples/tool_chat_template_llama3.1_json.jinja` cho Llama 3.1 (https://docs.vllm.ai/en/stable/features/tool_calling/).",
        },
        {
          t: "**Parser tách text thành tool call** — `--tool-call-parser` phải khớp định dạng mà họ model đó sinh ra.",
          why: "`--enable-auto-tool-choice` là cờ bắt buộc, và vLLM chỉ nạp parser khi có cờ này (https://docs.vllm.ai/en/stable/features/tool_calling/). Qwen2.5 dùng parser `hermes` vì template của nó đã theo kiểu tool của Hermes; Llama 3.1 dùng `llama3_json`. Với `tool_choice=\"auto\"` mà không tool nào đặt `strict: true`, vLLM tách tool call từ text thô, nên args đôi khi sai cú pháp hoặc sai schema.",
        },
        {
          t: "**Kiểm args rồi mới chạy tool** — harness validate args theo JSON schema của tool trước khi thực thi.",
          why: "Docs vLLM ghi Llama 3.1 có thể sinh tham số sai dạng, ví dụ mảng bị chuyển thành chuỗi (https://docs.vllm.ai/en/stable/features/tool_calling/). Không kiểm thì tool nhận dữ liệu sai và có thể ghi hỏng hệ thống đích. Args không hợp lệ thì trả lỗi về cho model như kết quả tool để nó gọi lại; vòng lặp gọi tool nằm ở bài \"LLM Agent: tool use và vòng lặp\".",
        },
        {
          t: "**Chấm hai nhánh bằng một eval** — mọi backend phải qua cùng bộ task và grader trước khi nhận traffic.",
          why: "Đổi model là đổi hành vi tool call, nên điểm trên benchmark công khai không thay được eval trên task của bạn. Microsoft khuyên thử thay đổi ở môi trường trước production rồi chuyển traffic dần qua gateway (https://learn.microsoft.com/en-us/azure/architecture/ai-ml/guide/generative-ai-gateway-multiple-models). Cách dựng eval set nằm ở bài \"Eval & tracing cho app LLM\"; cách đọc benchmark nằm ở bài \"Đọc benchmark agent công khai\".",
        },
      ],
    },
    {
      title: "Bật tool calling cho Qwen2.5 trên vLLM",
      intro: "Lệnh khởi động server với ba cờ quyết định tool call. Tên model lấy từ danh sách họ Qwen mà docs vLLM ghi cho parser `hermes`.",
      code: {
        lang: "bash",
        lines: [
          "vllm serve Qwen/Qwen2.5-7B-Instruct \\",
          ["  --enable-auto-tool-choice \\", "Bắt buộc; thiếu cờ này thì vLLM không nạp parser."],
          ["  --tool-call-parser hermes \\", "Qwen2.5 sinh tool call theo kiểu Hermes."],
          ["  --tool-strict-level function", "Ép khung tool call cả khi client không đặt strict."],
        ],
      },
      points: [
        {
          t: "`--tool-strict-level function` chỉ ép khung tool call; muốn ép cả schema của args thì đặt `strict: true` cho tool hoặc dùng mức `parameter`.",
          why: "Docs vLLM giải thích phần lớn client và framework agent không đặt `strict` cho tool, nên với `auto` model sinh tool call không có grammar nào chặn (https://docs.vllm.ai/en/stable/features/tool_calling/). Cờ `--tool-strict-level` cho người vận hành nâng mức tối thiểu cho mọi request có tools. Schema của args chỉ được ghim khi tool đặt `strict: true` hoặc server chạy với mức `parameter`.",
        },
      ],
    },
    {
      title: "tool_choice trên vLLM đảm bảo gì",
      intro: "`tool_choice` là tham số request quyết định model có buộc gọi tool hay không. Mức đảm bảo của vLLM khác nhau theo từng giá trị.",
      table: {
        head: ["tool_choice", "Model phải làm gì", "vLLM đảm bảo"],
        rows: [
          {
            cells: ["`auto`", "Tự quyết có gọi tool hay trả lời bằng chữ.", "Không ép gì nếu không tool nào đặt strict và server không nâng mức."],
            why: "Khi đó vLLM tách tool call từ text thô, nên args đôi khi sai cú pháp hoặc vi phạm schema của hàm (https://docs.vllm.ai/en/stable/features/tool_calling/). Ràng buộc chỉ áp dụng khi ít nhất một tool đặt `strict: true` hoặc `--tool-strict-level` là `function` hay `parameter`.",
          },
          {
            cells: ["`required`", "Phải gọi ít nhất một tool.", "Tool call parse được, nhưng không bảo đảm gọi đúng tool."],
            why: "vLLM hỗ trợ `required` từ phiên bản 0.8.3 và ràng buộc tool call bằng structured outputs (https://docs.vllm.ai/en/stable/features/tool_calling/). Docs ghi rõ bạn chỉ chắc nhận một tool call parse được, không chắc nhận một tool call chất lượng. Server chưa nạp parser thì request này trả HTTP 400.",
          },
          {
            cells: ["Chỉ định tên hàm", "Phải gọi đúng hàm được nêu.", "Giống `required`: parse được, schema args tuỳ strict."],
            why: "Named function calling cũng dùng structured outputs và cần parser; thiếu parser thì trả HTTP 400 (https://docs.vllm.ai/en/stable/features/tool_calling/). Lần đầu gọi một hàm có thể chậm hơn vì grammar phải được biên dịch.",
          },
          {
            cells: ["`none`", "Chỉ trả lời bằng chữ, không gọi tool.", "Không có tool call, nhưng định nghĩa tool vẫn nằm trong prompt."],
            why: "Muốn bỏ định nghĩa tool khỏi prompt khi `tool_choice` là `none`, chạy server với `--exclude-tools-when-tool-choice-none` (https://docs.vllm.ai/en/stable/features/tool_calling/). Không bỏ thì các tool đó vẫn chiếm token của context.",
          },
        ],
      },
    },
    {
      title: "So model tự host và model qua API",
      intro: "Năm tiêu chí trong phần tóm tắt, cộng thêm việc ai quyết thời điểm đổi model.",
      table: {
        head: ["Tiêu chí", "Model mở tự host", "Model qua API"],
        rows: [
          {
            cells: ["Dữ liệu", "Prompt và kết quả không rời hạ tầng của bạn.", "Dữ liệu tới nhà cung cấp và được lưu theo chính sách của họ."],
            why: "Lấy OpenAI làm một ví dụ: dữ liệu gửi qua API mặc định không dùng để train, nhưng log giám sát lạm dụng được giữ tới 30 ngày (https://developers.openai.com/api/docs/guides/your-data). Zero Data Retention bỏ nội dung khỏi log đó, nhưng phải được nhà cung cấp duyệt. Mỗi nhà cung cấp có chính sách riêng, nên đọc đúng trang của nhà cung cấp bạn dùng.",
          },
          {
            cells: ["License", "Phải đọc license của đúng phiên bản weights.", "Điều khoản dịch vụ của nhà cung cấp thay cho license weights."],
            why: "Trên Hugging Face, license nằm ở trường `license` trong metadata của model card; license ngoài danh sách thì ghi `other` kèm `license_name` và file LICENSE (https://huggingface.co/docs/hub/en/repositories-licenses). `apache-2.0` là license mã nguồn mở quen thuộc, còn `llama3.1` là license riêng có điều kiện. License Llama 3.1 buộc xin phép Meta nếu sản phẩm vượt 700 triệu người dùng hoạt động hằng tháng, hiển thị \"Built with Llama\" và đặt \"Llama\" ở đầu tên model phái sinh (https://dev.meta.ai/llama/llama3_1/license).",
          },
          {
            cells: ["Tool calling", "Bạn tự chọn parser, chat template và mức strict.", "API trả sẵn tool call đã tách thành trường riêng."],
            why: "Khi tự host, chất lượng tool call phụ thuộc cả model lẫn cấu hình server: parser sai họ model thì tool call lọt ra dưới dạng chữ (https://docs.vllm.ai/en/stable/features/tool_calling/). Với model qua API, phần này là của nhà cung cấp, nhưng bạn vẫn phải đo trên eval của mình.",
          },
          {
            cells: ["Sức chứa", "Bạn lo GPU; context dài làm giảm số chuỗi chạy cùng lúc.", "Nhà cung cấp lo GPU; bạn chịu rate limit và quota."],
            why: "Vòng agent dài kéo context lớn dần, nên KV cache của mỗi chuỗi phình ra. Khi KV cache không đủ, vLLM tạm dừng một số request để giải phóng chỗ rồi tính lại chúng sau, làm tăng độ trễ (https://docs.vllm.ai/en/stable/configuration/optimization/). Cách ước lượng KV cache và số chuỗi chạy cùng lúc nằm ở bài \"LLM Inference: KV Cache & Batching\".",
          },
          {
            cells: ["Vận hành", "Cần người trực engine, GPU và lịch nâng cấp vLLM.", "Người trực theo dõi lỗi 429, 5xx và thông báo của nhà cung cấp."],
            why: "Tự host nghĩa là sự cố GPU, lỗi engine và nâng cấp phiên bản đều thuộc đội bạn. Dùng API thì lỗi quá tải và giới hạn tốc độ thành việc thường ngày; cách gateway xử lý chúng nằm ở bài \"LLM Gateway: routing, fallback, quota\".",
          },
          {
            cells: ["Đổi model", "Bạn quyết khi nào thay weights.", "Nhà cung cấp ngừng model cũ theo lịch của họ."],
            why: "Lấy OpenAI làm ví dụ: model bị deprecated vẫn dùng được tới ngày shutdown, sau đó API không nhận request cho model đó nữa (https://developers.openai.com/api/docs/deprecations). Họ báo trước qua email và docs, tối thiểu 6 tháng với model phát hành chính thức. Mỗi lần buộc đổi model, bạn phải chạy lại eval tool calling.",
          },
        ],
      },
    },
    {
      title: "Bẫy khi chọn và khi chuyển",
      points: [
        {
          t: "**Model khác gọi tool khác** — cùng prompt và tools, đổi model có thể đổi hẳn cách agent gọi tool.",
          why: "Docs vLLM nêu Llama 3 không hỗ trợ gọi nhiều tool song song còn Llama 4 thì có, và các model Llama nhỏ thường sinh tool call sai định dạng (https://docs.vllm.ai/en/stable/features/tool_calling/). Với parser `pythonic`, model không được sinh cả chữ lẫn tool call trong cùng một lần sinh. Chạy lại eval mỗi khi đổi model, parser hay chat template.",
        },
        {
          t: "**Context dài làm sức chứa tụt** — vòng agent nhiều lượt làm mỗi chuỗi chiếm KV cache lớn dần.",
          why: "Sức chứa đo bằng request ngắn thường cao hơn nhiều so với lúc chạy agent thật. Khi KV cache thiếu, docs vLLM gợi ý giảm `max_num_seqs` hoặc `max_num_batched_tokens`, hoặc tăng `tensor_parallel_size` để chia weights qua nhiều GPU (https://docs.vllm.ai/en/stable/configuration/optimization/). Hãy load test bằng hội thoại agent dài như thật.",
        },
        {
          t: "**License đổi theo phiên bản** — mỗi phiên bản weights có thể mang license khác, nên kiểm lại khi nâng cấp.",
          why: "Danh sách license của Hugging Face có định danh riêng cho từng bản Llama, từ `llama2` tới `llama4`, và `gemma` cho Gemma (https://huggingface.co/docs/hub/en/repositories-licenses). Model gated là model bắt người dùng gửi yêu cầu truy cập trước khi tải; tác giả có thể chặn quyền truy cập bất kỳ lúc nào mà không báo trước (https://huggingface.co/docs/hub/en/models-gated). Vì vậy pipeline deploy không nên phụ thuộc vào việc tải weights từ Hub lúc chạy.",
        },
        {
          t: "**Gateway không dịch format** — mọi backend sau cùng một alias phải nói chung một format API.",
          why: "Docs Microsoft ghi một alias chỉ mở được những format API mà mọi model phía sau đều hỗ trợ, và gateway không dịch giữa các format (https://learn.microsoft.com/en-us/azure/architecture/ai-ml/guide/generative-ai-gateway-multiple-models). Họ cũng nhắc client phải được route tới cùng model và cùng phiên bản, nếu không lợi ích của gateway rất hạn chế. Fallback từ model tự host sang model qua API là đổi model, không chỉ đổi máy chủ.",
        },
      ],
    },
  ],
  tips: [
    {
      t: "Bị hỏi \"tự host hay dùng API\", hãy hỏi lại ràng buộc về dữ liệu và license trước, rồi mới bàn chất lượng model.",
      why: "Hai ràng buộc đó loại phương án ngay từ đầu, còn chất lượng thì đo được bằng eval. Câu trả lời thường là lai: việc nhạy cảm chạy tự host, việc khó đi qua API.",
    },
    {
      t: "Đặt `strict: true` cho tool có tác dụng phụ khi dùng model tự host, và vẫn validate args ở harness.",
      why: "`strict` ghim schema của args ở bước sinh, còn validate ở harness bắt cả lỗi logic mà grammar không chặn được, như giá trị hợp kiểu nhưng sai nghiệp vụ.",
    },
  ],
  cards: [
    [
      "Chạy Qwen2.5 trên vLLM để gọi tool cần những cờ nào?",
      "`--enable-auto-tool-choice` và `--tool-call-parser hermes`. Muốn ép khung tool call cho mọi request thì thêm `--tool-strict-level`.",
    ],
    [
      "Với `tool_choice=\"required\"`, vLLM đảm bảo gì?",
      "Có ít nhất một tool call parse được, nhờ structured outputs. Không đảm bảo gọi đúng tool, và thiếu parser thì trả HTTP 400.",
    ],
    [
      "Vì sao context dài làm giảm sức chứa của model tự host?",
      "Mỗi chuỗi giữ KV cache tăng theo số token. Thiếu KV cache thì vLLM tạm dừng rồi tính lại một số request, nên độ trễ tăng.",
    ],
  ],
});
