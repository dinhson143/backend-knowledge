BK.topic({
  id: "api-errors-evolution",
  track: "sd",
  section: "sd-core",
  title: "Lỗi API chuẩn & tiến hoá API",
  goal: "Trả lỗi theo problem details, phân trang bằng cursor và đổi API mà không phá client",
  needs: ["api-design", "contract-testing"],
  tldr: {
    t: "Trả lỗi bằng `application/problem+json` (RFC 9457), phân trang bằng cursor, và chỉ đổi API theo hướng **thêm**; muốn bỏ thì báo `Deprecation` và `Sunset` trước.",
    why: "Client cũ không update được ngay (app mobile, đối tác), nên API là hợp đồng dài hạn. Lỗi có cấu trúc chung giúp client xử lý mà không đoán chuỗi (https://www.rfc-editor.org/rfc/rfc9457.html).",
  },
  story: {
    problem: "Mỗi endpoint trả lỗi một kiểu, đổi tên field làm app cũ sập, và không ai biết endpoint nào còn người dùng.",
    idea: "Một định dạng lỗi chung, quy tắc thay đổi tương thích, và vòng đời có thông báo trước khi tắt.",
    tradeoff: "Phải giữ field cũ lâu hơn mong muốn và tốn công theo dõi ai còn gọi bản cũ.",
  },
  diagrams: [
    {
      src: "content/svg/api-errors-evolution-rename-field.svg",
      caption: "Đổi tên field qua bốn mốc: thêm field mới, báo Deprecation và Sunset, đo người còn dùng, rồi mới gỡ; bên dưới là lỗi dạng problem+json theo RFC 9457.",
      source: "https://www.rfc-editor.org/rfc/rfc9745.html",
    },
  ],
  table: {
    head: ["Thay đổi", "Tương thích?", "Cách làm"],
    rows: [
      {
        cells: ["Thêm field vào response", "Có", "Client bỏ qua field lạ"],
        why: "Tolerant reader: client chỉ đọc field mình cần và bỏ qua phần còn lại. RFC 9457 yêu cầu client bỏ qua extension member không biết, cùng nguyên tắc (https://www.rfc-editor.org/rfc/rfc9457.html).",
      },
      {
        cells: ["Thêm field bắt buộc vào request", "Không", "Thêm field tuỳ chọn có mặc định"],
        why: "Client cũ không gửi field mới nên request bị từ chối. Cho giá trị mặc định giữ nguyên hành vi cũ.",
      },
      {
        cells: ["Đổi tên hoặc xoá field", "Không", "Thêm field mới, giữ field cũ qua thời hạn"],
        why: "Đây là expand/contract như đổi schema (xem Zero-downtime Deployment); bốn bước ở mục đổi tên field bên dưới.",
      },
      {
        cells: ["Đổi ý nghĩa hay kiểu dữ liệu", "Không", "Ra version mới của endpoint"],
        why: "Không có cách tương thích ngược khi cùng tên mà khác nghĩa; chỉ còn tách version và chạy song song.",
      },
      {
        cells: ["Thêm giá trị vào enum", "Rủi ro", "Báo client xử lý giá trị lạ"],
        why: "Client cũ `switch` hết các giá trị đã biết sẽ rơi vào nhánh lỗi khi gặp giá trị mới. Thiết kế enum từ đầu với nhánh mặc định thì thêm giá trị mới an toàn.",
      },
    ],
  },
  points: [
    {
      t: "**Problem details** có năm member tuỳ chọn: `type`, `title`, `status`, `detail`, `instance`; media type `application/problem+json`.",
      why: "`type` là URI định danh loại lỗi, mặc định `about:blank`. `status` chỉ để tham khảo và phải trùng mã HTTP thật. Có thể thêm extension member, ví dụ `balance`; tên nên dài từ 3 ký tự (https://www.rfc-editor.org/rfc/rfc9457.html).",
    },
    {
      t: "**Không lộ nội bộ**: không stack trace, không câu SQL trong `detail`.",
      why: "RFC 9457 cảnh báo chi tiết lỗi có thể làm lộ thông tin gây hại cho hệ thống hoặc quyền riêng tư; log đầy đủ ở server, trả cho client `type` và mã tương quan (https://www.rfc-editor.org/rfc/rfc9457.html).",
    },
    {
      t: "**Client xử lý theo `type`**, không phân tích chuỗi `title` hay `detail`.",
      why: "`title` và `detail` dành cho người đọc và có thể đổi lời. `type` là định danh ổn định, nên thêm loại lỗi mới là thay đổi tương thích.",
    },
    {
      t: "**Cursor pagination** trả `next_cursor` mờ đục; server dùng keyset `WHERE (created_at, id) < (:a, :b)` kèm thứ tự ổn định.",
      why: "Offset và cursor: xem API Design. Keyset đi thẳng vào index (https://use-the-index-luke.com/no-offset). Cursor mờ đục để đổi cách mã hoá sau này mà không phá client. Thứ tự phải duy nhất nên thêm `id` làm tie-breaker.",
    },
    {
      t: "**Link header** (`rel=\"next\"`) hoặc field trong body đều chấp nhận được; chọn một và giữ nhất quán.",
      why: "RFC 8288 định nghĩa `Link` header và registry quan hệ link, trong đó có `next` (https://www.rfc-editor.org/rfc/rfc8288.html). Body dễ dùng hơn cho client mobile; header hợp với client generic.",
    },
    {
      t: "**Báo trước khi bỏ**: `Deprecation: @<unix>` khi bắt đầu lỗi thời, `Sunset: <HTTP-date>` khi ngừng, kèm `Link rel=\"deprecation\"` tới hướng dẫn.",
      why: "`Deprecation` theo RFC 9745, `Sunset` theo RFC 8594; trình tự dùng chúng ở mục đổi tên field bên dưới. Gỡ cả một service: xem Service Decommission.",
    },
    {
      t: "**Buộc phiên bản app tối thiểu**: app mobile cũ hơn `min_version` hiện màn hình buộc cập nhật, thay vì gọi API rồi gặp lỗi.",
      why: "App mobile chỉ đổi khi người dùng cài bản mới từ store, nên bản cũ có thể còn chạy rất lâu. Chặn theo `min_version` (mức do server cấu hình) là biện pháp cuối cùng sau Deprecation và Sunset, không thay thế chúng. Firebase Remote Config nêu đúng trường hợp này: nhắc hoặc buộc cập nhật khi bản cũ lỗi thời hoặc không tương thích (https://firebase.google.com/docs/remote-config/use-cases). Trên Android, luồng immediate update của Play Core hiện màn hình toàn phần, người dùng phải cập nhật và khởi động lại app mới dùng tiếp (https://developer.android.com/guide/playcore/in-app-updates). Server cũng nên trả lỗi problem details có `type` riêng nghĩa là \"cần cập nhật\"; app phải xử lý `type` này từ bản đầu tiên, vì nó chỉ hiểu các `type` có sẵn lúc build.",
    },
  ],
  sections: [
    {
      title: "Đổi tên một field mà app cũ không sập",
      flow: true,
      points: [
        {
          t: "**Thêm field mới, vẫn trả field cũ** trong cùng response.",
          why: "Client cũ chỉ đọc field nó biết và bỏ qua field lạ, nên thêm là thay đổi tương thích. Đây là bước expand của expand/contract.",
        },
        {
          t: "**Gửi `Deprecation`, `Sunset` và `Link rel=\"deprecation\"`** tới hướng dẫn chuyển đổi.",
          why: "Deprecation chỉ là gợi ý, không đổi hành vi; thời điểm Sunset không được sớm hơn Deprecation (https://www.rfc-editor.org/rfc/rfc9745.html). Sunset báo lúc tài nguyên có thể ngừng phản hồi (https://www.rfc-editor.org/rfc/rfc8594.html).",
        },
        {
          t: "**Đo người gọi** theo client và version tới khi số client dùng field cũ về 0.",
          why: "App mobile và đối tác không update ngay, nên ngày Sunset là mốc sớm nhất chứ không phải mốc chắc chắn an toàn.",
        },
        {
          t: "**Sau Sunset, gỡ field cũ**: đây là bước contract, chỉ làm khi số đo đã về 0.",
          why: "Gỡ trước khi người gọi về 0 thì client cũ đọc thiếu field và lỗi; chờ số đo về 0 thì gỡ là quyết định có căn cứ.",
        },
      ],
    },
    {
      title: "Nhiều version trong một codebase: version ghim theo tài khoản",
      intro: "Public API có nhiều client bên ngoài, mỗi client đứng ở một version khác. Stripe giữ tương thích với mọi version từ năm 2011 bằng một codebase, theo bốn bước (https://stripe.com/blog/api-versioning).",
      flow: true,
      points: [
        {
          t: "**Đặt tên version theo ngày** — mỗi version chỉ gom một nhóm nhỏ thay đổi không tương thích, ví dụ `2026-11-18.endive`.",
          why: "Nhóm thay đổi nhỏ thì mỗi lần nâng cấp, client chỉ phải sửa ít chỗ. Major version kiểu `/v2` gom nhiều thay đổi một lúc, nên nâng lên gần như tích hợp lại từ đầu (https://stripe.com/blog/api-versioning). Từ bản `2024-09-30.acacia`, Stripe ra version hằng tháng không có thay đổi phá hợp đồng và mỗi năm hai bản major có thay đổi phá hợp đồng (https://docs.stripe.com/api/versioning).",
        },
        {
          t: "**Ghim version cho tài khoản** — request đầu tiên ghim tài khoản vào version mới nhất; request sau không ghi version thì dùng bản này.",
          why: "Nhờ ghim, client không bao giờ nhận thay đổi phá hợp đồng ngoài ý muốn (https://stripe.com/blog/api-versioning). Webhook dùng version của endpoint nếu đặt lúc tạo, không thì dùng version mặc định của tài khoản (https://docs.stripe.com/api/versioning); cách gửi webhook có version xem Webhook Delivery.",
        },
        {
          t: "**Cho ghi đè theo từng request** bằng header (`Stripe-Version`), để client thử version mới trước khi đổi mặc định của cả tài khoản.",
          why: "Server chọn version theo thứ tự: header của request, rồi version của OAuth app được uỷ quyền, rồi version ghim của tài khoản (https://stripe.com/blog/api-versioning). Stripe khuyên khai báo version ngay trong code, bằng header hoặc bằng SDK đã ghim version, để shape của response do code quyết định, không phụ thuộc cấu hình trên dashboard (https://docs.stripe.com/upgrades).",
        },
        {
          t: "**Chuyển đổi ngược từ bản mới** — code chỉ viết cho bản mới nhất; mỗi thay đổi phá hợp đồng là một module đưa response về shape cũ.",
          why: "Stripe gọi các module này là \"version change\". Response được dựng theo version hiện tại, rồi hệ thống lùi qua từng module cho tới version đích. Mỗi module giả định các module mới hơn đã chạy trước nó (https://stripe.com/blog/api-versioning). Thêm version mới chỉ là thêm một module, không phải tách thêm một nhánh code; đổi lại, chuỗi module dài dần và mỗi module phải được test với các module chạy trước nó.",
        },
      ],
    },
    {
      title: "Chọn cách version",
      table: {
        head: ["Cách", "Server phải giữ", "Client nâng cấp thế nào", "Chọn khi"],
        rows: [
          {
            cells: ["Major version trong URL (`/v1`, `/v2`)", "Hai bản handler chạy song song tới khi gỡ bản cũ.", "Sửa nhiều chỗ một lần khi chuyển sang bản mới.", "Thay đổi lớn, hiếm, và số client ít hoặc nội bộ."],
            why: "Kiểu này dễ làm client không thể hoặc không muốn nâng cấp bị kẹt ở bản cũ, buộc bên cung cấp chọn giữa tắt bản cũ và duy trì nó mãi (https://stripe.com/blog/api-versioning). Cách đặt version trong URL, header hay media type: xem API Design; kiểm breaking change bằng công cụ: xem API Schema Governance.",
          },
          {
            cells: ["Version theo ngày, ghim theo tài khoản", "Một codebase mới nhất và một chuỗi module chuyển đổi ngược.", "Nâng từng bước nhỏ, thử trước bằng header.", "Public API nhiều client bên ngoài, thay đổi nhỏ và thường xuyên."],
            why: "Stripe vẫn giữ tiền tố `/v1` trong URL và cho biết có thể dùng major version sau này, nhưng chưa sớm (https://stripe.com/blog/api-versioning). Hai cách có thể dùng chung: major trong URL cho lần làm lại lớn, version theo ngày cho thay đổi nhỏ bên trong.",
          },
        ],
      },
    },
    {
      title: "Lọc và sắp xếp cho endpoint list",
      intro: "Cursor pagination chỉ đúng khi bộ lọc và thứ tự cố định giữa các trang. Google AIP đặt quy ước cho `filter`, `order_by` và `page_token`.",
      points: [
        {
          t: "**`filter` là một chuỗi có ngữ pháp rõ**, ví dụ `state = \"ACTIVE\" AND create_time > \"2026-01-01T00:00:00Z\"`, thay vì mỗi field một query param riêng.",
          why: "AIP-160 định nghĩa ngữ pháp chung: `AND`, `OR`, `NOT`, so sánh `=`, `!=`, `<`, `>`, `<=`, `>=`, và `:` (has) để kiểm tra field có chứa một giá trị. Filter sai cú pháp hoặc trỏ tới field không có nên trả `INVALID_ARGUMENT`, tương ứng HTTP `400` (https://google.aip.dev/160).",
        },
        {
          t: "**`order_by` là danh sách field cách nhau bởi dấu phẩy**, mặc định tăng dần, thêm ` desc` để giảm dần: `create_time desc, id`.",
          why: "Field con viết bằng dấu chấm, ví dụ `address.street` (https://google.aip.dev/132). Luôn thêm `id` ở cuối làm tie-breaker, cùng lý do như cursor ở trên.",
        },
        {
          t: "**Chỉ cho lọc và sắp xếp trên danh sách field được phép**, là những field có index phù hợp; field khác trả `400`.",
          why: "AIP-160 cho phép service chỉ hỗ trợ một phần field và giới hạn số toán tử logic để tránh \"queries of death\", miễn là ghi rõ trong tài liệu (https://google.aip.dev/160). Nếu cho sắp xếp theo field bất kỳ, một request có thể bắt database quét và sort cả bảng; chọn index cho từng cặp filter và thứ tự: xem EXPLAIN & Query Tuning.",
        },
        {
          t: "**Gắn `page_token` với truy vấn**: client đổi `filter` hoặc `order_by` giữa các trang thì trả `400`.",
          why: "AIP-158 yêu cầu các tham số khác giữ nguyên giữa các trang, nếu khác thì trả `INVALID_ARGUMENT`; riêng `page_size` được đổi. Token phải là chuỗi opaque, tức client không đọc được nội dung bên trong; chỉ base64 một chuỗi đọc được là chưa đủ, và token không mang quyền nên mỗi request vẫn kiểm tra quyền (https://google.aip.dev/158). Cách làm phổ biến là đưa filter và thứ tự vào token (đã mã hoá) rồi so lại khi nhận request trang sau.",
        },
        {
          t: "**`total_size` là tuỳ chọn** và được phép là số ước lượng, miễn tài liệu nói rõ.",
          why: "Đếm chính xác bằng `COUNT(*)` trên bảng lớn phải đọc mọi dòng khớp filter, nên có thể chậm hơn chính trang dữ liệu. Có filter thì `total_size` phải là số sau khi lọc (https://google.aip.dev/132).",
        },
      ],
    },
  ],
  cards: [
    ["Vì sao `type` ổn định hơn `title`?", "`title` là chữ cho người đọc có thể đổi; `type` là URI định danh loại lỗi mà client dựa vào."],
    ["Đổi tên field response an toàn thế nào?", "Thêm field mới, trả cả hai, công bố Deprecation và Sunset, đo người gọi, rồi mới xoá."],
    ["Vì sao cursor cần tie-breaker?", "Nhiều dòng có cùng giá trị sắp xếp thì thiếu id làm bỏ sót hoặc lặp dòng giữa các trang."],
  ],
});
