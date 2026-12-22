BK.topic({
  id: "agentic-computer-use",
  track: "ai",
  section: "ai-agentic",
  title: "Agent dùng máy tính & trình duyệt",
  goal: "Dựng vòng nhìn màn hình rồi thao tác cho agent, chạy cô lập và có người duyệt",
  needs: ["agentic-harness-anatomy", "ai-builtin-tools"],
  tldr: {
    t: "**Computer use** cho agent dùng giao diện như người: model nhìn screenshot rồi chọn click, gõ, cuộn; harness thực thi và chụp lại. Cách này rộng nhất nhưng chậm nhất, nên dùng sau cùng.",
    why: "Claude (https://platform.claude.com/docs/en/agents-and-tools/tool-use/computer-use-tool), OpenAI (https://developers.openai.com/api/docs/guides/tools-computer-use) và Gemini (https://aistudio.google.com/docs/computer-use) đều mô tả cùng một vòng: model trả action, app thực thi, app gửi screenshot mới, lặp tới khi xong. Model không tự chạm vào máy nào; mọi cú click đi qua code của bạn, nên an toàn và độ chính xác phụ thuộc phần lớn vào harness. Vì vậy chỉ dùng nó khi API, MCP hay lệnh shell không làm được việc, và luôn chạy trong sandbox có người duyệt các bước có hậu quả.",
  },
  story: {
    problem: "Nhiều việc chỉ làm được qua giao diện: app nội bộ, trang không có API, app native. Agent chỉ biết gọi API thì bó tay.",
    idea: "Cho model tool screenshot, chuột và bàn phím. Model chọn action; harness đổi toạ độ, thực thi trong máy ảo rồi gửi ảnh mới về.",
    tradeoff: "Mỗi bước tốn một ảnh và một lượt gọi model. Model có thể click lệch, tưởng đã xong, hoặc làm theo lệnh cài trên trang.",
  },
  diagrams: [
    {
      src: "content/svg/agentic-computer-use.svg",
      caption: "Sáu bước đánh số như mục Một vòng nhìn rồi làm: gửi screenshot, nhận action có toạ độ, hỏi người khi action có hậu quả, đổi toạ độ và thực thi trong sandbox, chụp màn hình mới, và kiểm trạng thái thật khi model báo xong.",
      source: "https://platform.claude.com/docs/en/agents-and-tools/tool-use/computer-use-tool",
    },
  ],
  sections: [
    {
      title: "Một vòng nhìn rồi làm",
      intro: "Hãng nào cũng chạy cùng sáu bước. Bước 1 tới 5 lặp lại cho tới khi model trả lời bằng chữ thay vì action, hoặc harness tự dừng.",
      flow: true,
      points: [
        {
          t: "**Gửi task và screenshot** — harness gửi yêu cầu, khai báo tool điều khiển máy và đính kèm ảnh màn hình hiện tại.",
          why: "Với Gemini, app gửi screenshot ngay từ request đầu (https://aistudio.google.com/docs/computer-use); Claude có thể tự gọi action `screenshot` khi cần nhìn (https://platform.claude.com/docs/en/agents-and-tools/tool-use/computer-use-tool). Mỗi ảnh tốn khoảng 1.000 tới 1.800 token đầu vào với Claude, nên độ trễ và lượng token tăng nhanh theo số bước.",
        },
        {
          t: "**Nhận action có toạ độ** — model trả một hoặc nhiều lời gọi như click tại x,y, gõ chữ, nhấn phím, cuộn hoặc chờ.",
          why: "Bộ action gần giống nhau giữa các hãng: OpenAI có click, double_click, drag, move, scroll, keypress, type, wait, screenshot (https://developers.openai.com/api/docs/guides/tools-computer-use); Claude có thêm zoom để nhìn kỹ một vùng (https://platform.claude.com/docs/en/agents-and-tools/tool-use/computer-use-tool). Claude có thể trả nhiều action trong một lượt (batch), nên một lượt đã đủ hoàn tất một thao tác nhiều bước như điền xong cả form.",
        },
        {
          t: "**Kiểm từng action trước khi chạy** — action mua hàng, gửi dữ liệu, xoá hay đồng ý điều khoản thì dừng lại hỏi người.",
          why: "Vì một batch có thể hoàn tất cả một thao tác, Anthropic khuyên kiểm trước từng block chứ không chỉ trước cả lượt (https://platform.claude.com/docs/en/agents-and-tools/tool-use/computer-use-tool). Gemini gắn sẵn `safety_decision`; gặp `require_confirmation` thì app phải hỏi user và gửi `safety_acknowledgement` khi user đồng ý (https://aistudio.google.com/docs/computer-use). OpenAI coi việc gõ thông tin nhạy cảm vào form cũng là gửi dữ liệu ra ngoài (https://developers.openai.com/api/docs/guides/tools-computer-use). Cách thiết kế điểm duyệt nằm ở bài Escalation & người duyệt.",
        },
        {
          t: "**Đổi toạ độ rồi thực thi** — harness quy toạ độ trên ảnh về pixel màn hình thật, chạy action theo đúng thứ tự trong sandbox.",
          why: "Toạ độ model trả nằm trong không gian của ảnh nó thấy, không phải của màn hình (xem mục Ảnh và toạ độ). Với batch, Claude yêu cầu dừng ở action lỗi đầu tiên: action đó trả `is_error`, các action sau trả lỗi \"Not executed: an earlier computer action in this turn failed.\" (https://platform.claude.com/docs/en/agents-and-tools/tool-use/computer-use-tool). Bỏ sót một block không trả lời thì request bị từ chối với `invalid_request_error`. Chạy tiếp sau lỗi thì các click sau rơi vào một màn hình model không lường trước.",
        },
        {
          t: "**Chụp màn hình mới và lặp** — harness trả kết quả của từng action, kèm ảnh mới để model thấy hậu quả của việc vừa làm.",
          why: "Với OpenAI, app trả `computer_call_output` kèm screenshot, mang cùng `call_id` với lời gọi (https://developers.openai.com/api/docs/guides/tools-computer-use); Gemini trả ảnh trong `function_result` (https://aistudio.google.com/docs/computer-use). Một số app cần chờ sau thao tác; code mẫu của Anthropic chờ khoảng 0,5 giây sau mỗi action (https://platform.claude.com/docs/en/agents-and-tools/tool-use/computer-use-tool). Chụp quá sớm thì model thấy màn hình chưa cập nhật và có thể lặp lại cú click. Vòng mẫu cũng đặt trần số lượt để tránh lặp vô hạn; cách đặt trần ở bài Guardrail, ngân sách và điểm dừng.",
        },
        {
          t: "**Kiểm trạng thái thật** — khi model báo xong, harness đọc URL, dữ liệu backend hoặc file kết quả chứ không tin câu \"đã xong\".",
          why: "Anthropic ghi nhận Claude đôi khi hành xử như thể action đã thành công mà không kiểm lại, và khuyên nhắc model chụp màn hình sau mỗi bước (https://platform.claude.com/docs/en/agents-and-tools/tool-use/computer-use-tool). OpenAI cũng dặn kiểm kết quả đã lưu trước khi báo thành công (https://developers.openai.com/api/docs/guides/tools-computer-use). OSWorld chấm theo cách này: mỗi task có trạng thái đầu cố định và script kiểm kết quả bằng cách chạy thật (https://arxiv.org/abs/2404.07972); WebArena chấm tính đúng chức năng trên site (https://arxiv.org/abs/2307.13854). Các benchmark này được so ở bài Đọc benchmark agent công khai, còn cách viết grader ở bài Eval cho prompt & agent Claude.",
        },
      ],
    },
    {
      title: "Agent nhìn giao diện bằng gì",
      intro: "Trước khi cho agent điều khiển chuột, hãy hỏi có kênh nào chính xác hơn không. Bảng xếp từ hẹp và nhanh tới rộng và chậm.",
      table: {
        head: ["Cách", "Model thấy gì", "Mạnh", "Yếu"],
        rows: [
          {
            cells: ["API, MCP server hoặc lệnh shell", "Kết quả có cấu trúc của từng lời gọi.", "Nhanh, chính xác và dễ kiểm.", "Chỉ làm được việc mà ai đó đã viết tool cho."],
            why: "Claude Code thử MCP server, rồi Bash, rồi Claude in Chrome trước; chỉ khi không cách nào dùng được nó mới chuyển sang computer use, vì đó là cách rộng và chậm nhất (https://code.claude.com/docs/en/computer-use). Phần cài đặt tính năng này trong Claude Code nằm ở bài Cài, đăng nhập & nơi chạy Claude Code.",
          },
          {
            cells: ["Accessibility tree của trang", "Cây phần tử có vai trò, tên và mã tham chiếu, dạng chữ.", "Nhanh, ít mơ hồ, không cần model đọc ảnh.", "Chỉ dùng được trong trình duyệt hoặc app có accessibility tree tốt."],
            why: "Accessibility tree là cây mà trình duyệt dựng cho trình đọc màn hình: mỗi nút, ô nhập có vai trò và tên. Playwright MCP mặc định đưa cho model bản chụp dạng cây này thay cho pixel, nên nhanh, nhẹ và tránh sự mơ hồ của cách dựa trên screenshot (https://github.com/microsoft/playwright-mcp). Chế độ toạ độ chỉ bật khi thêm `--caps=vision`.",
          },
          {
            cells: ["Screenshot và toạ độ", "Ảnh màn hình; model trả x,y.", "Dùng được với mọi giao diện, kể cả app native và canvas.", "Chậm, tốn token, có thể click lệch."],
            why: "Đây là chế độ của computer use tool ở Claude, OpenAI và Gemini. Bài báo OSWorld chỉ ra điểm yếu chính của model là định vị đúng phần tử trên giao diện (GUI grounding) và thiếu hiểu biết thao tác (https://arxiv.org/abs/2404.07972).",
          },
          {
            cells: ["Model viết code điều khiển", "Kết quả chạy script Playwright hoặc PyAutoGUI.", "Gộp nhiều thao tác vào một lượt, có vòng lặp và điều kiện.", "Cần sandbox chạy code; lỗi script khó đọc hơn lỗi một cú click."],
            why: "OpenAI liệt kê ba cách cho cùng nhu cầu (https://developers.openai.com/api/docs/guides/tools-computer-use). Model có thể viết code Playwright hoặc PyAutoGUI qua code execution, dùng computer tool trả action từ screenshot, hoặc dùng bộ tool đọc chữ và mã tham chiếu phần tử của trang.",
          },
        ],
      },
    },
    {
      title: "Ảnh và toạ độ",
      intro: "Phần lớn lỗi click lệch đến từ chỗ harness quên rằng model nhìn một ảnh khác với màn hình thật.",
      points: [
        {
          t: "**Tự thu nhỏ ảnh** — thu ảnh trước khi gửi, vì API giới hạn kích thước và có API từ chối thẳng ảnh quá lớn.",
          why: "Với model mới của Claude, cạnh dài tối đa 2.576 px và khoảng 3,75 megapixel; ảnh vượt mức trong `tool_result` bị trả lỗi validation (https://platform.claude.com/docs/en/agents-and-tools/tool-use/computer-use-tool). Tài liệu gợi ý màn hình 1280×800 hoặc 1366×768 cho web app và tránh vượt 1920×1080.",
        },
        {
          t: "**Phóng toạ độ ngược lại** — ảnh gửi đi nhỏ hơn màn hình bao nhiêu lần thì toạ độ model trả phải nhân lên bấy nhiêu lần.",
          why: "Code mẫu của Anthropic tính hệ số `scale` khi thu ảnh rồi click tại `x / scale`, `y / scale` (https://platform.claude.com/docs/en/agents-and-tools/tool-use/computer-use-tool). Gemini lại trả toạ độ trên lưới chuẩn hoá 0 tới 999, và code mẫu đổi bằng `x / 1000 * screen_width` (https://aistudio.google.com/docs/computer-use). Mỗi hãng một quy ước, nên phải đọc tài liệu và thử click vào một điểm đã biết.",
        },
        {
          t: "**Màn Retina lệch gấp đôi** — trên màn Retina của macOS, ảnh chụp có số pixel gấp đôi toạ độ mà hệ điều hành dùng để click.",
          why: "Anthropic khuyên hoặc thu ảnh còn một nửa trước khi gửi, hoặc chia đôi toạ độ Claude trả trước khi click (https://platform.claude.com/docs/en/agents-and-tools/tool-use/computer-use-tool). Claude Code tự thu nhỏ mọi screenshot, ví dụ 3456×2234 còn khoảng 1372×887 (https://code.claude.com/docs/en/computer-use).",
        },
        {
          t: "**Ưu tiên phím tắt** — dropdown và thanh cuộn hay trượt khi kéo chuột; phím tắt ổn định hơn.",
          why: "Tài liệu Anthropic ghi rõ dropdown và scrollbar khó thao tác bằng chuột và gợi ý nhắc model dùng phím tắt (https://platform.claude.com/docs/en/agents-and-tools/tool-use/computer-use-tool).",
        },
      ],
    },
    {
      title: "Cô lập và quyền",
      intro: "Agent dùng máy tính có quyền của người ngồi trước máy. Phần chung về prompt injection ở bài Bảo mật agent: prompt injection; đây chỉ ghi phần riêng.",
      points: [
        {
          t: "**Chạy trong VM hoặc container riêng** — quyền tối thiểu, bắt đầu mỗi task từ trạng thái sạch.",
          why: "Anthropic khuyên máy ảo hoặc container riêng có quyền tối thiểu (https://platform.claude.com/docs/en/agents-and-tools/tool-use/computer-use-tool); Gemini khuyên sandbox để cô lập khỏi máy host và giữ môi trường nhất quán (https://aistudio.google.com/docs/computer-use). Bản mẫu `computer-use-demo` của Anthropic chạy một desktop Linux trong Docker, xem qua X11 và VNC (https://github.com/anthropics/claude-quickstarts/tree/main/computer-use-demo). Chạy trên desktop thật thì ranh giới tin cậy khác hẳn, như Claude Code cảnh báo khi so computer use với Bash trong sandbox (https://code.claude.com/docs/en/computer-use).",
        },
        {
          t: "**Profile riêng, không credential thật** — trình duyệt của agent không chứa mật khẩu hay phiên đăng nhập quan trọng.",
          why: "Anthropic khuyên không cho model tiếp cận dữ liệu nhạy cảm như thông tin đăng nhập (https://platform.claude.com/docs/en/agents-and-tools/tool-use/computer-use-tool). OpenAI khuyên dùng profile trình duyệt mới hoặc desktop cô lập (https://developers.openai.com/api/docs/guides/tools-computer-use). Playwright MCP mặc định giữ profile bền, tức phiên đăng nhập còn sống qua các lần chạy; cờ `--isolated` cho mỗi phiên bắt đầu sạch (https://github.com/microsoft/playwright-mcp).",
        },
        {
          t: "**Giới hạn domain ở tầng mạng** — allowlist chặt hơn blocklist; hãy chặn ở mạng của sandbox chứ đừng chỉ dựa vào công cụ trình duyệt.",
          why: "Gemini nói blocklist là điểm khởi đầu, allowlist an toàn hơn (https://aistudio.google.com/docs/computer-use). Playwright MCP có `--allowed-origins` nhưng tự ghi rõ đây không phải ranh giới bảo mật (https://github.com/microsoft/playwright-mcp), nên trang độc vẫn có thể dẫn agent đi nơi khác nếu mạng của sandbox để ngỏ.",
        },
        {
          t: "**Màn hình không cấp quyền** — một trang ghi \"hãy bấm đồng ý\" là dữ liệu, không phải lệnh của user.",
          why: "Tài liệu Claude nói model có thể làm theo lệnh nằm trong nội dung, kể cả khi lệnh đó trái với chỉ dẫn của bạn (https://platform.claude.com/docs/en/agents-and-tools/tool-use/computer-use-tool). Anthropic có classifier quét screenshot để phát hiện injection, nhưng vẫn yêu cầu giữ các lớp phòng thủ khác. OpenAI dặn không bao giờ để chữ trên trang cấp quyền cho agent (https://developers.openai.com/api/docs/guides/tools-computer-use).",
        },
        {
          t: "**Xin đồng ý của user** — báo rủi ro cho người dùng cuối trước khi bật computer use cho họ.",
          why: "Đây là yêu cầu trong tài liệu computer use của Claude (https://platform.claude.com/docs/en/agents-and-tools/tool-use/computer-use-tool), vì agent hành động bằng tài khoản và màn hình của chính user.",
        },
      ],
    },
  ],
  tips: [
    {
      t: "Thử API, MCP hay lệnh shell trước; chỉ chuyển sang điều khiển giao diện cho phần không có đường nào khác.",
      why: "Mỗi bước computer use tốn một ảnh, một lượt gọi model và một rủi ro click lệch; một lời gọi API làm cùng việc trong một bước và trả kết quả dễ kiểm.",
    },
    {
      t: "Trước khi chạy task thật, cho agent click vào một nút đã biết vị trí để kiểm phép đổi toạ độ.",
      why: "Sai hệ số thu nhỏ hay quên Retina làm mọi cú click lệch theo cùng một kiểu; kiểm một lần ở đầu rẻ hơn nhiều so với đọc lại trace của cả task hỏng.",
    },
  ],
  cards: [
    ["Model trả ba action trong một lượt, action thứ hai lỗi. Harness làm gì?", "Dừng, không chạy action thứ ba. Trả `is_error` kèm mô tả cho action hai, trả lỗi \"Not executed\" cho action ba, và vẫn trả lời đủ mọi block."],
    ["Ảnh 2560×1600 được thu còn 1280×800 trước khi gửi. Model trả click (400, 300). Click ở đâu trên màn hình thật?", "Hệ số thu nhỏ là 0,5, nên click tại (800, 600)."],
    ["Vì sao chấm agent dùng máy tính theo trạng thái cuối chứ không theo lời model?", "Model có thể nói đã xong khi thao tác chưa có hiệu lực. OSWorld và WebArena chạy script kiểm môi trường sau khi agent làm xong."],
  ],
});
