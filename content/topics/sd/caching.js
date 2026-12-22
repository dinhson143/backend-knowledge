BK.topic({
  id: "caching",
  track: "sd",
  section: "sd-core",
  title: "Caching",
  goal: "Đặt cache đúng chỗ, chọn cách ghi, xử lý hot key và stampede",
  needs: ["core-db", "numbers"],
  tldr: {
    t: "Cache đặt ở **4 chỗ**: client, CDN, in-process, Redis. Chọn cách ghi, cách xoá, và biết xử lý sự cố: **stampede**, hot key, cache lệch DB, penetration.",
    why: "Cache là bản sao có hạn của DB. Bản sao lệch, hết hạn hay bị dồn tải thì DB lãnh hậu quả.",
  },
  story: {
    problem: "10k request/s hỏi cùng một trang, DB làm lại cùng một việc rồi sập.",
    idea: "Giữ dữ liệu nóng trong RAM: ~100 ns mỗi lần đọc, so với vài ms cho một I/O trên ổ SSD qua mạng.",
    tradeoff: "Hai bản sao có thể lệch nhau (stale data).",
  },
  table: {
    head: ["Cách ghi", "Cách làm", "Ưu", "Nhược"],
    rows: [
      {
        cells: ["Write-Through", "Ghi DB, ghi cache, rồi trả lời", "Luôn khớp DB", "Ghi chậm"],
        why: "Chỉ trả lời khi cả hai đã ghi xong, nên lần đọc sau luôn thấy giá trị mới.",
      },
      {
        cells: ["Write-Around", "Ghi thẳng DB, bỏ qua cache", "Cache không chứa dữ liệu ít đọc", "Lần đọc đầu miss"],
        why: "Dữ liệu chỉ vào cache khi có người đọc thật.",
      },
      {
        cells: ["Write-Back", "Ghi cache, trả lời, ghi DB sau", "Ghi cực nhanh", "Cache chết trước flush là mất dữ liệu"],
        why: "Trong lúc chờ flush, bản duy nhất của dữ liệu nằm trong RAM.",
      },
    ],
  },
  sections: [
    {
      title: "Đọc và loại bỏ",
      table: {
        head: ["Khái niệm", "Là gì"],
        rows: [
          {
            cells: ["Cache-aside", "Đọc cache; miss thì đọc DB rồi ghi vào cache kèm TTL."],
            why: "Đây là cách đọc mặc định. Cache chỉ chứa thứ được đọc thật, và cache sập thì app vẫn đọc thẳng DB.",
          },
          {
            cells: ["Read-through", "App chỉ hỏi cache; miss thì chính cache nạp từ DB rồi trả về."],
            why: "Logic nạp nằm trong thư viện hay dịch vụ cache thay vì rải ở app. Cache không có sẵn tính năng này thì app tự làm bằng cache-aside (https://learn.microsoft.com/en-us/azure/architecture/patterns/cache-aside).",
          },
          {
            cells: ["Eviction", "Khi RAM đầy, cache bỏ bớt mục theo LRU, LFU hoặc FIFO."],
            why: "LRU bỏ mục lâu chưa dùng (phổ biến nhất), LFU bỏ mục ít dùng, FIFO bỏ mục vào trước. Chọn dung lượng để ít phải evict: xem Định cỡ cache: working set & hit ratio. Chọn policy và chống scan: xem Cache Eviction: LRU, LFU, TinyLFU.",
          },
        ],
      },
    },
    {
      title: "Sự cố thường gặp",
      table: {
        head: ["Sự cố", "Là gì", "Cách xử lý"],
        rows: [
          {
            cells: ["Stampede", "Hot key hết hạn, nghìn request cùng xuống DB.", "Single flight: chỉ một request nạp lại."],
            why: "Các request còn lại chờ chung một kết quả, nên DB chỉ nhận 1 query. Thêm TTL jitter để các key không hết hạn cùng lúc.",
          },
          {
            cells: ["Hot key", "Một key nằm trên một node, thêm node không giúp.", "Đọc nóng thì thêm local cache TTL ngắn; ghi nóng thì tách thành `key#0..N`."],
            why: "Mỗi app giữ một bản sao key trong RAM, nên node giữ key chỉ còn nhận các lượt miss. Tách key rải lượt ghi ra N node, đổi lại mỗi lần đọc phải gộp N key. Chi tiết ở Hot Key & Data Skew.",
          },
          {
            cells: ["Consistency", "Cache lệch DB sau khi ghi.", "Update DB xong thì xoá cache; TTL ngắn làm lưới an toàn."],
            why: "Ghi đè cache thì hai request ghi cùng lúc có thể đặt giá trị cũ đè lên giá trị mới. Xoá thì lần đọc sau lấy bản mới.",
          },
          {
            cells: ["Race xoá và đọc", "Request đọc ghi bản cũ vào cache sau khi cache đã bị xoá.", "Luôn đặt TTL; muốn chặn hẳn thì ghi cache có điều kiện."],
            why: "A miss và đọc DB bản cũ; B ghi DB rồi xoá cache; A ghi bản cũ vào cache. Bản cũ nằm đó tới khi hết TTL. Chặn hẳn bằng cách chỉ cho ghi cache khi key chưa bị xoá kể từ lúc đọc.",
          },
          {
            cells: ["Cache penetration", "Key không tồn tại luôn miss, request dồn xuống DB.", "Cache kết quả rỗng (TTL ngắn) hoặc lọc bằng Bloom filter."],
            why: "Bloom filter nói \"không có\" thì chắc chắn đúng, chỉ \"có thể có\" mới sai, nên chặn id rác trước DB (https://redis.io/docs/latest/develop/data-types/probabilistic/bloom-filter/).",
          },
        ],
      },
    },
    {
      title: "Cache đúng khi ghi đồng thời",
      points: [
        {
          t: "**Gắn version tăng dần** cho mỗi bản ghi, chỉ ghi cache khi version mới hơn.",
          why: "Version đóng vai trò fencing token: sự kiện đến muộn hay request đọc DB chậm mang version cũ nên bị bỏ, không đè lên bản mới. Race xoá và đọc chỉ bị chặn hẳn khi bên ghi upsert bản mới thay vì xoá key; version làm upsert này an toàn. Key đã xoá thì script không còn version để so, nên bản cũ vẫn ghi vào được.",
        },
        {
          t: "**Ghi cache nguyên tử bằng Lua**, không GET rồi SET ở app.",
          why: "Redis chạy script như một lệnh, không lệnh khác chen vào giữa (https://redis.io/docs/latest/develop/programmability/eval-intro/). GET rồi SET ở app thì hai instance cùng đọc version cũ và cùng ghi. Trên Redis Cluster, mọi key của script phải cùng hash slot, nên dùng hash tag `{id}`.",
        },
        {
          t: "**Phân biệt EMPTY với MISS**: đã biết là không có dữ liệu khác với chưa biết.",
          why: "EMPTY là negative cache có version và TTL ngắn kèm jitter, nên request hỏi key rỗng trả ngay mà không chạm DB. MISS mới phải xuống DB. Dữ liệu mới phát sinh thì ghi đè EMPTY bằng version cao hơn.",
        },
        {
          t: "**Reconciler đối chiếu cache với DB** định kỳ.",
          why: "Cache là dữ liệu dẫn xuất, ghi cache có thể lỗi sau khi DB đã commit. Job quét bản ghi DB cần có trong cache, thiếu hoặc version cũ thì dựng lại bằng cùng script upsert-if-newer, và đếm số lần sửa (drift) làm metric cảnh báo.",
        },
      ],
    },
    {
      title: "Ghi cache nếu version mới hơn (Redis Lua)",
      code: {
        lang: "lua",
        lines: [
          "-- KEYS[1] = key, ARGV[1] = version mới, ARGV[2] = payload, ARGV[3] = TTL giây",
          "local cur = redis.call('HGET', KEYS[1], 'v')",
          ["if cur and tonumber(cur) >= tonumber(ARGV[1]) then", "Bản trong cache đã mới hơn hoặc bằng."],
          ["  return 0", "Bỏ qua, không ghi lùi."],
          "end",
          "redis.call('HSET', KEYS[1], 'v', ARGV[1], 'data', ARGV[2])",
          "redis.call('EXPIRE', KEYS[1], ARGV[3])",
          "return 1",
        ],
      },
    },
  ],
  tips: [
    "Nói rõ: cache cái gì, key nào, **TTL** bao lâu, **xoá khi nào**.",
    "Hỏi ghi đồng thời thì đưa version vào cache và ghi bằng script nguyên tử, đừng chỉ dựa vào TTL.",
  ],
  diagrams: [
    {
      src: "content/svg/caching-tiers.svg",
      caption: "Càng gần user càng nhanh, nhưng càng khó xoá khi dữ liệu đổi.",
      source: "https://aws.amazon.com/caching/",
    },
  ],
  cards: [
    [
      "So sánh Write-Through, Write-Around, Write-Back.",
      "Through: khớp, ghi chậm. Around: miss lần đầu. Back: nhanh nhất, có thể mất dữ liệu.",
    ],
    [
      "Cache stampede là gì, chống thế nào?",
      "Hot key hết hạn, nghìn request cùng xuống DB. Chống bằng single flight, thêm TTL jitter.",
    ],
    [
      "Xử lý hot key thế nào?",
      "Đọc nóng thì thêm cache in-process với TTL ngắn. Ghi nóng thì tách key thành `key#0..N` nằm trên nhiều node, lúc đọc gộp lại.",
    ],
  ],
});
