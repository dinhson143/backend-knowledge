BK.topic({
  id: "tail-latency",
  track: "sd",
  section: "sd-core",
  title: "Tail Latency & Hedged Request",
  goal: "Giảm p99 của request fan-out bằng hedged request, tied request và kết quả đủ dùng",
  needs: ["observability"],
  tldr: {
    t: "**Tail latency** (đuôi độ trễ, p99 trở lên) bị **fan-out** khuếch đại: request chờ nhiều backend thì chậm theo backend chậm nhất. Không diệt hết nguồn chậm, nên thiết kế để chịu nó.",
    why: "Mỗi server p99 là 1 giây; request gọi song song 100 server như vậy thì 63% request chậm quá 1 giây. Dean và Barroso gọi cách làm này là tail-tolerant, giống fault-tolerant: ghép phần kém ổn định thành tổng thể ổn định (https://research.google/pubs/the-tail-at-scale/).",
  },
  story: {
    problem: "Mỗi backend chỉ chậm 1% request, nhưng trang gọi 100 backend nên phần lớn lượt tải trang bị chậm.",
    idea: "Chờ quá p95 thì gửi bản sao tới replica khác, lấy kết quả về trước, huỷ bản còn lại.",
    tradeoff: "Tốn thêm vài phần trăm tải và chỉ an toàn với thao tác đọc hoặc idempotent.",
  },
  diagrams: [
    {
      src: "content/svg/tail-latency-hedged-request.svg",
      caption: "Hedged request theo thời gian: quá p95 thì gửi bản sao tới replica khác, lấy trả lời về trước, huỷ bản còn lại; bên phải là vì sao fan-out cần nó.",
      source: "https://research.google/pubs/the-tail-at-scale/",
    },
  ],
  table: {
    head: ["Kỹ thuật", "Làm gì", "Trả giá"],
    rows: [
      {
        cells: ["Hedged request", "Lần đầu chờ quá p95 thì gửi bản sao tới replica khác.", "Thêm khoảng 5% tải; chỉ dùng cho thao tác idempotent."],
        why: "Chậm thường do nhiễu tạm thời trên một máy, không do bản thân request. Benchmark Bigtable đọc 1.000 key trên 100 server: hedge sau 10 ms đưa p99.9 từ 1.800 ms xuống 74 ms, chỉ thêm 2% request (https://research.google/pubs/the-tail-at-scale/).",
      },
      {
        cells: ["Tied request", "Gửi tới hai server; bản nào bắt đầu chạy thì huỷ bản kia.", "Server phải hỗ trợ huỷ chéo."],
        why: "Nguồn biến động phổ biến là thời gian chờ trong queue trước khi chạy, nên huỷ lúc bắt đầu chạy là đủ. Gửi bản hai sau khoảng hai lần độ trễ tin nhắn mạng trung bình (1 ms hoặc ít hơn) để tránh cả hai cùng chạy. Bigtable: median giảm 16%, p99.9 giảm gần 40%, đĩa tốn thêm dưới 1% (https://research.google/pubs/the-tail-at-scale/).",
      },
      {
        cells: ["Micro-partition", "Chia nhiều partition hơn số máy, rồi dời từng phần nhỏ.", "Cần lớp gán partition động."],
        why: "Trung bình 20 partition mỗi máy thì dời tải được theo bước khoảng 5%. Máy chết thì nhiều máy cùng nhận phần của nó, phục hồi nhanh hơn (https://research.google/pubs/the-tail-at-scale/).",
      },
      {
        cells: ["Selective replication", "Thêm bản sao cho mục nóng để rải tải đọc.", "Tốn bộ nhớ và phải đoán đúng mục nóng."],
        why: "Load balancer dùng bản sao thêm để rải tải mà không phải dời partition. Google Search chép tài liệu phổ biến vào nhiều micro-partition (https://research.google/pubs/the-tail-at-scale/).",
      },
      {
        cells: ["Latency-induced probation", "Tạm loại máy chậm khỏi pool, vẫn gửi shadow request để đo.", "Bớt capacity đúng lúc tải cao."],
        why: "Máy chậm thường do nhiễu tạm thời như job khác tranh CPU. Shadow request cho biết khi nào máy hồi lại để đưa vào phục vụ (https://research.google/pubs/the-tail-at-scale/).",
      },
      {
        cells: ["Good-enough response", "Trả kết quả khi đủ phần lớn backend đã trả lời.", "Kết quả thiếu một phần; phải giữ hiếm."],
        why: "Một leaf giữ kết quả tốt nhất với xác suất dưới 1/1.000, và tài liệu quan trọng có nhiều bản, nên bỏ leaf chậm hiếm khi mất kết quả tốt. Hệ phụ như quảng cáo hay sửa chính tả không kịp thì bỏ qua (https://research.google/pubs/the-tail-at-scale/).",
      },
      {
        cells: ["Canary request", "Gửi tới một hai backend trước; ổn mới fan-out toàn bộ.", "Thêm một chặng chờ nhỏ."],
        why: "Request đi vào code path lỗi có thể làm sập hàng nghìn server cùng lúc. Chờ một server có biến động thấp hơn nhiều so với chờ tất cả (https://research.google/pubs/the-tail-at-scale/).",
      },
    ],
  },
  points: [
    {
      t: "**Fan-out nhân xác suất chậm**: request chờ N backend chậm khi bất kỳ backend nào chậm.",
      why: "Xác suất là 1 − (1 − p)^N. Với p = 1/10.000 và 2.000 server, gần 1/5 request vẫn chậm quá 1 giây (https://research.google/pubs/the-tail-at-scale/).",
    },
    {
      t: "**Đo p99 ở tầng gọi**, nơi gom kết quả, không chỉ ở từng backend.",
      why: "Dịch vụ thật của Google: p99 chờ một leaf ngẫu nhiên là 10 ms, nhưng p99 chờ đủ mọi leaf là 140 ms. Chờ 5% leaf chậm nhất chiếm một nửa con số đó (https://research.google/pubs/the-tail-at-scale/).",
    },
    {
      t: "**Cache không chữa tail latency**, trừ khi toàn bộ working set nằm trong cache.",
      why: "Bài báo ghi cache hữu ích, có khi bắt buộc, nhưng không trực tiếp giải quyết tail latency (https://research.google/pubs/the-tail-at-scale/).",
    },
    {
      t: "**Chỉ hedge thao tác không đổi state** hoặc có idempotency key.",
      why: "Hedge cho hai server cùng chạy một request. Với ghi, bài báo đưa việc ra khỏi đường chính sau khi trả lời user, hoặc dùng quorum 3–5 replica vốn đã chịu được một replica chậm (https://research.google/pubs/the-tail-at-scale/).",
    },
    {
      t: "**Đặt `hedgingDelay` theo p95 đo được**, không để trống.",
      why: "gRPC không có `hedgingDelay` thì gửi cùng lúc đủ `maxAttempts` bản, nhân tải lên. `maxAttempts` lớn hơn 5 bị hạ về 5; deadline áp cho cả chuỗi hedge (https://grpc.io/docs/guides/request-hedging/).",
    },
    {
      t: "**Hedge phải tự dừng khi backend lỗi nhiều**, nếu không nó thành retry storm.",
      why: "`retryThrottling` của gRPC giữ token theo server: lỗi trừ 1, thành công cộng `tokenRatio`. Token không quá `maxTokens / 2` thì không gửi hedge (https://grpc.io/docs/guides/request-hedging/).",
    },
  ],
  sections: [
    {
      title: "Vì sao có đuôi dài",
      intro: "Đuôi đến từ nhiễu giữa các việc trên cùng máy và từ request đắt chặn request rẻ. Mỗi nguồn có cách giảm riêng.",
      table: {
        head: ["Nguồn", "Ví dụ", "Giảm bằng"],
        rows: [
          {
            cells: ["Tài nguyên dùng chung", "Job khác cùng máy tranh CPU, cache, băng thông.", "Tách lớp ưu tiên cho request có user đang chờ."],
            why: "Job batch và request tương tác chạy chung máy thì request tương tác chịu nhiễu. Ưu tiên request có người chờ hơn việc nền (https://research.google/pubs/the-tail-at-scale/).",
          },
          {
            cells: ["Việc nền và bảo trì", "GC, compaction, daemon chạy định kỳ.", "Chia nhỏ, chạy lúc tải thấp hoặc đồng bộ giữa các máy."],
            why: "Không đồng bộ thì lúc nào cũng có vài máy đang chạy việc nền, kéo dài đuôi của mọi request. Đồng bộ thì chỉ request rơi vào khoảng ngắn đó bị chậm (https://research.google/pubs/the-tail-at-scale/).",
          },
          {
            cells: ["Queue nhiều tầng", "Queue ở server trung gian, OS, switch.", "Giữ queue tầng thấp ngắn, ưu tiên ở tầng app."],
            why: "Storage server của Google chỉ để vài thao tác trong queue đĩa của OS và tự giữ priority queue. Request tương tác mới vì thế vượt được việc batch cũ (https://research.google/pubs/the-tail-at-scale/).",
          },
          {
            cells: ["Head-of-line blocking", "Truy vấn rất đắt chiếm worker, truy vấn rẻ phải chờ.", "Cắt việc dài thành phần nhỏ chạy xen kẽ."],
            why: "Web search của Google dùng time-slicing để vài truy vấn đắt không kéo chậm nhiều truy vấn rẻ chạy cùng lúc (https://research.google/pubs/the-tail-at-scale/).",
          },
          {
            cells: ["Phần cứng", "CPU hạ xung khi nóng, SSD dọn khối, chế độ tiết kiệm điện.", "App không sửa được; dùng kỹ thuật chịu đuôi."],
            why: "SSD dọn khối có thể làm đọc chậm gấp 100 lần dù chỉ ghi vừa phải (https://research.google/pubs/the-tail-at-scale/).",
          },
        ],
      },
    },
    {
      title: "Một hedged request",
      flow: true,
      points: [
        {
          t: "**Gửi tới replica A** như bình thường.",
          why: "Phần lớn request trả lời trước p95 nên không phát sinh bản sao; vì vậy hedge chỉ thêm khoảng 5% tải (https://research.google/pubs/the-tail-at-scale/).",
        },
        {
          t: "**Quá `hedgingDelay` thì gửi bản sao** tới replica B.",
          why: "Paper đợi tới khi request đầu chờ quá p95 mới gửi bản thứ hai. gRPC cấu hình bằng `hedgingPolicy` với `hedgingDelay` và `maxAttempts` (https://grpc.io/docs/guides/request-hedging/). Không đặt `hedgingDelay` thì `maxAttempts` request đi cùng lúc, tải nhân lên.",
        },
        {
          t: "**Lấy trả lời về trước**, thường từ replica không bị GC hay tranh tài nguyên.",
          why: "GC, compaction, tranh CPU thường chỉ đánh vào một máy tại một lúc, nên bản sao trên máy khác hiếm khi chậm cùng lúc (https://research.google/pubs/the-tail-at-scale/).",
        },
        {
          t: "**Huỷ bản còn lại**, và dừng hedge khi backend lỗi nhiều.",
          why: "gRPC huỷ các lần gửi còn chờ khi đã có trả lời. gRPC có throttling cho hedged RPC: token tụt dưới ngưỡng thì client ngừng gửi bản sao thay vì nhân tải lên backend đang yếu (https://grpc.io/docs/guides/request-hedging/).",
        },
      ],
    },
  ],
  tips: [
    "Bài có fan-out (search, feed, scatter-gather) thì chủ động nói p99 ở tầng gom và một kỹ thuật chịu đuôi.",
    "Đề xuất hedging thì nói luôn ba điều kiện: delay theo p95, chỉ thao tác idempotent, có throttling.",
  ],
  cards: [
    ["Mỗi backend chậm 1% request, gọi song song 100 backend thì bao nhiêu request chậm?", "Khoảng 63%, vì 1 − 0,99^100 ≈ 0,63: chỉ cần một backend chậm là cả request chậm."],
    ["Hedged request khác retry ở đâu?", "Retry chờ lỗi hoặc timeout rồi gửi lại; hedge gửi bản sao khi lần đầu chờ quá p95 và lấy bản về trước."],
    ["Vì sao tied request rẻ hơn hedge gửi ngay?", "Server huỷ bản còn lại khi một bản bắt đầu chạy, nên hầu như không có việc trùng."],
  ],
  related: ["fan-out-join", "retry-storm", "lb"],
});
