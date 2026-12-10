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
      title: "Block, file hay object: chọn khi nào",
      intro: "Ba kiểu lưu trữ khác nhau ở cách truy cập và cách sửa dữ liệu, nên không thay thế được cho nhau.",
      table: {
        head: ["Kiểu", "Truy cập và gắn", "Sửa dữ liệu", "Chọn khi"],
        rows: [
          {
            cells: ["Block (EBS)", "Ổ đĩa ảo gắn vào một instance cùng AZ, mặc định chỉ một instance.", "Ghi đè từng block tại chỗ, hợp với kiểu đọc ghi ngẫu nhiên.", "Cần ổ cho hệ điều hành hoặc chỗ đặt file dữ liệu của database."],
            why: "AWS khuyên dùng EBS cho dữ liệu cập nhật thường xuyên như database; volume và instance phải cùng AZ, chỉ vài loại volume cho gắn vào nhiều instance cùng lúc (Multi-Attach) (https://docs.aws.amazon.com/ebs/latest/userguide/ebs-volumes.html). Cách chọn loại volume EBS có ở bài Nền EC2: Nitro, IMDS, EBS.",
          },
          {
            cells: ["File (EFS, NFS)", "Cây thư mục chung qua NFS, nhiều máy ở nhiều AZ mount cùng lúc.", "Sửa được một đoạn trong file, có file locking và phân quyền kiểu POSIX.", "Nhiều server dùng chung một thư mục, như file upload của CMS."],
            why: "NFS là giao thức chia sẻ file qua mạng. EFS dùng NFSv4, có strong consistency và file locking như một filesystem (https://docs.aws.amazon.com/efs/latest/ug/whatisefs.html). Cách Kubernetes gắn EBS hay EFS cho pod nằm ở bài Kubernetes Storage: PV, PVC, CSI.",
          },
          {
            cells: ["Object (S3)", "Gọi API qua HTTP theo key, nhiều client đọc song song được.", "Ghi lại cả object; đổi tên là copy sang key mới rồi xoá bản cũ.", "File lớn, ảnh, video, backup, data lake."],
            why: "General purpose bucket không cho ghi nối (append) vào object; chỉ directory bucket của S3 Express One Zone mới cho nối thêm dữ liệu vào cuối object (https://docs.aws.amazon.com/AmazonS3/latest/userguide/directory-buckets-objects-append.html). Ở general purpose bucket, đổi tên là gọi `CopyObject` rồi xoá bản gốc (https://docs.aws.amazon.com/AmazonS3/latest/userguide/copy-object.html). Vì vậy đừng đặt file database lên S3 hay coi S3 là filesystem.",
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
        {
          t: "**Versioning** — ghi đè tạo version mới, xoá chỉ thêm delete marker, nên khôi phục được bản cũ.",
          why: "Versioning bật theo từng bucket. Delete marker là dấu đánh dấu object đã bị xoá; nó trở thành version hiện tại, còn các version trước vẫn nằm nguyên trong bucket. Mỗi version là một object đầy đủ chứ không phải phần chênh lệch, nên version nào cũng tính dung lượng lưu trữ. Vì vậy nên đặt lifecycle rule (luật S3 tự xử lý object theo tuổi) để xoá các version cũ (noncurrent version) sau một thời gian (https://docs.aws.amazon.com/AmazonS3/latest/userguide/Versioning.html).",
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
    [
      "Vì sao không đặt file database lên S3?",
      "Database cần ghi đè từng block tại chỗ, còn S3 chỉ ghi lại cả object qua HTTP. Database nên nằm trên block storage như EBS, S3 dành cho file lớn.",
    ],
  ],
});
