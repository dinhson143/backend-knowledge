BK.topic({
  id: "image-pipeline",
  track: "sd",
  section: "sd-tech",
  title: "Image Pipeline: resize, format, CDN",
  goal: "Phục vụ ảnh đúng kích cỡ và định dạng cho từng thiết bị, resize rồi cache ở CDN",
  needs: ["pattern-blobs", "lb-gateway-cdn"],
  tldr: {
    t: "**Image pipeline** giữ bản gốc trong blob storage và sinh **biến thể** theo kích cỡ, định dạng: tạo trước lúc upload, hoặc **resize theo yêu cầu** rồi cache ở CDN.",
    why: "Bản gốc là thứ duy nhất không tạo lại được; biến thể là dữ liệu dẫn xuất, mất thì sinh lại từ bản gốc. Giải pháp Dynamic Image Transformation của AWS biến đổi ảnh theo tham số URL nên không phải giữ nhiều phiên bản của cùng một ảnh (https://docs.aws.amazon.com/solutions/latest/serverless-image-handler/solution-overview.html).",
  },
  story: {
    problem: "App trả ảnh gốc 4000px cho ô thumbnail 200px: trang chậm, tốn băng thông, đổi layout lại phải chạy lại job resize.",
    idea: "Giữ bản gốc, sinh biến thể từ tham số trên URL, CDN cache từng biến thể ở edge.",
    tradeoff: "Lần gọi đầu của mỗi biến thể chậm, và URL nhận tham số tuỳ ý dễ bị lạm dụng để đốt CPU.",
  },
  diagrams: [
    {
      src: "content/svg/image-pipeline-on-demand.svg",
      caption: "Ảnh theo yêu cầu: trình duyệt chọn biến thể, CDN tra cache, miss thì service resize tải bản gốc, biến đổi, rồi trả kèm header cache để lần sau hit ở edge.",
      source: "https://docs.aws.amazon.com/solutions/latest/serverless-image-handler/architecture-overview.html",
    },
  ],
  table: {
    head: ["", "Tạo trước lúc upload", "Resize theo yêu cầu"],
    rows: [
      {
        cells: ["Chạy khi nào", "Worker chạy sau event upload, sinh đủ bộ kích cỡ.", "Biến thể bị gọi lần đầu và miss ở CDN."],
        why: "Tạo trước thường nghe event của blob storage: S3 gửi event cho prefix ảnh gốc, worker ghi biến thể sang prefix khác để không tự kích hoạt lại (https://docs.aws.amazon.com/AmazonS3/latest/userguide/EventNotifications.html). Xem Handling Large Blobs.",
      },
      {
        cells: ["Lưu gì", "Mọi biến thể nằm trong blob storage, cả cỡ ít ai xem.", "Chỉ bản gốc; biến thể nằm trong cache của CDN."],
        why: "Khi miss, Cloudflare Images cache luôn ảnh gốc để các biến thể sau khỏi gọi lại origin (https://developers.cloudflare.com/images/transform-images/transform-via-url/).",
      },
      ["Thêm kích cỡ mới", "Phải backfill toàn bộ ảnh cũ.", "Đổi tham số trên URL, không cần job."],
      ["Lần xem đầu", "Nhanh vì file đã có sẵn.", "Chậm hơn: tải gốc, decode, resize, encode."],
      ["Chọn khi", "Bộ kích cỡ cố định, ảnh được xem ngay sau upload.", "Nhiều thiết bị, layout đổi thường xuyên."],
    ],
  },
  sections: [
    {
      title: "Request ảnh theo yêu cầu đi qua CDN",
      intro: "Một ảnh thumbnail chưa từng được gọi đi qua năm bước; lần sau chỉ còn bước một và hai.",
      flow: true,
      points: [
        {
          t: "**Client chọn biến thể** — trình duyệt chọn URL theo `srcset`, `sizes` hoặc `<picture>`.",
          why: "`srcset` liệt kê nhiều độ rộng, `sizes` cho biết ảnh chiếm bao nhiêu màn hình, trình duyệt tự chọn file nhỏ nhất đủ nét (https://developer.mozilla.org/en-US/docs/Web/HTML/Guides/Responsive_images). `<picture>` kèm `<source type=\"image/avif\">` và `<img>` JPEG cho trình duyệt có đường fallback (https://developer.mozilla.org/en-US/docs/Web/Media/Guides/Formats/Image_types).",
        },
        {
          t: "**CDN tra cache** — key gồm ảnh nguồn và tham số biến đổi; hit thì trả từ edge.",
          why: "Cloudflare tìm kết quả đã cache cho cùng ảnh nguồn và cùng tham số tối ưu; hit thì trả ngay từ edge mà không gọi origin (https://developers.cloudflare.com/images/transform-images/transform-via-url/). Cấu hình cache key: xem CDN: cache key, purge, poisoning.",
        },
        {
          t: "**Miss thì gọi service resize** — service kiểm tham số hoặc chữ ký URL rồi tải bản gốc.",
          why: "Giải pháp của AWS có tính năng request signing (https://docs.aws.amazon.com/solutions/latest/serverless-image-handler/solution-overview.html); dùng nó để từ chối URL không do server ký là suy luận về mục đích. Bản chạy trên Lambda nhận ảnh tới 6 MB, bản chạy trên ECS tới 100 MB (https://docs.aws.amazon.com/solutions/latest/serverless-image-handler/architecture-overview.html).",
        },
        {
          t: "**Decode, resize, encode** — giữ tỉ lệ, không phóng to, nén theo quality đã chọn.",
          why: "Chế độ `fit` mặc định của Cloudflare là `scale-down`: vừa khung, giữ tỉ lệ, không phóng to; quality mặc định cho JPEG, WebP, AVIF là 85 (https://developers.cloudflare.com/images/optimization/features/). `Image.thumbnail` của Pillow giữ tỉ lệ và gọi `draft()` để decode JPEG ở độ phân giải thấp hơn (https://pillow.readthedocs.io/en/stable/reference/Image.html).",
        },
        {
          t: "**Trả kèm header cache** — biến thể cache lâu; ảnh đổi thì URL đổi.",
          why: "Ở Cloudflare, ảnh đã tối ưu theo luật cache của ảnh gốc, tối thiểu một giờ; không purge riêng từng biến thể được, purge URL gốc thì purge mọi biến thể (https://developers.cloudflare.com/images/optimization/features/). Đặt version hoặc hash vào URL tránh phải purge; đây là suy luận, xem HTTP Caching: freshness, Vary, stale.",
        },
      ],
    },
    {
      title: "Chọn định dạng",
      table: {
        head: ["Định dạng", "Nén", "Trong suốt", "Dùng cho"],
        rows: [
          {
            cells: ["AVIF", "Lossy và lossless", "Có", "Ảnh chụp; phải kèm định dạng fallback."],
            why: "MDN khuyên ưu tiên WebP hoặc AVIF cho ảnh raster vì nén tốt hơn PNG, JPEG, GIF; AVIF cần fallback qua `<picture>` (https://developer.mozilla.org/en-US/docs/Web/Media/Guides/Formats/Image_types).",
          },
          {
            cells: ["WebP", "Lossy và lossless", "Có", "Ảnh chụp và ảnh có nền trong suốt."],
            why: "WebP lossy dùng VP8, lossless dùng Huffman, LZ77 hoặc color cache; MDN khuyên kèm fallback JPEG hoặc PNG (https://developer.mozilla.org/en-US/docs/Web/Media/Guides/Formats/Image_types).",
          },
          ["JPEG", "Lossy", "Không", "Fallback cho ảnh chụp."],
          {
            cells: ["PNG", "Lossless", "Có", "Screenshot, sơ đồ, line art cần nét."],
            why: "JPEG không có alpha channel nên ảnh cần trong suốt phải fallback về PNG (https://developer.mozilla.org/en-US/docs/Web/Media/Guides/Formats/Image_types).",
          },
        ],
      },
    },
    {
      title: "Định dạng tự động và cache key",
      points: [
        {
          t: "**Một URL trả nhiều định dạng** thì cache phải biết tiêu chí: `Vary: Accept` hoặc định dạng nằm trong cache key.",
          why: "Server chọn nội dung theo header request thì phải gửi `Vary` để cache chọn lại được bản đúng (https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/Content_negotiation). Thiếu nó, cache có thể trả AVIF cho trình duyệt không đọc được AVIF.",
        },
        {
          t: "**Chuẩn hoá `Accept`** thành vài giá trị như `avif`, `webp`, `jpeg` trước khi đưa vào cache key.",
          why: "Chuỗi `Accept` khác nhau theo trình duyệt và ngữ cảnh (https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/Content_negotiation), nên cache theo nguyên chuỗi chia một ảnh thành nhiều bản. Ví dụ Worker của Cloudflare cho `format=auto` đọc `Accept`, thử AVIF trước rồi WebP (https://developers.cloudflare.com/images/optimization/features/).",
        },
      ],
    },
    {
      title: "Bẫy an toàn và chi phí",
      points: [
        {
          t: "**Decompression bomb** — file vài KB khai kích thước pixel khổng lồ; chặn theo số pixel trước khi decode.",
          why: "Pillow đặt `MAX_IMAGE_PIXELS` là 89.478.485 (khoảng 0,25 GB với ảnh 24-bit): vượt thì cảnh báo, vượt gấp đôi thì ném `DecompressionBombError` (https://pillow.readthedocs.io/en/stable/reference/Image.html). Kiểm file lúc nhận: xem Kiểm và phục vụ file không tin cậy.",
        },
        {
          t: "**Giới hạn số biến thể** — chỉ nhận bộ kích cỡ cho trước, hoặc bắt URL có chữ ký.",
          why: "Mỗi tổ hợp tham số mới là một lần resize ở origin và một bản cache riêng, nên kẻ xấu đổi `width` liên tục là đốt CPU và làm cache trượt. Đây là suy luận từ cách cache key ghép tham số.",
        },
        {
          t: "**Xử lý EXIF** — xoay ảnh theo orientation, rồi bỏ metadata như toạ độ GPS trước khi phục vụ.",
          why: "`ImageOps.exif_transpose` xoay ảnh theo tag Orientation khác 1 rồi xoá tag đó (https://pillow.readthedocs.io/en/stable/reference/ImageOps.html). Bỏ metadata mà không xoay trước thì ảnh có thể hiện sai hướng; đây là suy luận từ việc hướng hiển thị nằm trong tag Orientation.",
        },
      ],
    },
  ],
  tips: [
    "Bài có ảnh: nói bản gốc là nguồn sự thật, biến thể tạo trước hay theo yêu cầu, CDN cache theo key nào.",
  ],
  cards: [
    ["Khi nào resize theo yêu cầu hơn tạo trước?", "Khi nhiều thiết bị và layout đổi thường xuyên: thêm kích cỡ chỉ cần đổi URL, không phải backfill toàn bộ ảnh cũ."],
    ["Trả AVIF hay WebP cùng một URL thì cache cần gì?", "Biết tiêu chí chọn: `Vary: Accept` hoặc đưa định dạng đã chuẩn hoá vào cache key."],
    ["Vì sao không cho client tự đặt `width` tuỳ ý?", "Mỗi giá trị mới là một lần resize ở origin và một bản cache riêng, dễ bị lạm dụng để đốt CPU."],
  ],
});
