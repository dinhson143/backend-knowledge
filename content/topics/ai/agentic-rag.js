BK.topic({
  id: "agentic-rag",
  track: "ai",
  section: "ai-agentic",
  title: "Agentic RAG & GraphRAG",
  goal: "Thiết kế vòng retrieval do agent điều khiển và biết khi nào cần knowledge graph",
  needs: ["agentic-reasoning-loops", "vector-search"],
  tldr: {
    t: "**Agentic RAG** cho model tự lập kế hoạch tìm, tách câu hỏi, chọn nguồn, chấm kết quả và tìm tiếp khi thiếu. **GraphRAG** dựng sẵn knowledge graph cho câu hỏi bao quát cả kho.",
    why: "RAG một lượt chỉ embed nguyên câu hỏi rồi lấy top k, nên trượt với câu hỏi nhiều ý, câu hỏi phụ thuộc lượt chat trước hay câu hỏi cần nối nhiều đoạn. Azure AI Search mô tả agentic retrieval là pipeline nhiều query cho đúng các loại câu hỏi này, đổi lại latency cao hơn (https://learn.microsoft.com/en-us/azure/search/agentic-retrieval-overview). GraphRAG dựng knowledge graph, tức graph các entity và quan hệ do LLM trích từ văn bản, cho lớp câu hỏi khác: \"kho này nói về những chủ đề gì\" (https://arxiv.org/abs/2404.16130).",
  },
  story: {
    problem: "Một lượt retrieve với nguyên câu hỏi trượt khi câu hỏi có nhiều ý hoặc cần nối thông tin qua nhiều tài liệu.",
    idea: "Cho model điều khiển retrieval như một vòng lặp: lập kế hoạch, tìm song song, tự chấm, thiếu thì tìm tiếp.",
    tradeoff: "Mỗi câu hỏi tốn thêm lượt gọi model, latency và token, và khó debug hơn vì sinh nhiều query ẩn.",
  },
  diagrams: [
    {
      src: "content/svg/agentic-rag.svg",
      caption: "Sáu bước đánh số khớp mục \"Một vòng agentic retrieval\": lập kế hoạch từ câu hỏi và lịch sử chat, tách subquery, chọn nguồn phù hợp nhất cho từng subquery, chạy song song rồi rerank, chấm bằng chứng rồi quay lại nếu thiếu, trả lời có trích dẫn.",
      source: "https://learn.microsoft.com/en-us/azure/search/agentic-retrieval-overview",
    },
  ],
  sections: [
    {
      title: "Một vòng agentic retrieval",
      intro: "Sáu bước khớp số trên sơ đồ. Ví dụ của Azure: tìm khách sạn gần biển, có xe đưa đón sân bay, đi bộ tới nhà hàng chay.",
      flow: true,
      points: [
        {
          t: "**Lập kế hoạch query** — model đọc câu hỏi cùng lịch sử chat, rồi quyết định có cần tìm không và tìm những gì.",
          why: "Azure dùng LLM để lập kế hoạch query và cho bước này đọc lịch sử hội thoại. Nhờ vậy câu hỏi theo sau kiểu \"còn cái kia thì sao?\" hay câu gõ sai chính tả vẫn tìm đúng (https://learn.microsoft.com/en-us/azure/search/agentic-retrieval-overview). Self-RAG cho thấy không phải lượt nào cũng cần tìm: model được huấn luyện để tự quyết lúc nào lấy tài liệu, thay vì lúc nào cũng nhét một số đoạn cố định (https://arxiv.org/abs/2310.11511). Cách viết lại một câu hỏi đơn lẻ trước khi retrieve, như multi-query hay HyDE, nằm ở bài \"LLM Apps: RAG & Serving\".",
        },
        {
          t: "**Tách thành subquery** — câu hỏi có nhiều yêu cầu được tách thành vài subquery, mỗi subquery nhắm đúng một ý.",
          why: "Câu hỏi khách sạn có ba yêu cầu độc lập; một query gộp cả ba thường chỉ khớp tốt một yêu cầu, còn ba subquery cho mỗi yêu cầu một lượt tìm riêng. Azure bỏ hẳn bước lập kế hoạch bằng model ở mức effort `minimal` và tìm trên mọi nguồn; khi đó app tự tách câu hỏi nếu cần (https://learn.microsoft.com/en-us/azure/search/agentic-retrieval-how-to-set-retrieval-reasoning-effort).",
        },
        {
          t: "**Chọn nguồn cho từng subquery** — mỗi subquery đi tới nguồn phù hợp nhất: index keyword, vector hay hybrid, web, hoặc grep trên file.",
          why: "Azure cho LLM chọn knowledge source: nguồn có index trên dịch vụ, hoặc nguồn remote được lấy lúc truy vấn (https://learn.microsoft.com/en-us/azure/search/agentic-retrieval-overview). Claude Code là ví dụ không dùng index: agent gọi glob và grep để tìm file đúng lúc cần, nên không bao giờ đọc phải index cũ (https://www.anthropic.com/engineering/effective-context-engineering-for-ai-agents). Bài đó cũng nói tên file, cây thư mục và timestamp là tín hiệu giúp agent đoán file nào liên quan.",
        },
        {
          t: "**Chạy song song rồi rerank** — các subquery chạy cùng lúc; kết quả của mỗi subquery được rerank và giữ reference nguồn.",
          why: "Azure chạy mọi subquery đồng thời, đưa kết quả của từng subquery qua semantic ranker rồi giữ reference để trích dẫn ở bước cuối (https://learn.microsoft.com/en-us/azure/search/agentic-retrieval-overview). Rerank là xếp hạng lại danh sách bằng một model chấm kỹ hơn bước tìm đầu. Chạy song song giữ độ trễ gần bằng subquery chậm nhất thay vì cộng dồn. Cách rerank bằng cross-encoder và gộp nhiều danh sách bằng RRF nằm ở bài \"Vector Search & ANN\".",
        },
        {
          t: "**Chấm bằng chứng, tìm tiếp** — bộ chấm xét kết quả đã đủ để trả lời chưa; thiếu thì viết lại query hoặc tìm tiếp bước sau (multi-hop).",
          why: "Câu hỏi multi-hop cần kết quả lần tìm trước mới biết phải tìm gì tiếp. HotpotQA là ví dụ: mỗi câu cần lập luận qua hai đoạn Wikipedia trở lên, và ReAct giải bằng cách xen suy nghĩ với các hành động `search[entity]` và `lookup[string]` (https://arxiv.org/html/2210.03629). Vòng suy nghĩ, hành động, quan sát nói chung nằm ở bài \"Vòng suy luận: ReAct, plan, reflect\".",
        },
        {
          t: "**Dừng và trả lời có nguồn** — vòng dừng khi đủ bằng chứng hoặc chạm trần số vòng; câu trả lời kèm trích dẫn và log query.",
          why: "Azure trả về nội dung trích xuất hoặc câu trả lời do model tổng hợp, kèm reference và activity log ghi query nào đã chạy trên nguồn nào (https://learn.microsoft.com/en-us/azure/search/agentic-retrieval-overview). Không có trần, một câu hỏi không có đáp án trong kho sẽ khiến vòng tìm lặp mãi. Cách đặt trần số bước và token nằm ở bài \"Guardrail, ngân sách và điểm dừng\".",
        },
      ],
    },
    {
      title: "Ba cách chấm kết quả retrieval",
      intro: "Bước chấm quyết định vòng có tìm tiếp hay không. Ba cách dưới đây khác nhau ở chỗ ai chấm và kết quả kém thì làm gì.",
      table: {
        head: ["Cách", "Ai chấm", "Chấm gì", "Kết quả kém thì"],
        rows: [
          {
            cells: ["Self-RAG", "Chính model sinh câu trả lời, sau khi được huấn luyện thêm.", "Đoạn tìm được có liên quan không, câu trả lời có căn cứ không.", "Chọn nhánh câu trả lời có điểm tự chấm cao hơn."],
            why: "Model sinh bốn loại reflection token (https://arxiv.org/html/2310.11511). Retrieve: có cần tìm không; IsRel: đoạn có liên quan không; IsSup: câu trả lời có căn cứ trong đoạn tới mức nào; IsUse: độ hữu ích từ 1 tới 5. Khi cần tìm, model lấy K đoạn, sinh tiếp song song cho từng đoạn, rồi beam search theo xác suất cộng điểm tự chấm. Nhãn huấn luyện do GPT-4 gán rồi chưng cất sang một critic model, nên đây là model phải huấn luyện chứ không phải một mẫu prompt.",
          },
          {
            cells: ["CRAG", "Một evaluator nhỏ được huấn luyện riêng.", "Mức liên quan của từng tài liệu với câu hỏi, ra một độ tin cậy.", "Bỏ tài liệu, viết lại query thành từ khoá rồi tìm trên web."],
            why: "CRAG (Corrective RAG) dùng T5-large làm evaluator và hai ngưỡng để chọn một trong ba hành động (https://arxiv.org/html/2401.15884). Correct khi có tài liệu vượt ngưỡng trên: tài liệu được tách thành các mẩu kiến thức và mẩu không liên quan bị lọc bỏ. Incorrect khi mọi tài liệu dưới ngưỡng dưới: bỏ hết và tìm web. Ambiguous thì ghép cả hai nguồn. Tác giả nói CRAG gắn được vào nhiều cách làm RAG khác (https://arxiv.org/abs/2401.15884).",
          },
          {
            cells: ["Azure mức `medium`", "Một semantic classifier riêng của dịch vụ.", "Kết quả đã đủ ngữ cảnh để trả lời câu hỏi chưa.", "Chạy thêm đúng một vòng với query mới, có thể đổi nguồn."],
            why: "Query của vòng hai có thể đào sâu hơn hoặc mở rộng phạm vi, và vòng này chọn nguồn hứa hẹn nhất để bù phần còn thiếu (https://learn.microsoft.com/en-us/azure/search/agentic-retrieval-how-to-set-retrieval-reasoning-effort). Dịch vụ chỉ cho thử lại một lần vì mỗi vòng thêm latency và token đầu vào. Mức `low` chỉ lập kế hoạch một lượt rồi gộp kết quả, không có vòng chấm này.",
          },
        ],
      },
    },
    {
      title: "Tìm lúc chạy, vector index hay knowledge graph",
      table: {
        head: ["Cách", "Mạnh ở", "Trả giá", "Chọn khi"],
        rows: [
          {
            cells: ["Grep, glob lúc chạy", "Không cần index, luôn thấy dữ liệu mới nhất.", "Chậm hơn và tốn lượt gọi tool cho mỗi lần tìm.", "Kho là file có tên và cấu trúc rõ, như codebase."],
            why: "Bài context engineering của Anthropic nói khám phá lúc chạy chậm hơn đọc dữ liệu đã tính sẵn, và agent thiếu tool hay heuristic tốt sẽ phí context vào ngõ cụt (https://www.anthropic.com/engineering/effective-context-engineering-for-ai-agents). Đổi lại, agent không phải lo index cũ hay phải dựng cây cú pháp phức tạp cho code.",
          },
          {
            cells: ["Vector index", "Nhanh, tìm theo nghĩa dù câu hỏi dùng chữ khác tài liệu.", "Phải đồng bộ index; chunk tách rời dễ mất ngữ cảnh.", "Kho lớn, văn bản tự do, câu hỏi diễn đạt nhiều kiểu."],
            why: "Chunk \"doanh thu tăng 3% so với quý trước\" không nói công ty nào, quý nào, nên khó được tìm ra cho câu hỏi về một công ty cụ thể (https://www.anthropic.com/news/contextual-retrieval). Cách thêm ngữ cảnh vào chunk nằm ở bài \"File, PDF, ảnh & citations\"; lọc theo quyền lúc retrieve nằm ở bài \"LLM Apps: RAG & Serving\".",
          },
          {
            cells: ["Knowledge graph (GraphRAG)", "Nối thông tin nằm rải rác và trả lời câu hỏi bao quát cả kho.", "Index tốn nhiều lượt gọi LLM; graph đúng tới đâu tuỳ bước trích xuất.", "Câu hỏi tổng hợp kiểu \"kho này có những chủ đề chính nào\"."],
            why: "Tài liệu GraphRAG nói RAG thường khó \"nối các điểm\" khi câu trả lời cần liên kết nhiều mẩu thông tin qua thuộc tính chung (https://microsoft.github.io/graphrag/). RAG thường cũng kém khi phải hiểu tổng thể cả một kho lớn. Trang Get Started của GraphRAG cảnh báo GraphRAG có thể tiêu tốn nhiều tài nguyên LLM, và khuyên chạy thử trên dữ liệu mẫu với model rẻ hơn trước (https://microsoft.github.io/graphrag/get_started/).",
          },
          {
            cells: ["Agent có cả ba tool", "Agent tự chọn cách tìm hợp với từng subquery.", "Thêm một bước lập kế hoạch và nhiều đường phải đo.", "Câu hỏi đa dạng, trải trên nhiều loại nguồn."],
            why: "Đây chính là bước chọn nguồn của vòng agentic retrieval: LLM chọn knowledge source, và mỗi subquery có thể là keyword, vector hay hybrid search (https://learn.microsoft.com/en-us/azure/search/agentic-retrieval-overview). Cách nạp sẵn một phần dữ liệu rồi để agent tự tìm phần còn lại nằm ở bài \"Quản lý context cho agent tự viết\".",
          },
        ],
      },
    },
    {
      title: "GraphRAG dựng index",
      intro: "GraphRAG của Microsoft dùng LLM dựng knowledge graph từ văn bản trước khi có câu hỏi nào. Bốn bước nối tiếp, bước sau dùng kết quả bước trước.",
      flow: true,
      points: [
        {
          t: "**Cắt thành TextUnit** — kho văn bản được cắt thành các TextUnit, đơn vị để phân tích và để trích dẫn về sau.",
          why: "TextUnit vừa là đầu vào cho các bước sau, vừa là tham chiếu chi tiết mà câu trả lời trỏ về (https://microsoft.github.io/graphrag/).",
        },
        {
          t: "**Trích entity và quan hệ** — LLM đọc từng TextUnit, rút ra entity, quan hệ giữa các entity và các claim chính.",
          why: "Entity là người, nơi chốn, sự kiện hay loại do người dùng định nghĩa, mỗi entity có tên, loại và mô tả; quan hệ nối hai entity (https://microsoft.github.io/graphrag/index/default_dataflow/). Claim là phát biểu về entity, có thể gắn mốc thời gian; bước trích claim là tuỳ chọn và mặc định tắt. Bước này gọi LLM trên mọi TextUnit, nên kho càng lớn thì số lượt gọi càng nhiều. LLM trích sai thì graph sai theo, và mọi chế độ hỏi phía sau đều dựa trên graph đó.",
        },
        {
          t: "**Gom cụm bằng Leiden** — graph được chia thành các community lồng nhau nhiều tầng bằng thuật toán Leiden.",
          why: "Leiden là thuật toán tìm community trong graph: nhóm entity nối với nhau dày hơn so với phần còn lại. Bản phân cấp chạy Leiden đệ quy cho tới khi community đủ nhỏ theo ngưỡng, nên graph được xem ở nhiều mức chi tiết (https://microsoft.github.io/graphrag/index/default_dataflow/).",
        },
        {
          t: "**Tóm tắt từng community** — LLM viết tóm tắt cho từng community, đi từ tầng dưới lên tầng trên.",
          why: "Tóm tắt viết sẵn lúc index cho phép trả lời câu hỏi bao quát mà không phải đọc lại cả kho. Bài báo thử trên kho khoảng một triệu token và thấy câu trả lời toàn diện và đa dạng hơn hẳn RAG thường (https://arxiv.org/abs/2404.16130). Muốn cập nhật index có sẵn thì CLI có lệnh `update` (https://microsoft.github.io/graphrag/cli/).",
        },
      ],
    },
    {
      title: "Bốn chế độ hỏi của GraphRAG",
      table: {
        head: ["Chế độ", "Bắt đầu từ", "Hợp với câu hỏi"],
        rows: [
          {
            cells: ["Global", "Từng tóm tắt community cho một câu trả lời riêng, rồi gộp lại.", "Câu hỏi bao quát cả kho, như các chủ đề chính là gì."],
            why: "Cách gộp này giống map-reduce: mỗi tóm tắt community sinh một câu trả lời từng phần, rồi các phần được tóm thành câu trả lời cuối (https://arxiv.org/abs/2404.16130). Top k vector không làm được vì không chunk nào tự chứa câu trả lời cho cả kho.",
          },
          {
            cells: ["Local", "Các entity nhắc trong câu hỏi, rồi lan ra node lân cận.", "Câu hỏi về một entity cụ thể và các mối liên hệ của nó."],
            why: "Local search đi từ entity sang các node láng giềng và khái niệm liên quan (https://microsoft.github.io/graphrag/). Cách duyệt graph bằng truy vấn như Cypher nằm ở bài \"Graph Database\".",
          },
          ["DRIFT", "Giống Local, có thêm thông tin community.", "Câu hỏi về entity nhưng cần thêm bối cảnh rộng."],
          ["Basic", "Top k vector search như RAG thường.", "Câu hỏi mà vector search vốn đã trả lời tốt."],
        ],
      },
    },
    {
      title: "Cái giá phải trả",
      points: [
        {
          t: "**Latency cao hơn** — agentic retrieval chậm hơn pipeline một query, đổi lại xử lý được câu hỏi mà một query không làm được.",
          why: "Ở các mức effort có lập kế hoạch bằng model, mỗi câu hỏi tốn thêm ít nhất một lần gọi model, cộng thêm vòng chấm nếu có (https://learn.microsoft.com/en-us/azure/search/agentic-retrieval-overview). Câu hỏi đơn giản đi qua cả vòng này chỉ tốn thêm thời gian.",
        },
        {
          t: "**Chi phí đổi theo effort** — số token tăng theo số subquery, số vòng và số nguồn phải tìm.",
          why: "Azure tính pipeline cổ điển theo số query, còn agentic retrieval theo token, thay đổi theo mức effort (https://learn.microsoft.com/en-us/azure/search/agentic-retrieval-overview). Cách giảm mà tài liệu gợi ý: giảm effort, gộp bớt nguồn, và sắp xếp nội dung để ít nguồn, ít tài liệu đã đủ trả lời.",
        },
        {
          t: "**Khó debug hơn** — một câu hỏi sinh nhiều query ẩn, nên phải ghi lại query nào chạy trên nguồn nào.",
          why: "Activity log cho phép chạy lại từng query để kiểm tra, nhưng không phải lúc nào cũng tái hiện được. Kết quả web và nguồn lọc theo danh tính người dùng có thể khác giữa hai lần chạy (https://learn.microsoft.com/en-us/azure/search/agentic-retrieval-overview). Cách gắn trace cho từng bước nằm ở bài \"Eval & tracing cho app LLM\".",
        },
        {
          t: "**Kết quả tìm là dữ liệu** — trang web hay tài liệu lấy về có thể chứa lệnh, và agent không được làm theo lệnh đó.",
          why: "Agentic RAG đọc nhiều nguồn hơn, kể cả web, nên bề mặt cho prompt injection gián tiếp rộng hơn RAG một lượt. Bản đồ rủi ro và cách phòng nằm ở bài \"Bản đồ rủi ro agent: OWASP Agentic\".",
        },
      ],
    },
  ],
  tips: [
    {
      t: "Bắt đầu bằng một query có rerank; chỉ thêm lập kế hoạch và vòng chấm khi eval thấy câu hỏi nhiều ý bị trượt.",
      why: "Mỗi bậc thêm lượt gọi model và latency cho mọi câu hỏi, kể cả câu dễ (https://learn.microsoft.com/en-us/azure/search/agentic-retrieval-overview).",
    },
    "Được hỏi \"RAG trả lời kém câu hỏi tổng hợp cả kho\" thì nghĩ tới GraphRAG global search, không phải tăng top k.",
  ],
  cards: [
    [
      "Vì sao agentic retrieval chạy các subquery song song?",
      "Để độ trễ gần bằng subquery chậm nhất thay vì cộng dồn; kết quả của mỗi subquery vẫn được rerank riêng.",
    ],
    [
      "CRAG làm gì khi mọi tài liệu tìm được đều kém?",
      "Bỏ hết các tài liệu đó, viết lại query thành từ khoá rồi tìm trên web.",
    ],
    [
      "Câu hỏi nào vector RAG trả lời kém mà GraphRAG global làm tốt?",
      "Câu hỏi bao quát cả kho, như các chủ đề chính là gì; global search gộp câu trả lời từ tóm tắt community.",
    ],
  ],
});
