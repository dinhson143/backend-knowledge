BK.sim({
  id: "webrtc-call",
  title: "WebRTC: offer/answer, gom candidate, ICE rồi media thẳng hoặc qua TURN",
  topics: ["webrtc"],
  scenario: "An gọi video cho Bình, cả hai ở sau NAT; xem cuộc gọi đi thẳng khi được và vòng qua TURN khi Bình ở sau symmetric NAT.",
  context: "WebRTC không quy định signaling: đây là WebSocket server **của bạn**, chỉ chuyển tiếp SDP và candidate như hộp đen (https://developer.mozilla.org/en-US/docs/Web/API/WebRTC_API/Signaling_and_video_calling). ICE thử từng cặp candidate theo độ ưu tiên; relayed candidate (qua TURN) có ưu tiên thấp nhất (https://www.rfc-editor.org/rfc/rfc8445).",
  nodes: [
    { id: "an", x: 110, y: 150, label: "An (caller)", s: "sau NAT" },
    { id: "sig", x: 400, y: 50, label: "Signaling", s: "WebSocket của bạn" },
    { id: "bin", x: 690, y: 150, label: "Bình (callee)", s: "sau NAT" },
    { id: "stun", x: 260, y: 270, label: "STUN" },
    { id: "turn", x: 540, y: 270, label: "TURN", s: "3478 / 5349" },
  ],
  h: 320,
  variants: [
    {
      name: "Nối thẳng được",
      steps: [
        {
          note: "An tạo **SDP offer**, đặt làm local description rồi gửi qua Signaling tới Bình.",
          msgs: [["an", "sig", "offer (SDP)"], ["sig", "bin", "offer (SDP)"]],
          set: { an: "local = offer" },
          detail: "SDP mô tả phiên (codec, độ phân giải, mã hoá), là metadata chứ không phải media (https://developer.mozilla.org/en-US/docs/Web/API/WebRTC_API/Protocols).",
        },
        {
          note: "Bình đặt offer làm remote description, tạo **SDP answer** và gửi ngược lại.",
          msgs: [["bin", "sig", "answer (SDP)"], ["sig", "an", "answer (SDP)", "ok"]],
          set: { bin: "remote = offer · local = answer", an: "remote = answer" },
          detail: "Bình gọi `setRemoteDescription()`, `createAnswer()`, `setLocalDescription()`; An nhận answer rồi `setRemoteDescription()`.",
        },
        {
          note: "Mỗi bên hỏi **STUN** để biết IP:port public, rồi gửi candidate cho bên kia qua Signaling.",
          msgs: [{ par: [["an", "stun", "địa chỉ public của tôi?"], ["bin", "stun", "địa chỉ public của tôi?"]] }, { par: [["stun", "an", "srflx 203.0.113.5:4100", "ok"], ["stun", "bin", "srflx 198.51.100.7:5200", "ok"]] }, { par: [["an", "sig", "candidate"], ["bin", "sig", "candidate"]] }],
          set: { an: "candidate: host, srflx", bin: "candidate: host, srflx" },
          detail: "Host candidate là IP private nên khó nối thẳng qua hai NAT; server-reflexive là IP:port NAT cấp ra ngoài (https://www.rfc-editor.org/rfc/rfc8445). `addIceCandidate()` phải chạy sau khi đã đặt remote description, nên Signaling không được đảo thứ tự message.",
        },
        {
          note: "**ICE** thử cặp srflx ↔ srflx bằng STUN request/response trực tiếp giữa hai máy và thành công.",
          msgs: [["an", "bin", "STUN check"], ["bin", "an", "STUN response", "ok"]],
          set: { an: "cặp chọn: srflx↔srflx", bin: "cặp chọn: srflx↔srflx" },
          detail: "Mỗi lần kiểm tra là một cặp STUN request/response gửi từ candidate local tới candidate remote; cặp nào nhận được response thì dùng được.",
        },
        {
          note: "Media chảy **thẳng** giữa An và Bình, mã hoá SRTP; Signaling và STUN không còn trên đường media.",
          msgs: [["an", "bin", "SRTP video", "ok"], ["bin", "an", "SRTP video", "ok"]],
          good: ["an", "bin"],
          detail: "RFC 8827 bắt buộc mọi media channel dùng SRTP; data channel dùng DTLS (https://www.rfc-editor.org/rfc/rfc8827).",
          lesson: "Server chỉ giúp hai bên tìm nhau (Signaling) và tìm địa chỉ public (STUN); khi nối thẳng được, server không gánh băng thông media.",
        },
      ],
    },
    {
      name: "Bình sau symmetric NAT",
      steps: [
        {
          note: "Offer và answer đổi qua Signaling như bình thường.",
          msgs: [["an", "sig", "offer"], ["sig", "bin", "offer"], ["bin", "sig", "answer"], ["sig", "an", "answer", "ok"]],
          set: { an: "remote = answer", bin: "remote = offer" },
          detail: "Phần signaling không biết gì về NAT; vấn đề chỉ lộ ra ở bước kiểm tra kết nối.",
        },
        {
          note: "An gom candidate từ STUN, Bình xin thêm địa chỉ relay trên **TURN**; cả hai gửi candidate qua Signaling.",
          msgs: [{ par: [["an", "stun", "srflx?"], ["bin", "turn", "Allocate relay"]] }, { par: [["stun", "an", "srflx", "ok"], ["turn", "bin", "relay 192.0.2.9:6000", "ok"]] }, { par: [["an", "sig", "candidate"], ["bin", "sig", "candidate + relay"]] }],
          set: { bin: "candidate: host, srflx, relay" },
          detail: "Relayed candidate là địa chỉ trên TURN server; mọi gói sẽ đi vòng qua đó (https://www.rfc-editor.org/rfc/rfc8445). Thực tế cả hai bên thường cùng xin relay; hình chỉ vẽ relay của Bình cho gọn.",
        },
        {
          note: "ICE thử cặp srflx ↔ srflx nhưng **thất bại**: NAT của Bình chặn.",
          msgs: [["an", "bin", "STUN check", "err"]],
          cut: [["an", "bin"]],
          bad: ["bin"],
          detail: "Symmetric NAT cấp port public khác nhau cho mỗi địa chỉ đích, và chỉ nhận gói từ peer mà máy đã gửi tới trước. Port mà STUN thấy chỉ dùng cho đường tới STUN server, nên An gửi tới địa chỉ srflx đó thì bị NAT của Bình bỏ (https://developer.mozilla.org/en-US/docs/Web/API/WebRTC_API/Protocols).",
        },
        {
          note: "ICE xuống cặp ưu tiên thấp nhất: qua **relay** của TURN, và cặp này thành công.",
          msgs: [["an", "turn", "STUN check → relay"], ["turn", "bin", "chuyển tiếp"], ["bin", "turn", "response"], ["turn", "an", "response", "ok"]],
          set: { an: "cặp chọn: srflx↔relay", bin: "cặp chọn: relay" },
          detail: "Relayed candidate có type preference 0 theo RFC 8445, nên chỉ được chọn khi không còn cặp nào khác chạy.",
        },
        {
          note: "Media SRTP đi **vòng qua TURN**; cuộc gọi chạy nhưng TURN gánh toàn bộ băng thông.",
          msgs: [["an", "turn", "SRTP video", "ok"], ["turn", "bin", "SRTP video", "ok"]],
          good: ["turn"],
          detail: "RFC 8656 khuyên chỉ dùng TURN khi không tìm được đường trực tiếp, vì TURN server phải có kết nối Internet băng thông cao nên tốn cho bên vận hành (https://www.rfc-editor.org/rfc/rfc8656).",
          lesson: "Luôn triển khai TURN: một phần user chỉ nối được qua relay, và ICE tự rơi xuống relay khi mọi cặp trực tiếp thất bại.",
        },
      ],
    },
  ],
});
