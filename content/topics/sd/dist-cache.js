BK.topic({
  id: "dist-cache",
  track: "sd",
  section: "sd-tech",
  title: "Distributed Cache",
  goal: "Dùng một lớp cache chung cho nhiều instance mà không lệch dữ liệu",
  needs: ["caching"],
  tldr: {
    t: "Cụm cache **dùng chung** (Redis, Memcached) cho mọi instance, thường kèm **L1 in-process** phía trước. Thiết kế cho ba việc: xoá L1 khắp fleet, cụm cache chết, cache nguội.",
    why: "Cache trong RAM từng instance lệch nhau giữa các máy; cache ngoài giữ một giá trị cho cả fleet và không nguội khi deploy (https://builder.aws.com/content/3K9TeXp6strMiJ4vhakpRD7BQWO/caching-challenges-and-strategies). Write strategy, eviction, stampede: xem Caching.",
  },
  story: {
    problem: "Cache local mỗi instance một bản: sửa profile qua A, B vẫn trả bản cũ; mỗi lần deploy cache nguội lại.",
    idea: "Hai tầng: L1 trong RAM của app cho key nóng, L2 là cụm cache chung; ghi xong thì báo mọi instance xoá L1.",
    tradeoff: "Thêm network hop và một hệ phải vận hành; cụm cache chết thì tải dồn về DB.",
  },
  sections: [
    {
      title: "L1 in-process và L2 dùng chung",
      table: {
        head: ["Tầng", "Ưu", "Nhược"],
        rows: [
          {
            cells: ["L1 in-process", "Nhanh nhất, không qua mạng, không thêm hệ.", "Mỗi instance một bản, lệch nhau và nguội khi deploy."],
            why: "Tải xuống DB tỉ lệ với số instance, vì mỗi máy tự miss và tự nạp (https://builder.aws.com/content/3K9TeXp6strMiJ4vhakpRD7BQWO/caching-challenges-and-strategies).",
          },
          {
            cells: ["L2 dùng chung (Redis, Memcached)", "Mọi instance thấy một giá trị; deploy không làm nguội.", "Thêm network hop; độ sẵn sàng khác service dùng nó."],
            why: "Lệch vẫn còn nếu lệnh cập nhật cache lỗi, nhưng hẹp hơn nhiều so với cache mỗi máy. Cấu hình eviction của Redis: xem Redis chuyên sâu.",
          },
          {
            cells: ["L1 + L2", "Key nóng đọc từ RAM, key còn lại từ L2.", "Dữ liệu đổi thì phải xoá L1 trên mọi instance."],
            why: "Đọc RAM local nhanh hơn gọi dịch vụ qua mạng nhiều bậc, và DB nhận ít query hơn (https://redis.io/docs/latest/develop/reference/client-side-caching/).",
          },
        ],
      },
    },
    {
      title: "Đọc và ghi qua hai tầng",
      flow: true,
      points: [
        {
          t: "**Đọc L1** — có thì trả ngay; L1 giữ ít key, luôn có TTL tối đa.",
          why: "Redis khuyên đặt TTL tối đa cho mọi key ở L1, kể cả key không có TTL, để chặn dữ liệu cũ khi lỗi kết nối; L1 cũng phải có trần bộ nhớ (https://redis.io/docs/latest/develop/reference/client-side-caching/).",
        },
        {
          t: "**Miss L1 thì đọc L2** — có thì nạp vào L1 rồi trả.",
        },
        {
          t: "**Miss L2 thì nạp từ DB** — một request nạp, các request cùng key chờ kết quả đó, rồi ghi cả L2 và L1.",
          why: "Request coalescing giữ đúng một request đang chờ cho mỗi key chưa có trong cache (https://builder.aws.com/content/3K9TeXp6strMiJ4vhakpRD7BQWO/caching-challenges-and-strategies). Chống stampede chi tiết: xem Caching.",
        },
        {
          t: "**Ghi DB rồi xoá L2** — xoá key ở L2 để lần đọc sau nạp lại bản mới.",
          why: "Đây là cache-aside. Write-Through, Write-Back và race giữa xoá và đọc: xem Caching.",
        },
        {
          t: "**Báo mọi instance xoá L1** — qua pub/sub hoặc Redis client tracking.",
          why: "Bước này dễ mất: pub/sub không gửi lại message, nên TTL của L1 là chặn trên thời gian lệch.",
        },
      ],
    },
    {
      title: "Xoá L1 trên cả fleet",
      table: {
        head: ["Cách", "Cơ chế", "Rủi ro"],
        rows: [
          {
            cells: ["Chỉ TTL ngắn", "L1 tự hết hạn sau vài giây.", "Dữ liệu lệch tối đa bằng TTL."],
            why: "Đơn giản nhất, hợp khi vài giây dữ liệu cũ chấp nhận được (https://redis.io/docs/latest/develop/reference/client-side-caching/).",
          },
          {
            cells: ["Pub/sub tự làm", "App `PUBLISH` key vừa đổi; mọi instance `SUBSCRIBE` rồi xoá.", "At-most-once: instance mất kết nối là mất message."],
            why: "Message không được gửi lại khi subscriber lỗi hay đứt mạng (https://redis.io/docs/latest/develop/pubsub/). Message đi tới mọi instance kể cả máy không giữ key, tốn băng thông và CPU của Redis.",
          },
          {
            cells: ["Redis client tracking (Redis 6+)", "Server nhớ key client đã đọc, gửi `INVALIDATE` khi key đổi.", "Mất kết nối thì phải xoá sạch L1."],
            why: "Chế độ mặc định tốn RAM server theo số key và client; chế độ `BCAST` theo prefix không tốn RAM nhưng gửi nhiều message hơn. Client phải `PING` kênh invalidation định kỳ, không nhận được thì xoá cache (https://redis.io/docs/latest/develop/reference/client-side-caching/).",
          },
        ],
      },
    },
    {
      title: "Khi cụm cache chết hoặc nguội",
      points: [
        {
          t: "**Cache chết, tải dồn về DB** — giới hạn tốc độ gửi xuống DB và bỏ bớt request thừa (load shedding).",
          why: "Cache ngừng lâu thì DB nhận một đợt tải tăng vọt bất thường. AWS khuyên test hệ thống với cache tắt để chắc các lớp bảo vệ chặn được (https://builder.aws.com/content/3K9TeXp6strMiJ4vhakpRD7BQWO/caching-challenges-and-strategies).",
        },
        {
          t: "**L1 làm lưới đỡ** — giữ L1 để phục vụ key nóng khi L2 lỗi.",
          why: "AWS gợi ý ghép cache ngoài với cache trong RAM làm dự phòng. Soft TTL hết thì thử nạp lại; nạp lỗi vẫn trả bản cũ tới hard TTL.",
        },
        {
          t: "**Cache nguội** — node mới bắt đầu rỗng; ghép lazy loading với write-through, gộp request để DB không bị dồn.",
          why: "Node thay node lỗi hay thêm khi scale out không có dữ liệu. Lazy loading vẫn chạy với node rỗng, chỉ chậm hơn vì mỗi miss đọc DB rồi ghi lại cache. Write-through nạp sẵn key vừa ghi, nên AWS khuyên ghép hai cách kèm TTL (https://docs.aws.amazon.com/AmazonElastiCache/latest/dg/Strategies.html). Xem Cache warming & refresh-ahead.",
        },
      ],
    },
  ],
  cards: [
    [
      "Đã xoá key sau mỗi lần ghi DB, vì sao vẫn cần TTL?",
      "Lệnh xoá có thể lỗi, message invalidation có thể mất, hoặc một lần đọc cũ ghi lại bản cũ. TTL chặn trên thời gian dữ liệu lệch.",
    ],
    [
      "Vì sao dùng Redis pub/sub để xoá L1 vẫn có thể trả dữ liệu cũ?",
      "Pub/sub là at-most-once: instance đứt kết nối lúc publish thì mất message, L1 giữ bản cũ tới hết TTL.",
    ],
    [
      "Cụm Redis chết thì hệ thống ra sao, phòng thế nào?",
      "Mọi miss dồn về DB. Giới hạn tốc độ xuống DB, load shedding, giữ L1 làm dự phòng, và test với cache tắt.",
    ],
  ],
});
