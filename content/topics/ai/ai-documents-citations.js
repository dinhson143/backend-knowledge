BK.topic({
  id: "ai-documents-citations",
  track: "ai",
  section: "ai-claude-api",
  title: "File, PDF, ảnh & citations",
  goal: "Đưa PDF, ảnh, văn bản vào Claude và nhận câu trả lời có nguồn kiểm được",
  needs: ["ai-messages-api"],
  tldr: {
    t: "Tài liệu vào Claude qua block `document` (PDF, văn bản) hoặc `image`. Bật `citations` thì mỗi ý khẳng định (claim) trong câu trả lời kèm vị trí đoạn nguồn, để code kiểm lại.",
    why: "Nguồn gửi bằng base64, URL hoặc `file_id`: Files API cho upload một lần rồi tham chiếu bằng `file_id` trong block `document`, `image` hoặc `container_upload` (https://platform.claude.com/docs/en/build-with-claude/files). Citations do API phân tích từ output của model, nên luôn trỏ tới vị trí có thật trong tài liệu bạn gửi (https://platform.claude.com/docs/en/build-with-claude/citations). Nhờ đó code của bạn kiểm được claim thay vì tin lời model.",
  },
  story: {
    problem: "Bot trả lời về hợp đồng 80 trang rất trôi chảy, nhưng không ai biết câu nào lấy từ trang nào, câu nào bịa.",
    idea: "Gửi hợp đồng thành block `document` có citations bật; mỗi claim trả về kèm số trang và câu gốc để hiển thị và đối chiếu.",
    tradeoff: "Tốn thêm input token cho chunking, không dùng chung được với structured output, và citations chỉ trỏ vào chữ, không trỏ vào hình.",
  },
  diagrams: [
    {
      src: "content/svg/ai-documents-citations.svg",
      caption: "Năm bước đánh số khớp với mục \"Từ file tới câu trả lời có nguồn\": upload lấy file_id, gửi block document có citations, API tách trang và cắt câu, Claude trả claim kèm vị trí, code đối chiếu và hiện nguồn.",
      source: "https://platform.claude.com/docs/en/build-with-claude/citations",
    },
  ],
  sections: [
    {
      title: "Từ file tới câu trả lời có nguồn",
      intro: "Một tài liệu đi qua năm bước, từ lúc upload tới lúc người dùng thấy số trang. Bước 1 là tuỳ chọn: gửi base64 hoặc URL thì bỏ qua.",
      flow: true,
      points: [
        {
          t: "**Upload lên Files API** — gửi file một lần tới `POST /v1/files`, nhận `file_id` để dùng lại ở nhiều request.",
          why: "Files API đã ra khỏi beta và không cần beta header nữa (https://platform.claude.com/docs/en/build-with-claude/files). Không có `file_id` thì mỗi request phải gửi lại cả file dưới dạng base64, làm payload lớn và dễ chạm giới hạn kích thước request. Upload chỉ là lưu trữ; nội dung file được tính như input token khi một request Messages dùng tới nó.",
        },
        {
          t: "**Gửi block document** — đặt block `document` với `citations.enabled: true`, kèm `title` và `context` nếu cần, rồi tới câu hỏi.",
          why: "Mọi tài liệu trong một request phải cùng bật hoặc cùng tắt citations; không trộn được (https://platform.claude.com/docs/en/build-with-claude/citations). `title` và `context` được chuyển cho model nhưng không bao giờ bị trích. `title` có giới hạn độ dài, nên metadata dài (ngày, phòng ban) đặt vào `context` dạng chữ hoặc JSON.",
        },
        {
          t: "**API tách và cắt tài liệu** — PDF thành ảnh từng trang kèm text trích ra; văn bản được cắt thành câu, gọi là chunk.",
          why: "Chunk là đơn vị nhỏ nhất Claude được trích: với PDF và văn bản thường, Claude trích một câu hoặc nối nhiều câu liền nhau thành một đoạn (https://platform.claude.com/docs/en/build-with-claude/citations). Vì PDF có cả ảnh trang, Claude đọc được biểu đồ và bảng (https://platform.claude.com/docs/en/build-with-claude/pdf-support). Nhưng citations chỉ trỏ vào text: Claude không trích được ảnh, kể cả ảnh trong PDF, nên một PDF scan không có lớp text thì không nhận được citation nào.",
        },
        {
          t: "**Claude trả claim kèm vị trí** — response gồm nhiều text block; block chứa claim có mảng `citations` trỏ về tài liệu.",
          why: "Mỗi citation có `document_index` (đếm từ 0 trên mọi block document của request, qua mọi message), `cited_text` và vị trí theo loại tài liệu (https://platform.claude.com/docs/en/build-with-claude/citations). Khi stream, mỗi citation tới riêng dưới dạng delta `citations_delta` trong event `content_block_delta`. Code ghép text phải giữ ranh giới block, nếu không sẽ mất chỗ gắn citation.",
        },
        {
          t: "**Code đối chiếu và hiện nguồn** — dùng `document_index` và vị trí để mở đúng trang, đặt `cited_text` cạnh claim.",
          why: "Trang PDF đếm từ 1 và trang kết thúc là loại trừ; vị trí ký tự và chỉ số block đếm từ 0, đầu cuối cũng loại trừ (https://platform.claude.com/docs/en/build-with-claude/citations). Nhầm giữa hai quy ước này thì giao diện mở lệch một trang hoặc cắt lệch đoạn trích mà không báo lỗi gì. `cited_text` không tính vào output token, và gửi lại ở lượt sau cũng không tính vào input token.",
        },
      ],
    },
    {
      title: "Ví dụ: request có tài liệu và citations",
      intro: "Thân request Messages gửi một PDF đã upload rồi hỏi. Id model đổi theo thời gian, nên lấy id hiện hành từ Models API (https://platform.claude.com/docs/en/models/overview), đừng chép ví dụ cũ.",
      code: {
        lang: "json",
        lines: [
          "{",
          "  \"model\": \"<model id>\",",
          "  \"max_tokens\": 1024,",
          "  \"messages\": [{",
          "    \"role\": \"user\",",
          "    \"content\": [",
          "      {",
          "        \"type\": \"document\",",
          ["        \"source\": { \"type\": \"file\", \"file_id\": \"file_011...\" },", "hoặc `base64` / `url`; văn bản thường dùng `\"type\": \"text\"`"],
          ["        \"title\": \"Hợp đồng dịch vụ 2026\",", "model đọc được, không bị trích"],
          ["        \"context\": \"Bản đã ký, hiệu lực từ 01/03\",", "metadata dài đặt ở đây"],
          ["        \"citations\": { \"enabled\": true },", "mọi document trong request phải cùng một giá trị"],
          ["        \"cache_control\": { \"type\": \"ephemeral\" }", "cache tài liệu, không cache được citation"],
          "      },",
          ["      { \"type\": \"text\", \"text\": \"Phí phạt chấm dứt sớm là bao nhiêu?\" }", "câu hỏi đặt sau tài liệu"],
          "    ]",
          "  }]",
          "}",
        ],
      },
    },
    {
      title: "Loại nội dung nào đi vào block nào",
      intro: "Block quyết định cách API xử lý và cách citations trỏ về. File mà block `document` không đọc được thì chuyển đổi trước khi gửi.",
      table: {
        head: ["Nội dung", "Block và nguồn", "Citations trỏ về"],
        rows: [
          {
            cells: ["PDF", "`document`, nguồn `base64`, `url` hoặc `file`.", "Khoảng trang, đếm từ 1."],
            why: "PDF không được có mật khẩu hay mã hoá (https://platform.claude.com/docs/en/build-with-claude/pdf-support). Trên Amazon Bedrock và Claude Models on Google Cloud (Google managed), PDF chỉ nhận nguồn base64.",
          },
          {
            cells: ["Văn bản thường", "`document`, nguồn `text` hoặc file `text/plain`.", "Khoảng ký tự, đếm từ 0."],
            why: "File `.csv`, `.md` là văn bản thường, nên upload được với content type `text/plain` (https://platform.claude.com/docs/en/build-with-claude/files). API tự cắt nội dung thành câu để làm chunk.",
          },
          {
            cells: ["Custom content", "`document`, nguồn `content` là danh sách text block.", "Khoảng block, đếm từ 0."],
            why: "API không cắt thêm: mỗi text block bạn đưa là một chunk (https://platform.claude.com/docs/en/build-with-claude/citations). Dùng khi muốn trích theo gạch đầu dòng, theo lượt nói trong transcript, hoặc không muốn trích nửa chừng một mục.",
          },
          {
            cells: ["Kết quả tìm kiếm", "`search_result`, trong tool result hoặc message của user.", "Khoảng block trong kết quả."],
            why: "Mỗi `search_result` có `source`, `title` và `content` là danh sách text block; citation kiểu `search_result_location` mang lại `source` và `title` bạn đã gán (https://platform.claude.com/docs/en/build-with-claude/search-results). Citations của search result mặc định tắt, và mọi search result trong một request phải cùng cấu hình.",
          },
          {
            cells: ["Ảnh", "`image`, nguồn `base64`, `url` hoặc `file`.", "Không trích được ảnh."],
            why: "Ảnh nhận JPEG, PNG, GIF và WebP; GIF động chỉ lấy khung đầu (https://platform.claude.com/docs/en/build-with-claude/vision). Muốn trả lời về ảnh có nguồn thì bạn phải tự gắn nhãn ảnh và tự đối chiếu.",
          },
          {
            cells: ["Word, Excel", "Không có block riêng; chuyển sang text hoặc PDF.", "Theo block sau khi chuyển."],
            why: "Trang Files API khuyên chuyển `.docx`, `.xlsx` thành văn bản thường; `.docx` có hình thì đổi sang PDF để giữ phần đọc hình và vẫn có citations (https://platform.claude.com/docs/en/build-with-claude/files). Muốn phân tích dữ liệu bằng code thay vì đọc như chữ thì gửi qua block `container_upload` cho code execution tool.",
          },
        ],
      },
    },
    {
      title: "Files API: lưu ở đâu, ai đọc được",
      intro: "File nằm ở workspace, không gắn với người dùng cuối hay phiên. Ứng dụng nhiều tenant phải tự giữ ranh giới đó.",
      points: [
        {
          t: "**Phạm vi là workspace** — mọi API key của workspace đọc được mọi file trong workspace đó.",
          why: "Docs cảnh báo không bao giờ nhận `file_id` từ người dùng cuối: một id do user gửi lên có thể đọc file người khác đã upload (https://platform.claude.com/docs/en/build-with-claude/files). Coi `file_id` là tham chiếu phía server, và tự lưu bảng ánh xạ user với file trong ứng dụng.",
        },
        {
          t: "**Mỗi tenant một workspace** — workspace là ranh giới cô lập file, nên tách tenant bằng workspace và key riêng.",
          why: "Trang Files API khuyên tạo workspace riêng cho mỗi tenant để dữ liệu được cô lập cứng (https://platform.claude.com/docs/en/build-with-claude/files). Trên Claude Platform on AWS và Google Cloud, quyền vào workspace do IAM của nhà cung cấp quyết định, nên kiểm lại cách IAM phủ workspace trước khi dựa vào nó.",
        },
        {
          t: "**File upload không tải về được** — chỉ file do skill hoặc code execution tool tạo ra mới có `downloadable: true`.",
          why: "Tải một file bạn đã upload trả lỗi 400 (https://platform.claude.com/docs/en/build-with-claude/files). File cũng không sửa hay đổi tên được: muốn đổi nội dung thì upload file mới rồi xoá file cũ.",
        },
        {
          t: "**Vòng đời** — file còn tới khi bạn xoá; đặt `expires_in_seconds` lúc upload thì tự hết hạn.",
          why: "Giá trị hết hạn nằm trong khoảng 1 giờ tới 90 ngày và chỉ đặt được một lần lúc upload (https://platform.claude.com/docs/en/build-with-claude/files). Request Messages tham chiếu file đã hết hạn thất bại trước khi model chạy. Files API không thuộc diện zero data retention, nên dữ liệu nhạy cảm cần chính sách xoá rõ ràng.",
        },
        {
          t: "**Giới hạn** — mỗi file tối đa 500 MB, mỗi tổ chức 1 TB; file lớn hơn context window vẫn bị từ chối.",
          why: "Upload được file 500 MB không có nghĩa là model đọc được nó: request dùng file vượt context window trả lỗi 400 (https://platform.claude.com/docs/en/build-with-claude/files). Các lệnh gọi Files API có rate limit riêng, khoảng 500 request mỗi phút.",
        },
      ],
    },
    {
      title: "PDF và ảnh: những giới hạn thường gặp",
      intro: "Số liệu lấy từ docs lúc viết bài. Giới hạn đổi theo model và nền tảng, nên tra lại hai trang PDF support và Vision trước khi dựa vào.",
      table: {
        head: ["Hạng mục", "Giới hạn", "Cách xử lý"],
        rows: [
          {
            cells: ["Kích thước request", "128 MB trên Claude API; nền tảng khác có mức riêng.", "Upload qua Files API để payload chỉ còn `file_id`."],
            why: "Giới hạn kích thước áp cho cả request, nên nhiều ảnh hay PDF base64 dễ chạm trần trước giới hạn số trang (https://platform.claude.com/docs/en/build-with-claude/vision). Kể cả dùng Files API, request có nhiều file lớn vẫn có thể lỗi.",
          },
          {
            cells: ["Số trang PDF", "600 trang mỗi request; 100 trang nếu context window dưới 1M token.", "Cắt PDF thành phần nhỏ và hỏi từng phần."],
            why: "PDF dày chữ nhỏ, bảng phức tạp hay nhiều hình có thể lấp đầy context window trước khi chạm giới hạn trang (https://platform.claude.com/docs/en/build-with-claude/pdf-support). Mỗi trang xử lý như một ảnh, nên giảm độ phân giải ảnh nhúng trong PDF cũng giúp request nhẹ hơn.",
          },
          {
            cells: ["Token mỗi trang PDF", "Text khoảng 1.500–3.000 token cộng tối đa 1.568 token ảnh.", "Đếm trước bằng token counting."],
            why: "Một trang PDF tốn cả token chữ lẫn token ảnh, vì API gửi cả hai cho model (https://platform.claude.com/docs/en/build-with-claude/pdf-support). Endpoint token counting cho con số thật với PDF cụ thể của bạn trước khi chạy hàng loạt.",
          },
          {
            cells: ["Kích thước ảnh", "Tối đa 8000×8000 px; quá 20 ảnh thì mỗi cạnh không quá 3000 px.", "Resize trước khi gửi."],
            why: "Ngưỡng 20 tính mọi block `image` trong request, gồm ảnh của lượt cũ gửi lại và ảnh trong `tool_result` (https://platform.claude.com/docs/en/build-with-claude/vision). Mỗi ảnh base64 tối đa 10 MB trên Claude API, 5 MB trên Amazon Bedrock và Google Cloud (Google managed).",
          },
          {
            cells: ["Token của ảnh", "Mỗi ô 28×28 px là một visual token.", "Ảnh lớn bị thu nhỏ; resize trước để biết chắc số token."],
            why: "Một ảnh tốn ⌈rộng/28⌉ × ⌈cao/28⌉ visual token (https://platform.claude.com/docs/en/build-with-claude/vision). Mỗi model có trần cạnh dài và trần visual token; ảnh vượt trần bị thu nhỏ giữ tỉ lệ. Model đời mới có tier độ phân giải cao hơn, tốn tới khoảng ba lần token cho cùng một ảnh, nên tra bảng tier trên trang Vision.",
          },
        ],
      },
      points: [
        {
          t: "**Tài liệu trước, câu hỏi sau** — đặt PDF và ảnh trước phần text hỏi; nhiều ảnh thì gắn nhãn `Image 1:`, `Image 2:`.",
          why: "Docs Vision ghi Claude làm tốt nhất khi ảnh đứng trước text, giống quy tắc đặt tài liệu dài trước câu hỏi (https://platform.claude.com/docs/en/build-with-claude/vision). Nhãn giúp bạn và Claude gọi đúng ảnh ở lượt sau. Với PDF, docs khuyên dùng số trang logic như trình xem PDF hiển thị (https://platform.claude.com/docs/en/build-with-claude/pdf-support).",
        },
        {
          t: "**Hạn chế của vision** — Claude không nêu tên người trong ảnh, đếm vật nhỏ chỉ gần đúng, không nhận biết ảnh do AI tạo.",
          why: "Docs còn ghi toạ độ chỉ gần đúng, ảnh mờ, xoay hoặc dưới 200 px dễ đọc sai, và không thay chẩn đoán phim CT hay MRI (https://platform.claude.com/docs/en/build-with-claude/vision). Việc cần chính xác tuyệt đối thì phải có người duyệt.",
        },
      ],
    },
    {
      title: "Giữ cặp claim–nguồn khi trích xuất",
      intro: "Trích xuất trường từ tài liệu mà vẫn cần nguồn cho từng giá trị là chỗ hay vấp nhất.",
      points: [
        {
          t: "**Citations không đi cùng structured output** — bật citations mà gửi kèm `output_config.format` thì API trả lỗi 400.",
          why: "Citations cần xen citation vào giữa các text block, điều mà JSON schema chặt của structured output không cho phép (https://platform.claude.com/docs/en/build-with-claude/citations). Lỗi xảy ra khi bất kỳ block `document` hay `search_result` nào bật citations. Cơ chế structured output nằm ở bài Structured output & JSON schema.",
        },
        {
          t: "**Mỗi trường một dòng** — yêu cầu trả lời dạng `tên_trường: giá trị`, mỗi dòng có trích dẫn, rồi code tự dựng JSON.",
          why: "Response bị cắt thành nhiều text block, nên code đọc các block theo thứ tự và gán `citations` của mỗi block cho mọi dòng chứa một phần text của block đó (https://platform.claude.com/docs/en/build-with-claude/citations). Prompt đòi chỉ trả JSON vẫn chạy, nhưng response có thể gần như không còn citation.",
        },
        {
          t: "**Kiểm từng trường** — trường nào thiếu giá trị hoặc thiếu citation thì đánh dấu để người xem lại.",
          why: "API không bảo đảm trường nào cũng có giá trị và citation (https://platform.claude.com/docs/en/build-with-claude/citations). Không kiểm thì một giá trị model suy ra, không có nguồn, lọt vào dữ liệu như thể đã được trích từ tài liệu.",
        },
        {
          t: "**Cache tài liệu, không cache citation** — đặt `cache_control` trên block document để hỏi nhiều lần cùng một tài liệu.",
          why: "Citation trong response không cache được, nhưng tài liệu nguồn thì được (https://platform.claude.com/docs/en/build-with-claude/citations). Citations cũng chạy cùng token counting và batch. Cơ chế cache nằm ở bài Prompt caching, batch & chi phí.",
        },
      ],
    },
    {
      title: "Nhét cả tài liệu hay dựng RAG",
      intro: "Hai cách đưa tri thức vào Claude, chọn theo kích thước kho tài liệu và tần suất thay đổi.",
      table: {
        head: ["Cách", "Hợp khi", "Đánh đổi"],
        rows: [
          {
            cells: ["Cả tài liệu trong prompt", "Kho tài liệu dưới khoảng 200.000 token và ít đổi.", "Mỗi request trả token cho cả kho, nên cần prompt caching."],
            why: "Anthropic gợi ý kho dưới khoảng 200.000 token (chừng 500 trang) thì đưa cả vào prompt, không cần retrieval; prompt caching làm cách này nhanh và rẻ hơn (https://www.anthropic.com/engineering/contextual-retrieval). Citations hoạt động như nhau, chỉ là có nhiều tài liệu hơn để trỏ tới.",
          },
          {
            cells: ["RAG trả về `search_result`", "Kho lớn, đổi thường xuyên, cần lọc theo quyền.", "Thêm pipeline retrieval; trả lời chỉ tốt bằng chunk tìm được."],
            why: "Tool tìm kiếm của bạn trả về block `search_result`, và Claude trích chúng như trích kết quả web search, kèm `source` bạn gán (https://platform.claude.com/docs/en/build-with-claude/search-results). Pipeline chunk, embed và retrieve nằm ở bài LLM Apps: RAG & Serving; cách viết tool ở bài Tool use & thiết kế tool.",
          },
          {
            cells: ["Contextual retrieval", "RAG mà chunk tách rời mất ngữ cảnh như tên công ty, quý.", "Tốn một lần gọi model cho mỗi chunk lúc nạp."],
            why: "Trước khi embed và lập chỉ mục BM25, Claude viết cho mỗi chunk một đoạn ngắn đặt nó vào ngữ cảnh tài liệu (https://www.anthropic.com/engineering/contextual-retrieval). Anthropic đo được số lần retrieval thất bại giảm khoảng 49%, và khoảng 67% khi thêm reranking.",
          },
        ],
      },
    },
  ],
  tips: [
    {
      t: "Câu hỏi về \"trả lời có nguồn\": nghĩ ngay tới citations trên block `document` hoặc `search_result`, không phải prompt bảo model tự trích.",
      why: "Citations của API luôn trỏ tới vị trí hợp lệ và `cited_text` không tính output token; trích bằng prompt có thể bịa câu trích (https://platform.claude.com/docs/en/build-with-claude/citations).",
    },
    {
      t: "Đề ghép citations với JSON schema là bẫy: API trả lỗi 400. Cách đúng là mỗi trường một dòng, code tự dựng JSON.",
      why: "Structured output ép response theo schema chặt, còn citations cần xen citation vào giữa các text block (https://platform.claude.com/docs/en/build-with-claude/citations).",
    },
  ],
  cards: [
    ["Vì sao không được nhận `file_id` từ người dùng cuối?", "File thuộc cả workspace, nên một id do user gửi có thể đọc file của user khác. Giữ ánh xạ user với file ở server."],
    ["PDF có biểu đồ: Claude đọc được biểu đồ không, và trích dẫn được không?", "Đọc được, vì mỗi trang gửi kèm ảnh. Nhưng citations chỉ trỏ vào text, không trỏ vào hình."],
    ["Muốn trích theo từng gạch đầu dòng thay vì từng câu thì làm gì?", "Dùng custom content document: mỗi text block là một chunk, API không cắt thêm, citation trả về chỉ số block."],
  ],
});
