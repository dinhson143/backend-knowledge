BK.topic({
  id: "ai-builtin-tools",
  track: "ai",
  section: "ai-claude-api",
  title: "Tool có sẵn: web search, fetch, code",
  goal: "Cấu hình web search, web fetch, code execution và giữ đúng trạng thái qua các lượt",
  needs: ["ai-tool-use"],
  tldr: {
    t: "Web search, web fetch và code execution là **server tool**: Anthropic chạy, app khai báo và đặt giới hạn. Muốn lượt sau nối tiếp, app gửi lại nguyên block kết quả và `container.id`.",
    why: "Server tool chạy trong vòng lặp phía API nên app không gửi `tool_result`; cơ chế chung (`server_tool_use`, `pause_turn`) nằm ở bài Tool use & thiết kế tool. Bài này nói cấu hình riêng của từng tool. Kết quả search mang `encrypted_content` mà API cần giải mã ở lượt sau (https://platform.claude.com/docs/en/agents-and-tools/tool-use/web-search-tool). Container của code execution chỉ được dùng lại khi app gửi lại id của nó (https://platform.claude.com/docs/en/agents-and-tools/tool-use/code-execution-tool).",
  },
  story: {
    problem: "Agent nghiên cứu đọc mọi trang tìm được, nhồi cả trang web vào context và mất file phân tích sau mỗi request.",
    idea: "Giới hạn domain và số lần gọi, cho code lọc kết quả trước khi vào context, rồi giữ container qua các lượt.",
    tradeoff: "Dynamic filtering chạy trong container lưu dữ liệu tới 30 ngày, nên mặc định nằm ngoài ZDR.",
  },
  diagrams: [
    {
      src: "content/svg/ai-builtin-tools.svg",
      caption: "Bảy bước đánh số khớp với mục \"Một lượt nghiên cứu có dynamic filtering\": khai báo tool, API cấp container, code gọi search rồi fetch, code lọc trước khi vào context, response trả container và file, lượt sau gửi lại đúng trạng thái.",
      source: "https://platform.claude.com/docs/en/agents-and-tools/tool-use/server-tools",
    },
  ],
  sections: [
    {
      title: "Một lượt nghiên cứu có dynamic filtering",
      intro: "Với bản web tool mới, Claude không đọc thẳng kết quả mà viết code lọc trước. Bảy bước dưới đây đi từ lúc khai báo tool tới lượt sau.",
      flow: true,
      points: [
        {
          t: "**Khai báo tool và giới hạn** — app thêm `web_search`, `web_fetch` bản có dynamic filtering vào `tools`, kèm `max_uses` và danh sách domain.",
          why: "Dynamic filtering có từ `web_search_20260209` và `web_fetch_20260209`; bản cơ bản là `web_search_20250305` và `web_fetch_20250910` (https://platform.claude.com/docs/en/agents-and-tools/tool-use/web-search-tool). Mọi cấu hình nằm trên chính object tool. Admin có thể tắt hai tool này trong Console; khi đó request có tool bị lỗi 400 `invalid_request_error`, không phải lỗi nằm trong kết quả.",
        },
        {
          t: "**API tự cấp container** — khi dynamic filtering chạy, API tạo container code execution cho request mà app không cần khai tool `code_execution`.",
          why: "Từ bản `_20260209`, trường `allowed_callers` của web tool mặc định là `[\"code_execution_20260120\"]`: tool được gọi từ code chứ không gọi trực tiếp (https://platform.claude.com/docs/en/agents-and-tools/tool-use/server-tools). Search và fetch dùng chung một container. Nếu app tự khai thêm `code_execution` thì phải dùng bản `20260120` trở lên, vì API từ chối bản cũ hơn đi cùng các web tool này.",
        },
        {
          t: "**Code gọi web search** — Claude viết code gọi `web_search`; API áp danh sách domain và đếm lần gọi vào `max_uses`.",
          why: "`max_uses` tính cả lần search lỗi và áp cho cả turn, kể cả khi turn kéo dài qua nhiều request sau `pause_turn` (https://platform.claude.com/docs/en/agents-and-tools/tool-use/web-search-tool). Vượt giới hạn khi gọi trực tiếp thì nhận block lỗi `max_uses_exceeded`; vượt khi gọi từ code thì lần chạy code kết thúc bằng lỗi. Riêng lần search do code chạy ở request trước trong cùng turn thì không cộng vào giới hạn của request sau.",
        },
        {
          t: "**Fetch trang đã thấy** — code gọi `web_fetch` cho URL lấy từ kết quả search; URL chưa từng xuất hiện trong hội thoại bị từ chối.",
          why: "URL hợp lệ phải đến từ tin nhắn user, kết quả client tool, hoặc kết quả web search, web fetch trước đó. URL chỉ có trong output của Claude hay trong system prompt thì không fetch được (https://platform.claude.com/docs/en/agents-and-tools/tool-use/web-fetch-tool). Quy tắc này làm khó việc lộ dữ liệu (exfiltration) qua một URL do Claude tự ghép, nhưng không loại bỏ hẳn rủi ro. Kết quả client tool vẫn được tính là nguồn kể cả khi in lại chữ Claude viết, nên cần thu hẹp bằng `url_sources`. Vi phạm thì nhận lỗi `url_not_in_prior_context`.",
        },
        {
          t: "**Lọc trước khi vào context** — code chỉ giữ phần liên quan, và Claude chỉ đọc output của code thay vì toàn bộ trang.",
          why: "Web search cơ bản nạp mọi kết quả vào context, trong đó nhiều phần không liên quan; lọc bằng code giảm token ở các request search nhiều (https://platform.claude.com/docs/en/agents-and-tools/tool-use/web-search-tool). Mỗi cặp block search hoặc fetch do code gọi có trường `caller` trỏ về lần chạy code đó. Bản `_20260318` có `response_inclusion: \"excluded\"` để bỏ các cặp block này khỏi response; token không đổi vì Claude vốn chỉ đọc output của code.",
        },
        {
          t: "**Trả lời kèm kết quả** — response có câu trả lời và các block kết quả; khi app khai `code_execution`, có thêm `container` và `file_id`.",
          why: "Response có object `container` chứa `id` và `expires_at` khi Claude chạy code execution. Mỗi lần chạy `bash_code_execution` có một thư mục rỗng `$OUTPUT_DIR`, và chỉ file ở cấp đầu của thư mục này được thu lại; file ghi chỗ khác vẫn nằm trong container (https://platform.claude.com/docs/en/agents-and-tools/tool-use/code-execution-tool). Tool gặp lỗi thì API vẫn trả HTTP 200 và đặt lỗi trong block kết quả, ví dụ `web_search_tool_result_error`. Web search luôn bật citations; web fetch chỉ có khi bật `citations.enabled`.",
        },
        {
          t: "**Giữ trạng thái cho lượt sau** — app gửi lại nguyên các block, kể cả `encrypted_content`, cùng `container.id`, rồi tải file bằng Files API.",
          why: "API giải mã `encrypted_content` để đưa lại kết quả search vào context; trường này thiếu hoặc bị sửa thì request lỗi 400 (https://platform.claude.com/docs/en/agents-and-tools/tool-use/web-search-tool). Không gửi `container.id` thì request chạy trong container mới và mất file của các bước trước (https://platform.claude.com/docs/en/agents-and-tools/tool-use/server-tools). Upload qua Files API, block `container_upload` và file nào tải về được nằm ở bài File, PDF, ảnh & citations.",
        },
      ],
    },
    {
      title: "Ví dụ: khai báo ba tool",
      intro: "Thân request cho agent nghiên cứu chỉ đọc tài liệu Python. Id model và phiên bản tool đổi theo thời gian, nên lấy bản hiện hành từ tài liệu.",
      code: {
        lang: "json",
        lines: [
          "{",
          "  \"model\": \"<model id>\",",
          "  \"max_tokens\": 4096,",
          "  \"tools\": [",
          "    {",
          ["      \"type\": \"web_search_20260318\", \"name\": \"web_search\",", "bản có dynamic filtering"],
          ["      \"max_uses\": 5,", "tính cho cả turn, kể cả lần lỗi"],
          ["      \"allowed_domains\": [\"docs.python.org\"]", "không khai cùng lúc với blocked_domains"],
          "    },",
          "    {",
          "      \"type\": \"web_fetch_20260318\", \"name\": \"web_fetch\",",
          ["      \"max_uses\": 3,", "web fetch không có giới hạn mặc định"],
          ["      \"max_content_tokens\": 50000,", "chỉ cắt văn bản, không cắt PDF"],
          ["      \"citations\": { \"enabled\": true }", "mặc định tắt với web fetch"],
          "    },",
          ["    { \"type\": \"code_execution_20260120\", \"name\": \"code_execution\" }", "cần khi muốn lấy file về; dùng chung container với web tool"],
          "  ],",
          ["  \"container\": \"<id từ response trước>\",", "bỏ trường này ở request đầu"],
          "  \"messages\": [ ... ]",
          "}",
        ],
      },
    },
    {
      title: "Ba server tool, cấu hình chính",
      intro: "Mỗi tool có tham số và mã lỗi riêng. Mọi lỗi của tool nằm trong block kết quả của response 200.",
      table: {
        head: ["Tool", "Dùng khi", "Cấu hình chính", "Lỗi hay gặp"],
        rows: [
          {
            cells: ["`web_search`", "Cần thông tin mới hoặc đã đổi sau ngày cắt dữ liệu huấn luyện.", "`max_uses`, `allowed_domains` hoặc `blocked_domains`, `user_location`.", "`max_uses_exceeded`, `too_many_requests`, `query_too_long`."],
            why: "`user_location` có `type: \"approximate\"` và ít nhất một trong `city`, `region`, `country` (mã ISO hai chữ cái), `timezone` (mã IANA) (https://platform.claude.com/docs/en/agents-and-tools/tool-use/web-search-tool). Lỗi `request_too_large` thường do danh sách domain quá dài. Search thành công mà không khớp gì thì trả mảng `content` rỗng, không phải lỗi.",
          },
          {
            cells: ["`web_fetch`", "Đã có URL cụ thể và cần đọc trọn trang HTML hoặc PDF.", "`max_uses`, danh sách domain, `max_content_tokens`, `citations`, `url_sources`.", "`url_not_in_prior_context`, `url_not_allowed`, `content_too_large`."],
            why: "Web fetch chỉ nhận văn bản, HTML và PDF; loại khác trả `unsupported_content_type`, URL dài hơn 250 ký tự trả `url_too_long` (https://platform.claude.com/docs/en/agents-and-tools/tool-use/web-fetch-tool). `url_not_allowed` gồm cả URL bị lọc domain, địa chỉ nội bộ, `robots.txt` chặn, hoặc URL có vẻ chứa credential mà app không cung cấp.",
          },
          {
            cells: ["`code_execution`", "Cần tính toán, phân tích file hoặc sinh file mà không cần mạng.", "Chỉ có `type` và `name`; dùng lại container qua tham số `container`.", "`execution_time_exceeded`, `output_file_too_large`, `file_not_found`."],
            why: "`code_execution_20250825` chạy lệnh Bash và thao tác file; `code_execution_20260120` thêm giữ trạng thái REPL và programmatic tool calling; `code_execution_20260521` cùng runtime nhưng mô tả tool báo cho Claude giới hạn 90 giây mỗi cell Python (https://platform.claude.com/docs/en/agents-and-tools/tool-use/code-execution-tool). Container đã hết hạn thì request báo lỗi; gửi lại request không có `container` để nhận container mới.",
          },
        ],
      },
    },
    {
      title: "Web tool gọi trực tiếp hay qua code",
      intro: "Trường `allowed_callers` quyết định web tool chạy thẳng hay chạy trong container. Lựa chọn này đổi cả lượng token lẫn chính sách dữ liệu.",
      table: {
        head: ["Cách gọi", "Cấu hình", "Context nhận gì", "Dữ liệu"],
        rows: [
          {
            cells: ["Trực tiếp", "Bản cơ bản, hoặc `allowed_callers: [\"direct\"]` trên bản mới.", "Toàn bộ kết quả search hoặc nội dung trang fetch.", "Đủ điều kiện ZDR, cả bản cơ bản lẫn bản mới đặt `direct`."],
            why: "Với model không hỗ trợ programmatic tool calling, web tool bản mới bắt buộc có `[\"direct\"]`; thiếu thì API trả lỗi 400 yêu cầu đặt trường này (https://platform.claude.com/docs/en/agents-and-tools/tool-use/server-tools). Kể cả khi đủ điều kiện ZDR, website được fetch vẫn có thể lưu tham số trong URL theo chính sách riêng của họ.",
          },
          {
            cells: ["Qua code (dynamic filtering)", "Mặc định của web tool từ bản `_20260209`.", "Chỉ phần code giữ lại sau khi lọc.", "Mặc định nằm ngoài ZDR vì chạy trong container."],
            why: "Dynamic filtering dựa vào code execution (https://platform.claude.com/docs/en/agents-and-tools/tool-use/server-tools), mà dữ liệu container được lưu tới 30 ngày (https://platform.claude.com/docs/en/agents-and-tools/tool-use/code-execution-tool). Web search bản mới cũng mất HIPAA readiness theo mặc định, còn web fetch vốn không thuộc diện HIPAA. Bảng đầy đủ về tính năng nào thuộc diện ZDR nằm ở bài System card, AUP & dữ liệu.",
          },
        ],
      },
    },
    {
      title: "Chọn tool có sẵn hay tự viết",
      intro: "Câu hỏi chính là code chạy ở đâu và có cần mạng hay không. Điều khiển giao diện máy tính nằm ở bài Agent dùng máy tính & trình duyệt.",
      table: {
        head: ["Nhu cầu", "Tool", "Ai chạy"],
        rows: [
          ["Tra cứu tin mới trên web.", "`web_search`.", "Anthropic."],
          ["Đọc một trang hoặc PDF đã biết URL.", "`web_fetch`.", "Anthropic."],
          {
            cells: ["Phân tích CSV, vẽ biểu đồ, sinh file báo cáo.", "`code_execution`.", "Anthropic, trong container không có internet."],
            why: "Container chỉ có thư viện cài sẵn và không gọi được mạng ra ngoài, nên dữ liệu phải đi vào qua Files API và block `container_upload` (https://platform.claude.com/docs/en/agents-and-tools/tool-use/code-execution-tool).",
          },
          {
            cells: ["Chạy lệnh trên máy hoặc repo của bạn.", "Bash tool `bash_20250124`.", "App của bạn, trong một bash process sống qua nhiều lần gọi."],
            why: "App chạy mọi lệnh Claude yêu cầu, nên tài liệu khuyên chạy trong container hoặc VM với user quyền thấp nhất (https://platform.claude.com/docs/en/agents-and-tools/tool-use/bash-tool). Thêm vào đó: duyệt lệnh bằng allowlist, giới hạn CPU, bộ nhớ, đĩa, ghi log mọi lệnh và xoá secret khỏi output. API không tự cắt `tool_result`, nên app phải tự cắt output lớn.",
          },
          {
            cells: ["Sửa file trong repo của bạn.", "Text editor `text_editor_20250728`.", "App của bạn."],
            why: "Tool tên `str_replace_based_edit_tool`, có các lệnh `view`, `create`, `str_replace`, `insert`; `undo_edit` đã bị bỏ từ bản `20250429` (https://platform.claude.com/docs/en/agents-and-tools/tool-use/text-editor-tool). `old_str` phải khớp chính xác cả khoảng trắng; app trả lỗi khi không khớp hoặc khớp nhiều chỗ.",
          },
          {
            cells: ["Search nội bộ, sandbox có mạng, hoặc dữ liệu không được rời hệ thống.", "Tool tự viết.", "App của bạn."],
            why: "Web search chỉ tìm trên web công khai, còn container của code execution không có internet. Khi cần chỉ mục riêng hoặc phải giữ dữ liệu trong hạ tầng của mình, hãy tự viết tool theo bài Tool use & thiết kế tool.",
          },
        ],
      },
    },
    {
      title: "Web search và web fetch: điều dễ sai",
      points: [
        {
          t: "**Chỉ một danh sách domain** — khai cả `allowed_domains` lẫn `blocked_domains` trong cùng request thì API trả lỗi 400.",
          why: "Domain viết không kèm scheme; `example.com` tự bao cả subdomain, còn `docs.example.com` chỉ khớp đúng subdomain đó (https://platform.claude.com/docs/en/agents-and-tools/tool-use/server-tools). Wildcard `*` chỉ được đặt trong path, không đặt trong tên domain. Nên dùng tên domain ASCII, vì ký tự Unicode trông giống chữ Latin có thể lách bộ lọc (homograph).",
        },
        {
          t: "**Path chỉ dùng cho search** — web search khớp được `example.com/blog`, còn web fetch chỉ so tên domain.",
          why: "Với web fetch, một mục có path không bao giờ khớp URL nào (https://platform.claude.com/docs/en/agents-and-tools/tool-use/server-tools). Dùng chung một danh sách có path cho cả hai tool thì web fetch không khớp mục nào và mọi URL đều bị chặn.",
        },
        {
          t: "**Admin giới hạn trước** — domain ở request nằm ngoài allowlist mà admin đặt trong Console thì request bị lỗi.",
          why: "`allowed_domains` ở request phải là tập con của danh sách cho phép cấp tổ chức; mục trùng với domain tổ chức chặn bị từ chối với lỗi 400 nêu rõ mục xung đột (https://platform.claude.com/docs/en/agents-and-tools/tool-use/server-tools).",
        },
        {
          t: "**`max_content_tokens` chỉ cắt văn bản** — PDF vượt giới hạn trang hoặc kích thước không bị cắt mà trả lỗi `content_too_large`.",
          why: "PDF và ảnh đã có trong hội thoại cũng tính vào giới hạn này, nên bỏ bớt chúng có thể giúp lần fetch thành công (https://platform.claude.com/docs/en/agents-and-tools/tool-use/web-fetch-tool). Với văn bản, giới hạn token chỉ gần đúng.",
        },
        {
          t: "**Fetch có thể trả cache** — đặt `use_cache: false` khi cần nội dung mới nhất, đổi lại độ trễ cao hơn.",
          why: "Tham số này có từ `web_fetch_20260309` (https://platform.claude.com/docs/en/agents-and-tools/tool-use/web-fetch-tool). Web fetch cũng không chạy JavaScript; trang render phía client cần một công cụ trình duyệt do app điều khiển.",
        },
        {
          t: "**Thu hẹp nguồn URL bằng `url_sources`** — tắt nguồn từ kết quả client tool, hoặc chỉ cho phép một số tool cụ thể.",
          why: "Mặc định kết quả client tool được tính là nguồn URL, kể cả khi nó in lại chữ do Claude viết, ví dụ tool chạy code in ra URL Claude tự đặt (https://platform.claude.com/docs/en/agents-and-tools/tool-use/web-fetch-tool). URL có vẻ chứa credential cũng bị từ chối, trừ khi credential đó có trong system prompt hoặc trong chữ của tin nhắn user.",
        },
      ],
    },
    {
      title: "Code execution: vòng đời container",
      points: [
        {
          t: "**Không có internet** — container chỉ có thư viện cài sẵn; Claude không tải thêm package lúc chạy.",
          why: "Container chạy Python 3.11 trên Linux, có sẵn pandas, numpy, scikit-learn, matplotlib, các thư viện đọc PDF, Excel, Word, cùng công cụ dòng lệnh như ripgrep và sqlite (https://platform.claude.com/docs/en/agents-and-tools/tool-use/code-execution-tool). Tài nguyên gồm 5 GiB RAM, 5 GiB đĩa và 1 CPU.",
        },
        {
          t: "**Mỗi request một container mới** — trừ khi app gửi lại id container từ response trước trong tham số `container`.",
          why: "Container nghỉ khoảng 5 phút thì được checkpoint; trong 30 ngày kể từ lúc tạo, request mang id của container sẽ khôi phục nó (https://platform.claude.com/docs/en/agents-and-tools/tool-use/code-execution-tool). `expires_at` trong response là mốc ngắn, được dời liên tục, không phải hạn 30 ngày. Gặp `pause_turn` mà quên id thì file của phần đầu turn cũng mất.",
        },
        {
          t: "**Biến Python giữ qua request** — chỉ với `code_execution_20260120` trở lên và có programmatic tool calling; bản cũ chỉ giữ file.",
          why: "Programmatic tool calling cho code trong container gọi các tool khác của request (https://platform.claude.com/docs/en/agents-and-tools/tool-use/code-execution-tool). Trên model không hỗ trợ programmatic tool calling, các bản mới chạy giống `code_execution_20250825`.",
        },
        {
          t: "**Hai sub-tool trong container** — `bash_code_execution` chạy lệnh shell, `text_editor_code_execution` xem, tạo và sửa file.",
          why: "Kết quả bash có `stdout`, `stderr`, `return_code` và danh sách `file_id`; kết quả sửa file trả diff dạng dòng (https://platform.claude.com/docs/en/agents-and-tools/tool-use/code-execution-tool). Hai sub-tool này chạy trong container của Anthropic, khác với bash tool và text editor mà app tự chạy.",
        },
        {
          t: "**Hai môi trường dễ lẫn** — app có cả bash tool thì system prompt phải nói rõ file và biến không dùng chung.",
          why: "Khi có cả hai, Claude làm việc trên hai máy khác nhau và đôi khi dùng nhầm tool hoặc tưởng trạng thái được chia sẻ (https://platform.claude.com/docs/en/agents-and-tools/tool-use/code-execution-tool). Web tool bản mới tự bật code execution, nên app đã có shell tool sẽ có môi trường thứ hai mà không khai báo gì.",
        },
        {
          t: "**Lưu dữ liệu 30 ngày** — container giữ file upload, artifact và output, nên code execution không thuộc diện ZDR.",
          why: "File mà code execution tạo trong Files API còn tới khi app xoá (https://platform.claude.com/docs/en/agents-and-tools/tool-use/code-execution-tool).",
        },
      ],
    },
  ],
  tips: [
    {
      t: "Đặt `max_uses` và danh sách domain cho agent nghiên cứu ngay từ đầu, vì web fetch không có giới hạn mặc định.",
      why: "Tài liệu cảnh báo web fetch có rủi ro lộ dữ liệu khi Claude xử lý input không tin cậy cùng dữ liệu nhạy cảm, và khuyên chỉ bật trong môi trường tin cậy (https://platform.claude.com/docs/en/agents-and-tools/tool-use/web-fetch-tool). Phòng thủ prompt injection nói chung nằm ở bài Bảo mật agent: prompt injection.",
    },
    "Lưu nguyên response vào lịch sử thay vì tự dựng lại block: thiếu `encrypted_content` hay `container.id` đều làm hỏng lượt sau.",
  ],
  cards: [
    ["Vì sao Claude không fetch được URL do chính nó viết ra?", "API chỉ cho fetch URL đã xuất hiện trong tin nhắn user, kết quả client tool hoặc kết quả search, fetch trước đó, để giảm rủi ro lộ dữ liệu."],
    ["Request thứ hai không thấy file phân tích của request đầu. Sai ở đâu?", "App không gửi lại id container, nên API tạo container mới. Gửi id đó trong tham số `container` khi container chưa hết hạn."],
    ["Cần web search mà vẫn giữ ZDR thì cấu hình gì?", "Đặt `allowed_callers: [\"direct\"]` để tắt dynamic filtering, hoặc dùng `web_search_20250305`; kết quả khi đó không đi qua container."],
  ],
});
