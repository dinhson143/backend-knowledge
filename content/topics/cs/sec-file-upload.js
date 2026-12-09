BK.topic({
  id: "sec-file-upload",
  track: "cs",
  section: "cs-security",
  title: "Kiểm và phục vụ file không tin cậy",
  goal: "Kiểm, quét malware và phục vụ file người dùng upload mà không phát tán mã độc hay XSS",
  needs: ["sec-web-attacks", "pattern-blobs"],
  tldr: {
    t: "File upload là **input không tin cậy**, cả byte lẫn tên và `Content-Type`. Kiểm bằng allowlist, quét malware trước khi cho tải, phục vụ từ **domain riêng** với `attachment` và `nosniff`.",
    why: "Lớp kiểm nào cũng có cách vượt, nên OWASP khuyên kết hợp nhiều lớp thay vì dựa vào một (https://cheatsheetseries.owasp.org/cheatsheets/File_Upload_Cheat_Sheet.html).",
  },
  story: {
    problem: "User upload file HTML hoặc SVG có script; người khác mở link trên domain chính là script chạy với cookie của họ.",
    idea: "Không tin metadata client gửi, làm lại nội dung khi được, và phục vụ file từ origin không có cookie hay quyền gì.",
    tradeoff: "Bước quét làm file chậm sẵn sàng, và thêm một domain phải vận hành.",
  },
  diagrams: [
    {
      src: "content/svg/sec-file-upload-scan-gate.svg",
      caption: "Bucket policy chặn đọc tới khi GuardDuty gắn tag sạch, handler chỉ chuyển file sang READY với kết quả `NO_THREATS_FOUND`, rồi file được phục vụ từ domain riêng.",
      source: "https://docs.aws.amazon.com/guardduty/latest/ug/tag-based-access-s3-malware-protection.html",
    },
  ],
  sections: [
    {
      title: "Kiểm file lúc nhận",
      table: {
        head: ["Lớp kiểm", "Làm gì", "Bẫy thường gặp"],
        rows: [
          {
            cells: ["Phần mở rộng", "Allowlist theo nghiệp vụ, kiểm sau khi decode tên file", "Blocklist bỏ sót `.phtml`, `.pHp`, `.jpg.php`, `.php%00.jpg`"],
            why: "OWASP coi chặn theo đuôi là bảo vệ yếu nếu dùng một mình. Tên chứa dấu `:` nên bị từ chối vì NTFS alternate data stream (https://cheatsheetseries.owasp.org/cheatsheets/File_Upload_Cheat_Sheet.html).",
          },
          {
            cells: ["`Content-Type`", "Chỉ dùng để bắt client gửi nhầm loại", "Header do client đặt, giả được dễ dàng"],
            why: "OWASP chỉ dùng header này như kiểm tra nhanh cho lỗi vô tình, kèm allowlist. Presigned URL ký `Content-Type` cũng chỉ cố định header, không chứng minh nội dung.",
          },
          {
            cells: ["Magic bytes", "So chữ ký đầu file với loại mong đợi", "Không được dùng một mình vì vượt qua khá dễ"],
            why: "Chữ ký chỉ là vài byte đầu, phần còn lại của file có thể chứa bất cứ gì. OWASP xếp nó là một lớp trong nhiều lớp, không phải bằng chứng file an toàn.",
          },
          {
            cells: ["Tên file", "Server sinh tên ngẫu nhiên như UUID; tên gốc chỉ lưu ở DB", "Dùng tên client làm path mở đường cho path traversal"],
            why: "Buộc phải giữ tên người dùng thì giới hạn độ dài, chỉ cho ký tự an toàn, cấm dấu chấm hoặc gạch đầu tên. OWASP nhắc riêng luật ký tự không thay được kiểm path.",
          },
          {
            cells: ["Kích thước", "Giới hạn cả cỡ upload lẫn cỡ sau giải nén", "File nén nhỏ lúc upload có thể bung ra rất lớn"],
            why: "Pillow cảnh báo khi ảnh vượt `MAX_IMAGE_PIXELS` (mặc định 89.478.485 pixel, khoảng 0,25 GB ảnh 24-bit) và ném `DecompressionBombError` khi vượt gấp đôi. Đặt giá trị này thành `None` là tắt bảo vệ (https://pillow.readthedocs.io/en/stable/reference/Image.html).",
          },
          {
            cells: ["Làm lại nội dung", "Decode rồi encode lại ảnh, bỏ metadata; CDR cho PDF, DOCX", "Encode lại không đảm bảo sạch hoàn toàn"],
            why: "CDR (content disarm and reconstruction) dựng lại file chỉ từ phần hợp lệ. Thư viện xử lý ảnh, tài liệu cũng là bề mặt tấn công, nên OWASP khuyên chạy bản mới nhất trong sandbox có giới hạn tài nguyên.",
          },
        ],
      },
    },
    {
      title: "Quét malware trước khi cho tải",
      intro: "Ví dụ với GuardDuty Malware Protection for S3; antivirus tự chạy cũng đi đúng bốn bước này.",
      flow: true,
      points: [
        {
          t: "**Chặn đọc tới khi sạch** — bucket policy từ chối `GetObject` khi object chưa có tag `GuardDutyMalwareScanStatus` bằng `NO_THREATS_FOUND`.",
          why: "Mẫu policy của AWS còn cấm mọi principal khác GuardDuty gắn tag đó, nếu không ai có quyền tag cũng tự đánh dấu sạch được (https://docs.aws.amazon.com/guardduty/latest/ug/tag-based-access-s3-malware-protection.html).",
        },
        {
          t: "**Quét khi object được tạo** — GuardDuty quét object mới từ `PutObject`, POST, `CopyObject` và `CompleteMultipartUpload`.",
          why: "Có thể bật cho cả bucket hoặc tối đa 5 prefix; object được quét trong VPC cô lập rồi xoá bản tạm (https://docs.aws.amazon.com/guardduty/latest/ug/how-malware-protection-for-s3-gdu-works.html). Giới hạn cứng: object tới 100 GB, archive tới 100.000 file bên trong và 100 tầng lồng (https://docs.aws.amazon.com/guardduty/latest/ug/malware-protection-s3-quotas-guardduty.html).",
        },
        {
          t: "**Nhận kết quả** — GuardDuty gắn tag kết quả và phát event lên EventBridge, giao ít nhất một lần.",
          why: "Tag nhận một trong `NO_THREATS_FOUND`, `THREATS_FOUND`, `UNSUPPORTED`, `ACCESS_DENIED`, `FAILED` (https://docs.aws.amazon.com/guardduty/latest/ug/monitoring-malware-protection-s3-scans-gdu.html). Tagging phải bật trước khi object được upload; object đã đủ 10 tag thì chỉ còn event (https://docs.aws.amazon.com/guardduty/latest/ug/tag-based-access-s3-malware-protection.html). Handler phải idempotent.",
        },
        {
          t: "**Chốt trạng thái** — chỉ `NO_THREATS_FOUND` chuyển file sang `READY`; mọi giá trị khác giữ chặn và báo người vận hành.",
          why: "`UNSUPPORTED` là bị bỏ qua, ví dụ file có mật khẩu, archive nén tỉ lệ quá cao hoặc vượt quota; `FAILED` là lỗi nội bộ (https://docs.aws.amazon.com/guardduty/latest/ug/monitoring-malware-protection-s3-scans-gdu.html). Cả hai trường hợp máy quét chưa đọc nội dung, nên coi mọi giá trị khác `NO_THREATS_FOUND` là chưa sạch.",
        },
      ],
    },
    {
      title: "Phục vụ file cho người khác",
      table: {
        head: ["Biện pháp", "Chặn gì"],
        rows: [
          {
            cells: ["`Content-Disposition: attachment`", "Trình duyệt tải file về thay vì hiển thị như một trang web"],
            why: "`inline` là mặc định; `filename*` theo RFC 5987 cho tên có dấu (https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Content-Disposition). S3 đặt được header này qua `response-content-disposition` của presigned GET, chỉ với request có chữ ký (https://docs.aws.amazon.com/AmazonS3/latest/API/API_GetObject.html).",
          },
          {
            cells: ["`X-Content-Type-Options: nosniff`", "Trình duyệt không đoán file `text/plain` thành HTML để chạy"],
            why: "Với `nosniff`, trình duyệt dùng đúng `Content-Type` khai báo và chặn script, stylesheet có MIME sai (https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/X-Content-Type-Options).",
          },
          {
            cells: ["`Content-Security-Policy: sandbox`", "Lỡ hiển thị inline thì trang chạy ở origin rỗng, không có script"],
            why: "Không có `allow-same-origin` thì trang có origin `null`, không đọc được cookie hay `localStorage`; không có `allow-scripts` thì script không chạy. Directive này chỉ có hiệu lực ở response header, không ở thẻ `meta` (https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Content-Security-Policy/sandbox).",
          },
          {
            cells: ["Domain riêng cho file người dùng", "Script lọt qua không đặt hay đọc được cookie của domain chính"],
            why: "Subdomain chưa đủ: subdomain đặt được cookie cho domain cha, nên GitHub chuyển Pages sang `github.io` để chặn cookie tossing (https://github.blog/news-insights/the-library/yummy-cookies-across-domains/).",
          },
          {
            cells: ["`Content-Type` do server đặt", "Không trả lại loại client khai lúc upload, như `text/html`"],
            why: "Server lấy loại từ allowlist sau khi kiểm nội dung. Với S3, presigned GET đặt lại được bằng `response-content-type` (https://docs.aws.amazon.com/AmazonS3/latest/API/API_GetObject.html).",
          },
        ],
      },
    },
    {
      title: "Bẫy hay gặp",
      points: [
        {
          t: "**SVG là tài liệu có script** — xử lý SVG như HTML: chuyển sang ảnh bitmap hoặc chỉ phục vụ `attachment`.",
          why: "SVG có phần tử `<script>` như HTML (https://developer.mozilla.org/en-US/docs/Web/SVG/Reference/Element/script). Allowlist ghi \"ảnh\" mà gồm cả `image/svg+xml` là mở cửa cho XSS lưu trữ.",
        },
        {
          t: "**Quét sạch không thay kiểm quyền** — URL tải vẫn chỉ cấp cho người có quyền đọc file đó.",
          why: "OWASP yêu cầu người dùng được xác thực và có quyền phù hợp mới được truy cập hay sửa file. File sạch malware vẫn có thể là dữ liệu riêng của người khác.",
        },
      ],
    },
  ],
  tips: [
    "Phỏng vấn hỏi upload an toàn: nói ba lớp, kiểm lúc nhận, quét trước `READY`, phục vụ từ domain riêng với `attachment`.",
  ],
  cards: [
    ["Đã kiểm magic bytes, có cần quét malware nữa không?", "Có. Magic bytes chỉ xác nhận vài byte đầu đúng loại, phần còn lại của file vẫn có thể chứa mã độc."],
    ["Vì sao không phục vụ file người dùng từ `files.example.com`?", "Subdomain đặt được cookie cho domain cha, nên script trong file làm rối được phiên của domain chính; dùng domain đăng ký riêng."],
    ["GuardDuty trả `UNSUPPORTED` cho một file, app nên làm gì?", "Giữ file bị chặn như chưa sạch và báo người vận hành; chỉ `NO_THREATS_FOUND` mới được chuyển `READY`."],
  ],
});
