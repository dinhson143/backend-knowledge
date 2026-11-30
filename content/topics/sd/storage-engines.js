BK.topic({
  id: "storage-engines",
  track: "sd",
  section: "sd-core",
  title: "Storage Engine: B-Tree, LSM, WAL",
  goal: "Giải thích vì sao DB này ghi nhanh, DB kia đọc nhanh và commit bền nhờ WAL",
  needs: ["indexing", "core-db"],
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
        why: "Cassandra chỉ xoá tombstone khi compaction và sau `gc_grace_seconds`, mặc định 10 ngày (https://cassandra.apache.org/doc/latest/cassandra/managing/operating/compaction/overview.html).",
      },
      ["Hợp với", "Đọc nhiều, query theo khoảng", "Ghi nhiều, dữ liệu dạng log"],
      ["Ví dụ", "PostgreSQL, InnoDB", "RocksDB, Cassandra"],
    ],
  },
  points: [
    {
      t: "**WAL**: ghi log mô tả thay đổi xuống đĩa **trước** khi sửa data file. Commit chỉ cần flush WAL (https://www.postgresql.org/docs/current/wal-intro.html).",
      why: "Crash thì replay WAL để làm lại thay đổi chưa vào data file (REDO). WAL ghi tuần tự nên fsync rẻ, một lần fsync commit được nhiều transaction.",
    },
    {
      t: "**B-Tree PostgreSQL**: page thường 8 kB (https://www.postgresql.org/docs/current/storage-page-layout.html); hơn 99% là leaf page. Leaf đầy thì **page split**, có thể lan lên tới root (https://www.postgresql.org/docs/current/btree.html).",
      why: "Cây thấp nên đọc một key chỉ tốn vài page. Ghi ngẫu nhiên làm split và ghi page rải rác.",
    },
    {
      t: "**LSM** (RocksDB): ghi vào **memtable** và WAL; memtable đầy thì xả thành SST file; file mới ở L0, cũ dần xuống level cao hơn (https://github.com/facebook/rocksdb/wiki/RocksDB-Overview).",
      why: "SST file đã sắp xếp và bất biến, nên xả ra là một lần ghi tuần tự lớn. Cassandra cũng vậy: commit log cộng memtable (https://cassandra.apache.org/doc/latest/cassandra/architecture/storage-engine.html).",
    },
    {
      t: "**Compaction** gộp file, bỏ key cũ hoặc đã xoá. Kiểu size-tiered hoặc leveled; leveled giữ mỗi level một dãy đã sắp xếp (https://github.com/facebook/rocksdb/wiki/Leveled-Compaction).",
      why: "Không compaction thì số file tăng mãi và mỗi lần đọc phải xem thêm file. Cassandra khuyên leveled cho tải đọc nhiều hoặc update, xoá nhiều (https://cassandra.apache.org/doc/latest/cassandra/managing/operating/compaction/overview.html).",
    },
    {
      t: "**Ba loại amplification**: write (byte ghi thật so với dữ liệu logic), read (lượng phải đọc), space (dung lượng đĩa so với dữ liệu logic).",
      why: "Giảm một loại thường tăng loại khác: RocksDB leveled tối ưu space, universal tối ưu write (https://github.com/facebook/rocksdb/wiki/RocksDB-Overview).",
    },
    "Xoá nhiều trong LSM làm **đọc chậm**: tombstone vẫn nằm đó và phải được đọc qua cho tới khi compaction dọn.",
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
