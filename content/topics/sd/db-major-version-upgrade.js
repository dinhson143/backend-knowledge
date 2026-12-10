BK.topic({
  id: "db-major-version-upgrade",
  track: "sd",
  section: "sd-core",
  title: "Nâng cấp major version database",
  goal: "Chọn cách nâng PostgreSQL lên major mới và cutover có đường lui",
  needs: ["replication", "live-data-migration", "online-schema-change"],
  tldr: {
    t: "Ba cách nâng major version PostgreSQL: **dump và restore** (downtime theo dung lượng), **`pg_upgrade`** (vài phút), **blue/green bằng logical replication** (vài giây). Cách nào cũng cần diễn tập và đường lui viết sẵn.",
    why: "Major version đổi định dạng lưu trữ trên đĩa, nên dữ liệu phải được chuyển chứ không chỉ thay binary như minor version. Cutover là lúc chuyển traffic sang bản mới. Ba cách khác nhau ở chỗ chuyển dữ liệu bằng gì: xuất ra SQL, viết lại metadata trên file cũ, hay nhân bản sang cụm mới đang chạy (https://www.postgresql.org/docs/current/upgrading.html).",
  },
  story: {
    problem: "Bản PostgreSQL đang chạy sắp hết hỗ trợ, nhưng dump và restore 1 TB nghĩa là ngừng ghi nhiều giờ.",
    idea: "Dựng cụm bản mới, đồng bộ bằng logical replication, rồi chỉ dừng ghi vài giây để chuyển traffic.",
    tradeoff: "Phải xử lý tay những thứ không được nhân bản: schema, sequence, large object, bảng thiếu primary key.",
  },
  diagrams: [
    {
      src: "content/svg/db-major-version-upgrade.svg",
      caption: "Cutover blue/green: dựng cụm bản mới, chép schema, đồng bộ dữ liệu qua logical replication, kiểm tra, dừng ghi cụm cũ, đặt lại sequence, trỏ endpoint sang cụm mới và giữ cụm cũ làm đường lui.",
      source: "https://www.postgresql.org/docs/current/logical-replication-restrictions.html",
    },
  ],
  table: {
    head: ["Cách", "Downtime", "Đường lui", "Hợp khi"],
    rows: [
      {
        cells: [
          "Dump và restore bằng `pg_dumpall`.",
          "Suốt lúc dump và nạp lại, tăng theo dung lượng.",
          "Cụm cũ không bị đụng tới, bật lại là xong.",
          "Database nhỏ, chịu được downtime dài.",
        ],
        why: "Có thể chạy cụm cũ và cụm mới cùng lúc trên hai port rồi nối thẳng: `pg_dumpall -p 5432 | psql -d postgres -p 5433`. Nên dùng `pg_dump` của bản mới, đọc được server từ 9.2 trở lên; backup cấp file không dùng được vì khác định dạng (https://www.postgresql.org/docs/current/upgrading.html). Cách dump hoạt động: xem Backup DB: vật lý, logic và WAL.",
      },
      {
        cells: [
          "`pg_upgrade --link` trên cùng máy.",
          "Vài phút, gần như không phụ thuộc dung lượng.",
          "Đã khởi động cụm mới thì phải khôi phục từ backup.",
          "Tự vận hành, chấp nhận vài phút ngừng.",
        ],
        why: "`--link` tạo hard link tới file dữ liệu cũ thay vì chép, nên hai thư mục dữ liệu phải cùng file system. Cụm mới ghi vào chính các file đó, vì vậy cụm cũ không còn an toàn để bật lại. `--swap` có thể còn nhanh hơn, nhưng cụm cũ bị sửa và không dùng lại được ngay khi bắt đầu chuyển file (https://www.postgresql.org/docs/current/pgupgrade.html); mode này có từ PostgreSQL 18 (https://www.postgresql.org/docs/18/release-18.html).",
      },
      {
        cells: [
          "`pg_upgrade --clone` hoặc `--copy`.",
          "Clone nhanh như link; copy tăng theo dung lượng.",
          "Cụm cũ còn nguyên, bật lại được.",
          "File system hỗ trợ reflink, hoặc đĩa đủ chỗ chép.",
        ],
        why: "Clone dùng reflink: file mới dùng chung block với file cũ tới khi một bên ghi, nên gần như tức thì mà cụm cũ không đổi. Cách này chạy được trên Linux với Btrfs hoặc XFS được tạo kèm tuỳ chọn reflink, và trên macOS với APFS; file system không hỗ trợ thì `pg_upgrade` báo lỗi. `--copy` là mặc định (https://www.postgresql.org/docs/current/pgupgrade.html).",
      },
      {
        cells: [
          "Blue/green bằng logical replication.",
          "Vài giây lúc chuyển traffic.",
          "Cụm cũ còn nguyên nhưng thiếu các ghi sau cutover.",
          "Database lớn, cần downtime gần bằng không.",
        ],
        why: "Tài liệu PostgreSQL ghi switch-over kiểu này chỉ tốn vài giây downtime (https://www.postgresql.org/docs/current/upgrading.html). Logical replication chép theo dòng chứ không theo block, nên hai đầu được khác major version; nền tảng của nó xem Replication & Failover. Cái giá là danh sách thứ không được nhân bản ở mục dưới.",
      },
    ],
  },
  sections: [
    {
      title: "Cutover blue/green bằng logical replication",
      intro: "Bảy bước khớp với số trên sơ đồ. Blue là cụm cũ đang chạy, green là cụm bản mới; chỉ bước 4 tới 6 làm app ngừng ghi.",
      flow: true,
      points: [
        {
          t: "**Dựng cụm mới, chép schema** — cài bản major mới, nạp schema bằng `pg_dump --schema-only` từ cụm cũ.",
          why: "Logical replication không chép schema và DDL, nên bảng phải có sẵn ở cụm mới trước khi nhận dữ liệu (https://www.postgresql.org/docs/current/logical-replication-restrictions.html). Từ đây tới lúc cutover, đóng băng thay đổi schema; nếu buộc phải đổi thì áp phần thêm vào cụm mới trước để replication không lỗi.",
        },
        {
          t: "**Đồng bộ dữ liệu** — tạo `PUBLICATION` ở cụm cũ và `SUBSCRIPTION` ở cụm mới; subscription chép dữ liệu ban đầu rồi nhận thay đổi liên tục.",
          why: "Bảng cần primary key hoặc replica identity, tức cột dùng để tìm dòng ở đầu nhận. Bảng thiếu nó mà nằm trong publication thì `UPDATE` và `DELETE` báo lỗi ngay ở cụm cũ, tức là ghi trên production hỏng (https://www.postgresql.org/docs/current/logical-replication-publication.html). `REPLICA IDENTITY FULL` thay thế được nhưng ghi WAL lớn hơn và đầu nhận phải so mọi cột (https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/blue-green-deployments-considerations.html).",
        },
        {
          t: "**Kiểm tra cụm mới** — chờ lag gần 0, chạy `ANALYZE`, thử truy vấn đọc của app; chưa cho ghi vào cụm mới.",
          why: "Lag đo bằng khoảng cách `pg_current_wal_lsn() - confirmed_flush_lsn` của replication slot logical ở cụm cũ. Slot là chỗ cụm cũ nhớ đầu nhận đã đọc tới đâu để giữ lại WAL. Khoảng cách bằng 0 nghĩa là đầu nhận đã bắt kịp (https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/blue-green-deployments-switching.html). Dữ liệu chép qua replication không kèm thống kê planner, nên thiếu `ANALYZE` thì truy vấn đầu tiên sau cutover dễ chọn plan tệ. Ghi vào cụm mới lúc này có thể xung đột với dòng đang được nhân bản.",
        },
        {
          t: "**Dừng ghi vào cụm cũ** — chặn ghi ở proxy hoặc pool kết nối, rồi chờ lag về đúng 0.",
          why: "Với PgBouncer, `PAUSE` đợi các kết nối tới server trả về rồi ngắt, client mới xếp hàng chờ tới `RESUME` thay vì nhận lỗi (https://www.pgbouncer.org/usage.html). Chưa dừng hẳn ghi mà đã chuyển thì các ghi cuối ở cụm cũ bị mất.",
        },
        {
          t: "**Đặt lại sequence** — đặt mỗi sequence trên cụm mới cao hơn giá trị cuối ở cụm cũ, ví dụ bằng `setval`.",
          why: "Dữ liệu cột `serial` hay identity được nhân bản nhưng chính sequence thì không, nên cụm mới cấp lại id đã dùng và gây trùng primary key. `ALTER SUBSCRIPTION ... REFRESH SEQUENCES` chỉ dùng được khi bên gửi chạy PostgreSQL 19 trở lên, nên khi nâng từ 18 thì phải tự chép giá trị (https://www.postgresql.org/docs/current/logical-replication-restrictions.html).",
        },
        {
          t: "**Chuyển traffic** — trỏ endpoint sang cụm mới, bỏ subscription, rồi mở ghi.",
          why: "App chỉ nên biết một tên: DNS, proxy hoặc PgBouncer. Với PgBouncer, đổi host trong `pgbouncer.ini`, `RELOAD` rồi `RESUME`; kết nối mới đi tới host mới (https://www.pgbouncer.org/usage.html). Dùng DNS thì TTL phải ngắn, nếu không app vẫn ghi vào cụm cũ.",
        },
        {
          t: "**Giữ cụm cũ làm đường lui** — để cụm cũ chỉ đọc một thời gian, không xoá ngay.",
          why: "Cụm cũ còn nguyên dữ liệu tới lúc cutover nhưng không có các ghi mới sau đó. Quay lui sau khi đã mở ghi nghĩa là chép lại phần ghi mới hoặc chấp nhận mất, nên quyết định quay lui phải nằm trong một cửa sổ ngắn đã thống nhất trước.",
        },
      ],
    },
    {
      title: "Những gì logical replication không mang sang",
      intro: "Mỗi dòng là một thứ phải xử lý tay trước hoặc trong lúc cutover.",
      table: {
        head: ["Thứ bị thiếu", "Hậu quả nếu bỏ qua", "Cách xử lý"],
        rows: [
          {
            cells: ["Schema và DDL.", "Đổi schema ở cụm cũ làm replication báo lỗi.", "Đóng băng DDL trong thời gian đồng bộ."],
            why: "Dữ liệu mới không khớp bảng ở đầu nhận thì replication dừng tới khi schema được sửa (https://www.postgresql.org/docs/current/logical-replication-restrictions.html). Trên RDS, DDL hoặc lệnh `GRANT` ở blue đưa green về trạng thái Replication degraded, phải xoá rồi dựng lại (https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/blue-green-deployments-considerations.html).",
          },
          {
            cells: ["Giá trị sequence.", "Cụm mới cấp lại id đã dùng, insert lỗi trùng khoá chính.", "Chép giá trị sequence ngay sau khi dừng ghi."],
            why: "Sequence ở đầu nhận giữ giá trị lần đồng bộ cuối. Có thể chép bằng `pg_dump`, `REFRESH SEQUENCES` khi bên gửi từ 19, hoặc lấy giá trị đủ cao từ chính bảng (https://www.postgresql.org/docs/current/logical-replication-restrictions.html).",
          },
          {
            cells: ["Large object: dữ liệu lớn lưu riêng trong `pg_largeobject`.", "Dữ liệu lưu bằng large object không sang cụm mới.", "Chuyển sang cột `bytea` hoặc object storage trước."],
            why: "Tài liệu PostgreSQL ghi rằng không có cách khắc phục nào ngoài chuyển dữ liệu vào bảng thường (https://www.postgresql.org/docs/current/logical-replication-restrictions.html).",
          },
          {
            cells: ["Bảng không có primary key.", "`UPDATE` và `DELETE` trên bảng đó báo lỗi ngay ở cụm cũ.", "Thêm primary key, hoặc đặt `REPLICA IDENTITY FULL`."],
            why: "Đầu nhận cần biết dòng nào để sửa, nên cụm cũ từ chối ghi mà nó không nhận diện được; `INSERT` vẫn chạy (https://www.postgresql.org/docs/current/logical-replication-publication.html). `FULL` dùng cả dòng làm định danh nên chậm hơn, và không dùng được với cột kiểu như `point` không có operator class B-tree hay hash (https://www.postgresql.org/docs/current/logical-replication-restrictions.html).",
          },
          {
            cells: ["Materialized view, view, foreign table.", "Không sang cụm mới, vì publication chỉ nhận bảng.", "Tạo theo schema rồi `REFRESH MATERIALIZED VIEW` sau cutover."],
            why: "Publication chỉ nhận bảng, kể cả bảng partition; thêm loại quan hệ khác thì báo lỗi (https://www.postgresql.org/docs/current/logical-replication-restrictions.html). RDS còn bỏ qua bảng unlogged (https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/blue-green-deployments-considerations.html).",
          },
        ],
      },
    },
    {
      title: "Nâng tại chỗ bằng pg_upgrade",
      intro: "Dùng khi tự vận hành và chấp nhận vài phút ngừng. Các bước theo tài liệu `pg_upgrade`.",
      flow: true,
      points: [
        {
          t: "**Cài binary và extension bản mới** — cài file thư viện của extension cho bản mới, nhưng không chạy `CREATE EXTENSION`.",
          why: "`pg_upgrade` chép định nghĩa extension từ cụm cũ, chạy `CREATE EXTENSION` sẽ tạo trùng. Nếu extension có bản cập nhật, công cụ báo ra và sinh script để chạy sau (https://www.postgresql.org/docs/current/pgupgrade.html).",
        },
        {
          t: "**Chạy thử bằng `--check`** — chạy kèm đúng mode định dùng như `--link`, khi cụm cũ vẫn đang phục vụ.",
          why: "`--check` chỉ kiểm tra, không đổi gì, và liệt kê việc phải làm tay sau khi nâng. Thêm cờ mode để chạy cả kiểm tra riêng của mode đó, ví dụ hai thư mục có cùng file system không (https://www.postgresql.org/docs/current/pgupgrade.html).",
        },
        {
          t: "**Dừng cụm cũ, chạy `pg_upgrade`** — có backup mới trước, vì với `--link` backup là đường lui duy nhất.",
          why: "Nếu `pg_upgrade` dừng trước bước link, hoặc cụm mới chưa khởi động, cụm cũ vẫn bật lại được. Cụm mới đã khởi động thì cụm cũ không còn an toàn và phải khôi phục từ backup (https://www.postgresql.org/docs/current/pgupgrade.html).",
        },
        {
          t: "**Nâng standby khi server còn tắt** — với `--link`, chạy `rsync --hard-links` từ primary sang standby; mode khác thì dựng lại standby.",
          why: "Physical replication không chạy giữa hai major version, nên standby phải lên cùng bản. Tài liệu yêu cầu chưa khởi động server nào, và kiểm tra standby đã bắt kịp bằng `pg_controldata` trước khi rsync (https://www.postgresql.org/docs/current/pgupgrade.html). Replication slot logical chỉ được chuyển sang khi cụm cũ từ 17 trở lên (https://www.postgresql.org/docs/current/logical-replication-upgrade.html).",
        },
        {
          t: "**Khởi động, bù thống kê planner** — khởi động cụm mới rồi chạy `vacuumdb --all --analyze-in-stages --missing-stats-only`.",
          why: "Ở PostgreSQL 18, `pg_upgrade` chuyển phần lớn thống kê planner nhưng chưa chuyển extended statistics. Đó là thống kê tương quan giữa nhiều cột do người dùng tạo (https://www.postgresql.org/docs/18/release-18.html). `--analyze-in-stages` chạy nhiều vòng, các vòng đầu chỉ lấy thống kê thô để planner có số liệu sớm. `--missing-stats-only` giới hạn việc phân tích vào phần còn thiếu, kể cả extended statistics, nên thống kê tốt đã chuyển sang không bị bản thô đó ghi đè (https://www.postgresql.org/docs/current/app-vacuumdb.html).",
        },
      ],
    },
    {
      title: "Trên RDS: Blue/Green Deployments",
      intro: "RDS làm sẵn quy trình blue/green ở trên. Các điểm dưới đây quyết định cutover có chạy được không.",
      points: [
        {
          t: "**Nâng major dùng logical replication** — RDS for PostgreSQL chuyển sang logical khi green chạy major cao hơn blue.",
          why: "Cùng major thì dùng physical replication. Nâng major cần blue từ 11.21, 12.16, 13.12, 14.9, 15.4 hoặc 16.1 trở lên (https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/blue-green-deployments-replication-type.html). Phần lớn giới hạn ở bảng trên vẫn áp dụng, nhưng RDS tự nâng sequence ở green lúc switchover và chép sẵn large object có từ trước. Large object tạo mới trong lúc chạy thì vẫn chặn switchover (https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/blue-green-deployments-considerations.html).",
        },
        {
          t: "**Switchover có guardrail và timeout** — RDS kiểm tra replication, lag và DDL rồi mới chuyển; quá timeout thì tự hoàn tác.",
          why: "Timeout đặt được từ 30 tới 3.600 giây, mặc định 300. Trong switchover, RDS dừng ghi và ngắt kết nối ở cả hai môi trường, chờ green bắt kịp, đổi tên và endpoint, rồi mở ghi (https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/blue-green-deployments-switching.html). Downtime thường dưới một phút, có thể lâu hơn tuỳ tải (https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/blue-green-deployments-overview.html).",
        },
        {
          t: "**Green có thể không đuổi kịp** — apply worker (worker áp thay đổi vào bảng) ở green chỉ chạy một thread, nên tải ghi cao làm lag tăng dần.",
          why: "Mỗi database cần một slot logical, nhiều database thì tốn thêm tài nguyên. Với tải ghi cao liên tục, AWS gợi ý xem AWS DMS thay thế (https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/blue-green-deployments-considerations.html).",
        },
        {
          t: "**Point-in-time recovery bắt đầu lại** — instance mới chỉ khôi phục được tới lúc tạo green, không về trước đó.",
          why: "Blue đổi tên thành `-old1`, chỉ đọc, vẫn giữ lịch sử PITR riêng; muốn khôi phục về trước switchover thì giữ blue đủ lâu (https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/blue-green-deployments-considerations.html). TTL của DNS cache phía app nên ≤ 5 giây, nếu không app vẫn ghi vào blue (https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/blue-green-deployments-switching.html). Failover Multi-AZ trong vận hành thường ngày: xem RDS & Aurora: Multi-AZ và failover.",
        },
      ],
    },
    {
      title: "Checklist trước ngày nâng",
      points: [
        {
          t: "**Đọc mọi release notes** — đọc mục Migration của bản đích và mọi major ở giữa bị nhảy qua.",
          why: "Nâng thẳng từ 15 lên 19 được, không cần qua 16, 17, 18, nhưng thay đổi không tương thích của từng bản ở giữa vẫn áp dụng (https://www.postgresql.org/docs/current/upgrading.html).",
        },
        {
          t: "**Thử app trên bản mới** — chạy test của app, driver, ORM và các công cụ đọc system catalog trên cụm bản mới.",
          why: "Tài liệu nâng cấp liệt kê các nhóm thay đổi cần soát: quản trị, SQL, API thư viện client, system catalog và C API của server (https://www.postgresql.org/docs/current/upgrading.html). Công cụ giám sát hay đọc catalog trực tiếp nên dễ hỏng nhất.",
        },
        {
          t: "**Diễn tập trên bản sao production** — chạy đủ quy trình trên bản sao để đo thời gian và so plan truy vấn chính.",
          why: "Chỉ diễn tập mới cho con số downtime thật và lộ ra extension thiếu, bảng thiếu primary key hay sequence quên chép. `pg_upgrade --check` bắt lỗi tương thích, không đo được thời gian chạy.",
        },
        {
          t: "**Viết sẵn điều kiện quay lui** — metric nào xấu thì lui, lui tới khi nào, và mất gì nếu lui sau khi mở ghi.",
          why: "Lúc sự cố không phải lúc tranh luận. Cách ra quyết định và phê duyệt thay đổi rủi ro: xem Change management trong vận hành.",
        },
      ],
    },
  ],
  tips: [
    {
      t: "Hỏi nâng Postgres 1 TB gần như không downtime: trả lời blue/green bằng logical replication, kèm sequence, DDL và bảng thiếu primary key.",
      why: "Ba điểm này cho thấy bạn đã làm thật: cutover lỗi thường vì sequence trùng hoặc replication dừng do ai đó đổi schema giữa chừng.",
    },
    {
      t: "Nâng major là việc định kỳ: mỗi major chỉ được hỗ trợ 5 năm, nên lên lịch trước khi bản đang chạy hết hạn.",
      why: "PostgreSQL ra một major mỗi năm và vá mỗi major 5 năm; ví dụ PostgreSQL 14 hết hỗ trợ ngày 12/11/2026, PostgreSQL 15 ngày 11/11/2027 (https://www.postgresql.org/support/versioning/). Minor version thì chỉ thay binary, nên luôn chạy minor mới nhất.",
    },
  ],
  cards: [
    [
      "Vì sao sau cutover blue/green, insert đầu tiên báo trùng khoá chính?",
      "Logical replication không chép giá trị sequence, nên cụm mới cấp lại id cũ. Phải đặt lại sequence cao hơn cụm cũ trước khi mở ghi.",
    ],
    [
      "`pg_upgrade --link` khác `--clone` ở đường lui thế nào?",
      "Với `--link`, khởi động cụm mới xong thì cụm cũ không an toàn, phải khôi phục từ backup. `--clone` để cụm cũ nguyên vẹn, bật lại được.",
    ],
    [
      "Vì sao không nâng major bằng streaming replica rồi failover?",
      "Physical replication chép block theo định dạng trên đĩa, mà định dạng đổi giữa các major. Muốn hai đầu khác major phải dùng logical replication.",
    ],
  ],
});
