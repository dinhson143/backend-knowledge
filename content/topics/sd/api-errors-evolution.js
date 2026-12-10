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
  ],
  cards: [
    ["Vì sao `type` ổn định hơn `title`?", "`title` là chữ cho người đọc có thể đổi; `type` là URI định danh loại lỗi mà client dựa vào."],
    ["Đổi tên field response an toàn thế nào?", "Thêm field mới, trả cả hai, công bố Deprecation và Sunset, đo người gọi, rồi mới xoá."],
    ["Vì sao cursor cần tie-breaker?", "Nhiều dòng có cùng giá trị sắp xếp thì thiếu id làm bỏ sót hoặc lặp dòng giữa các trang."],
  ],
});
