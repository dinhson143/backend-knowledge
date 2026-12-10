BK.sim({
  id: "quic-migration",
  title: "QUIC migration sau load balancer: route theo connection ID hay hash 4-tuple",
  topics: ["net-quic-transport"],
  scenario: "Điện thoại đang tải dữ liệu qua Wi-Fi thì chuyển sang 4G; so LB route theo connection ID với LB hash 4-tuple.",
  context: "QUIC nhận diện kết nối bằng connection ID nên gói vẫn tới đúng endpoint khi địa chỉ đổi (https://www.rfc-editor.org/rfc/rfc9000.html#section-5.1). Server thấy địa chỉ peer đổi thì phải kiểm đường mới bằng `PATH_CHALLENGE` trước khi tin (https://www.rfc-editor.org/rfc/rfc9000.html#section-9). LB muốn giữ migration phải chuyển gói theo connection ID (https://www.rfc-editor.org/rfc/rfc9000.html#section-5.2.3).",
  nodes: [
    { id: "ph", x: 110, y: 150, label: "Điện thoại", s: "Wi-Fi · DCID C1" },
    { id: "lb", x: 360, y: 150, label: "Load balancer" },
    { id: "sa", x: 650, y: 70, label: "Server A", s: "giữ state kết nối" },
    { id: "sb", x: 650, y: 230, label: "Server B" },
  ],
  links: [["ph", "lb"], ["lb", "sa"], ["lb", "sb"]],
  h: 300,
  variants: [
    {
      name: "LB route theo connection ID",
      steps: [
        {
          note: "Điện thoại gửi stream data từ IP Wi-Fi với DCID C1, LB đọc connection ID và chuyển tới Server A.",
          msgs: [["ph", "lb", "stream data, DCID C1"], ["lb", "sa", "DCID C1"]],
          set: { lb: "theo connection ID" },
          detail: "Gói short header chỉ mang Destination Connection ID, không ghi độ dài, nên LB và server phải thống nhất trước độ dài và cách đọc connection ID (https://www.rfc-editor.org/rfc/rfc9000.html#section-5.1).",
        },
        {
          note: "Điện thoại chuyển sang 4G và gửi tiếp từ IP mới với **DCID C2** chưa dùng, LB vẫn chuyển tới Server A.",
          msgs: [["ph", "lb", "stream data, DCID C2"], ["lb", "sa", "DCID C2"]],
          set: { ph: "4G · DCID C2" },
          detail: "Endpoint không được dùng lại một connection ID khi gửi từ địa chỉ local khác, nên người quan sát mạng khó nối hai đường (https://www.rfc-editor.org/rfc/rfc9000.html#section-9.5). Server A đã cấp C2 trước đó bằng frame `NEW_CONNECTION_ID` và tạo nó theo cách LB đọc ra được server đích, nên LB vẫn chuyển đúng.",
        },
        {
          note: "Server A thấy gói khớp kết nối nhưng địa chỉ lạ nên gửi **`PATH_CHALLENGE`** 8 byte ngẫu nhiên.",
          msgs: [["sa", "lb", "PATH_CHALLENGE (8 byte)", "warn"], ["lb", "ph", "PATH_CHALLENGE", "warn"]],
          set: { sa: "kiểm đường · ≤ 3× byte" },
          detail: "Trước khi kiểm xong, server chỉ được gửi tối đa gấp ba số byte nhận từ địa chỉ đó (https://www.rfc-editor.org/rfc/rfc9000.html#section-8). Việc này chặn kẻ giả source IP kéo traffic tới nạn nhân.",
        },
        {
          note: "Điện thoại trả `PATH_RESPONSE` đúng 8 byte đó, Server A đặt lại congestion controller và RTT cho đường 4G.",
          msgs: [["ph", "lb", "PATH_RESPONSE (8 byte)", "ok"], ["lb", "sa", "PATH_RESPONSE", "ok"]],
          set: { sa: "đường 4G đã kiểm", ph: "4G · tải tiếp" },
          good: ["ph", "sa"],
          detail: "Đường 4G có băng thông và RTT khác Wi-Fi; giữ số đo cũ có thể làm server gửi nhanh hơn mức đường mới chịu được (https://www.rfc-editor.org/rfc/rfc9000.html#section-9.4).",
          lesson: "Kết nối sống qua đổi mạng khi LB route theo connection ID và server kiểm đường mới trước khi gửi mạnh.",
        },
      ],
    },
    {
      name: "LB hash 4-tuple",
      steps: [
        {
          note: "Qua Wi-Fi, LB hash 4-tuple của gói và chuyển tới Server A.",
          msgs: [["ph", "lb", "stream data, DCID C1"], ["lb", "sa", "hash(4-tuple Wi-Fi)"]],
          set: { lb: "hash 4-tuple" },
        },
        {
          note: "Điện thoại sang 4G nên 4-tuple đổi, hash mới đưa gói tới **Server B** không có state của kết nối.",
          msgs: [["ph", "lb", "stream data, DCID C2"], ["lb", "sb", "hash(4-tuple 4G)", "err"]],
          set: { ph: "4G · DCID C2", sb: "không biết C2" },
          bad: ["sb"],
          detail: "RFC 9000 chỉ ra LB hash theo địa chỉ làm hỏng migration, vì gói từ địa chỉ mới tới server khác (https://www.rfc-editor.org/rfc/rfc9000.html#section-5.2.3).",
        },
        {
          note: "Server A không nhận được gì từ đường mới, nên điện thoại chờ tới idle timeout rồi phải handshake lại từ đầu.",
          set: { sa: "không nhận gói nào", ph: "timeout · handshake lại" },
          bad: ["ph", "sa"],
          detail: "Hai cách giữ liên tục: chuyển gói theo connection ID bằng cơ chế ngoài, hoặc dùng `preferred_address` trỏ tới địa chỉ riêng của server (https://www.rfc-editor.org/rfc/rfc9000.html#section-5.2.3). Không làm được thì server SHOULD gửi transport parameter `disable_active_migration` để client không migrate (https://www.rfc-editor.org/rfc/rfc9000.html#section-5.2.3).",
          lesson: "Connection ID chỉ cứu được migration khi LB cũng route theo nó; LB hash 4-tuple làm kết nối QUIC gãy khi đổi mạng, giống hệt TCP.",
        },
      ],
    },
  ],
});
