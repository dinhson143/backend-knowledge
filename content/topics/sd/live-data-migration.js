BK.topic({
  id: "live-data-migration",
  track: "sd",
  section: "sd-core",
  title: "Migrate dữ liệu sang kho mới",
  goal: "Chuyển dữ liệu đang phục vụ sang kho mới bằng backfill, CDC, kiểm khớp và cutover",
  needs: ["replication", "sharding"],
  tldr: {
    t: "Đổi kho khi hệ thống vẫn chạy: copy nền dữ liệu cũ, **CDC** đuổi theo thay đổi mới, **kiểm khớp** hai bên, rồi **cutover** và giữ đường quay lại.",
    why: "AWS DMS gọi kiểu này là full load cộng CDC: chuyển dữ liệu có sẵn rồi áp thay đổi đọc từ transaction log của nguồn (https://docs.aws.amazon.com/dms/latest/userguide/CHAP_Task.CDC.html). Vitess MoveTables chạy cùng chuỗi: copy, replicate, VDiff, rồi SwitchTraffic kèm luồng ngược để quay lại không mất dữ liệu (https://vitess.io/docs/user-guides/migration/move-tables/).",
  },
  story: {
    problem: "Bảng 2 TB phải rời PostgreSQL sang kho khác; dừng ghi vài giờ để dump và nạp là không chấp nhận được.",
    idea: "Cho kho mới đuổi theo kho cũ khi kho cũ vẫn phục vụ, chỉ đổi đích khi hai bên khớp.",
    tradeoff: "Chạy song song hai kho nhiều ngày, tốn tài nguyên kiểm khớp và cần đường rollback.",
  },
  diagrams: [
    {
      src: "content/svg/live-data-migration-phases.svg",
      caption: "Bảy bước chuyển kho khi vẫn phục vụ: CDC mở trước, backfill, bắt kịp, kiểm khớp, mirror, cutover có replication ngược, rồi dọn dẹp.",
      source: "https://vitess.io/docs/user-guides/migration/move-tables/",
    },
  ],
  sections: [
    {
      title: "Các bước chuyển kho",
      intro: "Mỗi bước rollback được bằng cách quay về kho cũ, tới khi xoá nguồn.",
      flow: true,
      points: [
        {
          t: "**Mở luồng CDC trước** — ghi lại điểm bắt đầu trong log của nguồn trước khi copy.",
          why: "DMS chỉ bắt transaction bắt đầu sau điểm CDC đã chọn; với Oracle, transaction mở trước điểm đó mà commit sau sẽ bị bỏ sót (https://docs.aws.amazon.com/dms/latest/userguide/CHAP_Task.CDC.html). Mở CDC trước khi copy nên mọi thay đổi trong lúc copy đều còn trong luồng.",
        },
        {
          t: "**Backfill** — copy dữ liệu có sẵn sang đích theo lô, chưa đổi đường đọc ghi của app.",
          why: "Trong MoveTables, routing rule vẫn giữ mọi query ở bảng nguồn nên app không thấy gì đổi; copy bảng lớn có thể mất hàng giờ tới hàng ngày (https://vitess.io/docs/user-guides/migration/move-tables/).",
        },
        {
          t: "**Áp CDC tới khi bắt kịp** — phát lại thay đổi từ điểm đã ghi, theo dõi lag tới gần 0.",
          why: "Thay đổi áp lên đích phải idempotent, vì backfill có thể đã chép bản mới hơn bản trong log. DMS ghi rằng CDC không phải replication thời gian thực và lag có thể lên vài phút hoặc hơn (https://docs.aws.amazon.com/dms/latest/userguide/CHAP_Task.CDC.html).",
        },
        {
          t: "**Kiểm khớp** — so từng dòng nguồn với đích theo primary key, sửa phần lệch.",
          why: "DMS validation so mỗi dòng nguồn với dòng tương ứng ở đích, cần primary key hoặc unique index, và tốn thêm tài nguyên ở cả hai bên. Dòng bị sửa liên tục không so được; app ghi thẳng vào đích làm kết quả báo không chính xác (https://docs.aws.amazon.com/dms/latest/userguide/CHAP_Validating.html). Vitess dùng `VDiff` cho bước này.",
        },
        {
          t: "**Mirror traffic** — gửi bản sao một phần query sang đích, chỉ trả kết quả của nguồn.",
          why: "MoveTables `MirrorTraffic` cho đo hiệu năng đích dưới tải thật mà người dùng không nhận kết quả của đích; tăng tỷ lệ dần vì mirror thêm tải lên VTGate (https://vitess.io/docs/user-guides/migration/move-tables/).",
        },
        {
          t: "**Cutover** — chuyển đọc và ghi sang đích, mở replication ngược từ đích về nguồn.",
          why: "`SwitchTraffic` của Vitess tự tạo luồng ngược `<workflow>_reverse`, nên `ReverseTraffic` quay lại được mà không mất dữ liệu; có thể tách đọc replica và ghi bằng `--tablet-types` (https://vitess.io/docs/user-guides/migration/move-tables/).",
        },
        {
          t: "**Dọn dẹp** — hết thời gian theo dõi mới tắt luồng ngược và xoá dữ liệu nguồn.",
          why: "`Complete` của MoveTables xoá routing rule, xoá bảng nguồn và dọn luồng ngược; nó báo lỗi nếu traffic chưa chuyển hết (https://vitess.io/docs/user-guides/migration/move-tables/). Sau bước này không còn rollback.",
        },
      ],
    },
    {
      title: "Giữ hai kho đồng bộ bằng cách nào",
      table: {
        head: ["Cách", "Làm thế nào", "Rủi ro", "Chọn khi"],
        rows: [
          {
            cells: ["CDC từ log", "Đọc transaction log của nguồn, áp sang đích.", "Lag; nguồn phải giữ log đủ lâu.", "Mặc định khi nguồn có log đọc được."],
            why: "DMS đọc binlog dạng row của MySQL, logical replication slot của PostgreSQL. Với RDS, AWS khuyên giữ log thay đổi đủ lâu, thường 24 giờ là đủ (https://docs.aws.amazon.com/dms/latest/userguide/CHAP_Task.CDC.html).",
          },
          {
            cells: ["Dual-write ở app", "App ghi nguồn rồi ghi đích trong cùng request.", "Một bên lỗi là hai kho lệch vĩnh viễn.", "Kho nguồn không có log, hoặc đổi mô hình dữ liệu."],
            why: "Hai lần ghi vào hai kho không nằm trong một transaction, nên process chết giữa chừng để lại một bên có và bên kia không. Vẫn cần backfill và kiểm khớp để bắt phần lệch. Cùng lý do Outbox tồn tại: xem Outbox & CDC.",
          },
          {
            cells: ["Dừng ghi rồi chuyển", "Đặt chế độ chỉ đọc, dump, nạp, đổi đích.", "Downtime tỷ lệ với cỡ dữ liệu.", "Dữ liệu nhỏ hoặc có cửa sổ bảo trì."],
            why: "Đơn giản nhất và không có lệch, nên với vài GB thường rẻ hơn dựng cả chuỗi CDC. Đây là nhận định thực tế, không phải số liệu từ tài liệu.",
          },
        ],
      },
    },
    {
      title: "Bẫy hay gặp",
      points: [
        {
          t: "**Mở CDC sau khi copy xong** làm mất thay đổi xảy ra trong lúc copy.",
          why: "Thay đổi vào bảng đã copy qua nhưng trước điểm CDC không nằm ở đâu cả. Đích trông đủ dòng nhưng một số dòng mang giá trị cũ.",
        },
        {
          t: "**Coi kiểm khớp là tuỳ chọn** khiến lỗi chuyển đổi kiểu dữ liệu lọt qua cutover.",
          why: "Ví dụ trong tài liệu DMS: cột `varchar2` của Oracle chuyển sang `jsonb` của PostgreSQL bị báo lệch, và validation hỏng khi collation của primary key ở đích khác thứ tự sắp của nguồn (https://docs.aws.amazon.com/dms/latest/userguide/CHAP_Validating.html).",
        },
        {
          t: "**Cho app ghi vào đích trước cutover** khiến luồng CDC và app ghi đè nhau.",
          why: "Đích chỉ nên có một nguồn ghi tới lúc cutover. DMS cũng ghi rằng sửa đích ngoài DMS làm validation báo sai (https://docs.aws.amazon.com/dms/latest/userguide/CHAP_Validating.html).",
        },
      ],
    },
  ],
  tips: [
    "Kể theo thứ tự: CDC, backfill, bắt kịp, kiểm khớp, mirror, cutover, dọn dẹp; nói rõ rollback ở mỗi bước.",
    "Đổi schema trong cùng kho là chuyện khác: xem Zero-downtime Deployment. Chia lại shard: xem Sharding & Partitioning.",
  ],
  cards: [
    [
      "Vì sao phải mở CDC trước khi backfill?",
      "Thay đổi xảy ra trong lúc copy chỉ còn trong log; mở CDC sau thì bỏ sót chúng.",
    ],
    [
      "Vì sao dual-write ở app dễ làm hai kho lệch?",
      "Hai lần ghi không chung transaction; lỗi giữa chừng để một kho có bản ghi còn kho kia không.",
    ],
    [
      "Rollback sau cutover thế nào mà không mất dữ liệu?",
      "Lúc cutover mở replication ngược từ kho mới về kho cũ, nên quay lại kho cũ vẫn có mọi ghi mới.",
    ],
  ],
});
