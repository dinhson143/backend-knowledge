BK.topic({
  id: "pattern-blobs",
  track: "sd",
  section: "sd-patterns",
  title: "Handling Large Blobs",
  goal: "Thiết kế upload, lưu và tải file lớn mà byte không đi qua app server",
  needs: ["blob", "queue", "lb-gateway-cdn"],
  tldr: {
    t: "Byte đi thẳng giữa client và object storage qua **presigned URL**; app server chỉ cấp quyền và giữ **metadata**. Upload xong, event kích xử lý tiếp.",
    why: "App server chuyển byte thì phải scale theo dung lượng file. Tách ra thì nó chỉ xử lý request nhỏ.",
  },
  story: {
    problem: "File vài GB đi qua app server chiếm băng thông, RAM và connection suốt thời gian upload.",
    idea: "App cấp URL có chữ ký, client gửi byte thẳng tới kho, DB chỉ theo dõi trạng thái file.",
    tradeoff: "DB và kho không chung transaction, nên phải tự xử lý trạng thái treo và file mồ côi.",
  },
  diagrams: [
    {
      src: "content/svg/pattern-blobs-upload-flow.svg",
      caption: "Sáu bước upload: ghi dòng PENDING, cấp presigned URL, client gửi byte thẳng tới kho, event qua queue tới worker, đánh dấu READY, tải về qua CDN bằng signed URL.",
      source: "https://docs.aws.amazon.com/AmazonS3/latest/userguide/using-presigned-url.html",
    },
  ],
  sections: [
    {
      title: "Đường upload",
      intro: "Sáu bước nối tiếp, byte không đi qua app server.",
      flow: true,
      as: "flow",
      table: {
        head: ["Bước", "Ai làm", "Ghi gì"],
        rows: [
          {
            cells: ["Xin upload", "Client gọi app server", "Dòng metadata `status = PENDING`"],
            why: "Dòng có trước byte nên mọi file đều truy được về chủ sở hữu và hạn chót.",
          },
          {
            cells: ["Cấp URL", "App ký presigned URL cho một key", "Hạn ngắn, cố định key và Content-Type"],
            why: "Presigned URL dùng quyền của người ký và dùng lại được nhiều lần tới khi hết hạn (https://docs.aws.amazon.com/AmazonS3/latest/userguide/using-presigned-url.html). Hạn ngắn giới hạn thiệt hại khi URL lộ.",
          },
          {
            cells: ["Gửi byte", "Client gửi thẳng tới kho", "Multipart: từng part kèm số thứ tự"],
            why: "S3 khuyên multipart cho object từ 100 MB; part lỗi chỉ gửi lại part đó (https://docs.aws.amazon.com/AmazonS3/latest/userguide/mpuoverview.html).",
          },
          {
            cells: ["Báo đã có file", "Kho phát event object created", "Event vào queue"],
            why: "Event của S3 giao **ít nhất một lần**, thường trong vài giây, có khi một phút hoặc hơn (https://docs.aws.amazon.com/AmazonS3/latest/userguide/EventNotifications.html). Consumer phải idempotent.",
          },
          {
            cells: ["Xử lý sau upload", "Worker quét, kiểm tra, tạo bản xem trước", "`status = READY` hoặc `REJECTED`"],
            why: "Byte do client gửi nên không được tin; chỉ file đã qua worker mới được phục vụ.",
          },
          {
            cells: ["Tải về", "App cấp URL đọc, CDN phục vụ", "Không ghi, chỉ kiểm quyền"],
            why: "CloudFront phục vụ nội dung riêng bằng signed URL hoặc signed cookie và khuyên chặn truy cập thẳng vào origin (https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/PrivateContent.html).",
          },
        ],
      },
    },
    {
      title: "Điểm cần nhớ",
      points: [
        {
          t: "**Tách metadata khỏi byte** — DB giữ key, kích thước, chủ sở hữu, trạng thái; kho giữ byte.",
          why: "Xem Blob Storage. Query, phân quyền, liệt kê chạy trên DB nhỏ; kho chỉ cần get và put theo key.",
        },
        {
          t: "**Chia part và resume** — file lớn hoặc mạng chập chờn chỉ gửi lại phần chưa xong.",
          why: "Các part gửi song song, mỗi part kèm số thứ tự. GCS resumable upload hỏi server offset đã nhận rồi gửi tiếp; session URI hết hạn sau một tuần (https://docs.cloud.google.com/storage/docs/resumable-uploads).",
        },
        {
          t: "**Dọn multipart dở dang** — đặt lifecycle `AbortIncompleteMultipartUpload` để kho xoá part quá hạn.",
          why: "Multipart dở dang vẫn chiếm dung lượng tới khi complete hoặc abort. Rule này xoá part của upload quá hạn nhưng không xoá object đã hoàn tất (https://docs.aws.amazon.com/AmazonS3/latest/userguide/mpu-abort-incomplete-mpu-lifecycle-config.html).",
        },
        {
          t: "**Dọn file mồ côi** — job định kỳ xoá object thiếu dòng DB và dòng `PENDING` quá hạn.",
          why: "File mồ côi có hai dạng: object đã lên kho mà dòng còn `PENDING` quá hạn, hoặc dòng đã xoá mà object còn. Không có transaction chung giữa DB và kho, nên luôn có lúc một bên đã ghi còn bên kia chưa.",
        },
        {
          t: "**Quét trước khi phục vụ** — worker kiểm định dạng, kích thước, mã độc rồi mới đặt `READY`.",
          why: "File mới nhận vào prefix tạm. Content-Type do client khai, không chứng minh nội dung file; phục vụ trước khi quét là phát tán file độc qua CDN của chính mình.",
        },
        {
          t: "**Tách nơi ghi kết quả** — worker ghi vào bucket hoặc prefix khác nơi nhận upload.",
          why: "S3 cảnh báo function ghi vào chính bucket kích hoạt nó sẽ tự gọi lại mình; dùng hai bucket hoặc lọc trigger theo prefix (https://docs.aws.amazon.com/AmazonS3/latest/userguide/EventNotifications.html).",
        },
        {
          t: "**Kiểm checksum** — client gửi checksum kèm upload, kho từ chối khi lệch.",
          why: "Với multipart, S3 so checksum toàn object và trả lỗi `BadDigest` khi không khớp (https://docs.aws.amazon.com/AmazonS3/latest/userguide/mpuoverview.html).",
        },
      ],
    },
  ],
  tips: [
    "Gặp đề upload ảnh, video, tài liệu: vẽ luồng xin URL, gửi thẳng tới kho, event, worker, và nói rõ cột `status`.",
    {
      t: "Bị hỏi URL lộ thì sao: giữ hạn ngắn, mỗi URL một key, đọc qua CDN có chữ ký.",
      why: "URL đã cấp dùng được tới khi hết hạn, nên thu hẹp hạn và phạm vi là cách giới hạn thiệt hại.",
    },
  ],
  cards: [
    ["Vì sao không upload qua app server?", "App phải giữ connection và chuyển từng byte, nên scale theo dung lượng. Presigned URL để client gửi thẳng tới kho."],
    ["Lifecycle `AbortIncompleteMultipartUpload` có dọn hết file mồ côi không?", "Không. Nó chỉ xoá part của upload chưa hoàn tất; object đã xong mà DB không biết cần job quét riêng."],
    ["Vì sao worker xử lý sau upload phải idempotent?", "Event của kho giao ít nhất một lần, nên cùng một file có thể tới worker hai lần."],
  ],
  related: ["presigned"],
});
