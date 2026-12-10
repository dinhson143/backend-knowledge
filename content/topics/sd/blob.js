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
            why: "IAM và bucket policy quyết định ai được đọc hay ghi object. Chọn kiểu mã hoá nào và các lỗi hay gặp với SSE-KMS nằm ở mục \"Mã hoá at rest\" ngay dưới.",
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
      title: "Mã hoá at rest: SSE-S3, SSE-KMS, DSSE-KMS",
      intro: "Mã hoá at rest là mã hoá dữ liệu nằm trên đĩa; S3 tự làm việc này. Ba kiểu khác nhau ở chỗ ai giữ khoá.",
      table: {
        head: ["Kiểu", "Khoá nằm ở đâu", "Chọn khi"],
        rows: [
          {
            cells: ["SSE-S3", "S3 tự quản lý khoá, không gọi KMS.", "Mặc định cho mọi bucket, đủ khi không cần kiểm soát riêng quyền dùng khoá."],
            why: "Từ ngày 5/1/2023, mọi object mới upload lên S3 đều được mã hoá SSE-S3 mà không cần cấu hình (https://docs.aws.amazon.com/AmazonS3/latest/userguide/bucket-encryption.html).",
          },
          {
            cells: ["SSE-KMS", "Khoá KMS do AWS quản lý (`aws/s3`) hoặc do bạn tạo (customer managed key).", "Cần tách quyền dùng khoá khỏi quyền đọc bucket, hoặc audit từng lần giải mã."],
            why: "AWS KMS là dịch vụ quản lý khoá; với khoá do bạn tạo, bạn tự xoay, vô hiệu hoặc đặt policy cho khoá. S3 dùng envelope encryption: KMS sinh một data key cho object, S3 mã hoá dữ liệu bằng data key và lưu bản đã mã hoá của data key cạnh object. Lúc đọc, S3 gửi data key đó cho KMS `Decrypt` (https://docs.aws.amazon.com/AmazonS3/latest/userguide/UsingKMSEncryption.html). Object mã hoá bằng AWS managed key không chia sẻ được sang account khác, muốn cross-account phải dùng customer managed key. Khoá KMS phải cùng region với bucket.",
          },
          {
            cells: ["DSSE-KMS", "Hai lớp AES-256: một data key do KMS sinh và một khoá riêng của S3.", "Quy định tuân thủ (compliance) bắt buộc mã hoá nhiều lớp."],
            why: "Hai lớp độc lập nên một lớp bị lộ thì dữ liệu vẫn còn lớp kia bảo vệ, đổi lại latency cao hơn một chút và nhiều lời gọi KMS hơn SSE-KMS. DSSE-KMS không hỗ trợ S3 Bucket Key (https://docs.aws.amazon.com/AmazonS3/latest/userguide/UsingDSSEncryption.html).",
          },
        ],
      },
      points: [
        {
          t: "**Thiếu quyền trên khoá KMS** — đọc object SSE-KMS cần `kms:Decrypt`, ghi cần `kms:GenerateDataKey`; thiếu thì bị từ chối dù bucket policy đã cho phép.",
          why: "S3 gọi KMS thay cho người gửi request, nên quyền trên khoá được kiểm riêng với quyền trên bucket; multipart upload cần cả hai quyền (https://docs.aws.amazon.com/AmazonS3/latest/userguide/UsingKMSEncryption.html). Với customer managed key, IAM policy chỉ có tác dụng khi key policy (resource policy gắn trên khoá) cho phép; không có dòng đó thì IAM policy cho phép cũng vô hiệu (https://docs.aws.amazon.com/kms/latest/developerguide/key-policies.html).",
        },
        {
          t: "**KMS throttle khi đọc nhiều** — không có Bucket Key, mỗi request tới object SSE-KMS là một lời gọi KMS, trừ vào quota request mỗi giây của KMS.",
          why: "Quota này tính chung cho mọi request trong account và region, kể cả request S3 gửi thay bạn, nên workload đọc hàng triệu object nhỏ bị KMS throttle trước khi chạm giới hạn của S3 (https://docs.aws.amazon.com/kms/latest/developerguide/requests-per-second.html). Cách quota được tính và cách tăng nằm ở bài Service Quotas và throttling trên AWS.",
        },
        {
          t: "**Bật S3 Bucket Key** — S3 giữ tạm một khoá cấp bucket để tạo data key, nên chi phí request KMS giảm tới 99%.",
          why: "Khoá cấp bucket lấy từ KMS và chỉ dùng trong thời gian ngắn. Nó được lấy ít nhất một lần cho mỗi requester (role hoặc account khác nhau) để CloudTrail vẫn ghi ai dùng khoá. Encryption context là cặp key-value S3 gửi kèm mỗi lần gọi KMS và phải khớp khi giải mã. Khi bật Bucket Key, nó đổi từ ARN của object sang ARN của bucket, nên key policy hay IAM policy đang lọc theo ARN object phải sửa trước khi bật. Object có sẵn không tự dùng Bucket Key (https://docs.aws.amazon.com/AmazonS3/latest/userguide/bucket-key.html).",
        },
        {
          t: "**Đổi mã hoá mặc định** — cấu hình mới chỉ áp cho object upload sau đó; object cũ giữ nguyên kiểu mã hoá đến khi được copy lại.",
          why: "Muốn mã hoá lại object có sẵn thì gọi `CopyObject` ghi đè lên chính key đó, hoặc dùng S3 Batch Operations để copy hàng tỷ object trong một job (https://docs.aws.amazon.com/AmazonS3/latest/userguide/bucket-encryption.html). Mã hoá ở tầng ứng dụng cho từng field nằm ở bài Field-Level Encryption & Tokenization.",
        },
      ],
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
