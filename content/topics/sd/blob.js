BK.topic({
  id: "blob",
  track: "sd",
  section: "sd-tech",
  title: "Blob Storage",
  goal: "Lưu file lớn ngoài database và cho client tải trực tiếp",
  needs: ["api-design", "core-db"],
  tldr: {
    t: "S3 / GCS cho file lớn: rẻ, durable, scale gần như vô hạn. DB chỉ lưu **metadata + URL**. Client tải thẳng qua **presigned URL**.",
    why: "Object storage chỉ cần get/put theo key, nên provider rải được ra hàng nghìn máy. Presigned URL cho client đi thẳng tới S3, backend khỏi chuyển byte.",
  },
  story: {
    problem: "Ảnh, video trong DB làm bảng phình hàng TB; upload 2GB qua backend chiếm connection suốt thời gian upload.",
    idea: "Tách byte khỏi metadata: file nằm ở object store, DB giữ key, client nói chuyện thẳng với S3.",
    tradeoff: "Không có transaction giữa DB và blob, nên có thể có file mồ côi hoặc metadata trỏ tới file chưa xong.",
  },
  points: [
    {
      t: "**Cách dùng** — upload blob, nhận URL; thường đặt CDN phía trước.",
      why: "URL ổn định nên làm origin cho CDN được: user ở Singapore tải từ edge Singapore thay vì region Mỹ.",
    },
    {
      t: "**Durability** — replication và erasure coding, mất đĩa hay server không mất dữ liệu.",
      why: "S3 công bố 11 số 9. Erasure coding 10 data + 4 parity chịu mất 4 mảnh bất kỳ, tốn ~1.4x thay vì 3x.",
    },
    {
      t: "**Scalability** — namespace phẳng theo key, chia partition theo prefix, không JOIN hay index toàn cục.",
      why: "Tải tăng thì provider tách thêm partition, không có điểm nghẽn chung.",
    },
    "**Security** — TLS in transit, SSE-S3 / SSE-KMS at rest, IAM và bucket policy để object mặc định private.",
    {
      t: "**Presigned URL** — backend cấp URL có chữ ký, chỉ PUT một key, hết hạn sau vài phút; client gửi byte thẳng tới S3.",
      why: "Backend chỉ xử lý một request nhỏ thay vì truyền 2GB, nên không phải scale theo dung lượng file.",
    },
    {
      t: "**Chunking** — S3 multipart upload: chia file, upload song song, part lỗi chỉ retry part đó.",
      why: "File 5GB một request mà rớt mạng ở 90% là làm lại từ đầu. Part 100MB thì chỉ mất một part.",
    },
    {
      t: "+ **Cost** — mỗi GB rẻ hơn DB nhiều lần; dữ liệu lạnh chuyển sang Glacier (https://aws.amazon.com/s3/pricing/).",
      why: "Glacier Instant Retrieval vẫn đọc trong mili giây; Flexible Retrieval và Deep Archive mất từ phút đến nhiều giờ (https://aws.amazon.com/s3/storage-classes/glacier/).",
    },
  ],
  cards: [
    [
      "Vì sao không lưu video trong RDBMS?",
      "Phình DB, chậm backup/replication, nghẽn băng thông. Blob ở S3, metadata + URL ở DB.",
    ],
    [
      "Chunking giúp gì khi upload file lớn?",
      "Upload song song nhanh hơn, resume từ chunk lỗi thay vì làm lại từ đầu.",
    ],
  ],
});
