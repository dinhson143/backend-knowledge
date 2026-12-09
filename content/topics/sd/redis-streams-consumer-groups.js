BK.topic({
  id: "redis-streams-consumer-groups",
  track: "sd",
  section: "sd-deep",
  title: "Redis Streams Consumer Group",
  goal: "Vận hành consumer group của Redis Streams: PEL, XACK, XAUTOCLAIM và tách message độc",
  needs: ["redis", "streams"],
  tldr: {
    t: "Consumer group chia message của stream cho nhiều consumer. Message giao mà chưa `XACK` nằm trong **PEL** (Pending Entries List); consumer khác **claim** việc bỏ dở, message giao quá nhiều lần sang **dead letter**.",
    why: "Redis nhớ chủ và số lần giao của từng message trong PEL, nên giao lại được nhưng không tự retry. Giao lại có thể xử lý một message hai lần, nên đây là at-least-once (https://redis.io/docs/latest/develop/data-types/streams/).",
  },
  story: {
    problem: "Worker đọc stream rồi crash; message đã giao cho nó nằm chờ mãi vì Redis không tự giao cho người khác.",
    idea: "Theo dõi PEL, cho worker còn sống claim message nằm lâu quá ngưỡng, và đếm số lần giao để bắt message độc.",
    tradeoff: "Phải tự viết vòng claim và dead letter; replication bất đồng bộ vẫn có thể mất message khi failover.",
  },
  diagrams: [
    {
      src: "content/svg/redis-streams-pel-claim.svg",
      caption: "Consumer c1 chết để lại message trong PEL; c2 `XAUTOCLAIM` message idle quá ngưỡng, số lần giao tăng dần, quá ngưỡng thì sang stream dead letter.",
      source: "https://redis.io/docs/latest/develop/data-types/streams/",
    },
  ],
  sections: [
    {
      title: "Vòng đời một message trong group",
      flow: true,
      points: [
        {
          t: "**Giao message mới** — `XREADGROUP GROUP g c STREAMS s >` đưa message vào PEL của consumer `c`.",
          why: "`>` chỉ trả message chưa giao cho ai và dời last ID của group (https://redis.io/docs/latest/commands/xreadgroup/). Từ lúc này message có chủ, số lần giao bằng 1.",
        },
        {
          t: "**Xử lý xong thì `XACK`** — message rời PEL và không còn được theo dõi.",
          why: "Redis coi `XACK` là xác nhận đã xử lý đúng, nên gỡ message khỏi PEL của group đó (https://redis.io/docs/latest/develop/data-types/streams/). Message vẫn nằm trong stream cho tới khi bị trim hoặc xoá.",
        },
        {
          t: "**Restart thì đọc lịch sử** — `XREADGROUP` với ID `0` trả message mình còn nợ.",
          why: "ID khác `>` chỉ trả PEL của chính consumer đó, bỏ qua `BLOCK`, `NOACK`, `CLAIM`. Kết quả rỗng nghĩa là đã ack hết, lúc đó mới quay lại đọc `>` (https://redis.io/docs/latest/commands/xreadgroup/).",
        },
        {
          t: "**Consumer chết hẳn thì claim** — `XAUTOCLAIM s g c2 <min-idle> 0` chuyển message nằm lâu sang `c2`.",
          why: "Chỉ message idle lâu hơn `min-idle-time` bị lấy, và claim đặt lại idle time, nên tại một thời điểm chỉ một consumer claim được (https://redis.io/docs/latest/commands/xautoclaim/). Không ai claim thì message nằm trong PEL của consumer cũ mãi.",
        },
        {
          t: "**Đếm số lần giao** — mỗi lần claim hoặc đọc lại lịch sử, số lần giao tăng 1.",
          why: "`XPENDING` dạng mở rộng trả id, chủ, idle ms và số lần giao của từng message (https://redis.io/docs/latest/commands/xpending/). Message liên tục làm consumer crash sẽ có số lần giao cao bất thường.",
        },
        {
          t: "**Quá ngưỡng thì dead letter** — `XADD` message sang stream riêng, báo người vận hành, rồi `XACK` bản gốc.",
          why: "Tài liệu Redis mô tả đúng cách này: đếm lần giao vượt một ngưỡng tự chọn thì chuyển sang stream khác, và đó là cách Redis Streams làm dead letter (https://redis.io/docs/latest/develop/data-types/streams/).",
        },
      ],
    },
    {
      title: "Lệnh theo phiên bản",
      table: {
        head: ["Lệnh", "Làm gì", "Từ bản"],
        rows: [
          {
            cells: ["`XPENDING`", "Đọc PEL: tổng, theo consumer, hoặc từng message", "5.0; lọc `IDLE` từ 6.2"],
            why: "Lệnh chỉ đọc, không đổi chủ message, nên gọi lúc nào cũng an toàn (https://redis.io/docs/latest/commands/xpending/).",
          },
          {
            cells: ["`XAUTOCLAIM`", "Quét PEL như `SCAN` và claim message idle", "6.2"],
            why: "`COUNT` mặc định 100, và mỗi lần chỉ quét tối đa `COUNT` nhân 10 mục, nên số claim được có thể ít hơn `COUNT`. Lặp lại với cursor trả về; `0-0` là hết một vòng (https://redis.io/docs/latest/commands/xautoclaim/).",
          },
          {
            cells: ["`XACKDEL`, `XTRIM … ACKED`", "Ack kèm xoá, hoặc chỉ trim mục mọi group đã ack", "8.2"],
            why: "`KEEPREF` (mặc định) giữ tham chiếu trong PEL, `DELREF` xoá khỏi mọi PEL, `ACKED` chỉ xoá mục mọi group đã ack (https://redis.io/docs/latest/commands/xackdel/). `XTRIM` nhận ba tuỳ chọn này từ 8.2 (https://redis.io/docs/latest/commands/xtrim/).",
          },
          {
            cells: ["`XREADGROUP … CLAIM`", "Một lệnh vừa lấy message idle vừa đọc message mới", "8.4"],
            why: "Message idle trả trước (message đã `XNACK` đứng đầu, rồi idle lâu nhất), sau đó mới tới message mới. Mỗi mục claim kèm idle ms và số lần đã giao trước đó (https://redis.io/docs/latest/commands/xreadgroup/).",
          },
          {
            cells: ["`XNACK`", "Trả message về group ngay, không chờ hết idle", "8.8"],
            why: "`SILENT` giảm số lần giao, `FAIL` giữ nguyên, `FATAL` đặt lên tối đa để đánh dấu message độc. Message nack được ưu tiên giao lại trước (https://redis.io/docs/latest/commands/xnack/).",
          },
        ],
      },
    },
    {
      title: "Lệnh mẫu (redis-cli)",
      code: {
        lang: "text",
        lines: [
          ["XGROUP CREATE orders billing 0 MKSTREAM", "Tạo group, tạo luôn stream nếu chưa có"],
          "XADD orders * order_id 42",
          ["XREADGROUP GROUP billing w1 COUNT 10 BLOCK 2000 STREAMS orders >", "w1 nhận message mới"],
          ["XACK orders billing 1526569498055-0", "Xử lý xong"],
          ["XPENDING orders billing IDLE 60000 - + 10", "Message nằm quá 60 giây"],
          ["XAUTOCLAIM orders billing w2 60000 0-0 COUNT 25", "w2 nhận lại việc của consumer chết"],
        ],
      },
    },
    {
      title: "Bẫy hay gặp",
      points: [
        {
          t: "**Trim theo `MAXLEN` không xoá PEL**; đọc lại mục đã bị trim nhận payload `nil`.",
          why: "Không có `DELREF` hay `ACKED` thì PEL giữ id mà payload đã mất (https://redis.io/docs/latest/commands/xreadgroup/). `XAUTOCLAIM` gặp mục như vậy thì xoá khỏi PEL và trả id trong phần thứ ba của kết quả, từ 7.0.",
        },
        {
          t: "**`XGROUP DELCONSUMER` khi còn pending** làm các message đó không claim được nữa.",
          why: "Redis khuyên claim hoặc ack hết message pending trước khi xoá consumer; lệnh trả số message pending nó đang giữ (https://redis.io/docs/latest/commands/xgroup-delconsumer/).",
        },
        {
          t: "**`XAUTOCLAIM … JUSTID` không tăng số lần giao**, nên đếm dead letter bị sai.",
          why: "`JUSTID` chỉ trả id, không giao message, nên bộ đếm giữ nguyên (https://redis.io/docs/latest/commands/xautoclaim/).",
        },
        {
          t: "**`NOACK` bỏ PEL**: message coi như đã ack khi đọc, consumer chết là mất.",
          why: "Chỉ dùng khi chấp nhận mất message thỉnh thoảng (https://redis.io/docs/latest/commands/xreadgroup/).",
        },
        {
          t: "**Failover có thể mất message và trạng thái group**; cần AOF fsync chặt nếu message quan trọng.",
          why: "Stream và trạng thái consumer group replicate bất đồng bộ. `WAIT` giảm rủi ro, nhưng Sentinel hay Cluster chỉ cố gắng chọn replica mới nhất (https://redis.io/docs/latest/develop/data-types/streams/).",
        },
      ],
    },
  ],
  tips: [
    "Bị hỏi Redis Streams khác Kafka: nói PEL theo từng message, claim theo idle time, dead letter tự làm bằng số lần giao.",
  ],
  cards: [
    [
      "Consumer crash rồi khởi động lại với cùng tên. Đọc gì trước?",
      "`XREADGROUP` với ID `0` để lấy message mình còn nợ; rỗng rồi mới đọc `>`.",
    ],
    [
      "Consumer chết hẳn, message của nó xử lý thế nào?",
      "Consumer khác chạy `XAUTOCLAIM` với `min-idle-time` để nhận lại message đã idle quá ngưỡng.",
    ],
    [
      "Phát hiện message độc trong Redis Streams bằng gì?",
      "Số lần giao trong `XPENDING`; quá ngưỡng thì `XADD` sang stream dead letter rồi `XACK` bản gốc.",
    ],
  ],
});
