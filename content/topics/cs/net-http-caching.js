BK.topic({
  id: "net-http-caching",
  track: "cs",
  section: "cs-net",
  title: "HTTP Caching: freshness, Vary, stale",
  goal: "Đặt header cache đúng cho HTML, asset, API riêng tư và lúc origin lỗi",
  needs: ["net-http-semantics"],
  tldr: {
    t: "Thiếu `Cache-Control` thì cache **tự đoán** thời hạn. Mỗi response nên có header tường minh theo loại: HTML `no-cache`, asset có hash `immutable`, dữ liệu riêng `private`.",
    why: "RFC 9111 cho cache tự tính heuristic freshness khi response không có thời hạn tường minh (https://www.rfc-editor.org/rfc/rfc9111#section-4.2.2). MDN kết luận gần như mọi response nên ghi rõ `Cache-Control` (https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/Caching).",
  },
  story: {
    problem: "Deploy JS mới nhưng user vẫn chạy bản cũ, còn API trả hồ sơ cá nhân lại bị CDN phát cho người khác.",
    idea: "Tên file đổi theo nội dung thì cache lâu; HTML luôn hỏi lại; dữ liệu riêng cấm shared cache lưu.",
    tradeoff: "Phải quản lý header cho từng loại response, và mỗi lớp cache đọc header theo cách riêng.",
  },
  diagrams: [
    {
      src: "content/svg/net-http-caching-stale-timeline.svg",
      caption: "Cùng `max-age=600`, `must-revalidate` bắt hỏi origin ngay khi hết hạn, còn `stale-while-revalidate` và `stale-if-error` cho trả bản cũ thêm một khoảng.",
      source: "https://www.rfc-editor.org/rfc/rfc5861",
    },
  ],
  table: {
    head: ["Loại response", "Header nên gửi"],
    rows: [
      {
        cells: ["HTML trang chính", "`Cache-Control: no-cache` kèm `ETag` hoặc `Last-Modified`"],
        why: "`no-cache` cho lưu nhưng bắt hỏi lại trước khi dùng, nên HTML luôn mới mà vẫn nhận 304 không body khi chưa đổi (https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/Caching). HTML chứa URL của asset, nên nó phải mới để trỏ đúng bản asset.",
      },
      {
        cells: ["Asset có hash trong tên (`app.3f9a.js`)", "`max-age=31536000, immutable`"],
        why: "Nội dung đổi thì URL đổi, nên bản ở URL cũ không bao giờ sai. `immutable` báo client đừng gửi conditional request lúc reload khi còn tươi (https://www.rfc-editor.org/rfc/rfc8246#section-2). Hết hạn thì vẫn revalidate như thường.",
      },
      {
        cells: ["API trả dữ liệu riêng của user", "`Cache-Control: no-cache, private`"],
        why: "`private` cấm shared cache như CDN, proxy lưu; browser của chính user vẫn lưu được (https://www.rfc-editor.org/rfc/rfc9111#section-5.2.2.7). MDN: có cookie không làm response thành riêng tư, phải ghi `private` rõ ràng.",
      },
      {
        cells: ["Token, dữ liệu nhạy cảm", "`Cache-Control: no-store`"],
        why: "Chỉ `no-store` cấm lưu hẳn (https://www.rfc-editor.org/rfc/rfc9111#section-5.2.2.5). MDN khuyên đừng rải `no-store` mọi nơi vì mất cả back/forward cache của browser; nên ưu tiên `no-cache` kèm `private`.",
      },
      {
        cells: ["API công khai đổi vài phút một lần", "`max-age` ngắn kèm `stale-while-revalidate`"],
        why: "Ví dụ RFC 5861: `max-age=600, stale-while-revalidate=30` cho trả bản cũ thêm 30 giây trong lúc revalidate ở nền (https://www.rfc-editor.org/rfc/rfc5861#section-3.1). RFC 9111 xếp `s-maxage` vào nhóm directive cấm cache trả bản cũ, nên ghép nó với `stale-while-revalidate` là hai chỉ dẫn ngược nhau (https://www.rfc-editor.org/rfc/rfc9111#section-4.2.4).",
      },
      {
        cells: ["Muốn shared cache giữ khác browser", "`max-age` cho browser, `s-maxage` cho CDN và proxy"],
        why: "`s-maxage` chỉ áp cho shared cache và đè `max-age`; nó kèm nghĩa `proxy-revalidate`, nên hết hạn là phải hỏi lại origin (https://www.rfc-editor.org/rfc/rfc9111#section-5.2.2.10).",
      },
      {
        cells: ["Muốn CDN giữ lâu hơn mọi cache khác", "`CDN-Cache-Control` riêng, `Cache-Control` cho phần còn lại"],
        why: "CDN hỗ trợ field này thì bỏ qua `Cache-Control` và `Expires` của response; browser vẫn theo `Cache-Control` (https://www.rfc-editor.org/rfc/rfc9213#section-2.2). Ví dụ trong RFC: `CDN-Cache-Control: max-age=600` cho CDN, `s-maxage=120` cho shared cache khác, `max-age=60` cho phần còn lại (https://www.rfc-editor.org/rfc/rfc9213#section-3.1).",
      },
    ],
  },
  sections: [
    {
      title: "Cache key và Vary",
      table: {
        head: ["Khái niệm", "Là gì"],
        rows: [
          {
            cells: ["Cache key", "Tối thiểu là method cộng URI; nhiều cache chỉ lưu GET nên chỉ dùng URI."],
            why: "Hai request cùng key thì nhận cùng response đã lưu (https://www.rfc-editor.org/rfc/rfc9111#section-2). Mọi thứ nằm ngoài key mà vẫn làm đổi response là nguồn lỗi trả nhầm nội dung.",
          },
          {
            cells: ["`Vary`", "Liệt kê header request phải khớp thì mới dùng lại bản đã lưu."],
            why: "Response có `Vary: Accept-Language` thì bản tiếng Anh và tiếng Nhật được lưu tách (https://www.rfc-editor.org/rfc/rfc9111#section-4.1). Header vắng mặt chỉ khớp với request cũng vắng header đó.",
          },
          {
            cells: ["`Vary: *`", "Không bao giờ khớp: mọi request phải về origin."],
            why: "RFC 9111 quy định bản lưu có `Vary` chứa `*` luôn trượt khi so (https://www.rfc-editor.org/rfc/rfc9111#section-4.1).",
          },
          {
            cells: ["`Vary: User-Agent` hoặc `Cookie`", "Số biến thể rất lớn, tỉ lệ hit giảm mạnh."],
            why: "MDN khuyên tránh `Vary: User-Agent` vì số biến thể quá lớn làm cơ hội dùng lại giảm mạnh, và với nội dung cá nhân thì dùng `private` thay vì `Vary` theo cookie (https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/Caching).",
          },
        ],
      },
    },
    {
      title: "Bản cũ khi hết hạn hoặc origin lỗi",
      table: {
        head: ["Directive", "Cache được làm gì khi bản đã cũ", "Dùng khi"],
        rows: [
          {
            cells: ["`stale-while-revalidate=N`", "Trả bản cũ tối đa N giây, đồng thời hỏi lại origin ở nền", "Chậm vài giây không sao, cần latency thấp"],
            why: "Request không phải chờ revalidate; quá N giây mà chưa revalidate được thì request sau chờ như thường (https://www.rfc-editor.org/rfc/rfc5861#section-3). Nội dung gần như không đổi thì đặt `max-age` dài hơn là thêm directive này.",
          },
          {
            cells: ["`stale-if-error=N`", "Origin lỗi 500, 502, 503, 504 thì trả bản cũ tối đa N giây", "Thà cũ còn hơn lỗi"],
            why: "Ví dụ RFC: `max-age=600, stale-if-error=1200` thì tới 1800 giây tuổi vẫn trả được bản cũ khi origin lỗi (https://www.rfc-editor.org/rfc/rfc5861#section-4). Dùng được cả trong request lẫn response.",
          },
          {
            cells: ["`must-revalidate`", "Không được trả bản cũ; mất kết nối origin thì trả lỗi, thường 504", "Dữ liệu cũ gây sai nghiệp vụ"],
            why: "RFC 9111 chỉ khuyên dùng khi trả bản chưa xác nhận có thể gây sai, như giao dịch tài chính lặng lẽ không chạy (https://www.rfc-editor.org/rfc/rfc9111#section-5.2.2.2).",
          },
        ],
      },
    },
    {
      title: "Bẫy của shared cache",
      points: [
        {
          t: "**Thiếu header vẫn bị cache**: 200, 301, 404 đều có thể được giữ theo thời hạn tự đoán.",
          why: "RFC 9110 liệt kê mã heuristically cacheable: 200, 203, 204, 206, 300, 301, 308, 404, 405, 410, 414, 501 (https://www.rfc-editor.org/rfc/rfc9110#section-15.1). Có `Last-Modified` thì cache được khuyến khích lấy tối đa một phần, thường 10%, khoảng thời gian từ lúc sửa (https://www.rfc-editor.org/rfc/rfc9111#section-4.2.2).",
        },
        {
          t: "**`Set-Cookie` không chặn cache**: response kèm cookie phiên vẫn có thể phát cho user khác.",
          why: "RFC 9111 nói rõ response cacheable có `Set-Cookie` có thể, và thường, được dùng cho request sau (https://www.rfc-editor.org/rfc/rfc9111#section-7.3). Muốn chặn thì gửi `private` hoặc `no-store`.",
        },
        {
          t: "**Thêm `s-maxage`, `public` hay `must-revalidate`** vào response cho request có `Authorization` là cho CDN chia sẻ nó.",
          why: "Mặc định shared cache không dùng lại response của request có `Authorization`; ba directive này mở khoá điều đó (https://www.rfc-editor.org/rfc/rfc9111#section-3.5). Copy `s-maxage=60` từ endpoint công khai sang endpoint có auth là đủ lộ dữ liệu.",
        },
        {
          t: "**`POST` thành công chỉ xoá cache trên đường nó đi qua**, không xoá ở edge khác.",
          why: "Cache phải invalidate URI đích khi method unsafe trả 2xx hoặc 3xx, nhưng chỉ ở các cache request đi qua (https://www.rfc-editor.org/rfc/rfc9111#section-4.4). Edge ở vùng khác vẫn giữ bản cũ tới hết hạn.",
        },
      ],
    },
  ],
  tips: [
    "Hỏi deploy frontend: nói asset đặt hash vào tên và cache một năm, HTML `no-cache` để luôn trỏ bản mới.",
    "Thấy response có auth hoặc cookie mà CDN cache được: kiểm `private`, `s-maxage`, `public` trước tiên.",
  ],
  cards: [
    ["Response không có `Cache-Control` thì có bị cache không?", "Có thể. Mã như 200, 301, 404 được cache tự tính thời hạn, thường tới 10% thời gian từ `Last-Modified`."],
    ["Vì sao asset nên có hash trong tên?", "Nội dung đổi thì URL đổi, nên cache `max-age` một năm kèm `immutable` mà không lo trả bản cũ."],
    ["`stale-while-revalidate` khác `stale-if-error` thế nào?", "SWR trả bản cũ trong lúc revalidate ở nền. SIE trả bản cũ khi origin lỗi 5xx."],
  ],
});
