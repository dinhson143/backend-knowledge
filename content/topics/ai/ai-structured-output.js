BK.topic({
  id: "ai-structured-output",
  track: "ai",
  section: "ai-claude-api",
  title: "Structured output & JSON schema",
  goal: "Lấy JSON đúng schema từ Claude rồi kiểm nghĩa, retry hoặc chuyển người khi sai",
  needs: ["ai-prompt-engineering"],
  tldr: {
    t: "Gửi JSON Schema qua `output_config.format` hoặc `strict: true` trên tool, API ép Claude sinh **đúng cú pháp và đúng schema**. Schema không kiểm được **nghĩa**: code của bạn vẫn phải validate rồi retry kèm lỗi.",
    why: "Structured outputs dùng constrained decoding: API biên dịch schema thành grammar và chỉ cho model chọn token hợp lệ với grammar đó (https://platform.claude.com/docs/en/build-with-claude/structured-outputs). Grammar biết `total` là số nhưng không biết số đó có bằng tổng các dòng hay không. Docs cũng liệt kê các ca output lệch schema: refusal, `max_tokens`, chữ hoa của giá trị enum.",
  },
  story: {
    problem: "Prompt dặn \"chỉ trả JSON\", nhưng thỉnh thoảng Claude thêm câu dẫn, thiếu trường hoặc trả `\"2\"` thay vì `2`, và parser vỡ.",
    idea: "Để API ép cú pháp bằng grammar sinh từ schema; app chỉ còn lo kiểm nghĩa và xử lý ca từ chối.",
    tradeoff: "Schema bị giới hạn tính năng và độ phức tạp, lần đầu chậm vì biên dịch, và vẫn cần vòng validate do bạn viết.",
  },
  diagrams: [
    {
      src: "content/svg/ai-structured-output.svg",
      caption: "Sáu bước đánh số như mục Một request có schema đi thế nào: gửi schema, API biên dịch grammar, Claude sinh token hợp lệ, app kiểm stop_reason, validate nghĩa, sai thì retry kèm lỗi hoặc chuyển người duyệt.",
      source: "https://platform.claude.com/docs/en/build-with-claude/structured-outputs",
    },
  ],
  sections: [
    {
      title: "Một request có schema đi thế nào",
      intro: "Ví dụ: trích số hoá đơn, tổng tiền và hạn thanh toán từ văn bản. App làm bước 1 và ba bước cuối; API làm bước 2 và 3.",
      flow: true,
      points: [
        {
          t: "**Gửi schema kèm request** — đặt schema vào `output_config.format` để ép câu trả lời, hoặc `strict: true` trên tool để ép input của tool.",
          why: "`output_config.format` nhận `type: \"json_schema\"` và một `schema`; JSON nằm trong khối text của response. `strict: true` đặt cạnh `name`, `description`, `input_schema` của tool (https://platform.claude.com/docs/en/agents-and-tools/tool-use/strict-tool-use). Tham số cũ `output_format` ở tầng request đã bị đánh dấu deprecated và chỉ chạy khi gửi beta header `structured-outputs-2025-11-13` (https://platform.claude.com/docs/en/build-with-claude/structured-outputs).",
        },
        {
          t: "**API biên dịch schema thành grammar** — lần đầu dùng một schema chậm hơn; grammar được cache 24 giờ kể từ lần dùng cuối.",
          why: "Đổi cấu trúc schema, hoặc đổi tập tool khi dùng cả hai tính năng, làm cache grammar mất hiệu lực; chỉ đổi `name` hay `description` thì không. API còn thêm một system prompt mô tả format, nên input token tăng nhẹ và đổi `output_config.format` làm mất prompt cache của hội thoại đó (https://platform.claude.com/docs/en/build-with-claude/structured-outputs).",
        },
        {
          t: "**Claude sinh token theo grammar** — token sai bị chặn, nên JSON luôn parse được, đủ trường `required` và đúng kiểu.",
          why: "Docs lấy ví dụ `passengers: int`: không có strict, model có thể trả `\"two\"` hoặc `\"2\"`; có strict, input luôn là `2` (https://platform.claude.com/docs/en/agents-and-tools/tool-use/strict-tool-use). Grammar chỉ áp lên output trực tiếp, không áp lên thinking hay tool result, nên Claude vẫn suy nghĩ tự do trước khi viết JSON (https://platform.claude.com/docs/en/build-with-claude/structured-outputs).",
        },
        {
          t: "**App kiểm `stop_reason` trước khi parse** — `refusal` hoặc `max_tokens` nghĩa là output có thể không khớp schema.",
          why: "Khi từ chối vì lý do an toàn, API vẫn trả status 200 với `stop_reason: \"refusal\"`, và lời từ chối được ưu tiên hơn ràng buộc schema. Khi chạm `max_tokens`, JSON có thể bị cắt dở; docs khuyên gửi lại với `max_tokens` lớn hơn (https://platform.claude.com/docs/en/build-with-claude/structured-outputs). Ý nghĩa của từng `stop_reason` nằm ở bài Messages API: request, stream & lỗi.",
        },
        {
          t: "**Validate nghĩa bằng code** — code của bạn kiểm quy tắc nghiệp vụ mà schema không diễn đạt được, như tổng các dòng bằng `total`.",
          why: "API không hỗ trợ `minimum`, `maximum`, `minLength`, `maxLength`; SDK helper bỏ chúng khỏi schema gửi đi, chép vào `description`, rồi validate lại response theo schema gốc nếu helper có validate (https://platform.claude.com/docs/en/build-with-claude/structured-outputs). Phần còn lại, như ngày hết hạn sau ngày lập hay số hoá đơn có trong hệ thống, chỉ code của bạn kiểm được. Hợp lệ thì lưu hoặc chạy bước sau.",
        },
        {
          t: "**Retry kèm lỗi, có giới hạn** — sai thì gửi lại kèm đúng lỗi đã thấy; quá số lần thì chuyển người duyệt.",
          why: "Đây là vòng do app tự viết, API không tự retry cho bạn. Với tool, docs khuyên trả `tool_result` có `is_error: true` kèm thông báo nói rõ sai gì và nên thử gì, và giới hạn số lần retry (https://platform.claude.com/docs/en/agents-and-tools/tool-use/handle-tool-calls). Nếu tài liệu gốc không chứa dữ liệu thì retry vô ích; schema cần chỗ cho giá trị \"không rõ\". Cách thiết kế điểm chuyển người ở bài Escalation & người duyệt.",
        },
      ],
    },
    {
      title: "Request trích hoá đơn",
      intro: "Body gửi tới `POST /v1/messages`. Tên model thay đổi theo thời gian; kiểm tên hiện hành ở trang Models overview hoặc Models API.",
      code: {
        lang: "json",
        lines: [
          "{",
          ["  \"model\": \"claude-opus-5-5\",", "ví dụ; tên model đổi theo thời gian"],
          "  \"max_tokens\": 1024,",
          "  \"messages\": [{ \"role\": \"user\",",
          "    \"content\": \"Trích thông tin từ hoá đơn: <invoice>...</invoice>\" }],",
          "  \"output_config\": {",
          "    \"format\": {",
          ["      \"type\": \"json_schema\",", "ép câu trả lời cuối, không phải input tool"],
          "      \"schema\": {",
          "        \"type\": \"object\",",
          "        \"properties\": {",
          "          \"invoice_number\": { \"type\": \"string\" },",
          ["          \"total\": { \"type\": \"number\" },", "kiểu được ép; đúng giá trị hay không thì app kiểm"],
          ["          \"currency\": { \"type\": \"string\", \"enum\": [\"VND\", \"USD\", \"unknown\"] },", "có lối ra khi tài liệu không ghi"],
          ["          \"due_date\": { \"anyOf\": [", "null khi không có hạn; tính vào giới hạn union"],
          "            { \"type\": \"string\", \"format\": \"date\" },",
          "            { \"type\": \"null\" } ] },",
          ["          \"evidence\": { \"type\": \"string\" }", "trích đoạn chứng cứ, không xin chuỗi suy luận"],
          "        },",
          ["        \"required\": [\"invoice_number\", \"total\", \"currency\", \"due_date\", \"evidence\"],", "required hết để giữ thứ tự key"],
          ["        \"additionalProperties\": false", "bắt buộc false với mọi object"],
          "      }",
          "    }",
          "  }",
          "}",
        ],
      },
      points: [
        {
          t: "**Response trả JSON trong khối text** — Python SDK có `client.messages.parse()` nhận một model Pydantic và trả `parsed_output`.",
          why: "Trong `parse(output_format=<model Pydantic>)`, `output_format` là tham số của hàm Python SDK, không phải tham số request đã deprecated; SDK gửi nó thành `output_config`. TypeScript SDK dùng `zodOutputFormat(schema)` trong `output_config.format` (https://platform.claude.com/docs/en/build-with-claude/structured-outputs).",
        },
        {
          t: "**Map không có key cố định** — Python và TypeScript SDK gửi dict hay record thành object rỗng, nên Claude chỉ trả được `{}`.",
          why: "Vì `additionalProperties` phải là `false`, Claude chỉ trả các key bạn liệt kê. Không biết trước key thì dùng mảng các object `{ key, value }`. Java và Ruby SDK báo lỗi thay vì gửi object rỗng (https://platform.claude.com/docs/en/build-with-claude/structured-outputs).",
        },
      ],
    },
    {
      title: "Bốn cách lấy JSON từ Claude",
      intro: "Cả bốn đều cho ra JSON, nhưng mức đảm bảo khác nhau. Câu cần hỏi: cú pháp được ép ở đâu, và ai retry khi sai.",
      table: {
        head: ["Cách", "Ép ở đâu", "Đảm bảo gì", "Dùng khi"],
        rows: [
          {
            cells: ["`output_config.format`", "Câu trả lời cuối của Claude, bằng grammar.", "JSON parse được và đúng schema, trừ refusal và `max_tokens`.", "Trích xuất, phân loại, trả dữ liệu cho UI."],
            why: "Chạy được cùng streaming, Message Batches và token counting; không dùng được với citations (lỗi 400) và với prefill câu trả lời (https://platform.claude.com/docs/en/build-with-claude/structured-outputs). Trích nhiều tài liệu không cần trả lời ngay thì xem bài Prompt caching, batch & chi phí.",
          },
          {
            cells: ["Tool có `strict: true`", "Input của tool, bằng cùng grammar.", "Tên tool hợp lệ, input đúng `input_schema`.", "Agent gọi hàm của bạn với tham số có kiểu."],
            why: "Hai tính năng dùng chung một request được: strict cho lời gọi tool, `output_config.format` cho kết quả cuối (https://platform.claude.com/docs/en/build-with-claude/structured-outputs). Toolset computer use và browser use không nhận `strict: true` (https://platform.claude.com/docs/en/agents-and-tools/tool-use/strict-tool-use).",
          },
          {
            cells: ["Tool thường dùng làm schema", "Không ép; model làm theo `input_schema` khi gọi tool.", "Không đảm bảo: có thể thiếu trường hoặc sai kiểu.", "Code cũ; nên thêm `strict: true`."],
            why: "Mẹo cũ là ép model gọi một tool \"ghi kết quả\" bằng `tool_choice` loại `tool`. Một số model mới, như Claude Opus 5.5 và Sonnet 5.5, trả lỗi 400 với `tool_choice` là `any` hoặc `tool`; docs khuyên dùng `auto` kèm strict, hoặc structured outputs. Danh sách model bị chặn thay đổi theo thời gian, xem bảng Forcing tool use (https://platform.claude.com/docs/en/agents-and-tools/tool-use/define-tools). `tool_choice` được giải thích ở bài Tool use & thiết kế tool.",
          },
          {
            cells: ["Agent SDK `outputFormat` / `output_format`", "Tool `StructuredOutput` mà SDK tự thêm vào phiên.", "SDK validate rồi nhắc agent làm lại khi lệch schema.", "Agent dùng nhiều tool rồi mới trả kết quả."],
            why: "Kết quả hợp lệ nằm ở `structured_output` của result message. Hết số lần thử thì subtype là `error_max_structured_output_retries`; `subtype: \"success\"` mà `is_error` là `true` hoặc thiếu `structured_output` cũng là thất bại (https://code.claude.com/docs/en/agent-sdk/structured-outputs). CLI có `--json-schema` đi cùng `--output-format json` (https://code.claude.com/docs/en/headless), xem bài Chạy không tương tác: CLI & -p.",
          },
        ],
      },
    },
    {
      title: "Schema viết được gì",
      intro: "JSON outputs và strict tool use dùng chung giới hạn. Dùng tính năng không hỗ trợ thì API trả lỗi 400 kèm chi tiết.",
      table: {
        head: ["Nhóm", "Được", "Không được hoặc giới hạn"],
        rows: [
          {
            cells: ["Kiểu và object", "object, array, string, integer, number, boolean, null; `required`; `default`.", "`additionalProperties` khác `false`; schema đệ quy."],
            why: "Object không có `properties` vẫn được nhận, nhưng Claude chỉ trả được `{}` (https://platform.claude.com/docs/en/build-with-claude/structured-outputs).",
          },
          {
            cells: ["Kết hợp", "`anyOf`, `allOf`, `$ref`, `$defs`, `enum`, `const`.", "`oneOf` (dùng `anyOf`), `not`, `$ref` trỏ ra URL ngoài."],
            why: "`allOf` có các nhánh mâu thuẫn kiểu cũng bị từ chối; `enum` chỉ chứa chuỗi, số, boolean hoặc null (https://platform.claude.com/docs/en/build-with-claude/structured-outputs).",
          },
          {
            cells: ["Ràng buộc giá trị", "`format` như `date`, `email`, `uuid`; `pattern` dạng regex đơn giản.", "Không có `minimum`, `maximum`, `minLength`, `maxLength`; `minItems` chỉ 0 hoặc 1."],
            why: "Regex không hỗ trợ backreference, lookahead, lookbehind và `\\b`; regex phức tạp có thể trả 400 (https://platform.claude.com/docs/en/build-with-claude/structured-outputs). Ràng buộc bị bỏ thì để code của bạn kiểm ở bước validate nghĩa.",
          },
          {
            cells: ["Độ phức tạp", "Tối đa 20 tool strict, 24 tham số tuỳ chọn, 16 tham số union.", "Grammar quá lớn trả 400 \"Schema is too complex for compilation\"."],
            why: "Ba con số cộng dồn trên mọi schema strict trong request; tham số union là tham số dùng `anyOf` hoặc mảng kiểu như `[\"string\", \"null\"]`. Biên dịch còn có timeout 180 giây. Docs khuyên chỉ bật strict cho tool quan trọng, giảm trường tuỳ chọn, làm phẳng object lồng nhau (https://platform.claude.com/docs/en/build-with-claude/structured-outputs).",
          },
          {
            cells: ["Thứ tự key", "Key giữ thứ tự trong schema, nhưng key `required` đứng trước.", "Cần thứ tự cố định thì đánh dấu mọi key là `required`."],
            why: "Ví dụ trong docs: `notes` khai báo đầu tiên nhưng là tuỳ chọn nên ra sau `name` và `email` (https://platform.claude.com/docs/en/build-with-claude/structured-outputs).",
          },
        ],
      },
    },
    {
      title: "Đúng schema chưa chắc đúng nghĩa",
      intro: "Vòng validate rồi retry do app tự viết cho JSON outputs. Ví dụ Python với Anthropic SDK; `check_rules` là hàm kiểm nghiệp vụ của bạn.",
      code: {
        lang: "python",
        lines: [
          "def extract(req):",
          ["    for attempt in range(3):", "giới hạn số lần retry"],
          "        resp = client.messages.create(**req)",
          ["        if resp.stop_reason == \"max_tokens\":", "JSON bị cắt: tăng max_tokens rồi gửi lại"],
          "            req[\"max_tokens\"] *= 2",
          "            continue",
          ["        if resp.stop_reason != \"end_turn\":", "refusal: không parse, chuyển người"],
          "            return send_to_review(resp.stop_reason)",
          ["        text = next(b.text for b in resp.content if b.type == \"text\")", "bỏ qua khối thinking nếu có"],
          "        data = json.loads(text)",
          ["        errors = check_rules(data)", "ví dụ: tổng các dòng khác total"],
          "        if not errors:",
          "            return data",
          "        req[\"messages\"] += [",
          "            {\"role\": \"assistant\", \"content\": resp.content},",
          ["            {\"role\": \"user\", \"content\": \"Sai: \" + \"; \".join(errors)},", "nói đúng lỗi, không chỉ \"sai rồi\""],
          "        ]",
          "    return send_to_review(\"quá số lần retry\")",
        ],
      },
      points: [
        {
          t: "**Lỗi phải cụ thể** — \"total là 1.200.000 nhưng tổng các dòng là 1.150.000\" giúp sửa được; \"JSON sai\" thì không.",
          why: "Docs về tool khuyên viết thông báo lỗi nói rõ chuyện gì sai và nên thử gì tiếp, để Claude tự sửa mà không phải đoán (https://platform.claude.com/docs/en/agents-and-tools/tool-use/handle-tool-calls). Cùng nguyên tắc áp cho tin nhắn retry của JSON outputs.",
        },
        {
          t: "**Retry không tạo ra dữ liệu** — tài liệu thiếu hạn thanh toán thì lần thứ ba vẫn thiếu.",
          why: "Retry chỉ có ích khi lỗi nằm ở cách model đọc hoặc tính. Khi dữ liệu vắng mặt, cho phép trả null hoặc `unknown` rồi chuyển người duyệt nếu trường đó bắt buộc với nghiệp vụ. Nếu không, mỗi lần retry là một lần nữa đẩy model tới chỗ phải bịa.",
        },
        {
          t: "**So enum bất kể hoa thường** — Claude có thể trả giá trị chỉ khác enum ở chữ hoa.",
          why: "Docs ghi structured outputs không đảm bảo chữ hoa của `enum` và `const`, thường ở chữ đầu của từ sau dấu cách; response vẫn kết thúc bình thường, không báo lỗi. Tránh hai giá trị enum chỉ khác nhau ở chữ hoa (https://platform.claude.com/docs/en/build-with-claude/structured-outputs).",
        },
      ],
    },
    {
      title: "Cho model chỗ để nói không biết",
      intro: "Grammar buộc mọi trường `required` phải có giá trị. Nếu schema không có lối ra, model sẽ điền một giá trị trông hợp lý.",
      points: [
        {
          t: "**Trường nullable cho dữ liệu vắng** — `anyOf` với `null` cho phép trả null thay vì bịa ra một ngày.",
          why: "Docs về giảm hallucination khuyên cho Claude quyền nói \"tôi không biết\", vì điều đó giảm mạnh thông tin sai (https://platform.claude.com/docs/en/test-and-evaluate/strengthen-guardrails/reduce-hallucinations). Mỗi trường nullable tính vào giới hạn 16 tham số union của request (https://platform.claude.com/docs/en/build-with-claude/structured-outputs).",
        },
        {
          t: "**Enum có `unknown` hoặc `other`** — phân loại không bị ép vào nhãn gần đúng nhất.",
          why: "Không có lối ra, grammar chỉ cho phép các nhãn đã liệt kê nên model phải chọn một nhãn dù không khớp. Giá trị `unknown` còn cho app một tín hiệu rõ để chuyển ca đó cho người duyệt.",
        },
        {
          t: "**Để tuỳ chọn trường hay thiếu** — Agent SDK khuyên làm vậy để agent không thất bại vì thiếu dữ liệu.",
          why: "Docs Agent SDK ghi: task có thể không đủ thông tin cho mọi trường thì để các trường đó tuỳ chọn, và giữ schema gọn (https://code.claude.com/docs/en/agent-sdk/structured-outputs). Ở API, mỗi trường tuỳ chọn tính vào giới hạn 24 và ra sau các key `required`.",
        },
        {
          t: "**Xin chứng cứ, không suy luận** — trường `evidence` chứa trích đoạn giúp người duyệt kiểm lại nhanh.",
          why: "Trường đòi model ghi thinking hoặc suy luận từng bước có thể gây refusal loại `reasoning_extraction`; docs khuyên xin một giải thích ngắn thay vào đó (https://platform.claude.com/docs/en/build-with-claude/structured-outputs). Trích dẫn có vị trí chính xác trong tài liệu thì xem bài File, PDF, ảnh & citations.",
        },
      ],
    },
    {
      title: "Bẫy hay gặp",
      points: [
        {
          t: "**Bật citations cùng `output_config.format`** — API trả 400, vì khối citation phải xen giữa chữ.",
          why: "Docs có hướng dẫn riêng để lấy dữ liệu có cấu trúc kèm trích dẫn cho từng giá trị (https://platform.claude.com/docs/en/build-with-claude/structured-outputs). Cách đó thuộc bài File, PDF, ảnh & citations.",
        },
        {
          t: "**Đổi schema mỗi request** — mỗi lần đều trả thêm thời gian biên dịch và làm mất prompt cache.",
          why: "Grammar cache theo cấu trúc schema trong 24 giờ, và đổi `output_config.format` làm mất prompt cache của hội thoại (https://platform.claude.com/docs/en/build-with-claude/structured-outputs). Giữ schema ổn định, đưa phần thay đổi vào messages. Cơ chế prompt cache ở bài Prompt caching, batch & chi phí.",
        },
        {
          t: "**Dữ liệu nhạy cảm trong schema** — tên key, `enum`, `const`, `pattern` được cache riêng, không có bảo vệ như nội dung message.",
          why: "Structured outputs và strict tool use đủ điều kiện HIPAA, nhưng docs cấm đặt PHI (thông tin sức khoẻ được bảo vệ) trong định nghĩa schema. Lý do: schema đã biên dịch được cache tới 24 giờ, tách khỏi nội dung message (https://platform.claude.com/docs/en/agents-and-tools/tool-use/strict-tool-use). Dữ liệu nhạy cảm chỉ nằm trong prompt và response.",
        },
        {
          t: "**Schema Zod lệch bản draft** — Agent SDK validate theo JSON Schema draft-07, còn Zod mặc định sinh draft 2020-12.",
          why: "Schema khai báo phiên bản mới hơn bị từ chối, nên gọi `z.toJSONSchema(schema, { target: \"draft-7\" })`. Từ khoá `format` như `email` chỉ là chú thích, validator của SDK không kiểm (https://code.claude.com/docs/en/agent-sdk/structured-outputs).",
        },
      ],
    },
  ],
  tips: [
    {
      t: "Cần JSON để máy đọc thì dùng `output_config.format` hoặc `strict: true`, đừng chỉ dặn trong prompt.",
      why: "Lời dặn trong prompt chỉ tăng xác suất; grammar loại hẳn output sai cú pháp. Docs strict tool use nói rõ: có strict thì không cần validate và retry lời gọi tool vì sai kiểu (https://platform.claude.com/docs/en/agents-and-tools/tool-use/strict-tool-use).",
    },
    {
      t: "Tách hai loại lỗi: lỗi cú pháp để schema chặn, lỗi nghĩa để code validate và retry kèm lỗi cụ thể.",
      why: "Gộp hai loại khiến team tưởng bật strict là đủ. Strict loại hẳn lỗi thiếu tham số và sai kiểu (https://platform.claude.com/docs/en/agents-and-tools/tool-use/handle-tool-calls), nhưng ràng buộc như `minimum` hay quy tắc nghiệp vụ thì grammar không diễn đạt được (https://platform.claude.com/docs/en/build-with-claude/structured-outputs). Hai loại lỗi cần hai cơ chế khác nhau.",
    },
  ],
  cards: [
    ["Đã bật `output_config.format` mà JSON vẫn không khớp schema. Hai nguyên nhân nào docs nêu?", "`stop_reason` là `refusal` (lời từ chối được ưu tiên hơn schema) hoặc `max_tokens` (JSON bị cắt dở). Kiểm `stop_reason` trước khi parse."],
    ["Schema cần `total` ≥ 0 và tên dài ≤ 100 ký tự. API có ép được không?", "Không. API không hỗ trợ `minimum` và `maxLength`; SDK helper chép chúng vào description rồi validate lại, hoặc code của bạn tự kiểm."],
    ["Hoá đơn không ghi hạn thanh toán nhưng `due_date` là string bắt buộc. Chuyện gì dễ xảy ra?", "Grammar buộc phải có một chuỗi ngày, nên model dễ bịa. Cho `due_date` nhận null, rồi chuyển người duyệt nếu nghiệp vụ cần trường đó."],
  ],
});
