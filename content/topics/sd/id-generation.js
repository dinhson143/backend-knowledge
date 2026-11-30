BK.topic({
  id: "id-generation",
  track: "sd",
  section: "sd-core",
  title: "Distributed ID Generation",
  goal: "Chọn UUIDv7, Snowflake hay dải ID theo yêu cầu sắp xếp và shard",
  needs: ["sharding", "indexing"],
  tldr: {
    t: "Nhiều shard thì `AUTO_INCREMENT` không đủ. Ba lựa chọn: **UUIDv7** (128 bit, không phối hợp), **Snowflake** (64 bit = timestamp + machine id + sequence), **dải ID**.",
    why: "Mỗi node phải tự sinh id duy nhất, không hỏi máy trung tâm. Timestamp ở đầu làm id gần tăng dần, nên ghi vào B-Tree dồn về cuối index.",
  },
  story: {
    problem: "16 shard tự `AUTO_INCREMENT` thì shard 3 và shard 7 cùng có đơn 1001; UUIDv4 thì hết trùng nhưng index phình và ghi chậm dần.",
    idea: "Tính duy nhất đến từ cấu trúc id: thời gian ở đầu, machine id hoặc số ngẫu nhiên ở giữa, bộ đếm ở cuối.",
    tradeoff: "Id lộ thời điểm tạo, chỉ gần có thứ tự giữa các máy; Snowflake sợ đồng hồ lùi, UUID to gấp đôi `bigint`.",
  },
  diagrams: [
    {
      src: "content/svg/id-generation-snowflake-bits.svg",
      caption: "Snowflake gốc chia 64 bit thành timestamp 41 bit, machine id 10 bit, sequence 12 bit; timestamp ở đầu nên id gần tăng dần.",
      source: "https://github.com/twitter-archive/snowflake/tree/snowflake-2010",
    },
  ],
  table: {
    head: ["Cách", "Kích thước", "Có thứ tự?", "Cần phối hợp", "Hợp khi"],
    rows: [
      {
        cells: ["`AUTO_INCREMENT` / sequence một DB", "64 bit", "Tăng dần (có lỗ hổng)", "Một DB duy nhất", "Chưa shard"],
        why: "Sequence không trả số khi rollback, nên không dùng được cho số hoá đơn liên tục (https://www.postgresql.org/docs/current/functions-sequence.html).",
      },
      {
        cells: ["Bước nhảy theo node (`offset + N × increment`)", "64 bit", "Không theo thời gian", "Cấu hình tĩnh", "Vài node cố định"],
        why: "MySQL `auto_increment_increment` / `auto_increment_offset`: A sinh 1, 3, 5…, B sinh 2, 4, 6… (https://dev.mysql.com/doc/refman/8.4/en/replication-options-source.html). Thêm node phải đổi cấu hình mọi node.",
      },
      {
        cells: ["UUIDv4", "128 bit", "Không", "Không", "Id công khai khó đoán, ít ghi"],
        why: "122 bit ngẫu nhiên. RFC 9562 nói UUID không theo thời gian có index locality kém (https://www.rfc-editor.org/rfc/rfc9562).",
      },
      {
        cells: ["UUIDv7", "128 bit", "Theo mili giây", "Không", "PK mặc định khi sinh nhiều nơi"],
        why: "48 bit đầu là timestamp mili giây, 74 bit ngẫu nhiên. RFC 9562 (5/2024) khuyên dùng thay v1, v6; PostgreSQL 18 có `uuidv7()` (https://www.postgresql.org/docs/18/functions-uuid.html).",
      },
      {
        cells: ["Snowflake", "64 bit", "Theo mili giây (k-sorted)", "Cấp machine id", "Cần id vừa `bigint`, sinh rất nhanh"],
        why: "41 bit thời gian (~69 năm), 10 bit machine id (1024 máy), 12 bit sequence (4096 id/ms/máy) (https://github.com/twitter-archive/snowflake/tree/snowflake-2010).",
      },
      {
        cells: ["Dải ID (range / ticket server)", "64 bit", "Gần tăng dần", "Xin dải mỗi lần hết", "Id ngắn, ví dụ short URL"],
        why: "Node xin khối 1.000 số bằng một lần ghi atomic rồi cấp trong RAM. Node chết thì phần còn lại của khối bị bỏ.",
      },
    ],
  },
  points: [
    {
      t: "**Id có thứ tự ghi nhanh hơn** — id tăng dần chèn vào page cuối luôn nóng trong cache; id ngẫu nhiên chèn vào page bất kỳ và gây tách page.",
      why: "RFC 9562 ghi chênh lệch có thể từ một bậc độ lớn trở lên. InnoDB lưu cả dòng theo PK, nên PK ngẫu nhiên rải cả dữ liệu bảng.",
    },
    {
      t: "**Snowflake tin vào đồng hồ** — chạy NTP và **từ chối sinh id** khi đồng hồ lùi, tới khi vượt mốc id cuối.",
      why: "Lùi 5ms mà vẫn sinh thì có thể lặp đúng timestamp + sequence cũ, ra id trùng.",
    },
    {
      t: "**Machine id duy nhất mọi lúc** — cấp từ cấu hình, ordinal của StatefulSet, hoặc lease từ ZooKeeper/etcd.",
      why: "Autoscaling tạo pod liên tục; lease có hạn để pod chết thì id được trả lại.",
    },
    {
      t: "**Hết sequence trong 1ms** (quá 4096 id/ms) thì chờ sang ms kế. UUIDv7 giữ thứ tự trong cùng ms bằng một trong ba cách của RFC 9562 §6.2.",
      why: "Thiếu bộ đếm thì thứ tự trong cùng ms là ngẫu nhiên, không ổn khi dùng id làm con trỏ phân trang.",
    },
    {
      t: "**Chỉ k-sorted giữa các máy** — lệch đồng hồ 20ms thì id máy chạy nhanh lớn hơn dù sinh sau. Snowflake hứa lệch trong 1 giây.",
      why: "Đừng dùng id để suy ra sự kiện nào trước xuyên máy; cần một partition Kafka, một sequence hoặc đồng hồ logic.",
    },
    {
      t: "**Nhúng shard vào id** — vài bit cho shard id, nhìn id là biết dòng ở shard nào.",
      why: "Dòng gắn chặt với shard sinh ra nó, nên muốn chia lại phải dùng shard logic.",
    },
    {
      t: "**Id công khai và nội bộ** — id tăng dần trên URL cho người ngoài đếm số đơn mỗi ngày. RFC 9562 §8 khuyên UUIDv4 cho chỗ nhạy cảm bảo mật.",
      why: "Dùng PK nội bộ có thứ tự và id công khai ngẫu nhiên riêng. Vẫn phải kiểm quyền trên từng tài nguyên.",
    },
  ],
  tips: [
    {
      t: "Bài có shard: nói ngay “id bằng UUIDv7 hoặc Snowflake”, kèm một câu vì sao timestamp ở đầu.",
      why: "Câu hỏi tiếp theo hay là “vì sao không UUIDv4”, và B-Tree locality là câu trả lời.",
    },
    "URL Shortener: id từ dải ID rồi mã hoá base62, không hash URL rồi cắt ngắn vì sẽ va chạm.",
  ],
  cards: [
    [
      "Vì sao UUIDv4 làm PK chậm hơn UUIDv7?",
      "UUIDv4 rơi vào page bất kỳ của B-Tree (đọc đĩa, tách page). UUIDv7 có timestamp ở 48 bit đầu nên dồn vào cuối index.",
    ],
    [
      "Cấu trúc 64 bit của Snowflake gốc?",
      "41 bit thời gian (~69 năm) + 10 bit machine id (1024 máy) + 12 bit sequence (4096 id/ms/máy) = 63 bit.",
    ],
    [
      "Đồng hồ máy Snowflake lùi 10ms thì sao?",
      "Vẫn sinh thì có thể trùng id. Bản gốc từ chối sinh tới khi đồng hồ vượt mốc id cuối.",
    ],
  ],
});
