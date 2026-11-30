BK.topic({
  id: "sharding",
  track: "sd",
  section: "sd-core",
  title: "Sharding & Partitioning",
  goal: "Chia dữ liệu ra nhiều máy với shard key khớp access pattern",
  needs: ["indexing", "numbers"],
  tldr: {
    t: "Partitioning chia dữ liệu trong một máy; sharding chia ra nhiều máy. **Hash** là mặc định. Shard key phải khớp **access pattern** chính.",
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
            why: "Hot spot là một shard nhận quá nhiều lượt vì dữ liệu hoặc key dồn về đó. Key salting thêm hậu tố vào key để trải một hot key ra nhiều shard; dynamic splitting tách shard đang nóng thành hai.",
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
          why: "Vitess chạy đúng chuỗi này: Reshard, VDiff, SwitchTraffic (https://vitess.io/docs/user-guides/configuration-advanced/resharding/).",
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
          why: "Chuyển write sau cùng, khi đọc từ shard mới đã chạy đúng.",
        },
      ],
    },
    {
      title: "Cần nhớ",
      points: [
        {
          t: "! **Hash tất định** — cùng input luôn ra cùng output; chỉ là phân bố trông như đều.",
          why: "Nhờ tất định nên router biết dữ liệu ở đâu mà không tra cứu. Một hot key thì hash không chia nhỏ được tải.",
        },
        {
          t: "+ **Global secondary index** — index theo cột khác shard key, chia partition riêng.",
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
    ["Horizontal vs vertical partitioning?", "Horizontal: chia dòng, giữ cột. Vertical: chia cột, giữ dòng."],
    [
      "3 chiến lược sharding và nhược điểm chính?",
      "Hash: khó range query, resharding đắt. Range: hot spot. Directory: SPOF, thêm latency.",
    ],
    [
      "Xử lý hot spot khi sharding?",
      "Dynamic splitting, key salting (`key#0..N`), cô lập hot key sang shard riêng.",
    ],
  ],
});
