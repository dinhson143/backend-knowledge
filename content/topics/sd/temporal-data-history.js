BK.topic({
  id: "temporal-data-history",
  track: "sd",
  section: "sd-deep",
  title: "Dữ liệu theo thời gian & lịch sử",
  goal: "Lưu và truy vấn trạng thái quá khứ bằng system time, application time và bảng history",
  needs: ["data-modeling", "db-mvcc", "indexing"],
  tldr: {
    t: "Lịch sử có hai trục: **system time** là lúc database ghi nhận dòng, **application time** là lúc sự thật có hiệu lực ngoài đời. Mỗi phiên bản giữ một khoảng `[from, to)`, không chồng lên nhau.",
    why: "Bảng chỉ giữ giá trị hiện tại thì không trả lời được \"hôm 1/6 khách trả giá nào\" hay \"báo cáo tháng trước đã thấy gì\". PostgreSQL gọi bảng có cả hai trục là bitemporal (https://www.postgresql.org/docs/current/ddl-temporal-tables.html).",
  },
  story: {
    problem: "Khách khiếu nại hoá đơn tháng 6, nhưng bảng giá đã bị UPDATE đè nên không ai biết lúc đó giá bao nhiêu.",
    idea: "Không ghi đè: mỗi thay đổi thành một phiên bản có khoảng thời gian, query chọn phiên bản đúng thời điểm.",
    tradeoff: "Bảng history lớn dần theo số lần sửa, nên phải có index theo khoảng và chính sách retention.",
  },
  diagrams: [
    {
      src: "content/svg/temporal-data-history.svg",
      caption: "Một UPDATE trên bảng system-versioned: bản cũ sang bảng history, query AS OF gộp hai bảng, task nền xoá history quá hạn.",
      source: "https://learn.microsoft.com/en-us/sql/relational-databases/tables/temporal/overview",
    },
  ],
  sections: [
    {
      title: "Hai trục thời gian",
      intro: "Hai trục trả lời hai câu hỏi khác nhau. Nhầm hai trục là lỗi thiết kế hay gặp khi lưu dữ liệu lịch sử.",
      table: {
        head: ["Trục", "Trả lời câu hỏi", "Ai đặt mốc", "Ví dụ"],
        rows: [
          {
            cells: ["System time", "Database đã lưu gì vào lúc t?", "Database tự đặt, ứng dụng không sửa được.", "Audit, khôi phục sau khi sửa nhầm."],
            why: "PostgreSQL định nghĩa system time là lịch sử của chính database: lúc dòng được insert, update, delete (https://www.postgresql.org/docs/current/ddl-temporal-tables.html). SQL Server gọi bảng có trục này là system-versioned temporal table.",
          },
          {
            cells: ["Application time", "Ngoài đời, điều gì đúng vào lúc t?", "Ứng dụng ghi theo nghiệp vụ.", "Giá có hiệu lực, hợp đồng, hạn bảo hiểm."],
            why: "Còn gọi là valid time. Ứng dụng được ghi khoảng trong quá khứ hoặc tương lai, ví dụ giá mới có hiệu lực từ tháng sau, hay sửa hồi tố một hợp đồng.",
          },
          {
            cells: ["Bitemporal", "Vào lúc t2, ta tin điều gì đúng ở lúc t1?", "Cả hai cùng lúc.", "Báo cáo cũ đã thấy gì trước lần sửa hồi tố."],
            why: "MariaDB cho một bảng khai báo cả `PERIOD FOR system_time` và một application-time period (https://mariadb.com/docs/server/reference/sql-structure/temporal-tables/bitemporal-tables). Chỉ cần khi phải tái hiện đúng quyết định đã đưa ra trên dữ liệu cũ, vì query và index phức tạp hơn hẳn.",
          },
        ],
      },
    },
    {
      title: "Một UPDATE trên bảng system-versioned",
      intro: "SQL Server có sẵn system time. Năm bước dưới đây khớp với sơ đồ; PostgreSQL chưa có tính năng này nên phải tự làm bằng trigger.",
      flow: true,
      points: [
        {
          t: "**Ứng dụng ghi như thường** — `UPDATE` hay `DELETE` vào bảng hiện hành, không đụng hai cột `ValidFrom`, `ValidTo`.",
          why: "Hai cột period kiểu `datetime2` khai báo `GENERATED ALWAYS AS ROW START/END`, nên engine điền giá trị (https://learn.microsoft.com/en-us/sql/relational-databases/tables/temporal/overview). Có thể khai báo `HIDDEN` để `SELECT *` không trả hai cột này.",
        },
        {
          t: "**Chép bản cũ sang history** — engine đưa phiên bản trước vào bảng history và đặt `ValidTo` bằng lúc transaction bắt đầu.",
          why: "Bảng history có schema giống hệt bảng hiện hành. Mọi lệnh sửa đều thêm một dòng history, kể cả khi không cột nào đổi giá trị (https://learn.microsoft.com/en-us/sql/relational-databases/tables/temporal/overview).",
        },
        {
          t: "**Dòng hiện hành mở khoảng mới** — `ValidFrom` bằng lúc transaction bắt đầu theo UTC, `ValidTo` là `9999-12-31`.",
          why: "Mốc lấy từ lúc transaction bắt đầu, không phải lúc commit, nên mọi dòng trong một transaction có cùng mốc. Sửa cùng một dòng nhiều lần trong một transaction sinh dòng có khoảng rỗng, và `FOR SYSTEM_TIME` bỏ qua các dòng đó.",
        },
        {
          t: "**Đọc theo thời điểm** — `FOR SYSTEM_TIME AS OF t` gộp hai bảng và giữ dòng có `ValidFrom <= t < ValidTo`.",
          why: "Còn có `FROM ... TO`, `BETWEEN ... AND`, `CONTAINED IN` và `ALL`; chúng khác nhau ở chỗ có lấy dòng nằm đúng biên khoảng hay không (https://learn.microsoft.com/en-us/sql/relational-databases/tables/temporal/overview). Mệnh đề này dùng được qua JOIN và view.",
        },
        {
          t: "**Dọn history quá hạn** — đặt `HISTORY_RETENTION_PERIOD`; task nền xoá dòng có `ValidTo` cũ hơn hạn đó.",
          why: "Với clustered index rowstore, task xoá theo lô tối đa 10.000 dòng; với clustered columnstore, task xoá nguyên row group một lần. Thứ tự xoá không được bảo đảm (https://learn.microsoft.com/en-us/sql/relational-databases/tables/temporal/manage-retention). Không đặt thì mặc định là `INFINITE`.",
        },
      ],
    },
    {
      title: "Application time trong PostgreSQL",
      intro: "Từ PostgreSQL 18, khoá chính, UNIQUE và khoá ngoại hiểu được cột kiểu range, nên database tự chặn hai phiên bản chồng nhau.",
      code: {
        lang: "sql",
        lines: [
          ["CREATE EXTENSION btree_gist;", "Cần vì product_no là integer, không phải range."],
          "CREATE TABLE products (",
          "  product_no integer,",
          "  price      numeric,",
          ["  valid_at   daterange,", "Khoảng nửa mở [from, to): gồm ngày đầu, không gồm ngày cuối."],
          ["  PRIMARY KEY (product_no, valid_at WITHOUT OVERLAPS)", "Cùng product_no được nhiều dòng nếu khoảng không chồng nhau."],
          ");",
          "",
          "INSERT INTO products VALUES",
          "  (5, 5.00, '[2020-01-01,2022-01-01)'),",
          ["  (5, 8.00, '[2022-01-01,)');", "Không có cận trên: đúng tới khi có phiên bản mới."],
          "",
          "CREATE TABLE variants (",
          "  id         integer,",
          "  product_no integer,",
          "  valid_at   daterange,",
          "  PRIMARY KEY (id, valid_at WITHOUT OVERLAPS),",
          ["  FOREIGN KEY (product_no, PERIOD valid_at)", "Sản phẩm phải tồn tại trong suốt khoảng của variant."],
          "    REFERENCES products (product_no, PERIOD valid_at)",
          ");",
          "",
          ["SELECT price FROM products", "Giá có hiệu lực ngày 2021-06-01: 5.00."],
          "WHERE product_no = 5 AND valid_at @> DATE '2021-06-01';",
        ],
      },
      points: [
        {
          t: "**`WITHOUT OVERLAPS` là exclusion constraint** — `UNIQUE (id, valid_at WITHOUT OVERLAPS)` chạy như `EXCLUDE USING GIST (id WITH =, valid_at WITH &&)`.",
          why: "Constraint tự tạo index GiST thay cho B-tree. Cột thời gian phải là range hoặc multirange và không được rỗng (https://www.postgresql.org/docs/current/sql-createtable.html). Cột còn lại kiểu thường như integer thì cần extension `btree_gist`.",
        },
        {
          t: "**Khoá ngoại temporal chỉ có `NO ACTION`** — không có `CASCADE`, `SET NULL` hay `RESTRICT`.",
          why: "Bảng được tham chiếu phải có khoá chính hoặc UNIQUE khai báo `WITHOUT OVERLAPS`. Nhiều dòng của bảng đó được gộp lại để phủ khoảng của dòng tham chiếu (https://www.postgresql.org/docs/current/ddl-temporal-tables.html).",
        },
        {
          t: "**Sửa một đoạn khoảng** — phải tự tách dòng; tài liệu PostgreSQL 19 chưa có `UPDATE ... FOR PORTION OF`.",
          why: "Đổi giá cho riêng tháng 3 của một khoảng cả năm nghĩa là cắt một dòng thành ba trong cùng transaction (https://www.postgresql.org/docs/current/sql-update.html). MariaDB có sẵn `UPDATE ... FOR PORTION OF`, tự thu ngắn hoặc tách dòng (https://mariadb.com/docs/server/reference/sql-structure/temporal-tables/application-time-periods).",
        },
        {
          t: "**System time trong PostgreSQL** — chưa có sẵn; tài liệu gợi ý giả lập bằng trigger hoặc dùng extension bên ngoài.",
          why: "Tài liệu chỉ nêu hướng giả lập (https://www.postgresql.org/docs/current/ddl-temporal-tables.html); cách thường làm là trigger `BEFORE UPDATE OR DELETE` chép dòng cũ sang bảng history và đóng khoảng của nó. Trigger chạy trong cùng transaction nên history không lệch với dữ liệu, nhưng mỗi lần ghi tốn thêm một insert.",
        },
      ],
    },
    {
      title: "Chọn cách giữ lịch sử",
      table: {
        head: ["Cách", "Lịch sử nằm ở đâu", "Hỏi trạng thái lúc t", "Chọn khi"],
        rows: [
          {
            cells: ["Bảng history + trigger", "Bảng riêng, trigger chép dòng cũ.", "Tự UNION bảng hiện hành với history.", "PostgreSQL hoặc engine không có system versioning."],
            why: "Ứng dụng không phải đổi code ghi. Trigger phải cài đúng cho mọi bảng và mọi lần đổi schema, nếu không history thiếu cột.",
          },
          {
            cells: ["Bảng system-versioned", "Bảng history do engine quản lý.", "`FOR SYSTEM_TIME AS OF` có sẵn.", "SQL Server, Azure SQL, MariaDB và cần audit hoặc time travel."],
            why: "Engine bảo đảm mốc thời gian và schema hai bảng khớp nhau (https://learn.microsoft.com/en-us/sql/relational-databases/tables/temporal/overview). Chỉ có system time; giá có hiệu lực tương lai vẫn cần cột application time riêng.",
          },
          {
            cells: ["Cột khoảng hiệu lực", "Mỗi phiên bản nghiệp vụ là một dòng.", "Lọc `valid_at @> t`.", "Giá, hợp đồng, lương có ngày hiệu lực."],
            why: "Đây là application time, ứng dụng ghi trước được thay đổi tương lai. Hai khoảng chồng nhau là bug hay gặp, nên dùng `WITHOUT OVERLAPS` thay vì kiểm tra ở code.",
          },
          {
            cells: ["Event sourcing", "Chuỗi event là nguồn sự thật.", "Phát lại event tới lúc t.", "Domain cần biết vì sao trạng thái đổi."],
            why: "Mạnh nhất nhưng đổi cả cách ghi và đọc; xem topic Event Sourcing chuyên sâu. Phát lại toàn bộ chuỗi để hỏi lúc t chậm, nên cần snapshot.",
          },
          {
            cells: ["SCD type 2", "Dimension trong warehouse.", "JOIN fact theo surrogate key.", "Báo cáo analytics, nạp theo lô."],
            why: "Cùng ý tưởng đóng dòng cũ, mở dòng mới nhưng cho warehouse; xem topic Star schema & Dimensional Modeling.",
          },
        ],
      },
    },
    {
      title: "Index và độ lớn của history",
      points: [
        {
          t: "**Index GiST trên cột range** — tăng tốc `&&` (chồng nhau) và `@>` (chứa thời điểm); B-tree chỉ hợp với so bằng.",
          why: "GiST và SP-GiST hỗ trợ các toán tử `=`, `&&`, `<@`, `@>`, `<<`, `>>`, `-|-`, `&<`, `&>`. B-tree trên range chủ yếu để sắp xếp nội bộ (https://www.postgresql.org/docs/current/rangetypes.html). Cách chọn index chung xem topic Database Indexing.",
        },
        {
          t: "**History phình theo số lần sửa** — bảng hay update hoặc giữ lâu thì history lớn hơn bảng hiện hành nhiều lần.",
          why: "Theo Microsoft, history lớn vừa tốn chỗ vừa làm chậm mọi query temporal, nên retention phải được thiết kế cùng bảng (https://learn.microsoft.com/en-us/sql/relational-databases/tables/temporal/manage-retention). Cách xoá ở quy mô lớn xem topic Retention & Deletion quy mô lớn.",
        },
        {
          t: "**Chia history theo `ValidTo`** — partition theo tháng rồi bỏ partition cũ nhất, thay vì `DELETE` từng dòng.",
          why: "SQL Server cho switch partition ra khỏi history khi system versioning vẫn bật, nên không cần maintenance window. Index clustered của history phải chứa `ValidTo` để khớp partition. Phía PostgreSQL xem topic Partitioning bảng trong PostgreSQL.",
        },
        {
          t: "**Restore làm tắt retention** — sau point-in-time restore, SQL Server tắt cờ retention cấp database.",
          why: "Cờ `is_temporal_history_retention_enabled` thành `OFF` để người vận hành xem được dòng cũ trước khi bị xoá; quên bật lại thì history phình mãi (https://learn.microsoft.com/en-us/sql/relational-databases/tables/temporal/manage-retention).",
        },
      ],
    },
    {
      title: "Bẫy hay gặp",
      points: [
        {
          t: "**Kiểm tra chồng khoảng ở code** — hai request đồng thời cùng thấy \"không trùng\" rồi cùng insert.",
          why: "Kiểm tra rồi insert là hai bước tách rời, nên không có khoá nào chặn request thứ hai. Exclusion constraint hoặc `WITHOUT OVERLAPS` kiểm tra trong index, nên insert thứ hai bị từ chối.",
        },
        {
          t: "**Khoảng đóng hai đầu** — `[from, to]` làm ngày chuyển giao thuộc cả hai phiên bản.",
          why: "Range nửa mở `[from, to)` gồm điểm đầu, không gồm điểm cuối, nên hai khoảng liền nhau phủ kín mà không chồng (https://www.postgresql.org/docs/current/ddl-temporal-tables.html).",
        },
        {
          t: "**Dùng system time cho nghiệp vụ** — sửa hồi tố giá tháng trước không đổi được mốc system time.",
          why: "System time do database đặt bằng lúc transaction bắt đầu, nên chỉ cho biết lúc ghi. Ngày có hiệu lực của nghiệp vụ phải là cột application time riêng.",
        },
        {
          t: "**History giữ dữ liệu cá nhân** — xoá user ở bảng hiện hành không xoá bản cũ trong history.",
          why: "DELETE chỉ chuyển dòng sang history. Yêu cầu xoá dữ liệu phải tính cả history và backup; xem topic Retention & Deletion quy mô lớn.",
        },
      ],
    },
  ],
  tips: [
    "Nghe \"giá tại thời điểm\", \"hợp đồng có hiệu lực\" hay \"tái hiện báo cáo cũ\" thì hỏi ngay cần trục thời gian nào.",
    {
      t: "Vẽ bảng có `valid_at` dạng range kèm `WITHOUT OVERLAPS`, rồi nói history phình và retention xử lý ra sao.",
      why: "Người phỏng vấn thường hỏi tiếp \"hai request cùng sửa giá thì sao\" và \"giữ lịch sử bao lâu\".",
    },
  ],
  cards: [
    [
      "System time khác application time thế nào?",
      "System time là lúc database ghi nhận, do database đặt. Application time là lúc sự thật có hiệu lực ngoài đời, do ứng dụng ghi và sửa hồi tố được.",
    ],
    [
      "Làm sao chặn hai giá chồng ngày cho cùng một sản phẩm?",
      "Dùng `PRIMARY KEY (product_no, valid_at WITHOUT OVERLAPS)` từ PostgreSQL 18, hoặc exclusion constraint với `&&`; database chặn cả khi hai request đồng thời.",
    ],
    [
      "`FOR SYSTEM_TIME AS OF t` trả dòng nào?",
      "Gộp bảng hiện hành với history, giữ phiên bản có `ValidFrom <= t` và `ValidTo > t`.",
    ],
  ],
});
