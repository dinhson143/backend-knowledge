BK.topic({
  id: "video-adaptive-streaming",
  track: "sd",
  section: "sd-tech",
  title: "Transcode & Adaptive Bitrate Streaming",
  goal: "Đóng gói video thành bitrate ladder, segment, playlist HLS/DASH cho player tự đổi bậc",
  needs: ["pattern-blobs", "lb-gateway-cdn"],
  tldr: {
    t: "Transcode ra nhiều **rendition** (bitrate ladder), cắt thành **segment** ngắn khớp ranh giới, ghi **playlist** HLS hoặc DASH. Player tải từng segment và chọn rendition theo mạng.",
    why: "Một file MP4 duy nhất buộc mọi người xem tải cùng một bitrate: mạng yếu thì đứng hình, mạng mạnh thì phí chất lượng. Segment là file HTTP tĩnh nên CDN cache được như ảnh. Player quyết định ở mỗi ranh giới segment, nên đổi chất lượng không cần server giữ trạng thái phiên. Luồng upload, queue transcode và CDN của cả hệ thống nằm ở đề Nền tảng video kiểu YouTube.",
  },
  story: {
    problem: "Người xem trên 4G yếu tải bản 1080p, buffer cạn sau vài giây và video đứng hình liên tục.",
    idea: "Chuẩn bị sẵn nhiều bản chất lượng cắt cùng nhịp, để player đổi bản ở ranh giới segment kế tiếp.",
    tradeoff: "Tốn compute transcode và dung lượng cho mỗi rendition, và latency live tăng theo độ dài segment.",
  },
  diagrams: [
    {
      src: "content/svg/video-adaptive-streaming-abr.svg",
      caption: "Ladder nhiều rendition cắt segment thẳng hàng theo IDR, playlist liệt kê rendition, và player chọn bậc cho từng segment theo mạng.",
      source: "https://www.rfc-editor.org/rfc/rfc8216",
    },
  ],
  sections: [
    {
      title: "Từ file gốc tới player",
      intro: "Năm bước của đường VOD. Ba bước đầu chạy một lần sau upload; hai bước cuối lặp lại ở mỗi người xem.",
      flow: true,
      points: [
        {
          t: "**Transcode ra ladder** — encode bản gốc thành nhiều cặp độ phân giải và bitrate.",
          why: "Bảng mẫu của Apple đi từ 416x234 ở 145 tới 1920x1080 ở 7800, chín bậc, và ghi rõ đây chỉ là một cách chọn. Bảng không ghi đơn vị; các mục khác của tài liệu dùng kbit/s (https://developer.apple.com/documentation/http-live-streaming/hls-authoring-specification-for-apple-devices). Xem Image Pipeline: resize, format, CDN.",
        },
        {
          t: "**Đặt keyframe đều** — mọi rendition có IDR frame ở cùng thời điểm để segment bắt đầu bằng IDR.",
          why: "IDR là frame giải mã được mà không cần frame trước. Apple yêu cầu segment video bắt đầu bằng IDR, khuyên IDR mỗi 2 giây, và khuyên mọi variant có ranh giới segment ở cùng thời điểm; với tvOS đây là bắt buộc (https://developer.apple.com/documentation/http-live-streaming/hls-authoring-specification-for-apple-devices).",
        },
        {
          t: "**Cắt segment và đóng gói** — chia mỗi rendition thành segment vài giây, thường là fMP4 hoặc MPEG-2 TS.",
          why: "RFC 8216 cho phép MPEG-2 TS, fragmented MPEG-4, packed audio và WebVTT (https://www.rfc-editor.org/rfc/rfc8216). Apple khuyên target duration 6 giây; HEVC và AV1 bắt buộc fMP4. CMAF là chuẩn đóng gói dựa trên fMP4 cho phép playlist HLS và MPD của DASH dùng chung một bộ segment (https://developer.apple.com/documentation/http-live-streaming/about-the-common-media-application-format-with-http-live-streaming-hls).",
        },
        {
          t: "**Ghi playlist** — multivariant playlist liệt kê rendition kèm `BANDWIDTH`; media playlist liệt kê segment.",
          why: "Mỗi `EXT-X-STREAM-INF` phải có `BANDWIDTH`, là bitrate đỉnh của segment trong variant đó, tính bằng bit/s. Media playlist có `EXT-X-TARGETDURATION`: độ dài mỗi segment làm tròn không được vượt giá trị này (https://www.rfc-editor.org/rfc/rfc8216).",
        },
        {
          t: "**Player chọn rendition mỗi segment** — đo băng thông và mức buffer, tải segment kế tiếp ở bậc phù hợp.",
          why: "Server không quyết định chất lượng; player đọc playlist rồi tự chọn. dash.js mặc định kết hợp một rule theo throughput và một rule theo buffer (BOLA), đổi qua lại giữa hai rule theo mức buffer hiện tại (https://dashif.org/dash.js/pages/usage/abr/settings.html).",
        },
      ],
    },
    {
      title: "HLS và DASH",
      table: {
        head: ["Khía cạnh", "HLS", "DASH"],
        rows: [
          {
            cells: ["Manifest", "Playlist `.m3u8`: một multivariant và mỗi rendition một media playlist.", "Một file MPD dạng XML."],
            why: "RFC 8216 phân biệt hai loại playlist theo URI bên trong: trỏ tới segment là media playlist, trỏ tới media playlist là master playlist (https://www.rfc-editor.org/rfc/rfc8216). Bản sửa rfc8216bis đổi tên thành multivariant playlist. DASH-IF ghi MPD là file XML theo schema của chuẩn DASH, ISO/IEC 23009-1 (https://dashif.org/Guidelines-TimingModel/).",
          },
          {
            cells: ["Cấu trúc", "Variant stream cộng rendition audio, phụ đề qua `EXT-X-MEDIA`.", "Period chứa adaptation set, adaptation set chứa representation."],
            why: "Theo DASH-IF, mỗi representation thuộc đúng một adaptation set và một period; segment của các representation trong cùng adaptation set được căn thẳng hàng (https://dashif.org/Guidelines-TimingModel/).",
          },
          {
            cells: ["Định dạng segment", "MPEG-2 TS hoặc fMP4; HEVC và AV1 chỉ fMP4.", "Thường là fMP4 theo ISO BMFF."],
            why: "MDN ghi MP4 phải được phân mảnh theo ISO BMFF mới chạy chắc với Media Source Extensions, phần player DASH trên web dùng (https://developer.mozilla.org/en-US/docs/Web/API/Media_Source_Extensions_API/Transcoding_assets_for_MSE).",
          },
          {
            cells: ["Chuẩn", "RFC 8216, bản sửa đang là Internet-Draft.", "ISO/IEC 23009-1."],
            why: "Phần low-latency của HLS nằm trong draft-pantos-hls-rfc8216bis, chưa phải RFC (https://datatracker.ietf.org/doc/html/draft-pantos-hls-rfc8216bis).",
          },
        ],
      },
    },
    {
      title: "Multivariant playlist mẫu",
      code: {
        lang: "text",
        lines: [
          "#EXTM3U",
          "#EXT-X-VERSION:6",
          ["#EXT-X-INDEPENDENT-SEGMENTS", "Mỗi segment giải mã được độc lập."],
          ["#EXT-X-MEDIA:NAME=\"English\",TYPE=AUDIO,GROUP-ID=\"audio-stereo-64\",LANGUAGE=\"en\",DEFAULT=YES,AUTOSELECT=YES,URI=\"english.m3u8\"", "Audio là rendition riêng, nhiều variant video dùng chung."],
          ["#EXT-X-STREAM-INF:BANDWIDTH=1123000,CODECS=\"avc1.64001f,mp4a.40.2\",AUDIO=\"audio-stereo-64\",RESOLUTION=620x334", "BANDWIDTH tính bằng bit/s."],
          ["video.m3u8", "Media playlist của bậc thấp."],
          "#EXT-X-STREAM-INF:BANDWIDTH=8123000,CODECS=\"avc1.640028,mp4a.40.2\",AUDIO=\"audio-stereo-64\",RESOLUTION=1916x1032",
          ["video-hq.m3u8", "Media playlist của bậc cao; player tự chọn giữa hai bậc."],
        ],
      },
    },
    {
      title: "VOD, live và low-latency",
      table: {
        head: ["Kiểu", "Playlist thay đổi thế nào", "Latency quyết định bởi"],
        rows: [
          {
            cells: ["VOD", "Đầy đủ từ đầu, kết thúc bằng `EXT-X-ENDLIST`.", "Không có khái niệm latency tới live edge."],
            why: "`EXT-X-ENDLIST` báo không còn segment nào được thêm, nên player không phải tải lại playlist (https://www.rfc-editor.org/rfc/rfc8216). Playlist và segment VOD không đổi nên CDN cache lâu được.",
          },
          {
            cells: ["Live HLS", "Server thêm segment mới; player tải lại playlist định kỳ.", "Độ dài segment và vị trí bắt đầu phát."],
            why: "Player tải lại sau ít nhất một target duration, hoặc nửa target duration nếu playlist chưa đổi. Player không nên bắt đầu ở segment cách cuối playlist dưới ba target duration (https://www.rfc-editor.org/rfc/rfc8216).",
          },
          {
            cells: ["Low-Latency HLS", "Thêm partial segment ở live edge; server giữ request playlist tới khi có phần mới.", "Độ dài partial segment và hold back."],
            why: "Ví dụ của Apple: segment 6 giây, partial segment 200 ms; tham số `_HLS_msn` bắt server giữ request tới khi có segment đó, thay cho polling. `EXT-X-PRELOAD-HINT` cho player gửi request trước khi phần kế tiếp xong (https://developer.apple.com/documentation/http-live-streaming/enabling-low-latency-http-live-streaming-hls).",
          },
        ],
      },
    },
    {
      title: "Bẫy hay gặp",
      points: [
        {
          t: "**Ranh giới segment lệch giữa rendition**: player đổi bậc giữa chừng thì hình giật hoặc phải tải lại.",
          why: "Đổi rendition chỉ gọn khi segment kế tiếp của bậc mới bắt đầu đúng thời điểm segment cũ kết thúc và bằng IDR. Vì vậy keyframe phải đặt theo thời gian cố định thay vì để encoder tự chèn ở cảnh cắt (https://developer.apple.com/documentation/http-live-streaming/hls-authoring-specification-for-apple-devices).",
        },
        {
          t: "**`BANDWIDTH` khai thấp hơn thực tế**: player chọn bậc quá cao rồi rebuffer.",
          why: "RFC 8216 định nghĩa `BANDWIDTH` là bitrate đỉnh của segment, không phải trung bình; `AVERAGE-BANDWIDTH` là thuộc tính riêng (https://www.rfc-editor.org/rfc/rfc8216). Đo từ segment thật sau khi đóng gói thay vì lấy số cấu hình encoder.",
        },
        {
          t: "**Segment ngắn hơn không miễn phí**: latency và độ nhạy đổi bậc tốt hơn nhưng số request và file tăng.",
          why: "Đây là suy luận từ cơ chế: mỗi segment là một request HTTP và một object trên CDN, và mỗi segment phải bắt đầu bằng IDR nên segment ngắn kéo theo IDR dày hơn. LL-HLS giữ segment thường và chỉ thêm partial segment ở live edge, rồi bỏ chúng khỏi playlist khi đã cách live edge quá ba target duration (https://datatracker.ietf.org/doc/html/draft-pantos-hls-rfc8216bis).",
        },

      ],
    },
  ],
  tips: [
    "Nói theo thứ tự: ladder, segment khớp IDR, playlist, player tự chọn bậc; rồi mới tới CDN.",
    "Live: nêu latency tỉ lệ với độ dài segment và LL-HLS dùng partial segment cùng blocking reload.",
  ],
  cards: [
    ["Vì sao mọi rendition phải có ranh giới segment trùng nhau?", "Player đổi bậc ở ranh giới segment; lệch thời điểm hoặc không bắt đầu bằng IDR thì giải mã sai hoặc giật hình."],
    ["Ai quyết định chất lượng video trong adaptive streaming?", "Player: nó đọc playlist, đo băng thông và buffer, rồi chọn rendition cho segment kế tiếp."],
    ["CMAF giải quyết vấn đề gì?", "Playlist HLS và MPD của DASH trỏ chung một bộ segment fMP4, nên chỉ lưu một bản và CDN cache chung."],
  ],
});
