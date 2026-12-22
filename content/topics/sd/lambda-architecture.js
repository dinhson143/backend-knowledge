BK.topic({
  id: "lambda-architecture",
  track: "sd",
  section: "sd-deep",
  title: "Lambda Architecture: batch + speed",
  goal: "Ghép batch view và realtime view khi query, cho realtime view hết hạn khi batch bắt kịp",
  needs: ["stream-reprocessing", "streams"],
  tldr: {
    t: "**Lambda Architecture** chạy hai đường: batch tính lại toàn bộ cho kết quả đúng nhưng trễ vài giờ, **speed layer** tính tăng dần phần mới. Query gộp hai view theo một **mốc thời gian**.",
    why: "Nathan Marz đề xuất kiến trúc này: batch layer tính hàm bất kỳ trên toàn bộ dữ liệu, realtime layer chỉ lo vài giờ gần nhất, rồi query gộp kết quả hai bên (https://nathanmarz.com/blog/how-to-beat-the-cap-theorem.html). Azure gọi hai đường này là cold path và hot path (https://learn.microsoft.com/en-us/azure/architecture/databases/guide/big-data-architectures).",
  },
  story: {
    problem: "Dashboard cần lượt xem tới từng giây, nhưng job batch chạy trên toàn bộ dữ liệu mất vài giờ mới xong.",
    idea: "Batch giữ phần lịch sử đúng, stream bù phần vài giờ gần nhất, query cộng hai phần lại.",
    tradeoff: "Cùng một logic phải viết và vận hành ở hai hệ thống, và hai bản dễ cho số lệch nhau.",
  },
  diagrams: [
    {
      src: "content/svg/lambda-architecture-layers.svg",
      caption: "Event đi hai đường; batch view đủ tới mốc T, realtime view lo phần sau T, query gộp hai bên, batch mới lên thì xoá phần realtime đã được phủ.",
      source: "https://learn.microsoft.com/en-us/azure/architecture/databases/guide/big-data-architectures",
    },
  ],
  sections: [
    {
      title: "Một event đi qua các tầng",
      intro: "Sáu bước từ lúc event tới cho đến lúc phần realtime của nó bị xoá. Ví dụ xuyên suốt: đếm lượt xem theo `[url, ngày]`.",
      flow: true,
      points: [
        {
          t: "**Ghi vào hai nơi** — event được append vào master dataset trên S3 hoặc HDFS, đồng thời vào một topic Kafka.",
          why: "Master dataset là bản gốc bất biến: chỉ thêm bản ghi mới có timestamp, không sửa hay xoá bản cũ. Nhờ vậy có thể tính lại view ở bất kỳ thời điểm nào trong lịch sử (https://learn.microsoft.com/en-us/azure/architecture/databases/guide/big-data-architectures). Topic Kafka là đầu vào riêng cho speed layer.",
        },
        {
          t: "**Batch tính lại toàn bộ** — job Spark đọc hết master dataset, ra batch view đủ dữ liệu tới mốc T.",
          why: "Batch view là kết quả tính sẵn, đánh index để tra nhanh, ví dụ bảng `[url, ngày] → số lượt`. Tính lại từ đầu thay vì cộng dồn nên sửa bug xong chỉ cần chạy lại là số đúng. Cách MapReduce và Spark chia việc có ở bài MapReduce & Spark.",
        },
        {
          t: "**Serving layer đổi view** — nạp batch view mới rồi đổi nguyên khối, chỉ phục vụ đọc ngẫu nhiên.",
          why: "Serving layer nhận cập nhật theo lô và không cần ghi ngẫu nhiên từng dòng, nên đơn giản và ít hỏng hơn database đọc ghi thông thường. Apache Pinot làm việc tương tự với offline table: đẩy segment dựng sẵn theo chu kỳ, ví dụ mỗi ngày (https://docs.pinot.apache.org/architecture-and-concepts/components/table).",
        },
        {
          t: "**Speed layer cộng dồn** — job stream đọc Kafka, cập nhật realtime view cho event sau mốc T.",
          why: "Speed layer chỉ thấy dữ liệu gần đây và sửa view theo từng event (tính tăng dần), nên cần database ghi ngẫu nhiên như Redis hoặc Cassandra. Nó được phép làm gần đúng, vì batch sẽ ghi đè kết quả sau đó (https://nathanmarz.com/blog/how-to-beat-the-cap-theorem.html).",
        },
        {
          t: "**Query tách theo mốc T** — phần trước T đọc batch view, phần từ T đọc realtime view, rồi gộp.",
          why: "Mốc T phải là một ranh giới chung để mỗi event chỉ được đếm đúng một lần. Pinot ví dụ: offline có dữ liệu tới 25/3, realtime có 23/3 tới 27/3; broker chạy `date < Mar 25` trên offline, `date >= Mar 25` trên realtime rồi gộp (https://docs.pinot.apache.org/architecture-and-concepts/components/cluster/broker).",
        },
        {
          t: "**Batch bắt kịp thì xoá** — batch view mới đủ tới T', phần realtime trước T' bị bỏ.",
          why: "Phần đó đã có bản đúng trong batch view, giữ lại chỉ tốn chỗ và có nguy cơ đếm hai lần. Speed layer vì vậy luôn nhỏ, chỉ chứa vài giờ dữ liệu. Pinot cũng cho bảng realtime retention vài ngày, bảng offline giữ nhiều năm (https://docs.pinot.apache.org/architecture-and-concepts/components/table).",
        },
      ],
    },
    {
      title: "Cho realtime view hết hạn",
      intro: "Realtime view chỉ nên chứa phần batch chưa phủ. Khó ở chỗ không biết trước batch sẽ chạy xong lúc nào.",
      table: {
        head: ["Cách", "Làm thế nào", "Rủi ro"],
        rows: [
          {
            cells: ["TTL cố định", "Đặt TTL bằng thời gian batch dự kiến cộng thêm khoảng dư.", "Batch chạy chậm thì dữ liệu hết hạn sớm, query thiếu số."],
            why: "TTL tính theo đồng hồ, còn thời điểm batch phủ tới đâu thì phụ thuộc job. Một lần cluster batch chậm gấp đôi là có một khoảng thời gian không view nào chứa, và dashboard tụt số mà không báo lỗi.",
          },
          {
            cells: ["Xoá theo mốc batch", "Batch xong mới xoá realtime trước mốc T' của nó.", "Cần realtime view chia theo thời gian để xoá theo khoảng."],
            why: "Key có kèm khoảng thời gian, ví dụ `[url, giờ]`, thì xoá được mọi key có giờ trước T'. Key chỉ là `url` với một bộ đếm tổng thì không tách được phần nào đã nằm trong batch.",
          },
          {
            cells: ["Hai bộ view luân phiên", "Hai bộ realtime view, xoá trắng lần lượt sau mỗi lần batch xong.", "Gấp đôi dung lượng speed layer, nhưng phần này nhỏ."],
            why: "Sau mỗi lần batch xong, bộ vừa xoá bắt đầu đếm lại từ đầu, còn bộ kia chứa đủ phần batch chưa phủ; query đọc bộ có nhiều dữ liệu hơn. Cách này không cần database hỗ trợ xoá theo khoảng, đổi lại tốn gấp đôi chỗ cho vài giờ dữ liệu.",
          },
          {
            cells: ["Hybrid table của Pinot", "Broker tự giữ mốc thời gian, tách query sang offline và realtime.", "Gắn với một engine; vẫn cần job batch đẩy segment đúng hạn."],
            why: "Hybrid table gồm một offline table và một realtime table cùng tên; khi segment offline phủ một khoảng thời gian, broker tự chuyển phần đó sang offline (https://docs.pinot.apache.org/architecture-and-concepts/components/table). Ứng dụng không phải tự viết logic tách và gộp.",
          },
        ],
      },
    },
    {
      title: "Lambda hay Kappa",
      intro: "Kappa bỏ đường batch, tính lại bằng cách replay stream. Cách replay an toàn có ở bài Replay & Backfill Stream Pipeline.",
      table: {
        head: ["Tiêu chí", "Lambda", "Kappa"],
        rows: [
          {
            cells: ["Số đường xử lý", "Hai đường: batch và stream, thường hai framework.", "Một đường stream cho cả dữ liệu mới và tính lại."],
            why: "Azure nêu nhược điểm chính của Lambda là logic xử lý nằm ở hai chỗ, viết bằng hai framework, nên phải quản lý hai bản code (https://learn.microsoft.com/en-us/azure/architecture/databases/guide/big-data-architectures).",
          },
          {
            cells: ["Sửa bug hoặc đổi logic", "Chạy lại batch, số đúng xuất hiện ở lần batch kế tiếp.", "Replay log qua job mới rồi đổi output."],
            why: "Kappa cần event còn trong log hoặc được mirror sang kho lâu dài để replay; Lambda luôn có master dataset đầy đủ ở phía batch.",
          },
          {
            cells: ["Phép tính khó làm tăng dần", "Batch tính chính xác, speed tính gần đúng rồi bị ghi đè.", "Stream phải tự tính chính xác hoặc chấp nhận gần đúng."],
            why: "Đếm số user khác nhau là ví dụ: batch đếm chính xác trên toàn bộ dữ liệu, còn speed layer dùng HyperLogLog. Bản HyperLogLog của Redis tốn tối đa 12 KB mỗi key, sai số chuẩn 0.81% (https://redis.io/docs/latest/develop/data-types/probabilistic/hyperloglogs/).",
          },
          {
            cells: ["Vận hành", "Hai cluster, hai pipeline, hai bộ cảnh báo.", "Một pipeline, nhưng log phải giữ đủ lâu và replay đủ nhanh."],
            why: "LinkedIn chuyển dần khỏi Lambda vì tốn công dựng hai đường và vì logic ở hai bên không hoàn toàn giống nhau; họ vẫn giữ Lambda ở chỗ stream chưa làm được (https://www.linkedin.com/blog/engineering/data-streaming-processing/stream-processing-hard-problems-part-1-killing-lambda).",
          },
        ],
      },
    },
  ],
  points: [
    {
      t: "**View phải gộp được** — thiết kế batch view và realtime view sao cho query cộng hoặc hợp được hai phần.",
      why: "Đếm theo `[url, giờ]` thì gộp bằng phép cộng theo khoảng. Phép tính không tách được theo thời gian, như trung vị hay đếm user khác nhau, cần lưu thêm trạng thái gộp được, ví dụ sketch HyperLogLog hợp lại bằng `PFMERGE` (https://redis.io/docs/latest/develop/data-types/probabilistic/hyperloglogs/).",
    },
    {
      t: "**Lỗi speed layer chỉ tạm thời** — batch tính lại từ dữ liệu gốc sẽ ghi đè phần sai.",
      why: "Speed layer là phần phức tạp nhất vì phải ghi ngẫu nhiên và tính tăng dần. Marz gọi đây là cô lập độ phức tạp: mọi kết quả của realtime layer rồi sẽ bị batch thay thế (https://nathanmarz.com/blog/how-to-beat-the-cap-theorem.html). Hỏng nặng thì xoá cả realtime view, vài giờ sau batch phủ lại.",
    },
    {
      t: "**Dữ liệu gốc: bất biến, thô** — chỉ append, không update hay delete, và giữ nguyên dạng như lúc nhận.",
      why: "Ghi nhầm dữ liệu xấu không đè mất dữ liệu tốt, nên sửa được bằng cách xoá phần xấu rồi tính lại (https://nathanmarz.com/blog/how-to-beat-the-cap-theorem.html). Mỗi bản ghi là một sự thật gắn timestamp: nó đúng tại thời điểm đó và đúng mãi về sau, nên không có lý do để sửa tại chỗ. Batch layer lưu mọi dữ liệu đến ở dạng thô để tính lại batch view và dựng view mới khi hệ thống thay đổi (https://learn.microsoft.com/en-us/azure/architecture/databases/guide/big-data-architectures). Ví dụ người dùng gõ địa điểm là \"SF\" thì lưu nguyên chuỗi đó, chỉ đổi thành \"San Francisco\" trong batch view. Sau này thuật toán chuẩn hoá tốt hơn thì chỉ cần chạy lại batch, còn nếu chuẩn hoá ngay lúc ghi thì bản gốc đã mất.",
    },
    {
      t: "**Hai bản logic dễ lệch** — cùng công thức nhưng code batch và code stream cho số khác nhau.",
      why: "Lệch thường đến từ cách xử lý event trễ, lọc bot hoặc làm tròn. Hậu quả là số trên dashboard nhảy lên xuống mỗi lần batch mới thay phần realtime. Viết một code chạy được cả hai chế độ, như Apache Beam hoặc Flink chế độ `BATCH`, giảm rủi ro này. Trên input có giới hạn, Flink cho cùng kết quả cuối ở cả hai chế độ (https://nightlies.apache.org/flink/flink-docs-stable/docs/dev/datastream/execution_mode/).",
    },
    {
      t: "**Batch chậm, speed layer phình** — realtime view phải chứa khoảng một tới hai chu kỳ batch.",
      why: "Ngay trước khi một lần batch xong, speed layer đang giữ cả phần lần batch này đang tính lẫn phần đến trong lúc nó chạy. Ví dụ tự tính: batch mất 12 giờ thì lúc sắp xong, speed layer giữ khoảng 24 giờ dữ liệu. Đó là 12 giờ batch đang tính cộng 12 giờ đến trong lúc chạy. Sửa bug cũng phải chờ cỡ chừng ấy mới thấy số đúng.",
    },
    {
      t: "**Chu kỳ batch: T = O/(1−P)** — O là overhead cố định mỗi lần chạy, P là số giờ cần để xử lý một giờ dữ liệu.",
      why: "Trong T giờ batch chạy, có thêm T giờ dữ liệu mới dồn tới cho lần sau, nên chu kỳ ổn định khi T = O + P·T, tức T = O/(1−P) (https://www.slideshare.net/nathanmarz/mathematics-of-batch-processing). T tăng tuyến tính theo O nhưng phi tuyến theo P: ví dụ tự tính, máy hỏng nhiều hơn hay cluster bị dùng chung đẩy P từ 0.9 lên 0.95 thì T gấp đôi. Khi P ≥ 1, mỗi giờ dữ liệu cần ít nhất một giờ xử lý nên batch không bao giờ bắt kịp và speed layer phình mãi. Gấp đôi số máy chỉ làm P giảm một nửa mà O giữ nguyên: theo Marz, T giảm khoảng 80% khi P = 0.9 nhưng chỉ khoảng 10% khi P = 0.2. Vì vậy cần đo O và P: P cao thì thêm máy hoặc tối ưu code, P thấp thì nên giảm thời gian khởi động job.",
    },
    {
      t: "**Không cần Lambda khi** — stream tự tính đúng được, hoặc người dùng chấp nhận số trễ vài giờ.",
      why: "Chấp nhận trễ thì chỉ cần batch. Phép tính tăng dần chính xác, như đếm và cộng, cộng với stream có event time và replay được thì Kappa đơn giản hơn. Lambda đáng giá khi phép tính chính xác quá đắt để làm trên stream.",
    },
  ],
  tips: [
    "Bài đếm click quảng cáo: nêu batch đối soát số chính xác, stream cho số gần thật, query gộp theo mốc thời gian.",
    {
      t: "Nói Lambda xong thì tự nêu nhược điểm hai bản code, rồi so với Kappa.",
      why: "Người phỏng vấn thường hỏi tiếp vì sao không chỉ dùng stream. Trả lời bằng đánh đổi cụ thể: phép tính nào khó làm tăng dần, log giữ được bao lâu, đội có vận hành nổi hai pipeline không.",
    },
  ],
  cards: [
    [
      "Vì sao không cho realtime view hết hạn bằng TTL cố định?",
      "Batch có thể chạy chậm hơn dự kiến; dữ liệu hết hạn trước khi batch phủ tới sẽ biến mất khỏi kết quả query.",
    ],
    [
      "Query gộp hai view theo mốc T để tránh lỗi gì?",
      "Tránh đếm một event hai lần hoặc bỏ sót: trước T chỉ đọc batch, từ T chỉ đọc realtime.",
    ],
    [
      "Speed layer tính sai do bug. Hậu quả kéo dài bao lâu?",
      "Chỉ tới khi batch kế tiếp phủ qua khoảng đó, vì batch tính lại từ dữ liệu gốc và ghi đè.",
    ],
  ],
});
