BK.topic({
  id: "silent-data-corruption",
  track: "sd",
  section: "sd-core",
  title: "Silent Data Corruption & Scrubbing",
  goal: "Phát hiện dữ liệu hỏng âm thầm bằng checksum đầu cuối, scrub nền và kiểm tra định kỳ",
  needs: ["backup-strategy", "erasure-coding-durability"],
  tldr: {
    t: "**Silent data corruption**: dữ liệu hỏng mà không có lỗi I/O nào báo. Phát hiện bằng **checksum đầu cuối**, **scrub** đọc lại dữ liệu nằm yên, và kiểm tra định kỳ invariant nghiệp vụ.",
    why: "HDFS ghi rằng block đọc về có thể hỏng do thiết bị lưu trữ, lỗi mạng hoặc phần mềm có bug (https://hadoop.apache.org/docs/stable/hadoop-project-dist/hadoop-hdfs/HdfsDesign.html). Dữ liệu ít đọc thì hỏng lâu không ai biết, nên cần scrub chủ động.",
  },
  story: {
    problem: "Một bit lật trên đĩa nằm im nhiều tháng, rồi lan vào mọi bản backup trước khi có người mở file đó.",
    idea: "Lưu checksum tách khỏi dữ liệu, kiểm ở mỗi lần đọc và đọc quét định kỳ, sửa từ bản sao còn lành.",
    tradeoff: "Tốn CPU tính checksum, chỗ lưu checksum, và I/O cho scrub cạnh tranh với tải thật.",
  },
  diagrams: [
    {
      src: "content/svg/silent-data-corruption-checksum.svg",
      caption: "Checksum đầu cuối: client tính trước khi gửi, kho so trước khi ack, lưu tách khỏi block, kiểm khi đọc và sửa từ bản sao còn lành.",
      source: "https://hadoop.apache.org/docs/stable/hadoop-project-dist/hadoop-hdfs/HdfsDesign.html",
    },
  ],
  table: {
    head: ["Lớp", "Bắt được gì", "Bỏ sót gì"],
    rows: [
      {
        cells: ["Checksum khi ghi", "Dữ liệu hỏng trên đường từ client tới kho.", "Hỏng xảy ra sau khi đã lưu."],
        why: "S3: client của AWS tính checksum và gửi kèm, S3 tự tính lại phía server và so trước khi lưu object (https://docs.aws.amazon.com/AmazonS3/latest/userguide/checking-object-integrity.html).",
      },
      {
        cells: ["Checksum khi đọc", "Block hỏng trên đĩa hoặc trên mạng lúc trả về.", "Dữ liệu không ai đọc tới."],
        why: "Client HDFS kiểm dữ liệu nhận từ DataNode với checksum đã lưu; lệch thì đọc block đó từ DataNode có replica khác (https://hadoop.apache.org/docs/stable/hadoop-project-dist/hadoop-hdfs/HdfsDesign.html).",
      },
      {
        cells: ["Scrub nền", "Hỏng âm thầm ở dữ liệu nằm yên, như bit rot.", "Dữ liệu sai từ lúc ứng dụng ghi."],
        why: "Scrub đọc toàn bộ dữ liệu và kiểm checksum từng block, kể cả block không ai đọc (https://openzfs.github.io/openzfs-docs/man/master/8/zpool-scrub.8.html). Checksum chỉ chứng minh byte giống lúc ghi, không chứng minh lúc ghi đã đúng.",
      },
      {
        cells: ["Kiểm tra invariant nghiệp vụ", "Dữ liệu sai do bug ứng dụng hoặc lỗi giữa các kho.", "Lỗi không vi phạm invariant nào đã viết."],
        why: "Google SRE gọi đây là lớp phòng thủ thứ ba sau soft deletion và backup: validation pipeline ngoài luồng chính, chạy như job batch, kiểm trong và giữa các datastore (https://sre.google/sre-book/data-integrity/).",
      },
      {
        cells: ["Đối chiếu dữ liệu dẫn xuất với nguồn", "Replica, bản migrate hay bảng tổng hợp lệch khỏi nguồn vì bug pipeline.", "Lỗi đã nằm sẵn trong nguồn."],
        why: "Dữ liệu dẫn xuất là dữ liệu tính ra từ nguồn, như replica, search index, bảng tổng hợp. `pt-table-checksum` tính hash từng khúc bảng trên source, câu lệnh được replicate để replica tính hash lại, rồi so hai kết quả; sửa thì dùng `pt-table-sync` (https://docs.percona.com/percona-toolkit/pt-table-checksum.html). AWS DMS validation so từng dòng nguồn với đích và ghi dòng lệch vào bảng `awsdms_validation_failures_v1` (https://docs.aws.amazon.com/dms/latest/userguide/CHAP_Validating.html). Nếu nguồn là log sự kiện bất biến, có thể chạy lại bước dẫn xuất rồi so với kết quả đang dùng. Kiểm cả pipeline từ đầu tới cuối thì mọi đĩa, mạng và dịch vụ ở giữa đều được kiểm theo.",
      },
    ],
  },
  sections: [
    {
      title: "Checksum đầu cuối qua một lần ghi và đọc",
      flow: true,
      points: [
        {
          t: "**Client tính checksum** trước khi gửi dữ liệu đi.",
          why: "Tính ở đầu xa nhất nên bắt được lỗi ở mọi chặng giữa: mạng, proxy, bộ nhớ server. S3 mặc định dùng `CRC64NVME`, ngoài ra có CRC32, CRC32C, SHA-1, SHA-256 và vài thuật toán khác (https://docs.aws.amazon.com/AmazonS3/latest/userguide/checking-object-integrity.html).",
        },
        {
          t: "**Kho tính lại và so** trước khi xác nhận ghi xong.",
          why: "Lệch thì từ chối ghi, client gửi lại. Với multipart có full object checksum, S3 trả lỗi `BadDigest` khi không khớp (https://docs.aws.amazon.com/AmazonS3/latest/userguide/mpuoverview.html). Xem Handling Large Blobs.",
        },
        {
          t: "**Lưu checksum tách khỏi block dữ liệu** mà nó bảo vệ.",
          why: "HDFS lưu checksum từng block trong file ẩn riêng cùng namespace (https://hadoop.apache.org/docs/stable/hadoop-project-dist/hadoop-hdfs/HdfsDesign.html). Lưu riêng để một vùng đĩa hỏng không làm mất cả dữ liệu lẫn checksum của nó; đây là suy luận, HDFS không nêu lý do.",
        },
        {
          t: "**Kiểm khi đọc, lệch thì đọc bản sao khác** và sửa bản hỏng.",
          why: "ZFS tự sửa block hỏng nếu pool có RAID protection (mirror, RAID-Z) hoặc nhiều bản theo thuộc tính `copies` (https://openzfs.github.io/openzfs-docs/Basic%20Concepts/Data%20Storage/Checksums.html). Không có bản dư thừa thì chỉ phát hiện được, không sửa được.",
        },
        {
          t: "**Đếm lỗi checksum thành metric** và alert khi tăng.",
          why: "PostgreSQL ghi mọi lỗi checksum vào view `pg_stat_database` (https://www.postgresql.org/docs/current/app-initdb.html). Lỗi tăng trên một đĩa hay một node là dấu hiệu phần cứng sắp hỏng.",
        },
      ],
      code: {
        lang: "python",
        lines: [
          "import zlib",
          "",
          ["def write(store, key, data):", "Lưu checksum riêng khỏi dữ liệu."],
          "    store[key] = bytearray(data)",
          "    store[key + \".crc\"] = zlib.crc32(data)",
          "",
          "def read(replicas, key):",
          "    for store in replicas:",
          "        data = bytes(store[key])",
          "        if zlib.crc32(data) == store[key + \".crc\"]:",
          "            return data",
          ["        print(\"checksum lệch, thử replica khác\")", "Giống client HDFS chuyển sang DataNode khác."],
          "    raise IOError(\"mọi replica đều hỏng\")",
          "",
          "a, b = {}, {}",
          "for s in (a, b):",
          "    write(s, \"k\", b\"hello\")",
          ["a[\"k\"][0] ^= 0x01", "Lật một bit: không có lỗi I/O nào xảy ra."],
          "print(read([a, b], \"k\"))",
        ],
      },
    },
    {
      title: "Checksum và scrub trong hệ thống thật",
      table: {
        head: ["Hệ thống", "Checksum", "Quét định kỳ"],
        rows: [
          {
            cells: ["HDFS", "`CRC32C` mỗi 512 byte (`dfs.checksum.type`, `dfs.bytes-per-checksum`).", "Block scanner quét mỗi block không quá một lần mỗi 504 giờ."],
            why: "`dfs.datanode.scan.period.hours` mặc định 504 (3 tuần); scanner cố đọc theo `dfs.block.scanner.volume.bytes.per.second`, mặc định 1048576 byte/giây mỗi volume, để không chiếm I/O của tải thật (https://hadoop.apache.org/docs/stable/hadoop-project-dist/hadoop-hdfs/hdfs-default.xml).",
          },
          {
            cells: ["ZFS", "Checksum mỗi block, `fletcher4` khi không dedup, `sha256` khi dedup.", "`zpool scrub` đọc và kiểm mọi block của pool."],
            why: "Giá trị `on` của thuộc tính `checksum` là viết tắt cho `fletcher4` hoặc `sha256` tuỳ dedup (https://openzfs.github.io/openzfs-docs/Basic%20Concepts/Data%20Storage/Checksums.html). Resilver chỉ đọc dữ liệu đã biết là cũ; scrub đọc tất cả để tìm lỗi âm thầm. Có sẵn systemd timer hằng tuần hoặc hằng tháng (https://openzfs.github.io/openzfs-docs/man/master/8/zpool-scrub.8.html).",
          },
          {
            cells: ["Amazon S3", "Checksum mỗi object, mặc định `CRC64NVME`.", "Batch Operations Compute checksum kiểm dữ liệu đang nằm yên."],
            why: "Compute checksum tính checksum cho danh sách object mà không phải tải về, rồi trả completion report để xác nhận dữ liệu còn nguyên (https://docs.aws.amazon.com/AmazonS3/latest/userguide/checking-object-integrity.html). S3 cũng tự kiểm định kỳ bằng checksum và sửa phần dư thừa bị mất (https://docs.aws.amazon.com/AmazonS3/latest/userguide/DataDurability.html). Xem Erasure Coding & Durability.",
          },
          {
            cells: ["PostgreSQL", "Checksum mỗi data page, bật mặc định từ PostgreSQL 18.", "`pg_checksums` kiểm khi cluster tắt."],
            why: "`initdb` bật checksum mặc định từ bản 18, tắt bằng `--no-data-checksums` (https://www.postgresql.org/docs/18/app-initdb.html). Checksum cập nhật khi ghi page và kiểm mỗi lần đọc; chỉ data page được bảo vệ, cấu trúc nội bộ và file tạm thì không (https://www.postgresql.org/docs/current/checksums.html). Bật hay tắt áp cho cả cluster, phải làm trên mọi node của replication.",
          },
        ],
      },
    },
    {
      title: "Bẫy hay gặp",
      points: [
        {
          t: "**Replication không thay checksum**: không có checksum thì không biết replica nào còn lành để sửa.",
          why: "Suy luận từ cơ chế replication: dữ liệu ứng dụng ghi sai được chép sang mọi replica, nên chỉ backup cũ hoặc validation cứu được. Hỏng ở một đĩa thì replica khác còn lành nếu checksum chỉ ra được bản đó. Xem Anti-entropy & read repair.",
        },
        {
          t: "**Hỏng lan vào backup** nếu phát hiện chậm hơn thời gian giữ backup.",
          why: "Google SRE: biết mất dữ liệu càng sớm thì khôi phục càng dễ và càng đủ (https://sre.google/sre-book/data-integrity/). Suy ra: chu kỳ scrub nên ngắn hơn thời gian giữ bản backup cũ nhất, để còn bản lành khi phát hiện. Xem Backup Strategy & Immutable Backup.",
        },
        {
          t: "**Validator quá chặt bị tắt**: chỉ kiểm invariant mà vi phạm sẽ gây hại thật cho user.",
          why: "Google SRE khuyên validation chỉ kiểm invariant gây hậu quả nặng nếu bị phá; luật quá chặt báo động giả nhiều nên bị bỏ (https://sre.google/sre-book/data-integrity/).",
        },
      ],
    },
  ],
  tips: [
    { t: "Được hỏi kho bền thế nào: nói checksum đầu cuối, scrub nền, sửa từ replica, chu kỳ scrub ngắn hơn hạn giữ backup.", why: "Scrub cần throttle để không chiếm I/O của tải thật, như block scanner của HDFS. Mốc scrub so với hạn giữ backup là suy luận từ chương Data Integrity của Google SRE." },
  ],
  cards: [
    ["Vì sao cần scrub khi đã kiểm checksum lúc đọc?", "Dữ liệu ít đọc có thể hỏng lâu không ai biết; scrub đọc mọi block, kể cả block không ai đọc."],
    ["Vì sao checksum phải tính ở client?", "Để bắt cả lỗi trên mạng và ở server; checksum tính tại đĩa không thấy hỏng xảy ra trước đó."],
    ["Vì sao checksum khớp chưa chứng minh dữ liệu đúng?", "Nó chỉ chứng minh byte giống lúc ghi; dữ liệu sai do bug cần validation theo invariant nghiệp vụ."],
  ],
});
