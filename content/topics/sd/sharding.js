BK.topic({
  id: "sharding",
  track: "sd",
  section: "sd-core",
  title: "Sharding & Partitioning",
  goal: "Chia dữ liệu ra nhiều máy với shard key khớp access pattern",
  needs: ["indexing", "numbers"],
  tldr: {
    t: "Partitioning chia dữ liệu trong một máy; sharding chia ra nhiều máy. **Hash** là lựa chọn mặc định khi không cần range query. Shard key phải khớp **access pattern** chính.",
    why: "Chỉ sharding mới vượt giới hạn một máy. Query có shard key đi thẳng tới 1 shard, thiếu nó phải hỏi tất cả.",
  },
  story: {
    problem: "Một DB node có trần cứng: disk vài TB, ghi vài chục nghìn TPS; máy to hơn đến lúc cũng hết đường.",
    idea: "Chia dữ liệu theo shard key thành nhiều phần độc lập, mỗi phần một máy, nên dung lượng tăng gần tuyến tính.",
    tradeoff: "Query và transaction qua nhiều shard chậm, chọn sai key gây hot spot, đổi key là migration lớn.",
  },
  table: {
    head: ["Chiến lược", "Cách chia", "Ưu", "Nhược"],
    rows: [
      {
        cells: ["Hash-based (mặc định)", "`hash(user_id) % N`", "Phân bố đều", "Range query khó; đổi N tốn"],
        why: "Hash xáo trộn nên khoảng ID liền bị rải khắp shard. Đổi N từ 4 lên 5 làm ~80% key đổi chỗ, nên dùng consistent hashing.",
      },
      {
        cells: ["Range-based", "Theo khoảng ID, chữ cái, thời gian", "Range query nhanh", "Dễ hot spot ở shard cuối"],
        why: "Key tăng dần như timestamp đưa mọi bản ghi mới vào shard cuối, shard đó nhận gần 100% lượt ghi.",
      },
      {
        cells: ["Directory-based", "Bảng lookup trung tâm: key → shard", "Di chuyển từng key được", "Directory là SPOF, thêm 1 bước tra"],
        why: "Chuyển key chỉ sửa một dòng. Thường giảm rủi ro bằng replicate và cache directory.",
      },
    ],
  },
  sections: [
    {
      title: "Hai kiểu partitioning",
      table: {
        head: ["Kiểu", "Là gì"],
        rows: [
          {
            cells: ["Horizontal partitioning", "Giữ cột, chia dòng ra partition theo điều kiện."],
            why: "Index nhỏ đi, partition pruning bỏ qua partition không liên quan. Mỗi partition đặt được lên một máy, nên là nền của sharding.",
          },
          {
            cells: ["Vertical partitioning", "Giữ dòng, tách cột theo tần suất truy cập hoặc kích thước."],
            why: "DB đọc theo page chứa cả dòng; cột lớn ít dùng (bio, JSON) làm mỗi page chứa ít dòng hơn.",
          },
        ],
      },
    },
    {
      title: "Thách thức khi sharding",
      table: {
        head: ["Thách thức", "Là gì", "Cách xử lý"],
        rows: [
          {
            cells: ["Hot spot", "Một shard nhận tải quá lớn.", "Dynamic splitting, key salting (`user_id#0..N`) hoặc cô lập hot key sang máy riêng."],
            why: "Key salting thêm hậu tố vào key để trải một hot key ra nhiều shard, đổi lại đọc phải gộp mọi hậu tố. Dynamic splitting tách shard đang nóng thành hai, nhưng không giúp khi cả tải dồn vào một key.",
          },
          {
            cells: ["Cross-shard operation", "Query hoặc transaction chạm nhiều shard thì đắt.", "Chọn shard key để query phổ biến chỉ chạm 1 shard."],
            why: "Mỗi shard là một DB độc lập, không ACID nào bao trùm toàn bộ. Scatter-gather có latency bằng shard chậm nhất, tải nhân N. App hỏi chủ yếu \"dữ liệu của user X\" thì chọn `user_id`.",
          },
        ],
      },
    },
    {
      title: "Resharding online",
      intro: "Bốn bước nối tiếp để thêm shard mà vẫn phục vụ traffic.",
      flow: true,
      points: [
        {
          t: "**Copy** — chép dữ liệu sang shard mới khi vẫn phục vụ.",
          why: "Vitess chạy đúng chuỗi này: Reshard, VDiff, SwitchTraffic. Bước copy chạy online, không chặn đọc ghi (https://vitess.io/docs/user-guides/configuration-advanced/resharding/).",
        },
        {
          t: "**So sánh** — đối chiếu dữ liệu nguồn với đích.",
          why: "Vitess dùng VDiff cho bước này.",
        },
        {
          t: "**Chuyển read** — đưa lượt đọc sang shard mới trước.",
          why: "Read chuyển trước để kiểm shard mới khoẻ khi write vẫn ở chỗ cũ.",
        },
        {
          t: "**Chuyển write** — đưa lượt ghi sang shard mới sau cùng.",
          why: "Xong bước này mới chạy `Reshard complete` và gỡ shard cũ; trước đó vẫn còn đường lui.",
        },
      ],
    },
    {
      title: "Shard directory trong thực tế",
      points: [
        {
          t: "**Registry** ánh xạ tenant → shard (kèm thông tin kết nối), tách khỏi code.",
          why: "Connection string hardcode thì thêm shard hay chuyển tenant phải deploy lại. Registry là key-value nhỏ, đọc nhiều ghi ít, giống service discovery cho shard.",
        },
        {
          t: "**Cache trong RAM, refresh lười** khi gặp tenant hoặc shard chưa biết.",
          why: "Tra registry mỗi request thêm một bước và một điểm chết. Cache miss thì tra registry, tạo pool cho shard mới ngay tại chỗ, nên thêm shard không cần restart. Registry down thì dùng bản cache cũ.",
        },
        {
          t: "**Pool theo shard**, số kết nối thật = pod × shard × cỡ pool.",
          why: "PostgreSQL giới hạn `max_connections` (https://www.postgresql.org/docs/current/runtime-config-connection.html). 20 pod × 10 shard × 10 kết nối là 2.000 kết nối, nên hạ cỡ pool mỗi shard và đặt proxy gom kết nối phía trước (ví dụ Amazon RDS Proxy, https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/rds-proxy.html).",
        },
        {
          t: "**Credential ngắn hạn** thay mật khẩu tĩnh cho từng shard.",
          why: "Với RDS, token IAM auth sống 15 phút và chỉ cần cho lúc mở kết nối, kết nối đang mở không bị ngắt (https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/UsingWithRDS.IAMDBAuth.html). Pool phải lấy token mới khi tạo kết nối.",
        },
        {
          t: "**Định danh duy nhất toàn cục** (serial, email) cần directory riêng vì unique index chỉ có tác dụng trong một shard.",
          why: "Directory toàn cục nằm ở store có conditional write (ví dụ DynamoDB `ConditionExpression: attribute_not_exists`, https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/Expressions.ConditionExpressions.html). Hai request cùng định danh thì chỉ một bên claim được.",
        },
        {
          t: "**Claim → confirm hai pha**: claim `PENDING` kèm TTL, ghi shard, rồi chuyển `ACTIVE`.",
          why: "Claim trước để giữ chỗ, confirm sau khi dữ liệu shard đã commit. Crash ở giữa thì claim `PENDING` hết TTL và được giải phóng, không khoá định danh vĩnh viễn. Confirm đi qua outbox để khớp với DB shard.",
        },
      ],
    },
    {
      title: "Cần nhớ",
      points: [
        {
          t: "**Hash tất định** — cùng input luôn ra cùng output; chỉ là phân bố trông như đều.",
          why: "Nhờ tất định nên router biết dữ liệu ở đâu mà không tra cứu. Một hot key thì hash không chia nhỏ được tải.",
        },
        {
          t: "**Global secondary index** — index theo cột khác shard key, chia partition riêng.",
          why: "Query theo cột đó khỏi hỏi mọi shard. Đổi lại index cập nhật bất đồng bộ: GSI của DynamoDB chỉ eventually consistent, đọc ngay sau ghi có thể chưa thấy (https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/GSI.html).",
        },
      ],
    },
  ],
  diagrams: [
    {
      src: "content/svg/sharding-range-vs-hash.svg",
      caption: "Range giữ key gần nhau nhưng dồn ghi vào shard cuối; hash rải đều nhưng range query hỏi mọi shard.",
      source: "https://www.mongodb.com/docs/manual/sharding/#sharding-strategy",
    },
  ],
  cards: [
    [
      "3 chiến lược sharding và nhược điểm chính?",
      "Hash: khó range query, resharding đắt. Range: hot spot. Directory: SPOF, thêm latency.",
    ],
    [
      "Xử lý hot spot khi sharding?",
      "Dynamic splitting, key salting (`key#0..N`), cô lập hot key sang shard riêng.",
    ],
    [
      "Làm sao thêm shard mà không restart app?",
      "Registry tenant → shard, cache trong RAM; gặp shard chưa biết thì tra registry và tạo pool mới.",
    ],
  ],
});
