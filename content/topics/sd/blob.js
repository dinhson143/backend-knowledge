BK.topic({
  id: "blob",
  track: "sd",
  section: "sd-tech",
  title: "Blob Storage",
  goal: "Lưu file lớn ngoài database và cho client tải trực tiếp",
  needs: ["core-db"],
  tldr: {
    t: "S3 / GCS cho file lớn: rẻ, durable, scale gần như vô hạn. DB chỉ lưu **metadata + URL**. Client tải thẳng qua **presigned URL**.",
    why: "Object storage chỉ cần get/put theo key, nên provider rải được ra hàng nghìn máy. Presigned URL cho client đi thẳng tới S3, backend khỏi chuyển byte.",
  },
  story: {
    problem: "Ảnh, video trong DB làm bảng phình hàng TB; upload 2GB qua backend chiếm connection suốt thời gian upload.",
    idea: "Tách byte khỏi metadata: file nằm ở object store, DB giữ key, client nói chuyện thẳng với S3.",
    tradeoff: "Không có transaction giữa DB và blob, nên có thể có file mồ côi hoặc metadata trỏ tới file chưa xong.",
  },
  sections: [
    {
      title: "Thuộc tính của object store",
      table: {
        head: ["Thuộc tính", "Nghĩa"],
        rows: [
          {
            cells: ["Durability", "Mất đĩa hay server không mất dữ liệu, nhờ replication và erasure coding."],
            why: "S3 công bố 11 số 9. Ví dụ erasure coding 10 data + 4 parity chịu mất 4 mảnh bất kỳ, tốn ~1.4x thay vì 3x. Xem Erasure Coding & Durability.",
          },
          {
            cells: ["Scalability", "Namespace phẳng theo key, chia partition theo prefix, không JOIN hay index toàn cục."],
            why: "Prefix nóng được tách ra partition riêng, mỗi partitioned prefix chịu ít nhất 3.500 lượt ghi hoặc 11.000 lượt đọc mỗi giây. Lúc đang tách có thể nhận 503 Slow Down (https://docs.aws.amazon.com/AmazonS3/latest/userguide/optimizing-performance.html).",
          },
          {
            cells: ["Security", "TLS in transit, SSE-S3 hoặc SSE-KMS at rest, object mặc định private."],
            why: "IAM và bucket policy quyết định ai được đọc hay ghi object.",
          },
          {
            cells: ["Consistency", "Strong read-after-write: đọc ngay sau PUT hoặc DELETE thấy bản mới."],
            why: "Hai PUT cùng key thì bản sau thắng, trừ khi dùng conditional write: `If-None-Match: *` chặn ghi đè, `If-Match` theo ETag chặn lost update (https://docs.aws.amazon.com/AmazonS3/latest/userguide/conditional-requests.html). S3 không có lock và không update atomic nhiều key (https://docs.aws.amazon.com/AmazonS3/latest/userguide/Welcome.html#ConsistencyModel). Cơ chế bên trong: xem Object Store Design kiểu S3.",
          },
          {
            cells: ["Cost", "Mỗi GB rẻ hơn DB nhiều lần; dữ liệu lạnh chuyển sang Glacier."],
            why: "Glacier Instant Retrieval vẫn đọc trong mili giây; Flexible Retrieval và Deep Archive mất từ phút đến nhiều giờ (https://aws.amazon.com/s3/storage-classes/glacier/, https://aws.amazon.com/s3/pricing/).",
          },
        ],
      },
    },
    {
      title: "Cách dùng",
      points: [
        {
          t: "**Presigned URL** — client upload thẳng lên S3 bằng URL chỉ PUT một key, hết hạn sau vài phút.",
          why: "Byte đi thẳng từ client tới S3, nên backend chỉ ký một request nhỏ thay vì tự nhận rồi chuyển tiếp 2GB. Sáu bước của luồng upload đầy đủ nằm ở bài Handling Large Blobs.",
        },
        {
          t: "**CDN phía trước** — client đọc file qua CDN đặt trước bucket.",
          why: "URL ổn định nên làm origin cho CDN được.",
        },
        {
          t: "**Multipart** — S3 chia file thành part, upload song song, part lỗi chỉ retry part đó.",
          why: "File 5GB một request mà rớt mạng ở 90% là làm lại từ đầu; chia thành part 100MB thì chỉ phải gửi lại đúng part bị lỗi. Cách resume và giới hạn số part, kích thước part nằm ở bài Resumable upload và presigned URL.",
        },
        {
          t: "**Chốt upload theo event** — metadata ở trạng thái chờ, chỉ chuyển sang sẵn sàng khi S3 báo object đã được tạo.",
          why: "Client có thể upload xong mà không gọi lại backend. Event giao at-least-once nên handler phải idempotent, tức xử lý cùng một event hai lần vẫn cho cùng kết quả (https://docs.aws.amazon.com/AmazonS3/latest/userguide/EventNotifications.html). Cách dọn part dở dang và file mồ côi nằm ở bài Handling Large Blobs.",
        },
      ],
    },
  ],
  cards: [
    [
      "Vì sao không lưu video trong RDBMS?",
      "Phình DB, chậm backup/replication, nghẽn băng thông. Blob ở S3, metadata + URL ở DB.",
    ],
    [
      "Client upload qua presigned URL xong, backend biết bằng cách nào?",
      "Nghe S3 event `ObjectCreated` rồi chuyển metadata từ chờ sang sẵn sàng, thay vì chỉ dựa vào client gọi lại.",
    ],
  ],
});
