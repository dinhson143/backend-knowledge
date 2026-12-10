BK.topic({
  id: "event-versioning-erasure",
  track: "sd",
  section: "sd-core",
  title: "Event Versioning & Crypto-Shredding",
  goal: "Đổi cấu trúc event đã lưu vĩnh viễn và xoá dữ liệu cá nhân khỏi log bất biến",
  needs: ["streams", "schema-evolution-compat"],
  tldr: {
    t: "Event đã lưu không sửa được: ghi **version** vào envelope, **upcaster** đổi event cũ sang dạng mới lúc đọc. Dữ liệu cá nhân mã hoá theo key từng người; xoá key là **crypto-shredding**.",
    why: "Event store chỉ đọc và append, nên upcasting chạy khi đọc và để nguyên dữ liệu đã lưu (https://docs.axoniq.io/axon-framework-reference/4.11/events/event-versioning/). Xoá key làm mọi bản sao đã mã hoá, kể cả backup, không đọc được (https://verraes.net/2019/05/eventsourcing-patterns-throw-away-the-key/).",
  },
  story: {
    problem: "Event sourcing giữ event nhiều năm; code đổi cấu trúc event, và user yêu cầu xoá dữ liệu nằm trong log không được sửa.",
    idea: "Version nằm trong mỗi event, lớp đọc nâng event cũ lên bản mới, dữ liệu cá nhân mã hoá theo key xoá được.",
    tradeoff: "Chuỗi upcaster dài dần theo năm, và mọi lần đọc đều phải giải mã cùng quản lý key.",
  },
  diagrams: [
    {
      src: "content/svg/event-versioning-upcasting.svg",
      caption: "Upcasting lúc đọc: event rev 1 nằm nguyên trong store, chuỗi upcaster nâng nó lên rev 3 trước khi deserialize và tới handler.",
      source: "https://docs.axoniq.io/axon-framework-reference/4.11/events/event-versioning/",
    },
    {
      src: "content/svg/event-versioning-crypto-shredding.svg",
      caption: "Crypto-shredding: PII mã hoá bằng key riêng của từng người; dọn bản sao ở read side trước, xoá key sau, reader hiện giá trị thay thế.",
      source: "https://doc.akka.io/libraries/akka-enhancements/1.1/gdpr/shredding.html",
    },
  ],
  sections: [
    {
      title: "Envelope: vỏ bọc quanh event",
      intro: "Envelope là phần metadata bọc quanh payload. Thiếu trường nào thì sau này không nâng cấp, khử trùng hay xoá được event đó.",
      table: {
        head: ["Trường", "Dùng để"],
        rows: [
          {
            cells: ["`id` và `source`", "Khử trùng: cặp này duy nhất cho mỗi event khác nhau."],
            why: "CloudEvents bắt buộc `id`, `source`, `specversion`, `type`; producer phải đảm bảo `source` + `id` là duy nhất, bản gửi lặp được giữ cùng `id` (https://github.com/cloudevents/spec/blob/main/cloudevents/spec.md).",
          },
          {
            cells: ["`type` kèm version", "Chọn handler và upcaster, ví dụ `com.example.order.placed.v2`."],
            why: "CloudEvents để producer tự định dạng `type` và cho phép nhúng version vào đó. `specversion` là version của chuẩn CloudEvents, không phải version event của bạn (https://github.com/cloudevents/spec/blob/main/cloudevents/spec.md).",
          },
          {
            cells: ["`dataschema`", "URI tới schema của payload; đổi phá vỡ thì đổi URI."],
            why: "Spec khuyên thay đổi không tương thích phải phản ánh bằng URI khác, nên reader biết chắc payload theo schema nào (https://github.com/cloudevents/spec/blob/main/cloudevents/spec.md).",
          },
          {
            cells: ["Aggregate id và thời điểm xảy ra", "Gom event theo entity và sắp theo thời gian nghiệp vụ."],
            why: "Đây là quy ước thường gặp của event store, không phải trường bắt buộc của CloudEvents (`time` là tuỳ chọn). Giữ chúng ở envelope để không phải giải mã payload mới biết event thuộc ai.",
          },
          {
            cells: ["Id của key mã hoá", "Biết phải lấy key nào để giải mã phần dữ liệu cá nhân."],
            why: "Mỗi người một key nên reader cần biết key của ai trước khi giải mã; key đã xoá thì reader trả giá trị thay thế thay vì lỗi (https://doc.akka.io/libraries/akka-enhancements/1.1/gdpr/shredding.html).",
          },
        ],
      },
    },
    {
      title: "Bốn cách đổi cấu trúc event",
      table: {
        head: ["Cách", "Hợp khi", "Giá phải trả"],
        rows: [
          {
            cells: ["Weak schema", "Thêm field tuỳ chọn; reader gán mặc định khi thiếu", "Chỉ hợp thay đổi cộng thêm"],
            why: "Reader map theo tên field và bỏ qua field lạ, nên event cũ và mới cùng đọc được. Luật tương thích của từng định dạng xem Tương thích schema & dataflow.",
          },
          {
            cells: ["Event type mới", "Nghĩa event đổi, cần tên mới như `OrderPlacedV2`", "Mọi handler phải xử lý cả hai type mãi mãi"],
            why: "Greg Young gọi đây là versioning dựa trên type, xếp đầu tiên trong sách về versioning event sourcing (https://leanpub.com/esversioning).",
          },
          {
            cells: ["Upcasting lúc đọc", "Đổi tên, tách hoặc gộp field; handler chỉ muốn biết bản mới", "Mỗi lần đọc tốn thêm biến đổi; chuỗi upcaster phải giữ mãi"],
            why: "Upcaster nhận event revision x, trả về không, một hoặc nhiều event revision x + 1; dữ liệu đã lưu không đổi (https://docs.axoniq.io/axon-framework-reference/4.11/events/event-versioning/).",
          },
          {
            cells: ["Copy and replace", "Sửa event sai hoặc đổi ranh giới stream", "Phá tính bất biến; consumer đã đọc stream cũ bị lệch"],
            why: "Đọc stream cũ, biến đổi, ghi stream mới rồi đổi sang; sách của Greg Young dành một chương cho cách này (https://leanpub.com/esversioning). Chỉ dùng khi ba cách trên không đủ.",
          },
        ],
      },
    },
    {
      title: "Upcasting lúc đọc",
      intro: "Bốn bước từ bytes đã lưu tới object handler dùng. Event store không bao giờ bị ghi lại.",
      flow: true,
      points: [
        {
          t: "**Đọc bytes và revision** — lấy payload thô cùng type và revision trong envelope.",
          why: "Axon lưu revision cạnh tên class của event; `@Revision` trên payload là một cách khai báo revision (https://docs.axoniq.io/axon-framework-reference/4.11/events/event-versioning/).",
        },
        {
          t: "**Chạy chuỗi upcaster** — v1 lên v2, v2 lên v3, mỗi upcaster chỉ biết hai bản liền nhau.",
          why: "Chuỗi chạy theo thứ tự đăng ký, nên thêm v4 chỉ cần viết một upcaster v3 lên v4 (https://docs.axoniq.io/axon-framework-reference/4.11/events/event-versioning/).",
        },
        {
          t: "**Deserialize sang class mới nhất** — code chỉ còn một class cho mỗi loại event.",
          why: "Biến đổi làm trên dạng trung gian (JSON, document) trước khi thành object, nên class cũ không cần tồn tại trong code.",
        },
        {
          t: "**Handler xử lý như event mới** — projection và aggregate không biết event từng ở bản cũ.",
          why: "Logic nghiệp vụ không rải `if version == 1` khắp nơi; mọi chuyện version nằm ở một lớp.",
        },
      ],
    },
    {
      title: "Xoá dữ liệu một người khỏi log bất biến",
      intro: "Bốn bước theo thứ tự Akka mô tả: dọn bản sao ở read side trước, xoá key sau.",
      flow: true,
      points: [
        {
          t: "**Mã hoá từ lúc ghi** — dữ liệu cá nhân trong event và snapshot mã hoá bằng key riêng của người đó.",
          why: "Entity chung như bình luận thì chỉ mã hoá phần nhạy cảm (tên tác giả) bằng key của tác giả. Snapshot chứa cùng dữ liệu nên phải mã hoá cùng key (https://doc.akka.io/libraries/akka-enhancements/1.1/gdpr/shredding.html).",
        },
        {
          t: "**Phát event xoá** — projection, search index, cache xoá bản sao dữ liệu của người đó.",
          why: "Read side thường lưu bản đã giải mã, nên xoá key không làm chúng quên. Xử lý xong event đang bay của người đó trước bước kế (https://doc.akka.io/libraries/akka-enhancements/1.1/gdpr/shredding.html).",
        },
        {
          t: "**Xoá key** — event cũ, snapshot và cả event xoá thành không đọc được.",
          why: "Akka gợi ý một job nền xoá key sau khi chắc event xoá đã lan, ví dụ một tuần sau. Quyền được xoá ở GDPR Điều 17 đòi xoá không chậm trễ quá mức (https://gdpr-info.eu/art-17-gdpr/). Điều 12(3) cho một tháng để trả lời yêu cầu, gia hạn thêm hai tháng nếu phức tạp (https://gdpr-info.eu/art-12-gdpr/).",
        },
        {
          t: "**Reader trả giá trị thay thế** — key mất thì hiện \"người dùng đã xoá\", không ném lỗi.",
          why: "Bình luận vẫn hiện nhưng không còn tên tác giả (https://doc.akka.io/libraries/akka-enhancements/1.1/gdpr/shredding.html). Replay và rebuild projection về sau phải chịu được trường không giải mã được.",
        },
      ],
    },
  ],
  points: [
    {
      t: "**Upcaster phải thuần** — không đọc DB hay gọi service, cùng input luôn ra cùng output.",
      why: "Upcaster chạy mỗi lần đọc, kể cả lúc rebuild projection sau nhiều năm. Phụ thuộc trạng thái hiện tại thì rebuild ra kết quả khác lần trước.",
    },
    {
      t: "**Version đã phát hành giữ nghĩa** — đổi nghĩa thì tăng version, kể cả khi cấu trúc giữ nguyên.",
      why: "Event v1 cũ và mới cùng nằm trong store; reader không phân biệt được hai nghĩa của cùng một version.",
    },
    {
      t: "**Key không chứa PII** — key Kafka và aggregate id nằm dạng rõ để partition và tra cứu.",
      why: "PII là dữ liệu định danh cá nhân như email, số điện thoại. Partitioner hash key và compaction gom bản ghi theo key, nên key phải ổn định và thường nằm dạng rõ. Email trong key vì thế không shred được; dùng id nội bộ không mang nghĩa.",
    },
    {
      t: "**Kafka không xoá từng record** — `deleteRecords` chỉ xoá mọi record trước một offset của partition.",
      why: "Admin API mô tả nó xoá record có offset nhỏ hơn offset chỉ định (https://kafka.apache.org/44/javadoc/org/apache/kafka/clients/admin/Admin.html). Topic compacted xoá theo key bằng tombstone, tombstone giữ `delete.retention.ms`, mặc định 1 ngày (https://kafka.apache.org/44/configuration/topic-configs/).",
    },
    {
      t: "**Backup bảng key cần retention** — còn backup chứa key là dữ liệu còn đọc được.",
      why: "Akka nhắc key trong backup cũng cần chính sách giữ hạn (https://doc.akka.io/libraries/akka-enhancements/1.1/gdpr/shredding.html). Crypto-shredding chỉ mạnh bằng cách mã hoá và cách quản lý key (https://verraes.net/2019/05/eventsourcing-patterns-throw-away-the-key/).",
    },
    {
      t: "**Tính pháp lý còn tranh cãi** — crypto-shredding là kỹ thuật; hỏi bộ phận pháp lý trước khi coi nó là xoá.",
      why: "Verraes dẫn ý kiến dựa trên một tài liệu của Ủy ban châu Âu: dữ liệu đã mã hoá vẫn là dữ liệu cá nhân, nên chỉ xoá key chưa chắc được tính là xoá (https://verraes.net/2019/05/eventsourcing-patterns-throw-away-the-key/). Ông gợi ý Forgettable Payloads cho dữ liệu cá nhân: lưu payload nhạy cảm ở kho riêng xoá được, event chỉ giữ tham chiếu.",
    },
  ],
  tips: [
    "Bị hỏi xoá dữ liệu trong event store: nêu event xoá cho read side, rồi xoá key riêng của người đó.",
  ],
  cards: [
    [
      "Vì sao upcast lúc đọc thay vì sửa event trong store?",
      "Store chỉ append; sửa event phá audit và lệch consumer đã đọc. Upcaster đổi dạng lúc đọc, dữ liệu gốc giữ nguyên.",
    ],
    [
      "Xoá key rồi mà search index vẫn còn tên user. Sai ở đâu?",
      "Read side lưu bản đã giải mã. Phải phát event xoá để projection dọn trước, rồi mới xoá key.",
    ],
    [
      "`specversion` trong CloudEvents có phải version của event không?",
      "Không. Đó là version của chuẩn CloudEvents; version event đặt trong `type` hoặc `dataschema`.",
    ],
  ],
});
