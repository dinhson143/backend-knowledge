BK.topic({
  id: "batch-ingestion-patterns",
  track: "sd",
  section: "sd-tech",
  title: "Ingest batch: snapshot hay incremental",
  goal: "Chọn full snapshot, incremental theo high-water mark hay file export cho mỗi nguồn",
  needs: ["data-pipelines", "outbox-cdc", "batch-bulk-api"],
  tldr: {
    t: "Ingest batch lấy dữ liệu nguồn theo ba cách: **full snapshot** đọc lại cả bảng, **incremental** chỉ đọc dòng đổi sau mốc lần trước, **file export** để nguồn tự xuất file.",
    why: "Snapshot đơn giản và thấy cả dòng bị xoá nhưng tốn tải theo kích thước bảng. Incremental rẻ theo lượng thay đổi nhưng phụ thuộc một cột mốc được cập nhật đúng. File export đẩy việc xuất về phía nguồn, hợp khi không được kết nối thẳng vào DB.",
  },
  story: {
    problem: "Ví dụ: job đêm đọc lại bảng orders 500 triệu dòng, chiếm DB production hàng giờ dù mỗi ngày chỉ vài trăm nghìn dòng đổi.",
    idea: "Chỉ đọc các dòng có `updated_at` lớn hơn mốc của lần chạy trước, rồi MERGE theo khoá vào kho.",
    tradeoff: "Mốc sai làm mất dòng mà không báo lỗi; dòng bị xoá cứng và các trạng thái trung gian không đọc được.",
  },
  diagrams: [
    {
      src: "content/svg/batch-ingestion-patterns-watermark.svg",
      caption: "Một lần ingest incremental: đọc mốc cũ, chốt mốc mới, đọc khoảng giữa hai mốc, MERGE vào kho, load xong mới ghi mốc; transaction commit muộn là chỗ dễ lọt dòng.",
      source: "https://learn.microsoft.com/en-us/azure/data-factory/tutorial-incremental-copy-powershell",
    },
  ],
  table: {
    head: ["Cách", "Mỗi lần đọc", "Thấy dòng bị xoá?", "Chọn khi"],
    rows: [
      {
        cells: ["Full snapshot", "Toàn bộ trạng thái hiện tại của bảng nguồn.", "Có: dòng vắng trong bản chụp mới thì biến mất ở đích.", "Bảng nhỏ hoặc vừa, hay nguồn không có cột theo dõi thay đổi."],
        why: "Mỗi lần chạy thay hẳn dữ liệu cũ nên không cần nhớ trạng thái giữa các lần. Airbyte ở chế độ full refresh overwrite ghi vào bảng tạm rồi đổi tên thay bảng cũ, nên dòng đã xoá ở nguồn cũng biến mất ở đích (https://docs.airbyte.com/platform/using-airbyte/core-concepts/sync-modes/full-refresh-overwrite). Giá phải trả: tải lên nguồn và lượng dữ liệu chuyển tăng theo kích thước bảng, không theo lượng thay đổi.",
      },
      {
        cells: ["Incremental theo high-water mark", "Chỉ dòng có giá trị cột mốc lớn hơn mốc lần trước.", "Không, trừ khi nguồn xoá mềm bằng cột như `deleted_at`.", "Bảng lớn, có `updated_at` hoặc ID tăng dần luôn được cập nhật."],
        why: "**High-water mark** (watermark) là giá trị lớn nhất của một cột luôn tăng, như thời điểm sửa cuối hay ID tự tăng, mà lần chạy trước đã đọc tới (https://learn.microsoft.com/en-us/azure/data-factory/tutorial-incremental-copy-overview). Điều này suy ra từ chính cách đọc: truy vấn chỉ trả các dòng còn trong bảng, nên dòng đã xoá cứng không bao giờ xuất hiện trong kết quả. Tài liệu Airbyte cũng cho thấy điều tương tự: dòng ở đích chỉ bị xoá khi nguồn phát được bản ghi xoá, ví dụ nguồn CDC (https://docs.airbyte.com/platform/using-airbyte/core-concepts/sync-modes/incremental-append-deduped).",
      },
      {
        cells: ["File export", "Các file nguồn tự xuất ra object storage hoặc SFTP.", "Tuỳ file: bản chụp đầy đủ thì thấy, file chỉ chứa thay đổi thì không.", "Nguồn không cho kết nối thẳng vào DB, hoặc là đối tác bên ngoài."],
        why: "Phía nguồn chạy việc xuất nên họ quyết định xuất cột nào, che dữ liệu nhạy cảm ra sao, mà không phải mở quyền đọc DB cho bên ngoài. Kho đọc thẳng file: BigQuery nạp Avro, CSV, JSON theo dòng, ORC, Parquet từ Cloud Storage (https://docs.cloud.google.com/bigquery/docs/batch-loading-data). File đặt theo thư mục thời gian như `/yyyy/mm/dd/` thì chỉ cần đọc thư mục mới, nhanh hơn quét `LastModifiedDate` của mọi file (https://learn.microsoft.com/en-us/azure/data-factory/tutorial-incremental-copy-overview).",
      },
    ],
  },
  sections: [
    {
      title: "Một lần chạy incremental theo high-water mark",
      intro: "Năm bước dưới đây khớp với số trong sơ đồ. Thứ tự quan trọng: chốt mốc mới trước khi đọc, ghi mốc sau khi load xong.",
      flow: true,
      points: [
        {
          t: "**Đọc mốc cũ** — lấy high-water mark lần trước từ bảng điều khiển, mỗi bảng nguồn một dòng.",
          why: "Mốc nằm ở nơi bền, tách khỏi job, nên job chết hay đổi máy vẫn biết đã đọc tới đâu. Hướng dẫn incremental copy của Azure Data Factory lưu mốc trong bảng `watermarktable` gồm tên bảng và giá trị mốc (https://learn.microsoft.com/en-us/azure/data-factory/tutorial-incremental-copy-powershell).",
        },
        {
          t: "**Chốt mốc mới** — lấy `MAX(updated_at)` của nguồn trước khi đọc dữ liệu.",
          why: "Có cận trên cố định thì lần chạy đọc một khoảng đóng, dòng mới tới trong lúc copy để dành cho lần sau. Không chốt mà ghi mốc bằng giờ kết thúc job thì dòng ghi trong lúc copy nhưng chưa được đọc sẽ nằm dưới mốc và bị bỏ qua.",
        },
        {
          t: "**Đọc khoảng giữa hai mốc** — chỉ lấy dòng có `updated_at` lớn hơn mốc cũ và không quá mốc mới.",
          why: "Cận dưới mở, cận trên đóng nên hai lần chạy liền nhau không đọc trùng và không chừa khe (https://learn.microsoft.com/en-us/azure/data-factory/tutorial-incremental-copy-powershell). Truy vấn này quét bảng production, nên cần index trên cột mốc và nên chạy trên read replica.",
        },
        {
          t: "**Load idempotent** — nạp vào bảng staging rồi MERGE theo khoá chính vào bảng đích.",
          why: "Incremental đọc được cả dòng mới lẫn dòng bị sửa, nên đích phải cập nhật theo khoá chứ không chỉ chèn thêm. MERGE theo khoá cũng làm cho chạy lại một khoảng, hay đọc lố do lùi mốc, không sinh dòng trùng.",
        },
        {
          t: "**Ghi mốc mới** — chỉ cập nhật bảng điều khiển sau khi load thành công.",
          why: "Ghi mốc trước rồi load lỗi thì lần sau bắt đầu từ mốc mới và khoảng vừa rồi mất hẳn. Ghi sau thì lỗi ở đâu cũng chỉ dẫn tới đọc lại khoảng cũ, và bước MERGE đã chịu được việc đó. Pipeline mẫu của Azure Data Factory chỉ chạy bước cập nhật mốc khi bước copy báo thành công.",
        },
      ],
    },
    {
      title: "Ghi vào kho theo từng cách",
      intro: "Cách đọc quyết định cách ghi. Kho dạng cột chịu tốt các lần nạp lớn, không hợp chèn từng dòng.",
      table: {
        head: ["Cách đọc", "Cách ghi", "Điểm cần nhớ"],
        rows: [
          {
            cells: ["Full snapshot", "Thay cả bảng, ví dụ BigQuery `WRITE_TRUNCATE`.", "Load job BigQuery là nguyên tử: vào hết hoặc không dòng nào."],
            why: "`WRITE_TRUNCATE` xoá dữ liệu cũ rồi ghi dữ liệu mới, `WRITE_APPEND` (mặc định) nối thêm, `WRITE_EMPTY` chỉ ghi khi bảng rỗng. Vì load job là nguyên tử, retry một snapshot lỗi không để lại bảng ghi dở (https://docs.cloud.google.com/bigquery/docs/batch-loading-data).",
          },
          {
            cells: ["Incremental", "Nạp staging, MERGE theo khoá vào bảng đích.", "Append thẳng thì một đơn sửa ba lần thành ba dòng."],
            why: "Bảng đích cần trạng thái mới nhất của mỗi khoá; append chỉ hợp khi nguồn là bảng insert-only như log sự kiện, nơi dòng cũ không bao giờ đổi.",
          },
          {
            cells: ["File export", "`COPY` file từ stage vào bảng, mỗi file nạp một lần.", "Snowflake nhớ file đã nạp trong 64 ngày và tự bỏ qua."],
            why: "Load metadata giúp chạy lại `COPY` không nạp trùng file. File cũ hơn 64 ngày thì trạng thái không chắc và bị bỏ qua mặc định; `LOAD_UNCERTAIN_FILES` nạp các file đó, còn `FORCE` nạp lại mọi file và có thể nhân đôi dữ liệu (https://docs.snowflake.com/en/user-guide/data-load-considerations-load). File tới rải rác trong ngày thì dùng Snowpipe thay vì lên lịch batch (https://docs.snowflake.com/en/user-guide/data-load-overview).",
          },
        ],
      },
    },
    {
      title: "Bẫy của high-water mark",
      points: [
        {
          t: "**Transaction commit muộn** — dòng mang `updated_at` nhỏ hơn mốc mới nhưng commit sau lúc đọc, nên lần sau bỏ qua mãi.",
          why: "Trong PostgreSQL, `now()` và `CURRENT_TIMESTAMP` trả giờ bắt đầu transaction, không phải giờ commit (https://www.postgresql.org/docs/current/functions-datetime.html). Nếu app gán `updated_at` như vậy, thì chẳng hạn một transaction chạy 3 phút (con số minh hoạ) sẽ mang giá trị cũ hơn mốc đã chốt. Từ đó suy ra cách chữa: mỗi lần đọc lùi cận dưới một khoảng lớn hơn transaction dài nhất, rồi để MERGE bỏ trùng. Tài liệu chính thức không đưa con số chung, nên khoảng lùi phải đo từ chính hệ thống của bạn. Cách khác là chuyển sang CDC đọc log.",
        },
        {
          t: "**Sửa dòng không đổi mốc** — dòng bị sửa mà `updated_at` giữ nguyên thì không bao giờ được đọc lại.",
          why: "Lỗi hay gặp là script sửa dữ liệu chạy `UPDATE` tay, hoặc trigger chỉ cập nhật `updated_at` ở một số đường ghi. Airbyte ghi rõ: bản ghi có giá trị cursor (cột mốc) thấp hơn mốc đã đồng bộ thì không được phát ra (https://docs.airbyte.com/platform/using-airbyte/core-concepts/sync-modes/incremental-append). Định kỳ chạy full snapshot để đối soát là lưới an toàn.",
        },
        {
          t: "**Mất trạng thái trung gian** — chỉ thấy giá trị cuối của dòng tại lúc đọc.",
          why: "Đơn đổi từ `pending` sang `paid` rồi `refunded` giữa hai lần chạy thì kho chỉ thấy `refunded`, không đếm được số đơn đã từng trả tiền. Cần lịch sử thì nguồn phải ghi insert-only (mỗi thay đổi một dòng mới), hoặc dùng CDC đọc mọi thay đổi từ log.",
        },
        {
          t: "**Cursor dùng `>=` hoặc theo ngày** — gửi lại một phần dữ liệu, nên đích phải bỏ trùng theo khoá.",
          why: "Airbyte chỉ cam kết at-least-once và khuyên nguồn gửi lại dữ liệu khi cursor không phân định được. Ví dụ cursor chỉ có ngày: chạy hai lần trong một ngày thì gửi lại các dòng của ngày đó thay vì đoán (https://docs.airbyte.com/platform/using-airbyte/core-concepts/sync-modes/incremental-append-deduped). Mốc không đủ độ phân giải thì nhiều dòng trùng giá trị nằm ngay ranh giới.",
        },
      ],
    },
  ],
  tips: [
    {
      t: "Trước khi chọn cách ingest, hỏi kích thước bảng, cột mốc có đáng tin không và nguồn có xoá cứng không.",
      why: "Bảng nhỏ thì snapshot là đủ. Bảng lớn có cột mốc tin được thì incremental. Có xoá cứng hoặc cần lịch sử thay đổi thì cần CDC hoặc snapshot đối soát.",
    },
    {
      t: "Cần mọi thay đổi, cả xoá, với độ trễ thấp thì nói CDC đọc log thay cho truy vấn theo mốc.",
      why: "Truy vấn theo mốc chỉ thấy trạng thái cuối và không thấy dòng đã xoá; CDC đọc mọi thay đổi từ log, cách chạy được giải thích ở Outbox & CDC.",
    },
  ],
  cards: [
    ["Vì sao chốt mốc mới trước khi đọc dữ liệu?", "Để lần chạy đọc một khoảng đóng; dòng tới trong lúc copy nằm trên mốc nên lần sau đọc, không bị bỏ sót."],
    ["Ghi mốc trước khi load xong thì hỏng gì?", "Load lỗi thì lần sau đọc từ mốc mới, khoảng vừa rồi mất hẳn. Ghi sau load chỉ gây đọc lại, MERGE theo khoá bỏ trùng."],
    ["Incremental theo `updated_at` có thấy dòng bị xoá cứng không?", "Không: dòng đã xoá không còn để truy vấn. Dùng xoá mềm, full snapshot đối soát định kỳ, hoặc CDC."],
  ],
});
