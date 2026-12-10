BK.topic({
  id: "db-backup-physical-logical",
  track: "sd",
  section: "sd-core",
  title: "Backup DB: vật lý, logic và WAL",
  goal: "Chọn backup vật lý hay logic, full hay incremental, ghép WAL để restore tới một thời điểm",
  needs: ["backup-strategy", "storage-engines", "dr-drill"],
  tldr: {
    t: "**Backup vật lý** chép file: nhanh, cùng version. **Backup logic** xuất dữ liệu thành lệnh: chậm, chọn được bảng, sang version khác. **PITR** cần base backup vật lý cộng chuỗi WAL liền mạch.",
    why: "PITR (point-in-time recovery) là restore về đúng một thời điểm, ví dụ một giây trước lệnh xoá nhầm. PostgreSQL làm được nhờ phát lại WAL (write-ahead log, nhật ký ghi trước) lên một bản chép file; bản dump logic không phát lại WAL được (https://www.postgresql.org/docs/current/continuous-archiving.html). WAL là gì đã có ở Storage Engine: B-Tree, LSM, WAL.",
  },
  story: {
    problem: "Một script chạy `DELETE` thiếu `WHERE` lúc 14:30; bản dump đêm qua làm mất mọi đơn hàng từ 02:00 tới 14:30.",
    idea: "Giữ base backup vật lý và archive mọi WAL, rồi dựng máy mới, phát lại WAL tới 14:29:59.",
    tradeoff: "Phải giữ chuỗi WAL không hở, và restore cả cluster chỉ để lấy lại một bảng.",
  },
  diagrams: [
    {
      src: "content/svg/db-backup-physical-logical-pitr.svg",
      caption: "PITR trên PostgreSQL: archive WAL liên tục, chụp full và incremental, rồi dựng máy mới, phát lại WAL tới ngay trước lỗi và promote.",
      source: "https://www.postgresql.org/docs/current/continuous-archiving.html",
    },
  ],
  sections: [
    {
      title: "Restore tới một thời điểm (PITR) trên PostgreSQL",
      intro: "Bốn bước đầu chạy hằng ngày để có nguyên liệu; ba bước sau chỉ chạy khi cần quay về trước một lỗi.",
      flow: true,
      points: [
        {
          t: "**Bật archive WAL** — đặt `archive_mode = on` và `archive_command` chép mỗi WAL segment đầy sang kho riêng.",
          why: "Lệnh archive phải trả mã 0 khi và chỉ khi chép thành công; lỗi thì PostgreSQL thử lại mãi, WAL dồn trong `pg_wal/`. Ổ chứa `pg_wal/` đầy thì server PANIC và tắt, không mất commit nhưng đứng tới khi giải phóng chỗ (https://www.postgresql.org/docs/current/continuous-archiving.html).",
        },
        {
          t: "**Giới hạn tuổi WAL chưa archive** — đặt `archive_timeout` để server đổi segment định kỳ khi ít ghi.",
          why: "Lệnh archive chỉ chạy với segment đã đầy, nên DB ít ghi có thể giữ giao dịch đã commit rất lâu chỉ trên máy chính. Tài liệu gợi ý khoảng một phút; đặt quá ngắn thì mỗi lần đổi vẫn sinh file đủ cỡ, kho phình nhanh (https://www.postgresql.org/docs/current/runtime-config-wal.html).",
        },
        {
          t: "**Chụp base backup full** — `pg_basebackup` chép file của cả cluster khi DB vẫn chạy.",
          why: "Bản chép lúc DB đang ghi không nhất quán nội bộ; phát lại WAL sửa chỗ lệch đó, nên base backup phải đi kèm WAL từ lúc bắt đầu chụp (https://www.postgresql.org/docs/current/continuous-archiving.html). Chụp được từ standby để giảm tải primary, nhưng standby bị promote giữa chừng thì backup hỏng (https://www.postgresql.org/docs/current/app-pgbasebackup.html).",
        },
        {
          t: "**Chụp incremental giữa các bản full** — `pg_basebackup --incremental` chỉ gửi block đã đổi so với manifest bản trước.",
          why: "Có từ PostgreSQL 17 và cần bật `summarize_wal` (mặc định tắt). Đơn vị là block nên đổi một row vẫn gửi cả block chứa nó. Bản tóm tắt WAL mặc định giữ 10 ngày; hở khoảng thì chụp incremental lỗi (https://www.postgresql.org/docs/current/runtime-config-wal.html, https://www.postgresql.org/docs/current/app-pgbasebackup.html).",
        },
        {
          t: "**Dựng bản full trên máy mới** — `pg_combinebackup` gộp full và mọi incremental phía sau thành một bản.",
          why: "Incremental không dùng trực tiếp được: thiếu một bản trong chuỗi thì không gộp được. PostgreSQL không tự theo dõi bản nào còn cần, nên công cụ backup của bạn phải ghi lại quan hệ cha con (https://www.postgresql.org/docs/current/continuous-archiving.html). Restore lên máy mới để còn nguyên primary làm bằng chứng.",
        },
        {
          t: "**Phát lại WAL tới mốc** — đặt `restore_command`, `recovery_target_time` và tạo file `recovery.signal`.",
          why: "Server kéo từng segment từ archive và phát lại theo thứ tự; mốc phải sau lúc base backup xong. Thiếu một segment là chuỗi dừng ở đó, vì vậy tài liệu dặn kiểm archive chạy đúng trước khi chụp bản base đầu tiên (https://www.postgresql.org/docs/current/continuous-archiving.html).",
        },
        {
          t: "**Dừng, kiểm, rồi promote** — mặc định server pause ở mốc; truy vấn kiểm xong mới promote sang timeline mới.",
          why: "`recovery_target_action` mặc định là `pause`: chọn mốc sai thì đổi mốc và phát lại, không mất gì. Muốn truy vấn kiểm lúc đang pause thì phải bật `hot_standby`; nếu tắt, `pause` hoạt động như `shutdown` và server dừng hẳn ở mốc (https://www.postgresql.org/docs/current/runtime-config-wal.html). Promote tạo timeline mới, giữ được nhánh cũ để quay lại nếu cần. File cấu hình như `postgresql.conf` không nằm trong WAL nên phải backup riêng (https://www.postgresql.org/docs/current/continuous-archiving.html).",
        },
      ],
    },
    {
      title: "Vật lý hay logic",
      table: {
        head: ["Tiêu chí", "Vật lý (pg_basebackup, snapshot ổ)", "Logic (pg_dump, mysqldump)"],
        rows: [
          {
            cells: ["Chép gì", "File dữ liệu nguyên định dạng của DB.", "Lệnh SQL hoặc row, dựng lại được trên DB trống."],
            why: "MySQL mô tả bản vật lý gồm cả file log và cấu hình; bản logic thì không (https://dev.mysql.com/doc/refman/8.4/en/backup-types.html).",
          },
          {
            cells: ["Tốc độ", "Nhanh cả lúc backup lẫn restore vì chỉ chép file.", "Chậm vì đọc qua DB và dựng lại index khi restore."],
            why: "Backup logic phải đọc từng row và đổi định dạng (https://dev.mysql.com/doc/refman/8.4/en/backup-types.html). Restore một dump PostgreSQL là `COPY` dữ liệu rồi tạo index, khoá ngoại, sau đó chạy `ANALYZE`; dùng `pg_restore -j` để chạy song song (https://www.postgresql.org/docs/current/populate.html).",
          },
          {
            cells: ["Phạm vi", "Cả cluster PostgreSQL; không chọn riêng một database hay bảng.", "Một database, một schema hoặc một bảng."],
            why: "`pg_basebackup` luôn chép cả cluster (https://www.postgresql.org/docs/current/app-pgbasebackup.html). `pg_dump` mỗi lần chỉ một database và không chứa role hay tablespace; cần thêm `pg_dumpall --globals-only` (https://www.postgresql.org/docs/current/backup-dump.html).",
          },
          {
            cells: ["Sang version khác", "Không; chỉ dùng lại trên cùng major version.", "Được; nạp vào version mới hơn hoặc kiến trúc máy khác."],
            why: "Tài liệu PostgreSQL nói backup mức file và archive WAL gắn chặt với version server, còn output `pg_dump` thường nạp được vào version mới hơn (https://www.postgresql.org/docs/current/backup-dump.html).",
          },
          {
            cells: ["Dùng cho PITR", "Có, khi ghép với WAL archive.", "Không; dump chỉ là ảnh chụp lúc bắt đầu dump."],
            why: "`pg_dump` nhất quán theo snapshot lúc bắt đầu chạy và không chặn đọc ghi, nhưng không dùng được trong continuous archiving (https://www.postgresql.org/docs/current/backup-dump.html, https://www.postgresql.org/docs/current/continuous-archiving.html).",
          },
        ],
      },
    },
    {
      title: "Full, differential hay incremental",
      table: {
        head: ["Kiểu", "Chứa gì", "Restore cần", "Đánh đổi"],
        rows: [
          ["Full", "Toàn bộ dữ liệu tại một thời điểm.", "Chỉ bản đó.", "Tốn chỗ và I/O nhất mỗi lần chụp."],
          ["Differential", "Thay đổi kể từ bản full gần nhất.", "Bản full cộng một bản differential.", "Càng xa bản full càng lớn dần."],
          {
            cells: ["Incremental", "Thay đổi kể từ bản backup gần nhất, full hay incremental.", "Bản full cộng mọi incremental theo thứ tự.", "Nhỏ nhất, nhưng hỏng một mắt xích là hỏng cả chuỗi."],
            why: "MySQL làm incremental bằng binary log, phát lại bằng `mysqlbinlog` qua client `mysql` sau khi restore bản full (https://dev.mysql.com/doc/refman/8.4/en/backup-types.html, https://dev.mysql.com/doc/refman/8.4/en/point-in-time-recovery-binlog.html). PostgreSQL từ bản 17 làm theo block (https://www.postgresql.org/docs/current/continuous-archiving.html).",
          },
        ],
      },
    },
    {
      title: "Chọn bản nào cho sự cố nào",
      table: {
        head: ["Sự cố", "Dùng", "Lưu ở đâu"],
        rows: [
          {
            cells: ["Node hỏng, cần thêm node", "Full vật lý mới nhất, không nén.", "Storage nhanh, giữ vài ngày gần nhất."],
            why: "Đây là cách xếp theo kinh nghiệm vận hành, không phải quy định của PostgreSQL. Thay node là kiểu restore hay gặp nhất và cần nhanh nhất, mà giải nén tốn thêm thời gian. Vì vậy bản phục vụ việc này thường để nguyên, và chỉ giữ vài ngày gần nhất cho đỡ tốn storage nhanh. Dùng nó đều đặn khi dựng node mới cũng là một cách test restore liên tục.",
          },
          {
            cells: ["Xoá nhầm, bug ghi sai dữ liệu", "PITR vào máy riêng, rồi chép phần đúng về.", "Storage rẻ, giữ lâu hơn thời gian phát hiện lỗi."],
            why: "Hạn giữ này suy ra từ chính loại lỗi: bug ứng dụng có khi vài tuần mới lộ ra. Nếu hạn giữ ngắn hơn thế thì lúc phát hiện, bản sạch cuối cùng đã bị xoá. Restore vào máy riêng rồi chỉ chép bảng hoặc row bị hỏng về, không quay cả DB làm mất ghi hợp lệ sau đó.",
          },
          {
            cells: ["Lên major version, đổi engine", "Dump logic.", "Tạm thời, xoá sau khi chuyển xong."],
            why: "Chỉ bản logic nạp được sang version hoặc kiến trúc khác (https://www.postgresql.org/docs/current/backup-dump.html).",
          },
          ["Audit, lưu trữ dài hạn", "Full nén, kèm hướng dẫn restore.", "Kho lạnh, khoá bất biến như ở Backup Strategy & Immutable Backup."],
        ],
      },
    },
  ],
  points: [
    {
      t: "**Kiểm bản restore bằng dữ liệu**: so số row, ID tự tăng lớn nhất và checksum bảng chỉ insert với số ghi lúc backup.",
      why: "Đây là các phép kiểm gợi ý, không phải tính năng có sẵn của DB. ID tự tăng lớn nhất cho biết bản restore tới gần mốc đến đâu. Bảng chỉ insert thì không ai sửa row cũ, nên checksum phần dữ liệu tới mốc phải khớp y nguyên. Ghi các con số này ngay lúc backup thì sau restore so được tự động; kiểm nhanh trước (DB khởi động, schema khớp), kiểm chậm sau (đếm row, checksum). Lịch và cách tự động hoá restore test đã có ở DR Drill & Backup Restore Test.",
    },
    {
      t: "**Dữ liệu restore lệch schema** — migration chạy sau mốc restore chưa có trên bản đó, còn code đang chạy thì cần.",
      why: "Suy ra từ cách restore hoạt động: bản restore mang schema đúng như tại mốc đó. Ví dụ restore về hôm qua trong khi app đã deploy bản đọc cột mới thì app lỗi hoặc ghi sai lên dữ liệu cũ. Ghi version schema vào backup và giữ migration tương thích ngược thì mới chọn mốc restore tự do được.",
    },
    {
      t: "**Snapshot ổ đĩa** là backup vật lý; chỉ an toàn khi chụp cả data lẫn WAL cùng một thời điểm.",
      why: "MySQL không tự chụp snapshot file system; việc này do LVM, ZFS hay hạ tầng cloud làm (https://dev.mysql.com/doc/refman/8.4/en/backup-types.html). Khởi động từ snapshot giống như sau một lần crash: DB phát lại WAL, nên WAL phải nằm trong snapshot. Data và WAL ở hai volume không chụp đồng thời được thì PostgreSQL khuyên dùng base backup kèm archive WAL (https://www.postgresql.org/docs/current/backup-file.html).",
    },
    {
      t: "**Không cần PITR** khi dữ liệu dựng lại được từ nguồn khác, như cache hay bảng tổng hợp từ event log.",
      why: "Archive WAL tốn chỗ, tốn băng thông và thêm một điểm làm đầy ổ nếu archive lỗi. Dữ liệu dựng lại được thì một bản dump định kỳ, hoặc không backup, là đủ; xem bước \"backup hay tái tạo\" ở Backup Strategy & Immutable Backup.",
    },
  ],
  tips: [
    "Hỏi \"backup DB thế nào\": nêu full vật lý, archive WAL cho PITR, dump logic khi đổi version, và lần restore test gần nhất.",
    "Khi bàn RPO, nói rõ nó do khoảng cách archive WAL quyết định, không do lịch chụp bản full.",
  ],
  cards: [
    [
      "Bạn có `pg_dump` đêm qua và lỗi xảy ra lúc 14:30. Restore tới 14:29 được không?",
      "Không. Dump chỉ là ảnh chụp lúc dump; cần base backup vật lý cộng WAL archive liền mạch để phát lại tới 14:29.",
    ],
    [
      "Vì sao không dùng `pg_basebackup` để lên PostgreSQL major version mới?",
      "Backup vật lý giữ định dạng file của đúng version đó. Chuyển version dùng dump logic.",
    ],
    [
      "Chuỗi gồm bản full và ba incremental, bản incremental thứ hai bị mất. Restore được tới đâu?",
      "Gộp full với incremental thứ nhất. Muốn xa hơn thì phát lại WAL archive từ đó, nếu chuỗi WAL còn liền mạch.",
    ],
  ],
});
