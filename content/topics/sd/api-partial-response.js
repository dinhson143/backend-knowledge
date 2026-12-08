BK.topic({
  id: "api-partial-response",
  track: "sd",
  section: "sd-core",
  title: "Partial Response & Field Mask",
  goal: "Cho client chọn field cần lấy bằng view, field mask hoặc sparse fieldset",
  needs: ["api-design"],
  tldr: {
    t: "**Partial response** cho client chọn field cần lấy, như `$fields=name,author`, để response nhỏ lại. Google dùng **field mask**, JSON:API dùng `fields[TYPE]`, GraphQL bắt mọi query tự chọn field.",
    why: "AIP-157 cho phép API hỗ trợ partial response nhưng không bắt buộc, và ưu tiên view enum trước field mask (https://google.aip.dev/157). Ở dạng JSON, field mask là một chuỗi các đường dẫn cách nhau bằng dấu phẩy (https://protobuf.dev/reference/protobuf/google.protobuf/#field-mask); luật đường dẫn nằm ở AIP-161 (https://google.aip.dev/161).",
  },
  story: {
    problem: "Màn hình danh sách chỉ cần tên và ảnh, nhưng API trả cả resource kèm mọi field con.",
    idea: "Client gửi danh sách field hoặc chọn một view; server chỉ trả các field đó.",
    tradeoff: "Mỗi tổ hợp field là một response khác, nên cache khó hơn và server phải kiểm đường dẫn field.",
  },
  diagrams: [
    {
      src: "content/svg/api-partial-response-flow.svg",
      caption: "Request có field mask: server kiểm đường dẫn, lọc theo quyền, đẩy mask xuống truy vấn rồi chỉ trả hai field; cache phải tính mask vào key.",
      source: "https://google.aip.dev/157",
    },
  ],
  table: {
    head: ["Cách", "Client gửi", "Khi không gửi"],
    rows: [
      {
        cells: ["View enum (AIP-157)", "`view=BASIC` hoặc `view=FULL`.", "Trả view mặc định mà API đã ghi rõ."],
        why: "AIP-157 nói view enum nên là cách chính; giá trị phải có `BASIC` và `FULL`, và List mặc định là `BASIC` (https://google.aip.dev/157). Ít tổ hợp nên cache và tài liệu đơn giản hơn field mask.",
      },
      {
        cells: ["Field mask (Google)", "Query `$fields` hoặc `fields`, hay header `X-Goog-FieldMask`.", "Trả mọi field, trừ khi API ghi khác."],
        why: "Google Cloud coi field mask là system parameter dùng để lọc response (https://docs.cloud.google.com/apis/docs/system-parameters). Field `read_mask` nằm trong request message đã bị AIP-157 đánh dấu deprecated cho Google API (https://google.aip.dev/157).",
      },
      {
        cells: ["Sparse fieldset (JSON:API)", "`fields[articles]=title,body`, mỗi type một tham số.", "Server được trả tất cả, một phần hoặc không field nào."],
        why: "Client đã giới hạn thì server MUST NOT trả thêm field của type đó; luật áp cho cả resource trong `included`. Giá trị rỗng nghĩa là không trả field nào (https://jsonapi.org/format/#fetching-sparse-fieldsets).",
      },
      {
        cells: ["GraphQL", "Selection set trong chính query.", "Không có: query phải liệt kê field."],
        why: "Response có cùng hình dạng với query, nên server biết chính xác field client cần (https://graphql.org/learn/queries/). Đổi lại, query tuỳ ý dễ thành query đắt. Xem GraphQL trên production.",
      },
    ],
  },
  sections: [
    {
      title: "Request có field mask đi qua server",
      flow: true,
      points: [
        { t: "**Client gửi mask** — `$fields=name,author` trên query, hoặc header `X-Goog-FieldMask`.", why: "Google Cloud coi field mask là system parameter, gửi qua query hoặc header (https://docs.cloud.google.com/apis/docs/system-parameters). Không gửi gì thì server trả đủ field." },
        { t: "**Kiểm đường dẫn** theo AIP-161 trước khi đọc dữ liệu.", why: "Lệnh ghi gặp đường dẫn không tồn tại nên trả `INVALID_ARGUMENT`, lệnh đọc được phép bỏ qua (https://google.aip.dev/161). Không kiểm thì lỗi chính tả trong mask thành field rỗng âm thầm." },
        { t: "**Lọc theo quyền** độc lập với mask.", why: "Client bỏ mask là xin lại được mọi field, nên field cấm phải bị chặn ở server dù client không xin. Đây là lỗi lộ thuộc tính API3 trong OWASP API Security Top 10." },
        { t: "**Đẩy mask xuống truy vấn** để bỏ join hoặc lời gọi service con không cần.", why: "Suy luận: chỉ cắt lúc serialize thì giảm byte trên mạng nhưng server vẫn đọc đủ; đẩy xuống truy vấn giảm cả I/O phía sau." },
        { t: "**Trả đúng field đã xin**; cache tính mask vào key.", why: "Mask trong query nằm sẵn trong URL; mask trong header thì response cần `Vary` header đó, nếu không cache trả nhầm bản của client khác (https://www.rfc-editor.org/rfc/rfc9110#section-12.5.5)." },
      ],
    },
    {
      title: "Cú pháp field mask (AIP-161)",
      table: {
        head: ["Luật", "Ví dụ"],
        rows: [
          {
            cells: ["Đường dẫn tương đối với resource, dùng dấu `.` để vào field con.", "`author.given_name`"],
            why: "Client phải chọn được cả field lẫn một field con của nó (https://google.aip.dev/161).",
          },
          {
            cells: ["Repeated field chỉ được đứng cuối đường dẫn.", "`authors` được, `authors.0` bị cấm."],
            why: "AIP-161 cấm truy cập phần tử repeated theo index (https://google.aip.dev/161).",
          },
          {
            cells: ["Wildcard `*` trên repeated hay map là mở rộng không chuẩn.", "`authors.*.given_name`"],
            why: "AIP-161 chỉ nói service có thể hỗ trợ. AIP-157 khuyên tránh repeated ở giữa đường dẫn, vì thư viện protobuf chuẩn không đi qua được (https://google.aip.dev/157).",
          },
          {
            cells: ["Map key đi sau dấu `.`; key có ký tự đặc biệt bọc backtick.", "`reviews.smith`"],
            why: "Đây cũng là mở rộng service có thể hỗ trợ, không phải luật chuẩn (https://google.aip.dev/161).",
          },
          {
            cells: ["Đường dẫn trỏ tới field không tồn tại: lệnh ghi báo lỗi, lệnh đọc có thể bỏ qua.", "Ghi trả `INVALID_ARGUMENT`."],
            why: "AIP-161 nói lệnh ghi nên trả `INVALID_ARGUMENT`, còn lệnh đọc được phép bỏ qua đường dẫn đó (https://google.aip.dev/161).",
          },
        ],
      },
    },
    {
      title: "Điểm cần nhớ",
      points: [
        {
          t: "**Mask là tuỳ chọn** — vắng hoặc rỗng thì trả đủ field; đổi mặc định này là breaking change.",
          why: "AIP-157 bắt trả mọi field (hoặc view mặc định đã ghi rõ) khi không có mask, và coi đổi mặc định là breaking change (https://google.aip.dev/157). Client cũ không gửi mask sẽ mất field nếu mặc định đổi.",
        },
        {
          t: "**Không bật partial làm mặc định** cho standard method; để client chủ động xin.",
          why: "AIP-157 nói partial response mặc định làm giảm hiệu quả của declarative client, nên view opt-in được ưu tiên (https://google.aip.dev/157). Declarative client cần thấy đủ resource để so với trạng thái mong muốn.",
        },
        {
          t: "**Lọc sớm mới tiết kiệm thật** — bỏ được join hay lời gọi service con thì lợi hơn chỉ cắt lúc serialize.",
          why: "Đây là suy luận: cắt field lúc serialize chỉ giảm byte trên mạng, server vẫn tốn công đọc đủ. Đẩy mask xuống tầng truy vấn giảm cả I/O phía sau. Xem Serialization & kích thước payload.",
        },
        {
          t: "**Cache phải tính mask vào key** — mask trong header thì response cần `Vary` header đó.",
          why: "`Vary` liệt kê header request ảnh hưởng tới response, để cache không trả nhầm bản (https://www.rfc-editor.org/rfc/rfc9110#section-12.5.5). Mask trong query string đã nằm trong URL nên cache phân biệt sẵn. Xem HTTP Caching: freshness, Vary, stale.",
        },
        {
          t: "**Partial response không phải phân quyền** — field user không được xem phải bị chặn dù client không xin.",
          why: "Client tự bỏ mask là thấy lại mọi field, nên lọc theo quyền phải nằm ở server. Xem OWASP API Security Top 10 cho lỗi lộ thuộc tính (API3).",
        },
      ],
    },
  ],
  tips: [
    "Bị hỏi \"mobile cần ít dữ liệu hơn web\" thì đưa hai lựa chọn: view `BASIC`/`FULL`, hoặc field mask nếu cần chọn chi tiết.",
  ],
  cards: [
    ["Vì sao AIP-157 ưu tiên view enum hơn field mask?", "View chỉ có vài tổ hợp đã ghi tài liệu, dễ cache và dễ dùng; field mask chỉ dành cho khi cần chọn chi tiết."],
    ["Client không gửi field mask thì server trả gì?", "Mọi field, hoặc view mặc định API đã ghi rõ. Đổi mặc định đó là breaking change."],
    ["`fields[articles]=` với giá trị rỗng nghĩa là gì trong JSON:API?", "Không trả field nào của type `articles`; server cũng không được tự thêm field."],
  ],
});
