BK.topic({
  id: "data-retention-deletion",
  track: "sd",
  section: "sd-core",
  title: "Retention & Deletion quy mô lớn",
  goal: "Xoá dữ liệu hàng loạt đúng hạn, tôn trọng legal hold và biết dữ liệu đã xoá còn sót ở đâu",
  needs: ["data-tiering"],
  tldr: {
    t: "Xoá quy mô lớn là **pipeline**, không phải một lệnh: soft delete, cửa sổ khôi phục, xoá ở hệ thống đang chạy, rồi backup hết hạn. **Legal hold** phải thắng mọi TTL và lịch xoá.",
    why: "Google Cloud mô tả cùng chuỗi này: project vào recovery period tới 30 ngày, xoá khỏi hệ thống đang chạy thường mất khoảng hai tháng, backup hết hạn theo chu kỳ. Tổng cộng Google cam kết xoá trong tối đa khoảng sáu tháng (180 ngày) (https://docs.cloud.google.com/docs/security/deletion).",
  },
  story: {
    problem: "Job `DELETE` hàng tỉ dòng hết hạn làm database nghẽn, replica lag tăng, mà dung lượng đĩa không giảm.",
    idea: "Thiết kế xoá từ lúc lưu: partition theo thời gian để drop, TTL cho bản ghi lẻ, hold để chặn xoá khi có tranh chấp.",
    tradeoff: "Dữ liệu đã xoá vẫn còn trong tombstone, time travel, backup nhiều ngày; phải công bố rõ hạn xoá thật.",
  },
  diagrams: [
    {
      src: "content/svg/data-retention-deletion-pipeline.svg",
      caption: "Năm bước xoá một bản ghi từ soft delete tới crypto-shredding, cổng kiểm retention và legal hold, và bốn cơ chế xoá theo khối lượng.",
      source: "https://docs.cloud.google.com/docs/security/deletion",
    },
  ],
  sections: [
    {
      title: "Pipeline xoá một bản ghi",
      intro: "Năm bước từ lúc người dùng bấm xoá tới lúc không còn bản nào đọc được. Bỏ qua một bước thì bước sau xoá không hết.",
      flow: true,
      points: [
        {
          t: "**Soft delete** — đánh dấu đã xoá, ẩn khỏi người dùng, vẫn khôi phục được trong một cửa sổ.",
          why: "Cửa sổ này chống xoá nhầm và cho phép đổi ý. Google Cloud cho project đã xoá recovery period tới 30 ngày, trong đó đa số service ngưng chạy nhưng giữ tài nguyên (https://docs.cloud.google.com/docs/security/deletion).",
        },
        {
          t: "**Hard delete** — hết cửa sổ thì xoá ở hệ thống đang chạy: khỏi database chính, replica, index và cache.",
          why: "Google ghi sau yêu cầu xoá thường mất khoảng hai tháng để dữ liệu rời hệ thống đang chạy (https://docs.cloud.google.com/docs/security/deletion). Thứ tự xoá nguồn trước, bản sao dẫn xuất sau: xem Privacy Engineering & GDPR.",
        },
        {
          t: "**Storage dọn vật lý** — tombstone, segment, page cũ chỉ biến mất khi compaction, merge hoặc vacuum chạy.",
          why: "Kho kiểu LSM ghi tombstone thay vì xoá tại chỗ (xem Cassandra Deep Dive). BigQuery giữ dữ liệu đã xoá trong time travel mặc định 7 ngày (đặt được 2 tới 7), rồi thêm 7 ngày fail-safe không chỉnh được (https://docs.cloud.google.com/bigquery/docs/time-travel).",
        },
        {
          t: "**Backup hết hạn theo chu kỳ** — không sửa từng bản ghi trong backup, chờ backup cũ quay vòng hết.",
          why: "Google: backup chụp trước lúc xoá được cho hết hạn đều đặn theo chu kỳ backup định sẵn (https://docs.cloud.google.com/docs/security/deletion). Hạn giữ backup vì vậy là một phần của hạn xoá thật. Xem Backup Strategy & Immutable Backup.",
        },
        {
          t: "**Crypto-shredding cho phần còn sót** — xoá key mã hoá để bản mã còn lại không đọc được.",
          why: "Google gọi đây là cryptographic erasure, kỹ thuật chuẩn ngành làm dữ liệu không đọc được bằng cách xoá key giải mã. Nhờ vậy xoá logic xong trước khi mọi block bị ghi đè. Xem Event Versioning & Crypto-Shredding.",
        },
      ],
    },
    {
      title: "Chọn cơ chế xoá theo khối lượng",
      table: {
        head: ["Cơ chế", "Hợp với", "Cái giá"],
        rows: [
          {
            cells: ["Drop hoặc detach partition theo thời gian", "Dữ liệu hết hạn theo tuổi: log, event, metric.", "Phải chia partition theo thời gian ngay khi thiết kế bảng."],
            why: "PostgreSQL: drop một partition bằng `DROP TABLE` hoặc `ALTER TABLE DETACH PARTITION` nhanh hơn nhiều so với thao tác hàng loạt, và tránh hẳn chi phí `VACUUM` do `DELETE` hàng loạt gây ra (https://www.postgresql.org/docs/current/ddl-partitioning.html).",
          },
          {
            cells: ["TTL của kho", "Bản ghi lẻ có hạn riêng: session, OTP, token.", "Xoá trễ; bản hết hạn vẫn đọc được tới khi bị dọn."],
            why: "MongoDB chạy task xoá TTL mỗi 60 giây và có thể trễ hơn khi tải nặng; chỉ primary xoá, secondary chép lệnh xoá (https://www.mongodb.com/docs/manual/core/index-ttl/). DynamoDB TTL có thể trễ vài ngày: xem Privacy Engineering & GDPR.",
          },
          {
            cells: ["`DELETE` theo lô có throttle", "Điều kiện không trùng ranh partition, như xoá theo tenant.", "Tốn I/O, sinh dead tuple hoặc tombstone, có thể tăng replica lag."],
            why: "Mỗi lô nhỏ giữ lock ngắn và chừa I/O cho traffic thật; đây là suy luận từ cơ chế. Dead tuple cần `VACUUM` dọn (https://www.postgresql.org/docs/current/ddl-partitioning.html), tombstone cần compaction.",
          },
          {
            cells: ["Bỏ cả kho hoặc key", "Tenant silo, dataset có kho hay key riêng.", "Chỉ làm được khi dữ liệu đã tách riêng từ đầu."],
            why: "Một lệnh xoá database, bucket hoặc key thay cho hàng triệu lệnh xoá dòng. Pool nhiều tenant chung bảng không có lựa chọn này.",
          },
        ],
      },
    },
    {
      title: "Retention, hold và thứ tự ưu tiên",
      table: {
        head: ["Khái niệm", "Nghĩa", "Ví dụ"],
        rows: [
          {
            cells: ["Retention period", "Giữ tối thiểu: không được xoá trước ngày hết hạn.", "S3 Object Lock với retain-until-date."],
            why: "Object Lock ở compliance mode thì không user nào xoá được, kể cả root, cho tới hết hạn; governance mode cho người có `s3:BypassGovernanceRetention` gỡ (https://docs.aws.amazon.com/AmazonS3/latest/userguide/object-lock.html).",
          },
          {
            cells: ["Deletion policy", "Xoá tối đa: phải xoá sau một khoảng.", "TTL, lifecycle expiration, hạn giữ dữ liệu cá nhân."],
            why: "GDPR Điều 5(1)(e) không cho giữ dữ liệu ở dạng nhận ra người lâu hơn mức cần (https://gdpr-info.eu/art-5-gdpr/). Cơ chế hết hạn của từng kho: xem Privacy Engineering & GDPR.",
          },
          {
            cells: ["Legal hold", "Giữ vô thời hạn tới khi gỡ, độc lập với retention.", "S3 legal hold đặt bằng quyền `s3:PutObjectLegalHold`."],
            why: "S3: legal hold không có hạn, retention hết hạn thì object vẫn được hold bảo vệ; gỡ hold khi retention còn hiệu lực thì object vẫn bị khoá tới hết retention (https://docs.aws.amazon.com/AmazonS3/latest/userguide/object-lock.html).",
          },
        ],
      },
      points: [
        {
          t: "**Retention thắng deletion** — một bản ghi vừa có hạn giữ vừa có lệnh xoá thì việc xoá vĩnh viễn bị treo.",
          why: "Microsoft Purview ghi hai luật mặc định: retention luôn thắng xoá vĩnh viễn, và hạn giữ dài nhất thắng, trừ khi dùng priority cleanup (https://learn.microsoft.com/en-us/purview/retention). Lệnh xoá vẫn có thể ẩn bản ghi khỏi người dùng trong lúc treo.",
        },
        {
          t: "**Kiểm hold lúc xoá** — job xoá kiểm hold ngay trước lệnh xoá, không dùng danh sách hold cache từ lúc lên lịch.",
          why: "Đây là suy luận: hold có thể được đặt sau khi job đã chọn bản ghi để xoá. Kiểm lại ở bước xoá cuối tránh xoá mất dữ liệu đang bị điều tra. TTL và drop partition không tự kiểm hold, nên bản ghi bị hold phải bỏ TTL hoặc dời khỏi partition sắp drop.",
        },
      ],
    },
    {
      title: "Xoá theo yêu cầu người dùng (GDPR Điều 17)",
      points: [
        {
          t: "**Điều 17 đòi xoá \"without undue delay\"** khi có một căn cứ, như hết mục đích hoặc rút consent.",
          why: "17(1) liệt kê các căn cứ; 17(3) có ngoại lệ, như tự do ngôn luận, nghĩa vụ pháp lý, lưu trữ vì lợi ích công, yêu cầu pháp lý (https://gdpr-info.eu/art-17-gdpr/). Luồng xoá một người qua mọi hệ thống: xem Privacy Engineering & GDPR.",
        },
        {
          t: "**Dữ liệu đã công khai** — controller phải báo các controller khác đang xử lý rằng người dùng đòi xoá mọi link và bản sao.",
          why: "17(2) đòi các bước hợp lý, tính theo công nghệ có sẵn và chi phí thực hiện (https://gdpr-info.eu/art-17-gdpr/).",
        },
      ],
    },
    {
      title: "Bẫy hay gặp",
      points: [
        {
          t: "**Object Lock khoá từng version** — `DELETE` không kèm version id vẫn thêm delete marker và trả 200.",
          why: "Object Lock chỉ chạy trên bucket bật versioning. `DELETE` có version id vào version bị khoá thì nhận 403; lệnh không có version id thì thêm delete marker làm current version (https://docs.aws.amazon.com/AmazonS3/latest/userguide/object-lock.html).",
        },
        {
          t: "**Đo độ trễ xoá** — theo dõi tuổi của bản ghi hết hạn lâu nhất còn nằm trong kho.",
          why: "Đây là suy luận: TTL, compaction và job xoá đều có thể chậm hoặc dừng mà không báo lỗi. Một metric tuổi tăng dần là tín hiệu duy nhất cho thấy lời hứa xoá đang bị vi phạm.",
        },
      ],
    },
  ],
  tips: [
    {
      t: "Hỏi \"xoá dữ liệu cũ thế nào\": drop partition theo thời gian, TTL cho bản ghi lẻ, loại bản ghi bị hold ra.",
      why: "Câu trả lời cho thấy xoá được thiết kế từ lúc lưu, không phải một job `DELETE` chạy đêm.",
    },
    "Khi hứa \"đã xoá\", nói rõ hạn thật gồm cả time travel, compaction và vòng đời backup.",
  ],
  cards: [
    ["Vì sao xoá dữ liệu cũ bằng `DELETE` hàng loạt là lựa chọn kém?", "Tốn I/O, sinh dead tuple hoặc tombstone cần dọn sau, tăng replica lag. Drop partition theo thời gian nhanh hơn và không cần `VACUUM`."],
    ["Vì sao object đã hết retention vẫn không xoá được?", "Vì còn legal hold. Legal hold độc lập với retention, giữ object tới khi người có quyền gỡ hold."],
    ["Vì sao xoá tài khoản xong chưa thể hứa dữ liệu đã hết?", "Bản sao còn trong tombstone chờ compaction, time travel hoặc fail-safe, và backup chưa hết hạn. Crypto-shredding làm phần còn sót không đọc được."],
  ],
});
