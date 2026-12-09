BK.topic({
  id: "distributed-file-system",
  track: "sd",
  section: "sd-tech",
  title: "Distributed File System: GFS & HDFS",
  goal: "Giải thích metadata node, chunk, lease và replication của GFS, HDFS",
  needs: ["blob", "replication"],
  tldr: {
    t: "**Distributed file system** (hệ thống file phân tán) kiểu GFS, HDFS cắt file thành **chunk** lớn chép trên nhiều máy. Một **metadata node** giữ namespace, còn byte đi thẳng giữa client và máy giữ chunk.",
    why: "GFS gọi hai vai trò là master và chunkserver; HDFS gọi là NameNode và DataNode (https://static.googleusercontent.com/media/research.google.com/en//archive/gfs-sosp2003.pdf). HDFS ghi rõ dữ liệu người dùng không bao giờ đi qua NameNode (https://hadoop.apache.org/docs/stable/hadoop-project-dist/hadoop-hdfs/HdfsDesign.html).",
  },
  story: {
    problem: "File hàng trăm GB vượt một đĩa, và cụm nghìn máy rẻ thì ngày nào cũng có máy hỏng.",
    idea: "Tách metadata khỏi byte: một node nhỏ biết chunk nằm đâu, nhiều máy giữ và chép chunk.",
    tradeoff: "Metadata node là điểm nghẽn và điểm hỏng duy nhất; file nhỏ làm đầy RAM của nó.",
  },
  diagrams: [
    {
      src: "content/svg/distributed-file-system-gfs-write.svg",
      caption: "Kiến trúc GFS khi ghi một chunk: master chỉ trả metadata và cấp lease, byte đi theo chuỗi chunkserver, primary chốt thứ tự cho mọi replica.",
      source: "https://static.googleusercontent.com/media/research.google.com/en//archive/gfs-sosp2003.pdf",
    },
  ],
  sections: [
    {
      title: "Ba vai trò",
      table: {
        head: ["Vai trò", "GFS, HDFS gọi là", "Giữ gì"],
        rows: [
          {
            cells: ["Metadata node", "Master; NameNode.", "Namespace, ánh xạ file sang chunk, vị trí replica."],
            why: "GFS master giữ toàn bộ metadata trong RAM và lo cả lease, garbage collection, di chuyển chunk (https://static.googleusercontent.com/media/research.google.com/en//archive/gfs-sosp2003.pdf). Đổi namespace được ghi vào log trước khi trả lời client.",
          },
          {
            cells: ["Chunk server", "Chunkserver; DataNode.", "Byte của chunk, lưu như file thường trên đĩa local."],
            why: "DataNode không biết gì về file HDFS: mỗi block là một file riêng trong file system local (https://hadoop.apache.org/docs/stable/hadoop-project-dist/hadoop-hdfs/HdfsDesign.html). GFS định danh chunk bằng chunk handle 64 bit do master cấp.",
          },
          {
            cells: ["Client", "Thư viện client.", "Cache vị trí chunk, đọc ghi byte thẳng với chunk server."],
            why: "Client hỏi master một lần rồi cache vị trí chunk, nên master không nằm trên đường dữ liệu (https://static.googleusercontent.com/media/research.google.com/en//archive/gfs-sosp2003.pdf). Client HDFS tự tính và kiểm checksum từng block.",
          },
        ],
      },
    },
    {
      title: "Ghi một chunk trong GFS",
      intro: "Năm bước từ lúc client muốn ghi tới khi mọi replica giữ cùng thứ tự. Luồng dữ liệu tách khỏi luồng điều khiển.",
      flow: true,
      points: [
        {
          t: "**Hỏi ai giữ lease** — client hỏi master replica nào là primary của chunk và các replica còn lại ở đâu.",
          why: "Master cấp **lease** cho một replica gọi là primary; lease ban đầu 60 giây và được gia hạn qua HeartBeat khi chunk còn đang ghi (https://static.googleusercontent.com/media/research.google.com/en//archive/gfs-sosp2003.pdf). Chưa ai giữ lease thì master chọn một replica và cấp.",
        },
        {
          t: "**Tăng version của chunk** — master tăng chunk version mỗi lần cấp lease mới và báo các replica đang cập nhật.",
          why: "Replica nằm trên máy chết lúc cấp lease giữ version cũ. Khi máy đó quay lại báo cáo chunk, master nhận ra replica stale, không trả nó cho client và dọn ở lượt garbage collection (https://static.googleusercontent.com/media/research.google.com/en//archive/gfs-sosp2003.pdf).",
        },
        {
          t: "**Đẩy dữ liệu tới mọi replica** — byte đi theo chuỗi máy gần nhau, mỗi replica giữ tạm trong buffer.",
          why: "Tách luồng dữ liệu khỏi luồng điều khiển cho phép xếp đường truyền theo topology mạng, bất kể máy nào là primary (https://static.googleusercontent.com/media/research.google.com/en//archive/gfs-sosp2003.pdf). HDFS cũng truyền theo pipeline: DataNode đầu vừa ghi vừa chuyển phần dữ liệu sang DataNode kế.",
        },
        {
          t: "**Primary chốt thứ tự** — client gửi lệnh ghi cho primary; primary gán số thứ tự rồi mọi replica áp theo đúng thứ tự đó.",
          why: "Thứ tự toàn cục của các mutation trên một chunk do thứ tự cấp lease và số thứ tự trong lease quyết định. Master mất liên lạc với primary thì chờ lease cũ hết hạn rồi mới cấp cho replica khác (https://static.googleusercontent.com/media/research.google.com/en//archive/gfs-sosp2003.pdf).",
        },
        {
          t: "**Lỗi thì client retry** — vùng ghi lỗi có thể khác nhau giữa các replica.",
          why: "Record append của GFS chỉ hứa ghi **ít nhất một lần** như một khối liền; replica có thể chứa bản trùng hoặc padding (https://static.googleusercontent.com/media/research.google.com/en//archive/gfs-sosp2003.pdf). Ứng dụng tự chèn checksum và id vào record để bỏ trùng khi đọc.",
        },
      ],
    },
    {
      title: "GFS (2003) và HDFS khác nhau ở đâu",
      table: {
        head: ["Tiêu chí", "GFS (bài báo 2003)", "HDFS"],
        rows: [
          {
            cells: ["Cỡ chunk", "64 MB.", "Block mặc định 128 MB (`dfs.blocksize`)."],
            why: "GFS chọn 64 MB, lớn hơn nhiều block của file system thường, để client ít phải hỏi master (https://static.googleusercontent.com/media/research.google.com/en//archive/gfs-sosp2003.pdf). HDFS: `dfs.blocksize` mặc định 134217728 byte, đặt được cho từng file (https://hadoop.apache.org/docs/stable/hadoop-project-dist/hadoop-hdfs/hdfs-default.xml).",
          },
          {
            cells: ["Ai được ghi", "Nhiều client cùng record append vào một file.", "Đúng một writer mỗi file; chỉ append và truncate."],
            why: "HDFS theo mô hình write-once-read-many: file đã đóng chỉ được nối đuôi hoặc cắt, không sửa giữa file (https://hadoop.apache.org/docs/stable/hadoop-project-dist/hadoop-hdfs/HdfsDesign.html). NameNode tự thu hồi lease của writer sau `dfs.namenode.lease-hard-limit-sec`, mặc định 1200 giây (https://hadoop.apache.org/docs/stable/hadoop-project-dist/hadoop-hdfs/hdfs-default.xml).",
          },
          {
            cells: ["Lưu metadata bền", "Operation log chép sang máy khác, kèm checkpoint.", "EditLog cộng FsImage, checkpoint theo giờ hoặc số transaction."],
            why: "GFS chỉ trả lời client sau khi log đã flush cả local lẫn remote (https://static.googleusercontent.com/media/research.google.com/en//archive/gfs-sosp2003.pdf). HDFS checkpoint khi chạm `dfs.namenode.checkpoint.period` hoặc `dfs.namenode.checkpoint.txns`, cái nào tới trước (https://hadoop.apache.org/docs/stable/hadoop-project-dist/hadoop-hdfs/HdfsDesign.html).",
          },
          {
            cells: ["Khi metadata node chết", "Shadow master chỉ đọc, trễ chút so với primary.", "Standby NameNode đọc edit log từ JournalNode rồi lên Active."],
            why: "Trước Hadoop 2.0.0, NameNode là single point of failure. Với QJM, Active ghi edit vào đa số JournalNode; cần ít nhất 3, chịu được (N - 1) / 2 node hỏng (https://hadoop.apache.org/docs/stable/hadoop-project-dist/hadoop-hdfs/HDFSHighAvailabilityWithQJM.html). JournalNode chỉ cho một NameNode ghi tại một thời điểm, nên NameNode cũ bị chính nơi lưu log chặn ghi, cùng ý fencing token trong Distributed Lock.",
          },
        ],
      },
    },
    {
      title: "Giữ metadata node đúng và đủ chỗ",
      points: [
        {
          t: "**Metadata nằm trong RAM**: tra nhanh, nhưng số chunk và số file bị giới hạn bởi RAM của một máy.",
          why: "GFS master giữ dưới 64 byte cho mỗi chunk 64 MB và dưới 64 byte cho mỗi file (https://static.googleusercontent.com/media/research.google.com/en//archive/gfs-sosp2003.pdf). File lớn tốn ít metadata trên mỗi byte; file nhỏ tốn nhiều.",
        },
        {
          t: "**Vị trí chunk không lưu bền**: metadata node hỏi lại chunk server lúc khởi động và qua báo cáo định kỳ.",
          why: "Chunk server mới là nơi biết chắc nó giữ chunk nào. HDFS gọi đó là Blockreport; NameNode ở Safemode cho tới khi đủ tỉ lệ block đạt số replica tối thiểu, cộng thêm 30 giây (https://hadoop.apache.org/docs/stable/hadoop-project-dist/hadoop-hdfs/HdfsDesign.html).",
        },
        {
          t: "**Mất heartbeat thì chép lại**: metadata node đánh dấu máy chết và chép bù những block thiếu replica.",
          why: "DataNode gửi heartbeat mỗi 3 giây theo mặc định `dfs.heartbeat.interval` (https://hadoop.apache.org/docs/stable/hadoop-project-dist/hadoop-hdfs/hdfs-default.xml). Chép lại cũng xảy ra khi replica hỏng, đĩa hỏng hoặc tăng replication factor (https://hadoop.apache.org/docs/stable/hadoop-project-dist/hadoop-hdfs/HdfsDesign.html).",
        },
        {
          t: "**Đặt replica theo rack**: với 3 bản, HDFS đặt một bản ở rack của writer và hai bản ở một rack khác.",
          why: "Bản đầu nằm trên máy của writer nếu đó là DataNode, bản hai ở rack khác, bản ba ở máy khác cùng rack thứ hai. Cách này giảm ghi qua rack mà vẫn chịu được mất cả một rack (https://hadoop.apache.org/docs/stable/hadoop-project-dist/hadoop-hdfs/HdfsDesign.html).",
        },
        {
          t: "**File nhỏ là kẻ thù**: cùng dung lượng mà file nhỏ cần nhiều entry metadata hơn; file nhỏ đọc nhiều thành hot spot.",
          why: "Khối code dưới cho thấy 1 PB file 64 KB cần RAM gấp hơn nghìn lần 1 PB file 1 GB. GFS ghi nhận một file một chunk bị hàng trăm máy đọc cùng lúc làm quá tải vài chunkserver; cách sửa là tăng replication cho file đó (https://static.googleusercontent.com/media/research.google.com/en//archive/gfs-sosp2003.pdf). HDFS Federation thêm NameNode độc lập cho cụm nhiều file nhỏ (https://hadoop.apache.org/docs/stable/hadoop-project-dist/hadoop-hdfs/Federation.html).",
        },
        {
          t: "**Chunk lớn chọn throughput, bỏ latency**: hợp đọc tuần tự file lớn, không hợp đọc ngẫu nhiên nhiều file nhỏ.",
          why: "GFS giả định vài triệu file, mỗi file thường từ 100 MB trở lên, và kết luận thiết kế cho throughput tổng cao với nhiều reader, writer đồng thời (https://static.googleusercontent.com/media/research.google.com/en//archive/gfs-sosp2003.pdf). Workload kiểu này là đầu vào của MapReduce & Spark.",
        },
      ],
    },
    {
      title: "Ước lượng RAM của metadata node (Python 3)",
      code: {
        lang: "python",
        lines: [
          ["PER_ENTRY = 64", "Trần GFS: dưới 64 byte mỗi chunk và mỗi file."],
          "CHUNK = 64 * 2**20",
          "",
          "def metadata_bytes(total_bytes, file_size):",
          "    files = total_bytes // file_size",
          ["    chunks = files * max(1, -(-file_size // CHUNK))", "File nhỏ vẫn chiếm trọn một chunk entry."],
          "    return (files + chunks) * PER_ENTRY",
          "",
          "PB = 2**50",
          ["big = metadata_bytes(PB, 1 * 2**30)", "1 PB file 1 GB: 16 chunk mỗi file."],
          ["small = metadata_bytes(PB, 64 * 2**10)", "Cùng 1 PB nhưng file 64 KB."],
          ["print(big // 2**20, \"MiB\")", "1088 MiB"],
          ["print(small // 2**30, \"GiB\")", "2048 GiB"],
          "assert small > 1000 * big",
        ],
      },
    },
  ],
  tips: [
    "Vẽ ba hộp metadata node, chunk server, client và nhấn: byte không bao giờ đi qua metadata node.",
    "Được hỏi metadata node chết thì sao: nói log bền, checkpoint, standby đọc log từ quorum và fencing.",
  ],
  cards: [
    ["Vì sao GFS, HDFS dùng chunk 64 MB, 128 MB thay vì vài KB?", "Chunk lớn làm client ít hỏi metadata node và giữ metadata đủ nhỏ để nằm trong RAM; đổi lại file nhỏ lãng phí entry và dễ thành hot spot."],
    ["Lease trong GFS giải quyết việc gì?", "Lease chọn một primary cho mỗi chunk; primary gán thứ tự mọi lần ghi nên các replica áp cùng thứ tự mà master không phải duyệt từng lần ghi."],
    ["Làm sao metadata node biết một replica đã cũ?", "Mỗi lần cấp lease, master tăng chunk version; replica báo version thấp hơn bị coi là stale và bị dọn."],
  ],
});
