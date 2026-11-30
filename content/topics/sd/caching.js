BK.topic({
  id: "caching",
  track: "sd",
  section: "sd-core",
  title: "Caching",
  goal: "Đặt cache đúng chỗ, chọn cách ghi, xử lý hot key và stampede",
  needs: ["core-db", "numbers"],
  tldr: {
    t: "Cache ở **4 chỗ**: client, CDN, in-process, Redis. Chọn cách ghi và cách xoá. Thuộc **3 sự cố**: hot key, consistency, stampede.",
    why: "Cache là bản sao có hạn của DB. Bản sao lệch, hết hạn hay bị dồn tải thì DB lãnh hậu quả.",
  },
  story: {
    problem: "10k request/s hỏi cùng một trang, DB làm lại cùng một việc rồi sập.",
    idea: "Giữ dữ liệu nóng trong RAM: ~100ns so với ~100µs trên SSD.",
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
            cells: ["Eviction", "Khi RAM đầy, cache bỏ bớt mục theo LRU, LFU hoặc FIFO."],
            why: "LRU bỏ mục lâu chưa dùng (phổ biến nhất), LFU bỏ mục ít dùng, FIFO bỏ mục vào trước.",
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
            cells: ["Hot key", "Một key nằm trên một node, thêm node không giúp.", "Key salting (`key#0..N`): mỗi bản nằm một node."],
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
  ],
  tips: [
    "Nói rõ: cache cái gì, key nào, **TTL** bao lâu, **xoá khi nào**.",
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
      "Key salting (`key#0..N`) rải ra nhiều node, thêm cache in-process, rate limit.",
    ],
  ],
});
