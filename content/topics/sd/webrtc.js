BK.topic({
  id: "webrtc",
  track: "sd",
  section: "sd-core",
  title: "WebRTC: signaling, NAT traversal, SFU",
  goal: "Thiết kế phần kết nối cho gọi video: signaling, STUN/TURN và chọn mesh hay SFU",
  needs: ["networking"],
  tldr: {
    t: "WebRTC gửi audio, video, data thẳng giữa hai trình duyệt. Cần ba mảnh: **signaling** tự làm để đổi SDP và candidate, **ICE** dùng STUN/TURN để xuyên NAT, và **SFU** khi gọi nhóm.",
    why: "MDN: WebRTC không quy định cách truyền signaling, dùng WebSocket hay `fetch()` đều được (https://developer.mozilla.org/en-US/docs/Web/API/WebRTC_API/Signaling_and_video_calling). ICE là framework giúp trình duyệt nối được với peer qua firewall và NAT, dùng STUN và/hoặc TURN (https://developer.mozilla.org/en-US/docs/Web/API/WebRTC_API/Protocols).",
  },
  story: {
    problem: "Hai máy đều sau NAT, không biết địa chỉ public của nhau, nên không gửi gói trực tiếp được.",
    idea: "Đổi mô tả phiên qua server signaling, thử mọi cặp địa chỉ, không được thì relay qua TURN.",
    tradeoff: "Phải vận hành thêm signaling, STUN, TURN, SFU; TURN và SFU tốn băng thông server.",
  },
  diagrams: [
    {
      src: "content/svg/webrtc-call-setup.svg",
      caption: "Năm bước thiết lập cuộc gọi: offer và answer qua signaling, gom candidate từ STUN/TURN, ICE thử từng cặp, rồi media SRTP chảy thẳng hoặc vòng qua TURN.",
      source: "https://developer.mozilla.org/en-US/docs/Web/API/WebRTC_API/Signaling_and_video_calling",
    },
  ],
  sections: [
    {
      title: "Thiết lập một cuộc gọi",
      intro: "Năm bước từ lúc bấm gọi tới lúc media chảy; candidate có thể gửi dần song song với bước 1 và 2.",
      flow: true,
      points: [
        {
          t: "**Caller gửi offer** — tạo SDP offer, đặt làm local description rồi gửi qua signaling.",
          why: "SDP mô tả phiên: codec, độ phân giải, định dạng, mã hoá; nó là metadata, không phải media (https://developer.mozilla.org/en-US/docs/Web/API/WebRTC_API/Protocols). Ví dụ của MDN gọi `createOffer()`, `setLocalDescription()` rồi gửi message `video-offer` qua WebSocket.",
        },
        {
          t: "**Callee trả answer** — đặt offer làm remote description, tạo SDP answer và gửi ngược lại.",
          why: "Callee gọi `setRemoteDescription()`, `createAnswer()`, `setLocalDescription()`; caller nhận answer rồi `setRemoteDescription()` (https://developer.mozilla.org/en-US/docs/Web/API/WebRTC_API/Signaling_and_video_calling). Server signaling chỉ chuyển tiếp, coi nội dung là hộp đen.",
        },
        {
          t: "**Gom và đổi candidate** — mỗi bên thu địa chỉ có thể dùng và gửi cho bên kia qua signaling.",
          why: "RFC 8445: server-reflexive candidate lấy qua STUN hoặc TURN, relayed candidate lấy qua TURN (https://www.rfc-editor.org/rfc/rfc8445). MDN nhắc `addIceCandidate()` phải chạy sau khi đã đặt remote description, nên signaling không được đảo thứ tự message.",
        },
        {
          t: "**ICE kiểm tra kết nối** — thử từng cặp candidate theo độ ưu tiên và chọn cặp chạy được.",
          why: "Mỗi lần kiểm tra là một giao dịch STUN request/response từ candidate local tới candidate remote (https://www.rfc-editor.org/rfc/rfc8445). RFC khuyên relayed candidate có type preference 0, nghĩa là chỉ dùng khi không còn cách khác.",
        },
        {
          t: "**Media chảy có mã hoá** — audio, video qua SRTP, data channel qua DTLS, theo cặp đã chọn.",
          why: "RFC 8827 bắt buộc mọi media channel dùng SRTP, cấm RTP không mã hoá, và DTLS-SRTP phải được đề xuất cho mọi media channel; data channel phải bảo vệ bằng DTLS (https://www.rfc-editor.org/rfc/rfc8827).",
        },
      ],
    },
    {
      title: "Ba loại candidate",
      table: {
        head: ["Candidate", "Là địa chỉ nào", "Lấy từ"],
        rows: [
          {
            cells: ["Host", "IP và port trên chính máy; máy sau NAT thì đây là IP private.", "Card mạng của máy."],
            why: "RFC 8445 định nghĩa host candidate là candidate có được khi bind một port trên một IP của host (https://www.rfc-editor.org/rfc/rfc8445). RFC cũng ghi hai máy cùng sau NAT thì địa chỉ interface khó nối thẳng với nhau, nên host candidate chủ yếu chạy khi cùng mạng hoặc có IP public.",
          },
          {
            cells: ["Server-reflexive", "IP và port public mà NAT cấp cho máy.", "Hỏi STUN server."],
            why: "STUN server trả lời địa chỉ public của client và client có truy cập được từ ngoài NAT hay không (https://developer.mozilla.org/en-US/docs/Web/API/WebRTC_API/Protocols). Peer-reflexive là biến thể phát hiện ra trong lúc kiểm tra kết nối.",
          },
          {
            cells: ["Relayed", "Địa chỉ trên TURN server, mọi gói đi vòng qua đó.", "Xin cấp từ TURN server."],
            why: "Symmetric NAT chỉ nhận kết nối từ peer máy đã từng liên lạc, nên địa chỉ từ STUN vô dụng; TURN relay toàn bộ dữ liệu để vượt qua (https://developer.mozilla.org/en-US/docs/Web/API/WebRTC_API/Protocols).",
          },
        ],
      },
    },
    {
      title: "Gọi nhóm: mesh, SFU hay MCU",
      table: {
        head: ["Topology", "Cách chạy", "Chi phí", "Chọn khi"],
        rows: [
          {
            cells: ["Mesh", "Mỗi người nối thẳng tới mọi người khác.", "Uplink và encode của client tăng theo số người.", "Gọi 1-1 hoặc nhóm rất nhỏ."],
            why: "RFC 7667 mô tả mesh là phiên chung qua nhiều luồng unicast, không cần server media (https://www.rfc-editor.org/rfc/rfc7667). Suy luận: với N người, mỗi client gửi N − 1 bản stream của mình, nên uplink di động nhanh chạm trần; vì vậy mesh chỉ hợp nhóm rất nhỏ.",
          },
          {
            cells: ["SFU", "Server nhận stream rồi chọn và chuyển tiếp, không decode.", "Băng thông server; CPU server thấp.", "Mặc định cho gọi nhóm."],
            why: "RFC 7667 gọi đây là Selective Forwarding Middlebox: chọn stream hoặc lớp simulcast để chuyển cho từng người, không xử lý tín hiệu, delay rất thấp và scale tới nhiều user (https://www.rfc-editor.org/rfc/rfc7667). Coi SFU là mặc định cho gọi nhóm là suy luận từ các ưu điểm đó.",
          },
          {
            cells: ["MCU (mixer)", "Server decode mọi stream, trộn thành một rồi encode lại.", "CPU server rất cao, chất lượng giảm.", "Client rất yếu, hoặc nối vào hệ thống cũ."],
            why: "RFC 7667: mixer tốn nhiều tài nguyên xử lý media và giảm chất lượng vì decode rồi encode lại. Công dụng RFC nêu: cho người tham gia nhận phiên với ít tài nguyên hơn, và cho endpoint cũ chỉ nhận một stream tham gia hội nghị (https://www.rfc-editor.org/rfc/rfc7667).",
          },
        ],
      },
    },
  ],
  points: [
    {
      t: "**Luôn chuẩn bị TURN** — một phần user sau symmetric NAT hay firewall chặt chỉ nối được qua relay.",
      why: "RFC 8656 khuyên chỉ dùng TURN khi không tìm được đường trực tiếp, vì TURN server tốn chi phí lớn cho bên vận hành: cần đường Internet băng thông cao (https://www.rfc-editor.org/rfc/rfc8656). Port mặc định 3478 cho UDP, TCP và 5349 cho TLS, DTLS.",
    },
    {
      t: "**Signaling là service riêng của mình** — thường là WebSocket, kiêm luôn presence và mời gọi.",
      why: "WebRTC không định nghĩa signaling (https://developer.mozilla.org/en-US/docs/Web/API/WebRTC_API/Signaling_and_video_calling). Phần này scale như mọi kết nối dài. Xem Realtime Gateway Ở Quy Mô Lớn.",
    },
    {
      t: "**Media đi UDP khi có thể** — chịu mất gói thay vì chờ retransmit như TCP.",
      why: "Suy luận: media realtime tới trễ thì vô dụng, nên mất một gói tốt hơn chặn mọi gói sau. Khi UDP bị chặn, client có thể nối tới TURN qua TCP hoặc TLS, còn chặng TURN tới peer luôn là UDP (https://www.rfc-editor.org/rfc/rfc8656).",
    },
  ],
  tips: [
    "Vẽ gọi video thì tách bốn khối: signaling (WebSocket), STUN, TURN, SFU; 1-1 đi P2P, nhóm đi SFU.",
    "Nói rõ media không đi qua signaling server: server đó chỉ chuyển SDP và candidate.",
  ],
  cards: [
    ["STUN và TURN khác nhau thế nào?", "STUN chỉ cho client biết địa chỉ public của mình. TURN relay toàn bộ media khi không nối trực tiếp được, nên tốn băng thông server."],
    ["Vì sao gọi nhóm dùng SFU thay vì mesh?", "Mesh bắt mỗi client gửi một bản stream cho từng người. SFU chỉ cần một bản gửi lên, server chuyển tiếp mà không decode."],
    ["Server signaling có thấy media không?", "Không. Nó chỉ chuyển SDP offer, answer và ICE candidate; media đi P2P hoặc qua TURN, SFU."],
  ],
});
