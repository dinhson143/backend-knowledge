BK.topic({
  id: "live-video-ingest",
  track: "sd",
  section: "sd-tech",
  title: "Live Video Ingest: RTMP, SRT, WHIP",
  goal: "Đưa luồng live từ encoder tới packager và cộng độ trễ glass-to-glass từng chặng",
  needs: ["lb-gateway-cdn", "net-udp"],
  tldr: {
    t: "**Live ingest** nhận luồng từ encoder qua RTMP (TCP), SRT (UDP có retransmit) hoặc WHIP (WebRTC), transcode thời gian thực rồi cắt segment. **Glass-to-glass latency**: tổng trễ từ camera tới màn hình người xem.",
    why: "Khác VOD, live không có file gốc để làm lại: chặng nào chậm hơn thời gian thực thì trễ cộng dồn. Phần lớn trễ nằm ở chỗ phải chờ đủ một segment và chỗ player đứng lùi sau live edge. Ladder, playlist và cách player chọn bitrate (ABR) thuộc topic về adaptive bitrate streaming, không nhắc lại ở đây.",
  },
  story: {
    problem: "Streamer phát RTMP qua Wi-Fi chập chờn; TCP chờ gửi lại gói mất nên hình đứng.",
    idea: "Chọn giao thức ingest chịu được mất gói, giữ keyframe đều, và cộng từng chặng trễ thành một ngân sách.",
    tradeoff: "Trễ thấp nghĩa là buffer mỏng: mạng chập chờn thì rơi gói, giật hình thay vì chờ.",
  },
  sections: [
    {
      title: "Đường đi của một luồng live",
      intro: "Năm chặng từ encoder tới player. Mỗi chặng chạy liên tục, và chặng sau chỉ làm được khi chặng trước đã giao đủ dữ liệu.",
      flow: true,
      points: [
        {
          t: "**Encoder đẩy luồng** — encode H.264 hoặc HEVC rồi đẩy tới ingest bằng RTMP, SRT hoặc WHIP.",
          why: "URL RTMP có dạng `rtmp://server[:port]/app/playpath`, cổng TCP mặc định 1935 (https://ffmpeg.org/ffmpeg-protocols.html). Enhanced RTMP thêm HEVC, AV1, VP9, Opus vào RTMP và FLV, hai định dạng ra đời năm 2002 (https://github.com/veovera/enhanced-rtmp/blob/main/docs/enhanced/enhanced-rtmp-v2.md).",
        },
        {
          t: "**Ingest nhận phiên** — xác thực người phát, giữ kết nối, chuyển luồng sang transcode.",
          why: "WHIP gửi SDP offer bằng HTTP POST, nhận `201 Created` kèm SDP answer và URL phiên; kết thúc bằng HTTP DELETE tới URL đó. Endpoint MAY đòi bearer token và client MUST hỗ trợ; URL phiên SHOULD đủ ngẫu nhiên, POST SHOULD có rate limit (https://www.rfc-editor.org/rfc/rfc9725). Với RTMP và SRT, cách gửi stream key tuỳ nền tảng.",
        },
        {
          t: "**Transcode thời gian thực** — decode rồi encode ra nhiều rendition, ép keyframe về cùng mốc.",
          why: "Apple yêu cầu segment video bắt đầu bằng IDR và khuyên IDR mỗi 2 giây (https://developer.apple.com/documentation/http-live-streaming/hls-authoring-specification-for-apple-devices). FFmpeg ép keyframe đều bằng `-force_key_frames expr:gte(t,n_forced*2)` (https://ffmpeg.org/ffmpeg.html). Suy luận từ cơ chế: encoder chậm hơn thời gian thực thì hàng đợi khung hình dài ra và trễ tăng mãi.",
        },
        {
          t: "**Packager cắt segment** — đóng gói fMP4 thành segment và partial segment, cập nhật playlist ở origin.",
          why: "Apple khuyên segment 6 giây và bắt buộc fMP4 cho HEVC, AV1. LL-HLS: part target phải ít nhất bằng P95 RTT tới server, nên gấp ba P95 RTT, khuyên dùng 1 giây (https://developer.apple.com/documentation/http-live-streaming/hls-authoring-specification-for-apple-devices).",
        },
        {
          t: "**CDN và player** — CDN phát segment; player bắt đầu cách live edge một khoảng hold back.",
          why: "Bản nháp HLS 2nd Edition: `HOLD-BACK` ít nhất ba target duration, vắng thì hiểu là ba. `PART-HOLD-BACK` bắt buộc ít nhất gấp đôi part target, nên gấp ba (https://datatracker.ietf.org/doc/html/draft-pantos-hls-rfc8216bis). Spec của Apple bắt buộc gấp ba (https://developer.apple.com/documentation/http-live-streaming/hls-authoring-specification-for-apple-devices).",
        },
      ],
    },
    {
      title: "Chọn giao thức ingest",
      table: {
        head: ["Giao thức", "Transport", "Khi mất gói", "Hợp khi"],
        rows: [
          {
            cells: ["RTMP", "TCP, cổng mặc định 1935.", "TCP gửi lại; gói sau phải chờ gói mất.", "Encoder phổ thông, mạng ổn định."],
            why: "RTMP chạy trên TCP/IP (https://ffmpeg.org/ffmpeg-protocols.html). TCP giao byte theo thứ tự, nên một gói mất chặn mọi byte sau nó tới khi gửi lại xong; đây là tính chất của TCP, không riêng RTMP.",
          },
          {
            cells: ["SRT", "UDP, thêm ARQ và AES.", "Gửi lại trong cửa sổ latency; quá hạn thì bỏ.", "Contribution qua Internet công cộng."],
            why: "SRT dùng UDP nhưng thêm ARQ, ACK và quản lý độ trễ end-to-end. Mô tả chính thức là Internet-Draft cá nhân `draft-sharabayko-srt`, đã hết hạn, chưa thành RFC (https://datatracker.ietf.org/doc/html/draft-sharabayko-srt). Mã hoá AES 128, 192 hoặc 256 bit (https://github.com/Haivision/srt).",
          },
          {
            cells: ["WHIP", "WebRTC; signaling bằng một HTTP POST.", "Do lớp WebRTC xử lý.", "Phát từ trình duyệt hoặc hệ đã dùng WebRTC."],
            why: "RFC 9725 là Standards Track, mô tả giao thức HTTP để ingest WebRTC vào dịch vụ streaming hoặc CDN (https://www.rfc-editor.org/rfc/rfc9725). Xem WebRTC: signaling, NAT traversal, SFU.",
          },
        ],
      },
    },
    {
      title: "SRT giữ độ trễ cố định thế nào",
      intro: "Bốn bước của một gói SRT ở live mode, từ lúc gửi tới lúc giao cho decoder.",
      flow: true,
      points: [
        {
          t: "**Đóng dấu thời gian gốc** — sender ghi thời điểm encoder giao gói, lần gửi lại vẫn giữ dấu đó.",
          why: "Dùng giờ gửi thực tế thì gói gửi lại mang giờ mới và chèn sai chỗ trong luồng. Dấu thời gian tính bằng micro giây từ lúc mở kết nối (https://datatracker.ietf.org/doc/html/draft-sharabayko-srt).",
        },
        {
          t: "**Thoả thuận latency** — handshake chọn giá trị lớn hơn giữa hai đầu.",
          why: "`SRTO_RCVLATENCY` mặc định 120 ms ở live mode, 0 ở file mode; latency thật là max của giá trị bên nhận và `SRTO_PEERLATENCY` bên gửi (https://github.com/Haivision/srt/blob/master/docs/API/API-socket-options.md).",
        },
        {
          t: "**Gửi lại trong cửa sổ** — receiver báo NAK, sender gửi lại khi gói còn trong buffer.",
          why: "Gói chỉ gửi lại được khi còn nằm trong buffer trong khoảng latency; ACK thiếu quá latency thì sender bỏ gói (https://datatracker.ietf.org/doc/html/draft-sharabayko-srt). Suy ra latency phải đủ cho vài vòng RTT, nếu không gói mất không kịp bù.",
        },
        {
          t: "**Giao đúng giờ hoặc bỏ** — gói được giao lúc dấu thời gian cộng latency; gói mất quá giờ bị bỏ qua.",
          why: "TSBPD giữ khoảng cách giữa hai gói như lúc gửi, nên hút được jitter. `SRTO_TLPKTDROP` mặc định bật ở live mode: receiver bỏ gói trễ và giao gói sau đúng giờ (https://github.com/Haivision/srt/blob/master/docs/API/API-socket-options.md).",
        },
      ],
    },
    {
      title: "Ngân sách glass-to-glass",
      intro: "Cộng từng chặng để biết trễ nằm ở đâu. Số dưới đây là mặc định hoặc khuyến nghị, phép nhân là tính ra.",
      table: {
        head: ["Phần trễ", "Trễ do đâu", "Số tham chiếu"],
        rows: [
          {
            cells: ["Encode ở nguồn", "Encoder giữ khung hình để nén.", "Không có số chung; đo trên encoder thật."],
            why: "Chưa mở được tài liệu chính thức nêu số trễ chung cho encoder, nên đây là chặng phải đo chứ không tra bảng.",
          },
          {
            cells: ["Ingest SRT", "Buffer chờ gói gửi lại.", "120 ms mặc định ở live mode."],
            why: "Giá trị thật là max của hai đầu (https://github.com/Haivision/srt/blob/master/docs/API/API-socket-options.md). Suy luận từ cơ chế gửi lại: đường có RTT lớn cần latency lớn hơn mặc định.",
          },
          {
            cells: ["Đóng gói", "Phải đủ một segment hoặc part mới công bố.", "Segment 6 s; part khuyên 1 s."],
            why: "Ví dụ của Apple: segment 6 giây, partial segment 200 ms công bố sớm hơn segment cha (https://developer.apple.com/documentation/http-live-streaming/enabling-low-latency-http-live-streaming-hls).",
          },
          {
            cells: ["Player hold back", "Player đứng lùi sau live edge để có buffer.", "HLS thường 3 × 6 s = 18 s; LL-HLS 3 × 1 s = 3 s."],
            why: "Hai phép nhân là tính từ `HOLD-BACK` mặc định ba target duration và `PART-HOLD-BACK` ba part target của Apple. Đây là chặng lớn nhất, nên giảm trễ bắt đầu từ độ dài segment, không phải từ giao thức ingest.",
          },
          {
            cells: ["CDN tới player", "RTT và số lần hỏi playlist.", "Part target ít nhất bằng P95 RTT."],
            why: "LL-HLS cho player giữ request playlist chờ phần mới và tải trước partial segment kế tiếp, nên bớt vòng hỏi lại (https://developer.apple.com/documentation/http-live-streaming/enabling-low-latency-http-live-streaming-hls).",
          },
        ],
      },
    },
    {
      title: "Bẫy hay gặp",
      points: [
        {
          t: "**Keyframe từ encoder không đều**: packager không cắt được segment đúng nhịp.",
          why: "Segment phải bắt đầu bằng IDR (https://developer.apple.com/documentation/http-live-streaming/hls-authoring-specification-for-apple-devices). Suy luận: keyframe không theo mốc cố định thì ranh giới segment lệch giữa các rendition, nên transcode ép keyframe về cùng mốc.",
        },
        {
          t: "**Latency SRT nhỏ hơn vài RTT**: gói mất không kịp gửi lại và bị bỏ.",
          why: "Gói quá giờ phát bị TLPKTDROP bỏ qua và receiver giao tiếp gói sau (https://github.com/Haivision/srt/blob/master/docs/API/API-socket-options.md). Đổi lại, SRT giữ độ trễ end-to-end cố định (https://datatracker.ietf.org/doc/html/draft-sharabayko-srt).",
        },
        {
          t: "**Tối ưu ingest mà bỏ segment**: hold back của player mới là phần trễ lớn nhất.",
          why: "Buffer của ingest chỉ cỡ 120 ms mặc định của SRT, còn segment 6 giây kéo hold back lên 18 giây theo phép tính ở trên. Cần trễ thấp thì giảm segment hoặc bật partial segment trước.",
        },
      ],
    },
  ],
  tips: [
    "Hỏi \"giảm latency livestream\": cộng ngân sách từng chặng, chỉ ra hold back theo segment là phần lớn nhất.",
    "Nêu rõ SRT bỏ gói quá hạn để giữ trễ cố định; RTMP trên TCP phải chờ gửi lại gói mất.",
  ],
  cards: [
    ["Vì sao SRT chạy trên UDP mà vẫn tin cậy?", "Thêm ARQ: receiver báo NAK, sender gửi lại trong cửa sổ latency; gói quá hạn thì bỏ để giữ trễ cố định."],
    ["Segment 6 giây thì player HLS thường đứng lùi bao xa?", "`HOLD-BACK` mặc định ba target duration: khoảng 18 giây, chưa tính encode, đóng gói và mạng."],
    ["Vì sao transcode live phải ép keyframe?", "Segment phải bắt đầu bằng IDR, và mọi rendition cần cắt cùng mốc để player đổi bậc liền mạch."],
  ],
});
