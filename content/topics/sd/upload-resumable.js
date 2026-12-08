BK.topic({
  id: "upload-resumable",
  track: "sd",
  section: "sd-tech",
  title: "Resumable upload và presigned URL",
  goal: "Chọn giao thức upload resume được và đặt đúng giới hạn cho presigned URL",
  needs: ["pattern-blobs"],
  tldr: {
    t: "Upload lớn phải **resume được**: server giữ tiến độ, client hỏi lại rồi gửi phần thiếu. **Presigned URL** là bearer token dùng lại được tới khi hết hạn, nên phải giới hạn chặt.",
    why: "Client không biết byte nào server đã lưu thật, nên tiến độ phải do server trả. URL ký sẵn không gắn với người dùng nào, ai cầm nó cũng gọi được thao tác đã ký.",
  },
  story: {
    problem: "Upload 4GB rớt mạng ở 90% thì gửi lại từ đầu; URL cấp 7 ngày cho chắc thì lộ ra ai cũng ghi được.",
    idea: "Server ghi nhận phần đã nhận để client gửi tiếp; URL chỉ cho đúng một key, đúng thao tác, trong thời gian ngắn.",
    tradeoff: "Phải lưu trạng thái upload dở, cấp lại URL khi hết hạn và dọn session bị bỏ.",
  },
  diagrams: [
    {
      src: "content/svg/upload-resumable-tus.svg",
      caption: "Resume upload 4 GiB theo tus: tạo upload, gửi byte, rớt mạng thì HEAD hỏi offset server đã lưu, rồi PATCH tiếp từ đúng offset đó.",
      source: "https://tus.io/protocols/resumable-upload",
    },
  ],
  sections: [
    {
      title: "Ba cách upload resume được",
      table: {
        head: ["Giao thức", "Server nhớ gì", "Client resume bằng", "Giới hạn chính"],
        rows: [
          {
            cells: ["tus", "Offset byte đã nhận của upload", "`HEAD` lấy `Upload-Offset`, rồi `PATCH` từ offset đó", "`PATCH` lệch offset bị trả `409 Conflict`"],
            why: "tus là giao thức mở trên HTTP; mọi request trừ `OPTIONS` mang header `Tus-Resumable`. Extension expiration trả `Upload-Expires`, quá hạn thì không resume được nữa. Extension checksum trả `460` khi lệch và bỏ chunk đó, offset giữ nguyên (https://tus.io/protocols/resumable-upload).",
          },
          {
            cells: ["S3 multipart", "Các part đã nhận, mỗi part có số thứ tự và ETag", "`ListParts` xem part nào đã có, gửi part thiếu rồi complete", "Part 5 MiB–5 GiB, tối đa 10.000 part"],
            why: "Part cuối không có cỡ tối thiểu; object tối đa 48,8 TiB. `ListParts` trả tối đa 1.000 part mỗi lần nên phải phân trang (https://docs.aws.amazon.com/AmazonS3/latest/userguide/qfacts.html). Part size chọn theo cỡ file: 10.000 part 5 MiB chỉ chứa được khoảng 48,8 GiB.",
          },
          {
            cells: ["GCS resumable", "Offset byte đã lưu của session", "Hỏi server offset đã lưu rồi gửi tiếp từ đó", "Session URI hết hạn sau một tuần"],
            why: "Chunk phải là bội của 256 KiB, và Google khuyên không chia chunk khi không cần. Session URI hết hạn trả `410` hoặc `404`. Client trình duyệt phải gửi `Origin` lúc tạo session, nếu không các response sau thiếu header CORS (https://docs.cloud.google.com/storage/docs/resumable-uploads).",
          },
        ],
      },
    },
    {
      title: "Resume một upload theo tus",
      intro: "Bốn bước, áp dụng được cho mọi giao thức có offset do server giữ.",
      flow: true,
      points: [
        {
          t: "**Tạo upload** — client `POST` kèm `Upload-Length`, server trả `201` và URL của upload trong `Location`.",
          why: "Chưa biết tổng kích thước thì gửi `Upload-Defer-Length: 1` thay cho `Upload-Length` (https://tus.io/protocols/resumable-upload). URL này là định danh để resume, nên app lưu nó cùng dòng metadata của file.",
        },
        {
          t: "**Gửi byte** — `PATCH` từ offset hiện tại với `Content-Type: application/offset+octet-stream`; server trả `204` kèm offset mới.",
          why: "Sai `Content-Type` thì server nên trả `415`. Offset mới trong response là phần server đã lưu, không phải phần client đã gửi.",
        },
        {
          t: "**Hỏi lại offset** — sau khi rớt mạng, client gọi `HEAD` để lấy `Upload-Offset` thật thay vì tự đoán.",
          why: "Byte đã rời client có thể chưa tới hoặc chưa được ghi. Server luôn trả `Upload-Offset` trong response `HEAD`, kể cả khi bằng `0`.",
        },
        {
          t: "**Gửi tiếp tới hết** — `PATCH` từ offset vừa hỏi cho tới khi offset bằng `Upload-Length`.",
          why: "Hai client cùng gửi tiếp một upload thì một bên lệch offset, nhận `409` và server không đổi dữ liệu. Nhờ vậy retry chồng nhau không ghi đè byte đã nhận.",
        },
      ],
    },
    {
      title: "Giới hạn của presigned URL",
      points: [
        {
          t: "**URL chết theo credential ký** — ký bằng role tạm thì URL hết hạn khi session role hết, dù đặt hạn 7 ngày.",
          why: "Ký bằng IAM user với SigV4 thì tối đa 7 ngày. Role của EC2 thường sống khoảng 6 giờ, `AssumeRole` mặc định 1 giờ; lỗi thường thấy là `ExpiredToken` (https://docs.aws.amazon.com/AmazonS3/latest/userguide/using-presigned-url.html).",
        },
        {
          t: "**Hạn chỉ kiểm lúc bắt đầu** — request đang chạy không bị cắt khi quá hạn, nhưng retry sau hạn thì bị từ chối.",
          why: "S3 kiểm hạn lúc nhận request; ví dụ của AWS là download dở rớt mạng sau hạn thì không tải tiếp được (https://docs.aws.amazon.com/AmazonS3/latest/userguide/using-presigned-url.html). Upload multipart nên ký URL ngắn hạn cho từng part và cấp lại khi client xin.",
        },
        {
          t: "**URL là bearer token dùng lại** — ai cầm URL PUT cũng ghi được, và ghi đè object cùng key tới khi hết hạn.",
          why: "S3 cho dùng URL nhiều lần tới hạn (https://docs.aws.amazon.com/AmazonS3/latest/userguide/using-presigned-url.html) và PUT thay object cùng key (https://docs.aws.amazon.com/AmazonS3/latest/userguide/PresignedUrlUploadObject.html). Key do server sinh, mỗi upload một key, thì URL lộ chỉ ghi đè được file đang chờ của chính nó. Session URI của GCS cũng là token xác thực.",
        },
        {
          t: "**Ký kèm `Content-Type`** — client gửi `Content-Type` khác lúc ký thì S3 trả `SignatureDoesNotMatch`.",
          why: "AWS liệt kê `Content-Type` lệch lúc ký là một nguyên nhân của lỗi này (https://docs.aws.amazon.com/AmazonS3/latest/userguide/PresignedUrlUploadObject.html). Không ký thì client tự chọn `Content-Type`, kể cả `text/html`. Ký chỉ cố định header, không chứng minh byte đúng loại; xem Kiểm và phục vụ file không tin cậy.",
        },
        {
          t: "**Ép kích thước bằng presigned POST** — điều kiện `content-length-range` trong POST policy chặn file ngoài khoảng ngay tại S3.",
          why: "POST policy là JSON được ký, có hạn `expiration` và điều kiện như `[\"content-length-range\", 1048576, 10485760]` cho 1 đến 10 MiB (https://docs.aws.amazon.com/AmazonS3/latest/API/sigv4-HTTPPOSTConstructPolicy.html). Dùng presigned PUT thì worker phải đọc kích thước thật của object rồi mới nhận file.",
        },
        {
          t: "**Bucket policy chặn chữ ký cũ** — điều kiện `s3:signatureAge` từ chối URL ký quá lâu, bất kể hạn ghi trong URL.",
          why: "Ví dụ của AWS deny mọi request presigned có chữ ký cũ hơn 600000 ms, tức 10 phút (https://docs.aws.amazon.com/AmazonS3/latest/userguide/using-presigned-url.html). Đây là trần chung cho cả bucket khi code nào đó lỡ ký URL 7 ngày.",
        },
        {
          t: "**Ghi lại ai được cấp URL** — log S3 chỉ ghi người ký; app phải tự ghi người dùng, key, thao tác và hạn lúc cấp.",
          why: "Tạo presigned URL chạy cục bộ nên S3 không có event cấp phát. AWS gợi ý mỗi lần cấp dùng một role session riêng để nối log CloudTrail với bản ghi cấp phát của app (https://docs.aws.amazon.com/AmazonS3/latest/userguide/using-presigned-url.html).",
        },
      ],
    },
  ],
  tips: [
    "Gặp đề upload video: nói part size theo cỡ file, offset do server giữ, URL từng part ngắn hạn và được cấp lại.",
  ],
  cards: [
    ["Đặt hạn presigned URL 7 ngày mà URL chết sau 1 giờ, vì sao?", "URL ký bằng credential tạm (session `AssumeRole`) hết hạn cùng session, sớm hơn hạn ghi trong URL."],
    ["Vì sao client resume không tự nhớ offset?", "Byte đã gửi chưa chắc server đã lưu; hỏi server bằng `HEAD` của tus hoặc `ListParts` của S3 mới biết phần thật sự đã nhận."],
    ["Muốn chặn file trên 10 MiB ngay tại S3?", "Dùng presigned POST với điều kiện `content-length-range`; presigned PUT thì kiểm kích thước object sau khi nhận."],
  ],
  related: ["presigned"],
});
