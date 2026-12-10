BK.topic({
  id: "storage-engines",
  track: "sd",
  section: "sd-core",
  title: "Storage Engine: B-Tree, LSM, WAL",
  goal: "Giải thích vì sao DB này ghi nhanh, DB kia đọc nhanh và commit bền nhờ WAL",
  needs: ["indexing"],
  tldr: {
    t: "**B-Tree** sửa page tại chỗ, đọc ổn định. **LSM-Tree** gom ghi trong RAM, xả thành file bất biến: ghi nhanh, đọc gộp nhiều file. WAL giữ cả hai bền.",
    why: "Ghi tuần tự rẻ hơn ghi rải rác. LSM chuyển mọi ghi thành tuần tự, đổi lại phần việc gộp dồn sang lúc đọc và lúc compaction.",
  },
  story: {
    problem: "Bảng log nhận hàng chục nghìn insert mỗi giây, B-Tree tốn I/O cho mỗi page bị chạm.",
    idea: "Ghi vào memtable và WAL, xả cả khối ra file đã sắp xếp, gộp file ở background.",
    tradeoff: "Đọc phải xem nhiều file, và compaction ghi lại cùng một dữ liệu nhiều lần.",
  },
  diagrams: [
    {
      src: "content/svg/storage-engines.svg",
      caption: "B-Tree sửa page tại chỗ và split khi leaf đầy, còn LSM ghi vào memtable rồi xả thành SST file ở L0 và gộp dần xuống các level sau bằng compaction.",
      source: "https://github.com/facebook/rocksdb/wiki/RocksDB-Overview",
    },
  ],
  table: {
    head: ["", "B-Tree", "LSM-Tree"],
    rows: [
      ["Ghi", "Sửa page tại chỗ, có khi split", "Append vào memtable, xả tuần tự"],
      {
        cells: ["Đọc một key", "Đi một đường từ root tới leaf", "Memtable rồi nhiều SSTable"],
        why: "Bloom filter của mỗi SST file báo file chắc chắn không có key, nên bỏ qua được file đó. 10 bit mỗi key cho khoảng 1% dương tính giả (https://github.com/facebook/rocksdb/wiki/RocksDB-Bloom-Filter).",
      },
      {
        cells: ["Xoá", "Xoá trong page", "Ghi tombstone, dọn khi compaction"],
        why: "Tombstone còn nằm đó thì mỗi lần đọc vẫn phải lướt qua, nên xoá nhiều làm đọc chậm. Cassandra chỉ xoá tombstone khi compaction và sau `gc_grace_seconds`, mặc định 10 ngày (https://cassandra.apache.org/doc/latest/cassandra/managing/operating/compaction/overview.html).",
      },
      ["Hợp với", "Đọc nhiều, query theo khoảng", "Ghi nhiều, dữ liệu dạng log"],
      ["Ví dụ", "PostgreSQL, InnoDB", "RocksDB, Cassandra"],
    ],
  },
  points: [
    {
      t: "**WAL** — ghi log mô tả thay đổi xuống đĩa **trước** khi sửa data file; commit chỉ cần flush WAL.",
      why: "PostgreSQL mô tả cơ chế này ở https://www.postgresql.org/docs/current/wal-intro.html. Crash thì replay WAL để làm lại thay đổi chưa vào data file (REDO). WAL ghi tuần tự nên fsync rẻ, một lần fsync commit được nhiều transaction.",
    },
    {
      t: "**B-Tree PostgreSQL** — leaf đầy thì **page split**, có thể lan lên tới root.",
      why: "Page thường 8 kB (https://www.postgresql.org/docs/current/storage-page-layout.html); hơn 99% là leaf page (https://www.postgresql.org/docs/current/btree.html). Cây thấp nên đọc một key chỉ tốn vài page. Ghi ngẫu nhiên làm split và ghi page rải rác.",
    },
    {
      t: "**LSM** (RocksDB) — ghi vào **memtable** và WAL; memtable đầy thì xả thành SST file.",
      why: "File mới ở L0, cũ dần xuống level cao hơn (https://github.com/facebook/rocksdb/wiki/RocksDB-Overview). SST file đã sắp xếp và bất biến, nên xả ra là một lần ghi tuần tự lớn. Cassandra cũng vậy: commit log cộng memtable (https://cassandra.apache.org/doc/latest/cassandra/architecture/storage-engine.html).",
    },
    {
      t: "**Compaction** — gộp file, bỏ key cũ hoặc đã xoá; có kiểu size-tiered và leveled.",
      why: "Leveled giữ mỗi level một dãy đã sắp xếp (https://github.com/facebook/rocksdb/wiki/Leveled-Compaction). Không compaction thì số file tăng mãi và mỗi lần đọc phải xem thêm file. Cassandra khuyên leveled cho tải đọc nhiều hoặc update, xoá nhiều (https://cassandra.apache.org/doc/latest/cassandra/managing/operating/compaction/overview.html).",
    },
    {
      t: "**Ba loại amplification** — write (byte ghi thật so với dữ liệu logic), read (lượng phải đọc), space (dung lượng đĩa so với dữ liệu logic).",
      why: "Giảm một loại thường tăng loại khác: RocksDB leveled tối ưu space, universal tối ưu write (https://github.com/facebook/rocksdb/wiki/RocksDB-Overview).",
    },
    {
      t: "**Bitcask** (Riak) — log append-only kèm **hash index trong RAM** (keydir) trỏ mỗi key tới bản ghi mới nhất.",
      why: "Keydir là hash table lưu file, offset và kích thước của lần ghi gần nhất cho mỗi key, nên đọc một key tốn tối đa một lần seek đĩa (https://riak.com/assets/bitcask-intro.pdf). Ghi chỉ append vào một file đang mở; file đủ lớn thì đóng lại và không bao giờ sửa nữa; xoá là ghi tombstone. Merge gộp các file đã đóng, chỉ giữ bản mới nhất của mỗi key, và sinh hint file để lúc khởi động dựng lại keydir nhanh. Giới hạn: mọi key phải vừa RAM, và hash table không giữ thứ tự key nên query theo khoảng phải tra từng key. Vì vậy Bitcask hợp với tải ít key nhưng mỗi key bị cập nhật liên tục, như bộ đếm lượt xem.",
    },
    {
      t: "**Torn page** — crash giữa lúc ghi đè làm page nửa cũ nửa mới, và WAL ghi theo dòng không sửa được page đó.",
      why: "PostgreSQL bật `full_page_writes` mặc định. Lần đầu một page bị sửa sau checkpoint (mốc mà mọi page sửa trước đó đã nằm trên đĩa), cả page được chép vào WAL, nên WAL phình to sau mỗi checkpoint (https://www.postgresql.org/docs/current/runtime-config-wal.html). InnoDB dùng doublewrite buffer: page được ghi vào một vùng riêng trước rồi mới ghi về đúng chỗ trong file dữ liệu. Nếu crash giữa chừng, lúc phục hồi InnoDB lấy bản còn nguyên từ vùng này (https://dev.mysql.com/doc/refman/8.4/en/innodb-doublewrite-buffer.html). LMDB chọn cách khác là copy-on-write: không bao giờ ghi đè page đang dùng mà ghi nội dung mới ra page khác, nên sau crash không cần bước phục hồi nào (https://raw.githubusercontent.com/LMDB/lmdb/mdb.master/libraries/liblmdb/lmdb.h).",
    },
  ],
  sections: [
    {
      title: "Khi vận hành",
      points: [
        {
          t: "**Compaction không theo kịp** — khi flush và compaction chạy chậm hơn tốc độ ghi, RocksDB làm chậm rồi chặn hẳn lệnh ghi (write stall).",
          why: "Hai ngưỡng chính là số SST file ở L0 (`level0_slowdown_writes_trigger`, `level0_stop_writes_trigger`) và số byte đang chờ compaction (https://github.com/facebook/rocksdb/wiki/Write-Stalls). Nếu không chặn, space amplification (dung lượng đĩa bị chiếm so với dữ liệu thật) cứ tăng cho tới khi hết đĩa. Compaction còn tranh băng thông đĩa với lệnh đọc. RocksDB có rate limiter để giới hạn tốc độ ghi của flush và compaction, vì ghi flash vượt một ngưỡng làm latency đọc tăng vọt (https://github.com/facebook/rocksdb/wiki/Rate-Limiter). Vì thế p99 của DB dạng LSM hay vọt lên đúng lúc compaction chạy; xem thêm topic Tail Latency & Hedged Request.",
        },
        {
          t: "**DB in-memory** — nhanh chủ yếu nhờ bỏ buffer pool, latch, khoá và page dành cho đĩa, không chỉ nhờ khỏi đọc đĩa.",
          why: "Bài báo OLTP Through the Looking Glass chạy một DB truyền thống (Shore) với toàn bộ dữ liệu đã nằm sẵn trong RAM. Buffer manager quản lý vùng RAM giữ bản sao các page của đĩa; latch là khoá ngắn bảo vệ cấu trúc dữ liệu trong bộ nhớ. Phần lớn thời gian vẫn tốn cho buffer manager, log, latch, khoá và B-Tree; lần lượt bỏ các phần này thì DB nhanh lên khoảng 20 lần (https://www.cs.umd.edu/~abadi/papers/oltpperf-sigmod08.pdf). Nghĩa là DB thiết kế cho đĩa, dù có đủ RAM, vẫn chậm hơn DB thiết kế cho RAM. Độ bền vẫn cần đĩa: Redis chụp snapshot RDB hoặc ghi log AOF, rồi nạp lại lúc khởi động (https://redis.io/docs/latest/operate/oss_and_stack/management/persistence/); chi tiết xem topic Redis chuyên sâu.",
        },
      ],
    },
  ],
  tips: [
    "Chọn engine theo tỷ lệ đọc/ghi và kiểu query, rồi nói amplification nào bạn chấp nhận trả.",
  ],
  cards: [
    ["Vì sao Cassandra ghi nhanh?", "Ghi chỉ là append vào commit log và memtable trong RAM; xả ra đĩa là ghi tuần tự."],
    ["Bloom filter giúp đọc LSM thế nào?", "Cho biết SST file chắc chắn không chứa key, nên khỏi đọc file đó."],
    ["Vì sao commit bền mà không cần flush data page?", "WAL đã nằm trên đĩa; crash thì replay WAL để làm lại thay đổi."],
  ],
});
