BK.topic({
  id: "batch-serving-views",
  track: "sd",
  section: "sd-tech",
  title: "Serving layer: batch view nạp sẵn",
  goal: "Nạp batch view hàng loạt vào kho chỉ đọc rồi đổi nguyên khối, không ghi từng dòng",
  needs: ["batch-processing", "olap-columnar", "pattern-scaling-reads"],
  tldr: {
    t: "**Serving layer** phục vụ kết quả job batch cho đọc nhanh. Job dựng sẵn file đã index, node kéo về rồi **đổi phiên bản nguyên khối**; rollback là trỏ lại bản cũ.",
    why: "Batch view (bảng kết quả tính sẵn từ toàn bộ dữ liệu gốc) luôn được tính lại cả bộ, nên kho phục vụ không cần ghi ngẫu nhiên từng dòng. File được dựng theo đúng shard của kho, và node kéo về với tốc độ có giới hạn để không làm chậm đường đọc. Bỏ ghi ngẫu nhiên thì bỏ được compaction online, khoá giữa đọc và ghi dở, và cơ chế sửa replica lệch nhau. Đổi bằng thao tác metadata nên người đọc không bao giờ thấy nửa cũ nửa mới.",
  },
  story: {
    problem: "Job đêm tính 200 triệu dòng gợi ý rồi UPSERT từng dòng vào DB đang phục vụ; p99 đọc tăng vọt suốt giờ nạp.",
    idea: "Dựng file dữ liệu và index offline trong job batch, chép lên node, rồi đổi cả bộ sang phiên bản mới cùng lúc.",
    tradeoff: "Dữ liệu chỉ mới bằng lần batch gần nhất và đĩa phải chứa vài phiên bản; cần số mới hơn thì thêm tầng realtime.",
  },
  diagrams: [
    {
      src: "content/svg/batch-serving-views-version-swap.svg",
      caption: "Job batch dựng shard đã index vào thư mục phiên bản trên HDFS; mỗi node kéo shard của mình có giới hạn tốc, kiểm checksum, rồi driver đổi symlink trên mọi node cùng lúc và giữ bản cũ để rollback.",
      source: "https://www.usenix.org/system/files/conference/fast12/sumbaly.pdf",
    },
  ],
  sections: [
    {
      title: "Một lần làm mới batch view",
      intro: "Sáu bước từ lúc job batch xong tới lúc client đọc bản mới. Ba bước đầu chạy trên cụm batch; ba bước sau chạy trên kho phục vụ.",
      flow: true,
      points: [
        {
          t: "**Chia shard ngay trong job** — partition output theo đúng hàm shard của kho phục vụ, mỗi reducer ra trọn một shard.",
          why: "HBase yêu cầu mỗi HFile nằm gọn trong một region, nên job dùng `TotalOrderPartitioner` chia key theo ranh giới region hiện tại; hàm `configureIncrementalLoad()` tự cấu hình việc này (https://hbase.apache.org/book.html#arch.bulk.load). Nếu ranh giới region đổi giữa lúc chuẩn bị và lúc nạp, `completebulkload` phải tự cắt file lại, chậm hơn hẳn. Voldemort cũng cho số reducer bằng số node để mỗi node nhận đúng phần của mình.",
        },
        {
          t: "**Dựng file index offline** — ghi sẵn định dạng lưu trữ nội bộ của kho, đã sắp theo key, kèm checksum.",
          why: "Việc sắp và dựng index tốn CPU chạy trên cụm Hadoop, không chạy trên node đang phục vụ. Tài liệu HBase nói bulk load tốn ít CPU và mạng hơn nạp qua API (https://hbase.apache.org/book.html#arch.bulk.load). Index read-only của Voldemort chỉ là mảng đã sắp, mỗi phần tử 12 byte (8 byte MD5 của key, 4 byte offset), nên tìm bằng binary search mà không cần con trỏ nội bộ (https://www.usenix.org/system/files/conference/fast12/sumbaly.pdf).",
        },
        {
          t: "**Ghi thư mục phiên bản mới** — mỗi lần chạy ra một thư mục riêng trên HDFS hoặc S3, số phiên bản tăng dần.",
          why: "Voldemort đặt tên thư mục `version-<số>`, số phải tăng sau mỗi lần nạp và thường là timestamp lúc đẩy (https://www.usenix.org/system/files/conference/fast12/sumbaly.pdf). Không ghi đè bản đang phục vụ thì job lỗi giữa chừng cũng không làm hỏng dữ liệu người dùng đang đọc.",
        },
        {
          t: "**Node tự kéo shard về** — node chép shard vào thư mục phiên bản mới với tốc độ có giới hạn, rồi so checksum.",
          why: "Voldemort chọn mô hình kéo (pull) thay vì đẩy (push) để node tự hãm tốc độ tải khi latency đọc tăng; nạp nhanh hơn nghĩa là nhiều I/O hơn và đọc chậm hơn. Checksum MD5 tính lúc build được so lại khi stream về, nên file hỏng bị chặn trước khi phục vụ (https://www.usenix.org/system/files/conference/fast12/sumbaly.pdf).",
        },
        {
          t: "**Đổi phiên bản trên mọi node** — đóng file cũ, mở file mới, đổi symlink; driver chỉ báo xong khi mọi node đã đổi.",
          why: "Trên mỗi node, thao tác này chạy dưới read-write lock và chỉ đụng metadata, không đọc dữ liệu. Trên một cụm lớn của LinkedIn nó mất trung bình khoảng 0,012 ms, tệ nhất khoảng 0,050 ms. Nếu một node đổi lỗi, driver đổi ngược các node đã thành công để cả cụm vẫn nguyên tử (https://www.usenix.org/system/files/conference/fast12/sumbaly.pdf).",
        },
        {
          t: "**Giữ vài bản cũ để rollback** — job sai thì mở lại thư mục phiên bản trước, không chạy lại job.",
          why: "Rollback đi đúng các bước của swap, chỉ khác là mở thư mục cũ, nên gần như tức thì. Chạy lại job batch nhiều giờ để sửa dữ liệu sai là quá lâu khi người dùng đang thấy kết quả lỗi. Số bản giữ lại cấu hình được; bản không phục vụ không chiếm page cache (https://www.usenix.org/system/files/conference/fast12/sumbaly.pdf).",
        },
      ],
    },
    {
      title: "Chọn cách nạp batch view",
      intro: "Cột thứ hai quyết định người đọc có thể thấy nửa cũ nửa mới hay không.",
      table: {
        head: ["Cách nạp", "Đổi cả bộ cùng lúc?", "Ảnh hưởng tới đọc", "Chọn khi"],
        rows: [
          {
            cells: ["UPSERT từng dòng vào DB đang chạy", "Không, dữ liệu mới vào dần.", "Tranh CPU, I/O, lock với đọc.", "View nhỏ, đổi ít dòng mỗi lần."],
            why: "Mỗi lệnh put sửa dần index B+ tree nên tốn nhiều lần seek đĩa. LinkedIn từng thử với MySQL: `LOAD DATA` trên MyISAM khoá cả bảng; nạp vào bảng khác rồi đổi view thì hết khoá nhưng vẫn làm chậm đọc vì chung CPU và memory (https://www.usenix.org/system/files/conference/fast12/sumbaly.pdf).",
          },
          {
            cells: ["HBase bulk load (HFile + `completebulkload`)", "Không, file được thêm vào bảng đang chạy.", "Thấp: RegionServer nhận file, không ghi lại từng dòng.", "Thêm khối dữ liệu lớn vào bảng HBase sẵn có."],
            why: "RegionServer chuyển HFile vào thư mục lưu trữ của mình rồi mở cho client đọc. Nên rút ngắn thời gian giữa chuẩn bị và nạp, nhất là khi client khác cũng đang ghi, vì region có thể bị tách trong lúc đó (https://hbase.apache.org/book.html#arch.bulk.load).",
          },
          {
            cells: ["Cassandra `sstableloader`", "Không, SSTable được stream vào bảng sẵn có.", "Có tải stream; hãm bằng `--throttle-mib`.", "Chuyển dữ liệu dựng offline vào cụm Cassandra."],
            why: "Công cụ lấy keyspace và table từ tên hai thư mục cha của đường dẫn, tạo SSTable mới trên cụm và không xoá file nguồn. `--throttle-mib` mặc định 0, tức không giới hạn, nên cần đặt khi cụm đang phục vụ (https://cassandra.apache.org/doc/latest/cassandra/managing/tools/sstable/sstableloader.html).",
          },
          {
            cells: ["Kho read-only có phiên bản (Voldemort, ElephantDB)", "Có, đổi symlink trên mọi node.", "Thấp nếu kéo file có giới hạn tốc.", "View dựng lại toàn bộ mỗi lần chạy batch."],
            why: "Đây là kiểu kho đúng cho serving layer: chỉ cần nạp hàng loạt, đọc ngẫu nhiên, mở rộng ngang và chịu lỗi máy. Read-only store của Voldemort bỏ qua lớp giải quyết xung đột và sửa replica vì mọi replica của một key được cập nhật cùng lúc (https://www.usenix.org/system/files/conference/fast12/sumbaly.pdf).",
          },
        ],
      },
    },
    {
      title: "Thiết kế view theo đúng query",
      points: [
        {
          t: "**Gom dữ liệu một query** — partition theo URL, sắp theo giờ, để một query chỉ chạm một máy và quét liền mạch.",
          why: "Nếu key là cặp `[URL, giờ]` được hash rải ra nhiều server, query một khoảng giờ phải hỏi nhiều máy và latency bằng máy chậm nhất (xem Tail Latency & Hedged Request). Trên ổ cứng quay, mỗi key lẻ còn tốn một lần seek, nên số query mỗi giây bị chặn bởi tổng số seek của cụm. Đặt liền nhau thì một lần seek rồi đọc tuần tự.",
        },
        {
          t: "**Denormalize thoải mái trong view** — dữ liệu gốc giữ chuẩn hoá; view được join và tổng hợp sẵn cho đúng query.",
          why: "Lo ngại chính của denormalize là các bản sao lệch nhau theo thời gian. Ở đây view là hàm của dữ liệu gốc và bị dựng lại hoàn toàn mỗi lần chạy, nên bản sao sai chỉ sống tới lần batch sau, hoặc tới lúc bạn chạy lại job.",
        },
        {
          t: "**Chọn độ mịn bucket** — giá trị nhỏ chỉ cần bucket giờ; giá trị lớn thêm bucket ngày, tháng.",
          why: "Bộ đếm vài byte xếp liền nhau thì đọc vài nghìn bucket giờ vẫn chỉ vài trăm KB. Bản HyperLogLog (cấu trúc ước lượng số phần tử khác nhau) nặng hàng KB mỗi bucket và phải merge, nên khoảng dài nên đọc ít bucket thô thay vì hàng nghìn bucket giờ.",
        },
        {
          t: "**Khi không nên dùng** — dữ liệu người dùng ghi rồi cần đọc lại ngay, như giỏ hàng, số dư, hồ sơ.",
          why: "Batch view trễ ít nhất bằng một vòng batch, thường hàng giờ. Dữ liệu cần mới theo giây thì ghi vào DB đọc ghi bình thường, hoặc ghép thêm view realtime như Lambda Architecture: batch + speed.",
        },
      ],
    },
  ],
  tips: [
    "Đề có job tính offline rồi phục vụ (gợi ý, thống kê) thì nói ngay: dựng file offline, đổi phiên bản nguyên khối.",
    "Luôn nêu rollback: giữ bản trước trên node, trỏ lại trong vài mili giây thay vì chạy lại job nhiều giờ.",
  ],
  cards: [
    [
      "Vì sao kho cho serving layer không cần ghi ngẫu nhiên?",
      "View được dựng lại cả bộ mỗi lần batch, nên chỉ cần nạp hàng loạt và đọc ngẫu nhiên; bỏ được compaction online và khoá đọc ghi.",
    ],
    [
      "Vì sao node nên kéo file về thay vì để job đẩy tới?",
      "Node tự hãm tốc độ tải khi latency đọc tăng, nên lần nạp không chiếm hết I/O của đường đọc.",
    ],
    [
      "Làm sao để cả cụm đổi sang bản mới nguyên tử?",
      "Driver đợi mọi node tải và kiểm checksum xong, ra lệnh đổi symlink; node nào lỗi thì đổi ngược các node đã đổi.",
    ],
  ],
});
