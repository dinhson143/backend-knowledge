BK.topic({
  id: "nosql-data-modeling",
  track: "sd",
  section: "sd-core",
  title: "NoSQL Data Modeling",
  goal: "Thiết kế bảng NoSQL từ access pattern: partition key, sort key, denormalize, single-table",
  needs: ["core-db"],
  tldr: {
    t: "NoSQL thiết kế từ **access pattern**, không từ entity. Partition key chia tải, sort key gom và sắp item liên quan. Lưu trùng để mỗi query đọc một chỗ.",
    why: "NoSQL không có join và query ngoài key thì phải scan. Dữ liệu phải nằm sẵn đúng hình mà query cần.",
  },
  diagrams: [
    {
      src: "content/svg/nosql-data-modeling-single-table.svg",
      caption: "Bảng single-table: partition key chọn partition, sort key sắp item trong partition, mỗi query chỉ chạm một partition.",
      source: "https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/bp-partition-key-design.html",
    },
  ],
  story: {
    problem: "Bê schema chuẩn hoá từ SQL sang DynamoDB thì mỗi màn hình cần nhiều lần đọc, có màn hình phải scan.",
    idea: "Liệt kê query trước, rồi đặt key sao cho mỗi query là một lần đọc theo partition key, lọc theo sort key.",
    tradeoff: "Thêm query mới thường phải thêm index hoặc ghi lại dữ liệu; cập nhật bản lưu trùng phải tự lo.",
  },
  table: {
    head: ["", "SQL (relational)", "NoSQL (DynamoDB, Cassandra)"],
    rows: [
      {
        cells: ["Bắt đầu từ", "Entity và quan hệ", "Danh sách query"],
        why: "DynamoDB khuyên chưa thiết kế schema khi chưa biết câu hỏi nó phải trả lời (https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/bp-general-nosql-design.html).",
      },
      {
        cells: ["Join", "Có, lúc query", "Không; lưu trùng thay join"],
        why: "Cassandra ghi rõ không join được và chạy tốt nhất khi denormalize (https://cassandra.apache.org/doc/latest/cassandra/developing/data-modeling/data-modeling_rdbms.html).",
      },
      ["Query mới", "Viết SQL mới là xong", "Thường cần index hoặc bảng mới"],
      {
        cells: ["Ràng buộc", "FK, cascade", "Không có; app tự giữ"],
        why: "Cassandra không có referential integrity giữa các bảng, nên xoá cascade là việc của app.",
      },
      ["Scale", "Dọc trước, shard khó", "Ngang theo partition key"],
    ],
  },
  points: [
    {
      t: "**Bước 1: liệt kê access pattern** — mỗi màn hình, mỗi API cần đọc gì, lọc gì, sắp theo gì, bao nhiêu lần mỗi giây.",
      why: "DynamoDB nêu ba thứ cần biết trước: kích thước, hình dạng và tốc độ của dữ liệu (https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/bp-general-nosql-design.html).",
    },
    {
      t: "**Partition key** quyết định item nằm trên partition nào. Chọn key có nhiều giá trị và tải chia đều: `userId`, `orderId`.",
      why: "Mỗi partition DynamoDB chịu tối đa 3.000 read unit và 1.000 write unit mỗi giây (https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/bp-partition-key-design.html).",
    },
    {
      t: "**Sort key** gom item cùng partition và sắp sẵn. Query theo khoảng hoặc tiền tố: `begins_with(SK, 'ORDER#2026')`.",
      why: "Item có key xếp cạnh nhau thì đọc một lần được cả nhóm, không cần sort lúc query.",
    },
    {
      t: "**Denormalize** — chép tên sản phẩm vào item đơn hàng để màn hình đơn hàng không phải đọc bảng sản phẩm.",
      why: "Đổi một lần ghi thêm lấy nhiều lần đọc ít hơn. Hợp khi đọc nhiều hơn ghi và dữ liệu chép ít khi đổi.",
    },
    {
      t: "**Single-table** — nhiều loại entity chung một bảng, phân biệt bằng tiền tố key (`USER#42`, `ORDER#…`).",
      why: "DynamoDB khuyên giữ càng ít bảng càng tốt; ngoại lệ là dữ liệu time-series lớn hoặc access pattern rất khác nhau (https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/bp-general-nosql-design.html).",
    },
    {
      t: "**Index phụ** cho query theo thuộc tính khác key chính: GSI của DynamoDB, bảng thứ hai hoặc materialized view của Cassandra.",
      why: "Index phụ là một bản chép dữ liệu xếp theo key khác, nên mỗi lần ghi tốn thêm cho mỗi index.",
    },
    {
      t: "**Partition không lớn vô hạn** — log hoạt động gom theo `userId` thì user lâu năm thành partition khổng lồ. Thêm bucket vào key: `userId#2026-11`.",
      why: "Cassandra gọi đây là bucketing; giới hạn cứng là 2 tỷ cell mỗi partition nhưng chậm từ rất sớm (https://cassandra.apache.org/doc/latest/cassandra/developing/data-modeling/data-modeling_refining.html).",
    },
  ],
  sections: [
    {
      title: "Ví dụ: đơn hàng của user, mới nhất trước",
      table: {
        head: ["Partition key", "SK", "Thuộc tính", "Phục vụ query"],
        rows: [
          ["`USER#42`", "`PROFILE`", "Chứa tên và email của user", "Lấy hồ sơ user"],
          {
            cells: ["`USER#42`", "`ORDER#2026-11-30#981`", "tổng tiền, trạng thái", "Đơn của user theo ngày"],
            why: "Sort key bắt đầu bằng ngày ISO nên sắp đúng thứ tự thời gian; đọc ngược (`ScanIndexForward=false`) ra đơn mới nhất trước.",
          },
          {
            cells: ["`ORDER#981`", "`ITEM#1`", "sku, tên sản phẩm, giá", "Chi tiết một đơn"],
            why: "Tên và giá chép vào lúc đặt hàng, vì đơn cũ phải giữ giá lúc mua chứ không theo giá hiện tại.",
          },
          {
            cells: ["GSI: `pendingShard`", "`createdAt`", "Chỉ đơn đang chờ có", "Đơn đang chờ xử lý"],
            why: "Sparse index: xử lý xong thì xoá attribute, đơn rời khỏi GSI. Giá trị ngẫu nhiên `0..9` rải tải, đọc gom 10 partition.",
          },
        ],
      },
    },
    {
      title: "Partition key nào gây hot partition?",
      table: {
        head: ["Key", "Vấn đề", "Sửa"],
        rows: [
          ["`date`", "Mọi lần ghi hôm nay vào một partition", "Thêm suffix ngẫu nhiên `date#0..9`"],
          ["`status`", "Vài giá trị, lệch nặng", "Không dùng làm key chính"],
          ["`tenantId` (khách lớn)", "Một tenant chiếm phần lớn tải", "Ghép thêm `userId` hoặc bucket"],
          {
            cells: ["`userId`", "Thường ổn", "Theo dõi user cực nóng"],
            why: "Một item 20 KB thì một partition chỉ chịu khoảng 600 lần đọc strongly consistent mỗi giây trên item đó (https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/bp-partition-key-design.html).",
          },
        ],
      },
    },
  ],
  tips: [
    "Viết danh sách access pattern lên bảng trước rồi mới vẽ key; mỗi dòng phải chỉ ra nó dùng key hay index nào.",
    "Có query ad-hoc, báo cáo tuỳ ý hoặc join nhiều chiều thì nói thẳng: NoSQL không hợp, giữ SQL hoặc đổ sang warehouse.",
  ],
  cards: [
    [
      "Khi nào không nên denormalize?",
      "Khi dữ liệu chép đổi thường xuyên hoặc ghi nhiều hơn đọc: mỗi lần đổi phải sửa mọi bản chép, và app phải tự giữ chúng khớp nhau.",
    ],
    [
      "Thiết kế bảng cho đơn hàng của user, sắp theo ngày?",
      "Partition key = `USER#id`, SK = `ORDER#<ngày ISO>#<id>`; query theo partition key, đọc ngược để lấy mới nhất trước.",
    ],
    [
      "Thêm suffix ngẫu nhiên `date#0..9` vào key thì đọc trả giá gì?",
      "Ghi rải đều 10 partition, nhưng đọc cả ngày phải query đủ 10 suffix rồi gộp kết quả.",
    ],
  ],
});
