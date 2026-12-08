BK.topic({
  id: "schema-evolution-compat",
  track: "sd",
  section: "sd-core",
  title: "Tương thích schema & dataflow",
  goal: "Đổi schema message, API, file mà bản cũ và mới chạy cùng nhau không vỡ",
  needs: ["event-driven-architecture"],
  tldr: {
    t: "Khi deploy từng phần, bản cũ và bản mới cùng đọc và ghi dữ liệu. Schema phải **backward compatible** (code mới đọc dữ liệu cũ) và **forward compatible** (code cũ đọc dữ liệu mới).",
    why: "Rolling upgrade, message sống lâu trong Kafka và dữ liệu lưu trên đĩa khiến luôn có hai phiên bản song song. Kleppmann (DDIA, chương Encoding and Evolution) xếp chuyện này thành ba đường dataflow: qua database, qua service call, qua message (https://dataintensive.net/).",
  },
  story: {
    problem: "Producer thêm trường mới, consumer cũ parse lỗi và dừng cả queue; hoặc đổi kiểu trường rồi không đọc nổi message cũ.",
    idea: "Chỉ thay đổi theo hướng tương thích hai chiều, kiểm bằng công cụ, và để reader bỏ qua điều nó không hiểu.",
    tradeoff: "Schema phình dần vì không xoá được trường ngay, và đổi phá vỡ thật vẫn cần nhiều bước phối hợp.",
  },
  diagrams: [
    {
      src: "content/svg/schema-evolution-compat-rolling.svg",
      caption: "Khi rolling deploy, consumer cũ đọc message mới (forward) và consumer mới đọc message cũ (backward) trên cùng một topic.",
      source: "https://avro.apache.org/docs/1.11.1/specification/",
    },
  ],
  table: {
    head: ["Định dạng", "Trường nhận diện bằng", "Thêm / xoá trường an toàn thế nào"],
    rows: [
      {
        cells: ["Protobuf", "Số hiệu trường (tag)", "Thêm tag mới; xoá thì `reserved` tag đó"],
        why: "Không bao giờ dùng lại tag, vì dữ liệu cũ trong log hay code cũ sẽ đọc sai. Tránh đổi kiểu trường và đổi giá trị mặc định (https://protobuf.dev/best-practices/dos-donts/).",
      },
      {
        cells: ["Avro", "Tên trường, qua schema của writer và reader", "Trường thêm phải có giá trị mặc định"],
        why: "Reader giải mã bằng cách đối chiếu schema writer với schema reader, nên phải có schema writer (thường qua schema registry). Trường chỉ có ở một phía được xử lý theo quy tắc resolution (https://avro.apache.org/docs/1.11.1/specification/).",
      },
      {
        cells: ["JSON", "Tên trường", "Reader bỏ qua trường lạ; chỉ đọc cái cần"],
        why: "Không có schema bắt buộc nên mọi ràng buộc nằm ở thoả thuận. Mẫu Tolerant Reader giữ code đọc ở một chỗ và không giả định ngoài những gì cần (https://martinfowler.com/bliki/TolerantReader.html).",
      },
    ],
  },
  points: [
    {
      t: "**Backward** và **forward** — cần cả hai khi hai phiên bản chạy song song.",
      why: "Deploy server trước thì client cũ gọi server mới (server phải đọc được dữ liệu cũ: backward). Deploy client trước thì ngược lại. Message trong queue cần cả hai vì producer và consumer nâng cấp lệch thời điểm. Service nào deploy trước: xem Deploy Order & N-1 Compatibility.",
    },
    {
      t: "**Thêm trường tuỳ chọn** — an toàn (Avro cần giá trị mặc định); thêm trường bắt buộc thì phá vỡ.",
      why: "Reader cũ không biết trường mới nên bỏ qua; writer cũ không gửi trường bắt buộc mới nên reader mới từ chối. Protobuf khuyên không bao giờ thêm trường `required`, và proto3 đã bỏ hẳn nó (https://protobuf.dev/best-practices/dos-donts/).",
    },
    {
      t: "**Xoá hoặc đổi nghĩa trường** — làm theo nhiều bước, như expand/contract.",
      why: "Ngừng ghi, chờ mọi reader ngừng đọc, rồi mới xoá và `reserved`. Đổi nghĩa mà giữ tên là nguy nhất: không công cụ nào bắt được.",
    },
    {
      t: "**Giữ trường lạ khi ghi lại** — đọc rồi ghi lại không được làm mất trường mình không biết.",
      why: "Service cũ đọc bản ghi, sửa một trường rồi ghi lại sẽ xoá âm thầm trường mới nếu nó bỏ chúng đi. Cần reader giữ unknown fields hoặc chỉ cập nhật trường cần sửa.",
    },
    {
      t: "**Kiểm tương thích trong CI** — so schema mới với bản đã phát hành trước khi merge.",
      why: "Schema registry hoặc công cụ như `buf breaking` chạy kiểm tra này tự động, nên lỗi lộ ở pull request thay vì ở consumer lúc 3 giờ sáng.",
    },
    "Dữ liệu trong database sống lâu nhất: code mới phải đọc được dòng cũ từ nhiều năm trước.",
  ],
  sections: [
    {
      title: "Hai phiên bản cùng chạy khi deploy từng phần",
      flow: true,
      points: [
        {
          t: "**Producer v2 ghi message có trường mới**, và trường đó là tuỳ chọn.",
          why: "Trường bắt buộc thì message do producer v1 ghi bị reader mới từ chối. Avro bắt trường thêm phải có giá trị mặc định (https://avro.apache.org/docs/1.11.1/specification/).",
        },
        {
          t: "**Consumer v1 đọc message mới** và bỏ qua trường nó không biết: đây là forward compatible.",
          why: "Consumer v1 chưa được deploy nhưng message v2 đã nằm trong topic. Tolerant Reader chỉ đọc trường cần nên không vỡ khi gặp trường lạ (https://martinfowler.com/bliki/TolerantReader.html).",
        },
        {
          t: "**Consumer v2 đọc message cũ** thiếu trường mới và gán giá trị mặc định: đây là backward compatible.",
          why: "Message của producer v1 vẫn còn trong topic, và dòng cũ trong database còn sống nhiều năm. Avro dùng giá trị mặc định khi schema writer thiếu trường mà schema reader có (https://avro.apache.org/docs/1.11.1/specification/).",
        },
        {
          t: "**Consumer v1 ghi lại bản ghi** thì phải giữ trường nó không biết.",
          why: "Đọc vào object chỉ có trường cũ rồi ghi đè cả bản ghi sẽ xoá âm thầm trường mới. Giữ unknown fields hoặc chỉ cập nhật trường cần sửa.",
        },
      ],
    },
  ],
  tips: [
    "Nói rõ ba đường dataflow (database, service call, message) và hỏi bên nào nâng cấp trước.",
  ],
  cards: [
    [
      "Backward và forward compatible khác nhau thế nào?",
      "Backward: code mới đọc được dữ liệu do code cũ ghi. Forward: code cũ đọc được dữ liệu do code mới ghi.",
    ],
    [
      "Vì sao không dùng lại tag Protobuf đã xoá?",
      "Dữ liệu cũ và code cũ vẫn dùng tag đó với nghĩa cũ, nên dùng lại làm đọc sai giá trị. Phải `reserved`.",
    ],
    [
      "Vì sao thêm trường bắt buộc phá vỡ tương thích?",
      "Writer cũ không gửi trường đó nên reader mới từ chối dữ liệu cũ. Thêm trường tuỳ chọn có giá trị mặc định thì an toàn.",
    ],
  ],
  related: ["queue", "stampede"],
});
