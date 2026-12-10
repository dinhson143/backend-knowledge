BK.topic({
  id: "sql-schema-patterns",
  track: "sd",
  section: "sd-deep",
  title: "Mẫu schema SQL: cây, thuộc tính động",
  goal: "Chọn cách lưu cây, thuộc tính động và quan hệ đa hình trong database quan hệ",
  needs: ["data-modeling", "indexing", "db-sql-handwriting"],
  tldr: {
    t: "Cây: lưu `parent_id`, đọc cây con bằng `WITH RECURSIVE`, cần đọc nhanh thì thêm path. Thuộc tính động: cột `jsonb` có index GIN, tránh EAV. Quan hệ đa hình: mỗi loại cha một cột khoá ngoại.",
    why: "Chuẩn hoá 1NF đến 3NF (xem topic Data Modeling) chỉ nói tách bảng cho khỏi lặp dữ liệu. Nó không nói cách lưu cây, thuộc tính khác nhau theo loại, hay một comment gắn vào nhiều loại đối tượng. Ba mẫu này hay gặp trong phỏng vấn khi đề là comment lồng nhau hoặc catalog sản phẩm.",
  },
  story: {
    problem: "Comment lồng nhiều tầng: nếu mỗi tầng chạy một câu SELECT, trang có 10 tầng tốn 10 lượt gọi database.",
    idea: "Lưu cột `parent_id` rồi để database tự lặp JOIN trong một câu `WITH RECURSIVE` tới khi hết con.",
    tradeoff: "Mỗi vòng lặp là một lần JOIN, nên cây sâu và đọc nhiều thì phải lưu thêm path hoặc closure table.",
  },
  diagrams: [
    {
      src: "content/svg/sql-schema-patterns.svg",
      caption: "PostgreSQL đọc cây con của comment 1 bằng WITH RECURSIVE: non-recursive term lấy gốc, recursive term JOIN theo parent_id, dòng mới vào kết quả và thay working table, dừng khi working table rỗng; điều kiện depth hoặc CYCLE chặn vòng lặp vô hạn.",
      source: "https://www.postgresql.org/docs/current/queries-with.html#QUERIES-WITH-RECURSIVE",
    },
  ],
  sections: [
    {
      title: "Đọc cây con bằng WITH RECURSIVE",
      intro: "Bảng `comments` lưu mỗi comment một dòng kèm `parent_id` trỏ lên comment cha. Bốn bước dưới đây khớp với sơ đồ, theo cách PostgreSQL chạy một câu đệ quy.",
      flow: true,
      points: [
        {
          t: "**Chạy non-recursive term** — phần trước `UNION ALL` lấy comment gốc; dòng này vào kết quả và vào **working table**.",
          why: "Working table là bảng tạm chứa các dòng vừa sinh ở vòng trước. Câu đệ quy có dạng: non-recursive term, `UNION` hoặc `UNION ALL`, rồi recursive term, và chỉ recursive term được tham chiếu tới chính CTE (https://www.postgresql.org/docs/current/queries-with.html).",
        },
        {
          t: "**Chạy recursive term** — JOIN working table với `comments` theo `parent_id`, ra các con trực tiếp của mọi dòng trong working table.",
          why: "Tham chiếu tới CTE bên trong recursive term được thay bằng nội dung working table hiện tại, nên mỗi vòng chỉ đi xuống đúng một tầng. Mỗi vòng tìm theo `parent_id`, nên thiếu index trên cột này thì vòng nào cũng quét cả bảng.",
        },
        {
          t: "**Gộp và đổi bảng** — dòng mới vào kết quả, rồi thay toàn bộ working table; **intermediate table** được làm rỗng.",
          why: "Intermediate table giữ các dòng do vòng hiện tại sinh ra. Với `UNION` (không có ALL), PostgreSQL bỏ dòng trùng với kết quả đã có trước khi gộp; `UNION ALL` giữ mọi dòng (https://www.postgresql.org/docs/current/queries-with.html).",
        },
        {
          t: "**Dừng khi working table rỗng** — tầng lá không có con nên recursive term không ra dòng nào, và câu truy vấn kết thúc.",
          why: "PostgreSQL chạy câu đệ quy bằng vòng lặp bên trong, không gọi đệ quy thật (https://www.postgresql.org/docs/current/queries-with.html). Mỗi tầng dưới gốc tốn một lần chạy recursive term, cộng một lần cuối ra rỗng, và tất cả nằm trong một lượt gọi từ ứng dụng.",
        },
      ],
    },
    {
      title: "Viết câu truy vấn cây con",
      code: {
        lang: "sql",
        lines: [
          "CREATE TABLE comments (",
          "  id        bigint PRIMARY KEY,",
          ["  parent_id bigint REFERENCES comments (id),", "NULL nghĩa là comment gốc của thread."],
          "  body      text NOT NULL",
          ");",
          ["CREATE INDEX ON comments (parent_id);", "Khoá ngoại không tự tạo index; recursive term cần nó."],
          "",
          "WITH RECURSIVE subtree AS (",
          ["  SELECT id, parent_id, body, 1 AS depth", "Non-recursive term: comment gốc."],
          "  FROM comments WHERE id = 1",
          "  UNION ALL",
          "  SELECT c.id, c.parent_id, c.body, s.depth + 1",
          ["  FROM comments c JOIN subtree s ON c.parent_id = s.id", "Recursive term: con của mọi dòng vòng trước."],
          ["  WHERE s.depth < 20", "Chặn cây quá sâu hoặc dữ liệu trỏ vòng."],
          [") SEARCH DEPTH FIRST BY id SET ord", "Thêm cột ord để xếp theo thứ tự duyệt sâu."],
          ["SELECT id, depth, body FROM subtree ORDER BY ord;", "Con nằm ngay dưới cha, đúng thứ tự hiển thị thread."],
        ],
      },
      points: [
        {
          t: "**Nên có index trên `parent_id`** — khai báo khoá ngoại không tự tạo index trên cột tham chiếu.",
          why: "PostgreSQL không tự tạo index này vì không phải lúc nào cũng cần (https://www.postgresql.org/docs/current/ddl-constraints.html). Với cây, cả recursive term lẫn lệnh xoá comment cha đều tìm theo `parent_id`, nên thiếu index là quét bảng mỗi lần.",
        },
        {
          t: "**`SEARCH` chỉ thêm cột sắp xếp** — nó không đổi thứ tự engine sinh dòng.",
          why: "`SEARCH DEPTH FIRST BY id SET ord` thêm cột `ord`; vẫn phải `ORDER BY ord` ở câu ngoài. `SEARCH BREADTH FIRST` xếp theo từng tầng (https://www.postgresql.org/docs/current/queries-with.html).",
        },
      ],
    },
    {
      title: "Bốn cách lưu cây",
      intro: "Adjacency list là cách mặc định. Ba cách còn lại lưu thêm thông tin để đọc cây con không phải lặp, đổi lại mỗi lần ghi tốn hơn.",
      table: {
        head: ["Cách", "Mỗi dòng lưu gì", "Đọc cây con", "Chuyển một nhánh"],
        rows: [
          {
            cells: ["Adjacency list", "Cột `parent_id` trỏ lên cha.", "`WITH RECURSIVE`, một JOIN cho mỗi tầng.", "Sửa đúng một dòng."],
            why: "Theo Microsoft, với parent/child, đổi vị trí một dòng chỉ ảnh hưởng một dòng, và cột cha khai báo được khoá ngoại tới chính bảng đó (https://learn.microsoft.com/en-us/sql/relational-databases/hierarchical-data-sql-server). Chọn khi cây hay đổi hoặc hay hỏi con trực tiếp.",
          },
          {
            cells: ["Materialized path", "Đường đi từ gốc, ví dụ `1.4.9`.", "So tiền tố đường đi, dùng được index.", "Sửa mọi dòng trong nhánh."],
            why: "PostgreSQL có extension `ltree`: `path <@ '1.4'` hỏi hậu duệ và có index GiST; mỗi label tối đa 1000 ký tự, đường đi tối đa 65535 label (https://www.postgresql.org/docs/current/ltree.html). SQL Server có kiểu `hierarchyid` cùng ý tưởng: đọc cây con nhanh hơn hẳn, nhưng chuyển nhánh sửa n dòng (https://learn.microsoft.com/en-us/sql/relational-databases/hierarchical-data-sql-server).",
          },
          {
            cells: ["Closure table", "Bảng riêng, mỗi cặp tổ tiên và con cháu một dòng.", "Một JOIN với bảng closure.", "Xoá rồi thêm các cặp nối nhánh với tổ tiên."],
            why: "Bảng `(ancestor, descendant, depth)` có cả cặp `(x, x, 0)`, nên một node ở tầng d có d + 1 dòng. Hai cột là khoá ngoại thật tới bảng chính. Đổi lại, cây sâu làm bảng closure lớn hơn bảng chính nhiều lần.",
          },
          {
            cells: ["Nested set", "Hai số `lft`, `rgt` bao lấy mọi con cháu.", "Lọc `lft BETWEEN cha.lft AND cha.rgt`.", "Đánh số lại phần lớn cây."],
            why: "Thêm một node phải tăng `lft`, `rgt` của mọi node nằm bên phải nó, nên ghi đồng thời tranh nhau cùng các dòng. MongoDB mô tả mẫu này là tối ưu tìm cây con, đổi lại cây khó thay đổi (https://www.mongodb.com/docs/manual/applications/data-models-tree-structures/). Chỉ hợp với cây gần như không đổi.",
          },
        ],
      },
      code: {
        lang: "sql",
        lines: [
          ["CREATE EXTENSION ltree;", "Materialized path có kiểu và index riêng."],
          "CREATE TABLE category (id bigint PRIMARY KEY, path ltree NOT NULL);",
          ["CREATE INDEX ON category USING GIST (path);", "GiST phục vụ <@, @>, ~."],
          ["SELECT id FROM category WHERE path <@ '1.4';", "Node 1.4 và mọi hậu duệ của nó."],
          "",
          "CREATE TABLE comment_closure (",
          "  ancestor   bigint REFERENCES comments (id),",
          "  descendant bigint REFERENCES comments (id),",
          ["  depth      int NOT NULL,", "0 là chính nó, 1 là con trực tiếp."],
          "  PRIMARY KEY (ancestor, descendant)",
          ");",
          ["SELECT descendant FROM comment_closure WHERE ancestor = 1;", "Cây con trong một lần đọc index."],
        ],
      },
    },
    {
      title: "Thuộc tính động theo loại sản phẩm",
      intro: "Áo có size và màu, laptop có RAM và CPU. Câu hỏi là đặt các thuộc tính khác nhau theo loại ở đâu.",
      table: {
        head: ["Cách", "Cấu trúc", "Được", "Mất"],
        rows: [
          {
            cells: ["Cột thường", "Mỗi thuộc tính một cột, cột không dùng để NULL.", "Kiểu, NOT NULL, CHECK, khoá ngoại đều dùng được.", "Thêm thuộc tính là đổi schema."],
            why: "Hợp khi tập thuộc tính ít và ổn định. Đổi schema trên bảng lớn có cách làm không khoá bảng; xem topic Online schema change cho bảng lớn.",
          },
          {
            cells: ["EAV", "Bảng `(entity_id, attribute, value)`, mỗi thuộc tính một dòng.", "Thêm thuộc tính không đổi schema.", "Mất kiểu, ràng buộc; lọc nhiều thuộc tính cần nhiều JOIN."],
            why: "EAV là entity-attribute-value. Cột `value` phải là `text` để chứa mọi kiểu, nên database không kiểm tra được số hay ngày. CHECK chỉ thấy dòng đang ghi (https://www.postgresql.org/docs/current/ddl-constraints.html), nên không ép được \"áo phải có size\". Lọc theo ba thuộc tính là ba lần JOIN bảng EAV.",
          },
          {
            cells: ["Cột `jsonb`", "Cột chung ở dạng cột thường, phần riêng theo loại nằm trong `jsonb`.", "Một dòng một sản phẩm, lọc bằng index GIN.", "Cập nhật một key vẫn khoá cả dòng."],
            why: "`jsonb` lưu dạng nhị phân đã phân tích, bỏ key trùng và không giữ thứ tự key (https://www.postgresql.org/docs/current/datatype-json.html). Tài liệu khuyên document có cấu trúc gần cố định và kích thước vừa phải, vì mọi update khoá cả dòng. Cách chọn operator class của GIN xem topic PostgreSQL Deep Dive.",
          },
        ],
      },
      code: {
        lang: "sql",
        lines: [
          "CREATE TABLE product (",
          "  id       bigint PRIMARY KEY,",
          ["  kind     text NOT NULL,", "Cột chung, hay lọc: để cột thường."],
          "  price    numeric NOT NULL,",
          "  attrs    jsonb NOT NULL DEFAULT '{}',",
          ["  CHECK (jsonb_typeof(attrs) = 'object')", "Chặn mảng hoặc số nằm nhầm vào attrs."],
          ");",
          ["CREATE INDEX ON product USING GIN (attrs jsonb_path_ops);", "Nhỏ hơn jsonb_ops, phục vụ @>, @?, @@."],
          ["SELECT id FROM product WHERE attrs @> '{\"size\": \"M\"}';", "Toán tử chứa @> dùng được index GIN ở trên."],
          ["CREATE INDEX ON product ((attrs ->> 'brand'));", "Expression index B-tree cho một key hay lọc."],
        ],
      },
      points: [
        {
          t: "**`jsonb_path_ops` nhỏ và nhanh hơn** `jsonb_ops`, nhưng không phục vụ toán tử hỏi key có tồn tại (`?`).",
          why: "`jsonb_ops` tạo entry cho từng key và từng value; `jsonb_path_ops` chỉ tạo entry cho value, nên index nhỏ hơn và tìm chính xác hơn. Nó không có entry cho cấu trúc rỗng như `{\"a\": {}}`, nên tìm loại đó phải quét cả index (https://www.postgresql.org/docs/current/datatype-json.html).",
        },
        {
          t: "**Key hay lọc thì tách thành expression index**, hoặc chuyển hẳn thành cột thường.",
          why: "Tài liệu so sánh index GIN trên một biểu thức như `attrs -> 'tags'` với index GIN trên cả document: index theo biểu thức nhỏ và tìm nhanh hơn, nhưng chỉ phục vụ đúng biểu thức đó (https://www.postgresql.org/docs/current/datatype-json.html). Key có một giá trị vô hướng như `brand` thì B-tree trên `attrs ->> 'brand'` phục vụ so bằng và sắp xếp. Key xuất hiện ở mọi loại sản phẩm và cần ràng buộc thì đó là cột chung, không phải thuộc tính động.",
        },
      ],
    },
    {
      title: "Quan hệ đa hình (polymorphic association)",
      intro: "Polymorphic association là một bảng con gắn được vào nhiều loại bảng cha, ví dụ comment gắn vào post hoặc photo.",
      table: {
        head: ["Cách", "Cấu trúc", "Toàn vẹn tham chiếu", "Chọn khi"],
        rows: [
          {
            cells: ["Cột type + id", "Hai cột `commentable_type`, `commentable_id`.", "Không có khoá ngoại; id mồ côi lọt vào được.", "ORM sinh sẵn và chấp nhận dọn rác bằng job."],
            why: "Khoá ngoại phải trỏ tới khoá chính hoặc cột UNIQUE của **một** bảng (https://www.postgresql.org/docs/current/ddl-constraints.html), nên cột id trỏ lúc vào post lúc vào photo không khai báo được. Rails gọi đây là polymorphic association và nói giữ toàn vẹn tham chiếu sẽ phức tạp (https://guides.rubyonrails.org/association_basics.html).",
          },
          {
            cells: ["Exclusive arc", "Mỗi loại cha một cột khoá ngoại, CHECK đúng một cột khác NULL.", "Khoá ngoại thật cho từng loại cha.", "Số loại cha ít và ít khi thêm."],
            why: "`num_nonnulls(a, b)` đếm số đối số khác NULL (https://www.postgresql.org/docs/current/functions-comparison.html). CHECK coi là đạt khi biểu thức ra NULL (https://www.postgresql.org/docs/current/ddl-constraints.html). `num_nonnulls` luôn trả một số, nên điều kiện `= 1` không bao giờ lọt qua vì NULL.",
          },
          {
            cells: ["Bảng cha chung", "Bảng `commentable` có id; post và photo mượn id đó.", "Comment có khoá ngoại tới bảng cha chung.", "Nhiều loại cha và hay thêm loại mới."],
            why: "Post và photo dùng khoá chính đồng thời là khoá ngoại tới `commentable`, nên mọi đối tượng nhận comment có một id chung. Thêm loại cha mới không đổi bảng comment.",
          },
          {
            cells: ["Bảng nối riêng", "`post_comments`, `photo_comments` mỗi bảng hai khoá ngoại.", "Khoá ngoại thật ở cả hai đầu.", "Truy vấn luôn đi từ cha cụ thể xuống."],
            why: "Mỗi bảng nối chỉ trỏ tới một loại cha nên khai báo được khoá ngoại đủ. Đổi lại, liệt kê mọi comment của một user phải UNION nhiều bảng.",
          },
        ],
      },
      code: {
        lang: "sql",
        lines: [
          "CREATE TABLE media_comment (",
          "  id       bigint PRIMARY KEY,",
          "  post_id  bigint REFERENCES post (id) ON DELETE CASCADE,",
          "  photo_id bigint REFERENCES photo (id) ON DELETE CASCADE,",
          "  body     text NOT NULL,",
          ["  CHECK (num_nonnulls(post_id, photo_id) = 1)", "Đúng một cha; NULL cả hai hoặc có cả hai đều bị từ chối."],
          ");",
          ["CREATE INDEX ON media_comment (post_id) WHERE post_id IS NOT NULL;", "Partial index: chỉ dòng có post_id."],
          "CREATE INDEX ON media_comment (photo_id) WHERE photo_id IS NOT NULL;",
        ],
      },
    },
    {
      title: "Logic đặt trong database hay trong ứng dụng",
      intro: "Quy tắc đặt trong database thì mọi đường ghi đều phải tuân theo. Đặt trong ứng dụng thì dễ đổi và dễ test hơn.",
      table: {
        head: ["Công cụ", "Hợp cho", "Đánh đổi"],
        rows: [
          {
            cells: ["Constraint", "Bất biến trên một dòng hoặc giữa các bảng: NOT NULL, CHECK, UNIQUE, khoá ngoại.", "Đổi ràng buộc trên bảng lớn phải kiểm lại dữ liệu cũ."],
            why: "Constraint chặn cả script sửa tay, job batch và service khác không đi qua code của bạn. CHECK chỉ được đọc dòng đang ghi; quy tắc giữa nhiều dòng phải dùng UNIQUE, EXCLUDE hoặc khoá ngoại (https://www.postgresql.org/docs/current/ddl-constraints.html).",
          },
          {
            cells: ["Trigger", "Việc phải xảy ra cùng mọi lần ghi: audit, bảng closure, cột tính sẵn.", "Logic ẩn; ghi một dòng có thể sinh nhiều ghi khác."],
            why: "Trigger `BEFORE` theo dòng trả NULL thì bỏ qua thao tác trên dòng đó; giá trị trả về của trigger `AFTER` bị bỏ qua nhưng vẫn huỷ được lệnh bằng lỗi (https://www.postgresql.org/docs/current/plpgsql-trigger.html). Trigger cấp câu lệnh có thể đọc transition table (bảng chứa mọi dòng cũ và mới của lệnh vừa chạy), nên nhanh hơn hẳn trigger theo dòng khi một lệnh sửa nhiều dòng. Ví dụ bảng history xem topic Dữ liệu theo thời gian & lịch sử.",
          },
          {
            cells: ["Stored procedure", "Thao tác nhiều bước cần ít lượt gọi mạng, chạy sát dữ liệu.", "Khó version, review, test như code ứng dụng."],
            why: "Procedure gọi bằng `CALL`, không trả giá trị mà trả dữ liệu qua tham số output. Bên trong procedure được phép commit hoặc rollback transaction giữa chừng, miễn là lệnh `CALL` không nằm trong một transaction block tường minh (https://www.postgresql.org/docs/current/xproc.html).",
          },
          {
            cells: ["Code ứng dụng", "Quy tắc nghiệp vụ hay đổi, cần gọi service khác.", "Không chặn được đường ghi khác bỏ qua ứng dụng."],
            why: "Kiểm tra rồi ghi ở ứng dụng là hai bước tách rời, nên hai request đồng thời cùng qua được bước kiểm tra. Quy tắc nào sai là hỏng dữ liệu thì nên có thêm constraint làm lưới cuối.",
          },
        ],
      },
    },
    {
      title: "Bẫy hay gặp",
      points: [
        {
          t: "**Câu đệ quy không điểm dừng** — dữ liệu trỏ vòng làm recursive term không bao giờ ra 0 dòng.",
          why: "Thêm điều kiện `depth < N` trong recursive term hoặc mệnh đề `CYCLE`. `UNION` chỉ cứu được khi vòng sinh dòng trùng hoàn toàn; có cột `depth` thì dòng luôn khác nhau (https://www.postgresql.org/docs/current/queries-with.html). MySQL tự dừng khi vượt `cte_max_recursion_depth`, mặc định 1000 (https://dev.mysql.com/doc/refman/8.4/en/with.html). Cách dùng `CYCLE` xem topic Graph Database.",
        },
        {
          t: "**CHECK đọc bảng khác qua function** — chạy được khi test, nhưng không bảo đảm đúng sau đó.",
          why: "CHECK chỉ được kiểm lại khi dòng của chính nó đổi, nên sửa dòng ở bảng kia làm ràng buộc sai mà không ai báo. Restore từ dump còn có thể hỏng vì dòng được nạp sai thứ tự (https://www.postgresql.org/docs/current/ddl-constraints.html).",
        },
        {
          t: "**Một document `jsonb` quá lớn** — hai người sửa hai key khác nhau vẫn phải chờ nhau.",
          why: "Mọi update lấy lock trên cả dòng, nên document càng lớn càng nhiều tranh chấp. Tài liệu khuyên mỗi document là một đơn vị nghiệp vụ không tách nhỏ được hơn (https://www.postgresql.org/docs/current/datatype-json.html).",
        },
        {
          t: "**Lưu đồ thị như cây** — nhiều cha, nhiều vòng và hỏi đường đi ngắn nhất là bài toán của graph.",
          why: "Cả bốn cách lưu cây đều giả định mỗi node có một cha. Khi quan hệ là nhiều-nhiều và hay đi sâu nhiều bước, xem topic Graph Database.",
        },
      ],
    },
  ],
  tips: [
    "Đề comment lồng nhau: vẽ bảng có `parent_id` và index, đọc thread bằng `WITH RECURSIVE`, rồi nói khi nào đổi sang path.",
    {
      t: "Nghe \"mỗi loại sản phẩm một bộ thuộc tính\" thì đề xuất cột chung cộng `jsonb` có GIN, rồi nói vì sao bỏ EAV.",
      why: "Người phỏng vấn thường hỏi tiếp \"lọc theo size và màu thế nào\" và \"ràng buộc kiểu dữ liệu ở đâu\".",
    },
  ],
  cards: [
    [
      "Câu `WITH RECURSIVE` dừng khi nào?",
      "Khi recursive term không sinh thêm dòng nào, tức working table rỗng. Dữ liệu có vòng thì cần `depth < N` hoặc `CYCLE`.",
    ],
    [
      "Vì sao cột type + id của polymorphic association không có khoá ngoại?",
      "Khoá ngoại chỉ trỏ tới khoá chính hoặc UNIQUE của một bảng, còn cột id lúc trỏ post lúc trỏ photo.",
    ],
    [
      "Chuyển một nhánh cây tốn bao nhiêu dòng với adjacency list và materialized path?",
      "Adjacency list sửa một dòng `parent_id`. Materialized path sửa path của mọi dòng trong nhánh.",
    ],
  ],
});
