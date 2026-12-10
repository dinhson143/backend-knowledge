BK.sim({
  id: "presigned",
  title: "Upload file lớn qua presigned URL",
  topics: ["blob", "pattern-blobs", "patterns"],
  scenario: "User upload video 2GB mà backend không được chạm vào byte của file.",
  context: "Byte của video 2GB đi **thẳng từ Client lên S3**, API chỉ xử lý metadata và ký **presigned URL** cho phép đúng một thao tác trong thời hạn ngắn mà client không cần AWS key. Theo dõi số part đã nhận dưới S3 và trạng thái PENDING → READY dưới Metadata DB.",
  nodes: [
    { id: "client", x: 90, y: 150, label: "Client" },
    { id: "api", x: 350, y: 65, label: "API" },
    { id: "s3", x: 640, y: 150, label: "S3 Bucket" },
    { id: "db", x: 350, y: 235, label: "Metadata DB" },
  ],
  steps: [
    {
      note: "Client chỉ gửi **metadata**, không gửi file.",
      msgs: [["client", "api", "POST /uploads {2GB}"]],
      detail: "Client gọi `POST /uploads` với vài trăm byte JSON: tên file, kích thước 2GB, content-type. File 2GB đi qua API sẽ chiếm connection và băng thông hàng phút, nhanh chóng làm cạn worker và RAM.",
    },
    {
      note: "API ký **presigned URL** (multipart, hết hạn 15 phút) và lưu bản ghi PENDING.",
      msgs: [["api", "db", "INSERT PENDING"], ["api", "client", "presigned URLs ×3", "ok"]],
      set: { db: "video#9 PENDING" },
      detail: "API gọi `CreateMultipartUpload` lấy `uploadId`, ký **3 presigned URL** cho `UploadPart` từng part (thêm một URL cho `CompleteMultipartUpload`, vì client không có AWS key) và ghi `video#9 PENDING` để sau này dọn upload dở. URL lộ thì kẻ khác chỉ upload được đúng part đó trong 15 phút; S3 cho mỗi part 5 MiB–5 GiB, tối đa 10.000 part (https://docs.aws.amazon.com/AmazonS3/latest/userguide/qfacts.html). Chia part 100MB thì file 2GB cần khoảng 20 URL; sim rút còn 3 part cho dễ nhìn.",
    },
    {
      note: "Client upload **song song** từng part thẳng lên S3.",
      msgs: [{ par: [["client", "s3", "part 1"], ["client", "s3", "part 2"], ["client", "s3", "part 3"]] }],
      set: { s3: "2/3 parts" },
      detail: "Sim chia 2GB thành 3 part, mỗi part khoảng 680MB (vẫn dưới trần 5 GiB). Các part upload song song tận dụng hết băng thông client và trả về một `ETag` để ghép file cuối cùng. Trạng thái `2/3 parts`: part 1 và 3 xong, part 2 còn dở.",
    },
    {
      note: "Một part lỗi thì client chỉ upload lại part đó.",
      msgs: [["s3", "client", "part 2 ✗ timeout", "err"], ["client", "s3", "retry part 2", "warn"]],
      set: { s3: "3/3 parts" },
      detail: "Part 2 **timeout** nên client gửi lại riêng part 2, còn upload một khối 2GB rớt mạng ở 1.9GB là làm lại từ đầu. Retry phải xong trước khi URL hết hạn 15 phút, quá hạn thì xin API ký URL mới.",
    },
    {
      note: "Client báo S3 ghép các part; S3 phát event, API nhận event và cập nhật metadata.",
      msgs: [
        ["client", "s3", "CompleteMultipart"],
        ["s3", "api", "ObjectCreated", "ok"],
        ["api", "db", "status=READY", "ok"],
      ],
      set: { db: "video#9 READY ✓", s3: "video9.mp4 ✓" },
      good: ["s3"],
      lesson: "Presigned URL + multipart: file đi thẳng giữa client và S3, DB chỉ giữ metadata.",
      detail: "Client gọi `CompleteMultipartUpload` qua URL đã ký, gửi số part và `ETag` của từng part; S3 ghép object rồi phát `ObjectCreated` (qua SNS/SQS/EventBridge); API tin event này chứ không tin client báo xong. Event giao **at-least-once** nên handler phải idempotent, và cần lifecycle rule `AbortIncompleteMultipartUpload` để dọn part rác vẫn bị tính phí lưu trữ.",
    },
  ],
});
