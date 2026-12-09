BK.topic({
  id: "llm-app-architecture",
  track: "sd",
  section: "sd-deep",
  title: "LLM Apps: RAG & Serving",
  goal: "Thiết kế app dùng LLM: RAG trên vector search, stream token, cache prompt, guardrail, eval",
  needs: ["vector-search"],
  tldr: {
    t: "App LLM gồm hai đường: **pipeline nạp** (chunk, embed, lưu index) và **đường hỏi** (retrieve, ghép prompt, gọi model, stream token). Thêm cache, guardrail, eval.",
    why: "**RAG** (retrieval-augmented generation) đưa tài liệu model chưa biết vào prompt thay vì huấn luyện lại (https://learn.microsoft.com/en-us/azure/architecture/ai-ml/guide/rag/rag-solution-design-and-evaluation-guide).",
  },
  story: {
    problem: "Model không biết tài liệu nội bộ, trả lời bịa, và user chờ cả chục giây mới thấy chữ đầu tiên.",
    idea: "Tìm đoạn tài liệu liên quan, ghép vào prompt, stream từng token về trình duyệt qua SSE.",
    tradeoff: "Thêm pipeline dữ liệu, vector index, và chất lượng phụ thuộc retrieval mà phải đo liên tục.",
  },
  diagrams: [
    {
      src: "content/svg/llm-app-architecture-rag.svg",
      caption: "Pipeline nạp chạy nền chunk, enrich, embed rồi lưu index; đường hỏi mỗi request retrieve từ index, ghép prompt, gọi model và stream từng token về client.",
      source: "https://learn.microsoft.com/en-us/azure/architecture/ai-ml/guide/rag/rag-solution-design-and-evaluation-guide",
    },
  ],
  sections: [
    {
      title: "Pipeline RAG từng bước",
      flow: true,
      as: "flow",
      table: {
        head: ["Bước", "Làm gì", "Quyết định chính"],
        rows: [
          {
            cells: ["Chunk", "Cắt tài liệu thành đoạn một ý", "Theo câu, cố định, theo bố cục"],
            why: "Chunk quá to thì lẫn nhiều ý; quá nhỏ thì mất ngữ cảnh khi retrieve.",
          },
          {
            cells: ["Enrich + embed", "Thêm metadata, vector hoá chunk", "Chọn embedding model"],
            why: "Embedding model ảnh hưởng mạnh tới độ liên quan của vector search. Xem Vector Search & ANN.",
          },
          {
            cells: ["Retrieve", "Tìm top N chunk", "Vector, full-text hay hybrid; lọc quyền"],
            why: "Lọc theo quyền user ngay lúc search, để model không thấy tài liệu user không được đọc.",
          },
          ["Augment", "Ghép câu hỏi và chunk vào prompt", "Thứ tự, giới hạn token"],
          {
            cells: ["Generate", "Gọi model, stream kết quả", "Timeout, retry, model nào"],
            why: "Đặt `\"stream\": true` thì API trả từng phần qua SSE (https://platform.claude.com/docs/en/build-with-claude/streaming).",
          },
        ],
      },
    },
    {
      title: "Stream, cache và an toàn",
      points: [
        {
          t: "**Stream token qua SSE** — user thấy chữ đầu ngay khi model sinh ra, không chờ cả câu trả lời.",
          why: "SSE một chiều, chạy trên HTTP thường, và trình duyệt tự kết nối lại khi rớt. Không có HTTP/2 thì trình duyệt chỉ mở 6 kết nối SSE tới mỗi domain, chung mọi tab (https://developer.mozilla.org/en-US/docs/Web/API/Server-sent_events/Using_server-sent_events).",
        },
        {
          t: "**Backend làm proxy stream** — nhận event từ model là chuyển tiếp ngay; load balancer tắt buffering và cho timeout dài.",
          why: "Một proxy buffer response là mất hết lợi ích stream.",
        },
        {
          t: "**Prompt caching** — giữ phần đầu prompt cố định (system, tài liệu dài) để API dùng lại; phải khớp **100%** tới điểm đánh dấu.",
          why: "Cache mặc định sống 5 phút, cải thiện time-to-first-token với tài liệu dài (https://platform.claude.com/docs/en/build-with-claude/prompt-caching). Đặt phần thay đổi ở cuối prompt.",
        },
        {
          t: "**Prompt injection** — tài liệu retrieve có thể chứa lệnh; đánh dấu nội dung ngoài là dữ liệu, cấp quyền tối thiểu cho tool.",
          why: "OWASP gọi đây là indirect injection; khuyên người duyệt hành động rủi ro cao và kiểm output bằng code (https://genai.owasp.org/llmrisk/llm01-prompt-injection/).",
        },
        {
          t: "**Guardrail ở đầu ra** — ép định dạng (JSON schema) rồi validate bằng code trước khi dùng output.",
          why: "Không tin output như input đã kiểm: output đi vào SQL, HTML hay tool call thì sai định dạng là lỗi bảo mật, không chỉ lỗi hiển thị.",
        },
        {
          t: "**Eval** — chạy bộ câu hỏi cố định trước mỗi lần đổi prompt, model hay cách chunk; chấm groundedness và relevance.",
          why: "Chấm riêng retrieval và câu trả lời cuối, ghi lại tham số cùng kết quả để so giữa các lần đổi (https://learn.microsoft.com/en-us/azure/architecture/ai-ml/guide/rag/rag-llm-evaluation-phase).",
        },
        {
          t: "**Gọi model chậm, dễ quá tải** — đặt timeout, retry có backoff, rate limit theo user và queue cho việc chạy nền.",
          why: "API có thể gửi event `error` giữa stream, ví dụ `overloaded_error`, nên client phải xử lý lỗi giữa chừng.",
        },
      ],
    },
    {
      title: "Stream SSE trông thế nào",
      code: {
        lang: "text",
        lines: [
          ["event: message_start", "mở message, chưa có chữ"],
          "data: {\"type\": \"message_start\", ...}",
          "",
          ["event: content_block_delta", "mỗi delta một đoạn chữ, chuyển tiếp ngay"],
          "data: {\"type\": \"content_block_delta\", \"delta\": {\"type\": \"text_delta\", \"text\": \"Hello\"}}",
          "",
          ["event: message_delta", "lý do dừng và số token output"],
          "data: {\"type\": \"message_delta\", \"delta\": {\"stop_reason\": \"end_turn\"}, ...}",
          "",
          ["event: message_stop", "đóng stream"],
          "data: {\"type\": \"message_stop\"}",
        ],
      },
      points: [
        "Rút gọn từ ví dụ trong tài liệu streaming chính thức (https://platform.claude.com/docs/en/build-with-claude/streaming); có thể chen event `ping`.",
      ],
    },
  ],
  tips: [
    "Bài \"chatbot trên tài liệu nội bộ\": vẽ pipeline nạp riêng với đường hỏi, nói lọc quyền ở retrieve và cách đo chất lượng.",
  ],
  cards: [
    [
      "Vì sao stream token qua SSE?",
      "User thấy chữ đầu sớm; SSE một chiều trên HTTP thường, tự kết nối lại, đủ cho server đẩy token xuống.",
    ],
    [
      "Giảm chi phí và latency gọi model thế nào?",
      "Prompt caching cho phần đầu cố định, cắt chunk thừa khỏi prompt, stream để giảm latency cảm nhận.",
    ],
    [
      "Chặn model thấy tài liệu user không được đọc?",
      "Lọc theo quyền ngay trong truy vấn retrieve, không nhờ model tự giấu.",
    ],
  ],
  related: ["realtime"],
});
