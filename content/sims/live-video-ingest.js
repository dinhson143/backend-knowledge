BK.sim({
  id: "live-video-ingest",
  title: "SRT: gửi lại kịp trong cửa sổ latency hay bỏ gói",
  topics: ["live-video-ingest"],
  scenario: "Encoder đẩy luồng live qua SRT với latency mặc định 120 ms; gói số 5 bị mất trên đường, và RTT của đường mạng quyết định gói đó được bù kịp hay bị bỏ.",
  context: "Receiver giao mỗi gói cho decoder đúng lúc **dấu thời gian gốc + latency** (TSBPD), nên latency là khoảng thời gian duy nhất để gửi lại gói mất. Một lần gửi lại tốn ít nhất một **RTT** (thời gian đi và về của một gói) (https://datatracker.ietf.org/doc/html/draft-sharabayko-srt). Theo dõi dưới mỗi node: buffer và gói đã giao.",
  h: 220,
  nodes: [
    { id: "enc", x: 60, y: 110, label: "Encoder", w: 90 },
    { id: "snd", x: 240, y: 110, label: "SRT sender", w: 120, s: "buffer trống" },
    { id: "rcv", x: 500, y: 110, label: "SRT receiver", w: 120, s: "latency 120 ms" },
    { id: "dec", x: 730, y: 110, label: "Decoder", w: 100 },
  ],
  variants: [
    {
      name: "Latency 120 ms, RTT 20 ms",
      steps: [
        {
          note: "Encoder giao gói 4, 5, 6; sender **đóng dấu thời gian gốc** và giữ bản sao trong buffer.",
          msgs: [["enc", "snd", "4 · 5 · 6"]],
          set: { snd: "buffer: 4 5 6" },
          detail: "Dấu thời gian là lúc ứng dụng giao gói cho SRT, và mọi lần gửi lại vẫn mang đúng dấu đó. Nếu đóng dấu bằng giờ gửi thực tế thì gói gửi lại mang giờ mới và bị xếp sai chỗ trong luồng (https://datatracker.ietf.org/doc/html/draft-sharabayko-srt).",
        },
        {
          note: "Gói 5 **mất** trên đường; gói 4 và 6 tới receiver.",
          msgs: [["snd", "rcv", "gói 4", "ok"], ["snd", "rcv", "gói 5", "err"], ["snd", "rcv", "gói 6", "ok"]],
          set: { rcv: "có 4, 6 · thiếu 5" },
          detail: "SRT chạy trên UDP nên mạng không tự gửi lại gói mất. Receiver chưa giao gói nào vì mỗi gói còn phải chờ tới giờ giao của nó.",
        },
        {
          note: "Receiver thấy hở số thứ tự, gửi **NAK** báo mất gói 5.",
          msgs: [["rcv", "snd", "NAK: thiếu 5", "warn"]],
          set: { rcv: "thiếu 5 · đã NAK" },
          detail: "NAK là gói điều khiển chứa danh sách số thứ tự bị mất. Gói 6 tới mà chưa thấy 5 là receiver biết có lỗ hổng, không cần chờ hết giờ (https://datatracker.ietf.org/doc/html/draft-sharabayko-srt).",
        },
        {
          note: "Sender **gửi lại** gói 5 từ buffer; gói tới sau khoảng một RTT, còn xa giờ giao.",
          msgs: [["snd", "rcv", "gói 5 (gửi lại)", "ok"]],
          set: { rcv: "đủ 4 5 6 · t≈30 ms" },
          good: ["rcv"],
          detail: "Từ lúc phát hiện mất tới lúc nhận bản gửi lại tốn khoảng một RTT, ở đây cỡ 20 ms. Các mốc giờ trong ví dụ này là phép tính minh hoạ: coi mỗi chiều mất nửa RTT (10 ms) và bỏ qua khoảng cách giữa các gói lẫn thời gian xử lý. Gói 6 tới lúc khoảng 10 ms, NAK về sender lúc khoảng 20 ms, nên bản gửi lại của gói 5 tới lúc khoảng 30 ms tính từ dấu thời gian gốc, còn xa hạn giao 120 ms và dư chỗ cho thêm một lần gửi lại nữa.",
        },
        {
          note: "TSBPD giao 4, 5, 6 cho decoder **đúng giờ**: dấu thời gian gốc + 120 ms.",
          msgs: [["rcv", "dec", "giao 4 · 5 · 6", "ok"]],
          set: { rcv: "giao lúc ts + 120 ms", dec: "hình liền mạch" },
          good: ["dec"],
          detail: "TSBPD giữ khoảng cách giữa các gói giống lúc gửi, nên decoder nhận luồng đều dù gói 5 tới trễ hơn gói 6. Latency mặc định 120 ms ở live mode; giá trị thật là số lớn hơn giữa `SRTO_RCVLATENCY` bên nhận và `SRTO_PEERLATENCY` bên gửi (https://github.com/Haivision/srt/blob/master/docs/API/API-socket-options.md).",
          lesson: "Latency dài gấp vài lần RTT thì gói mất được gửi lại kịp trong cửa sổ, decoder vẫn nhận đủ gói đúng giờ với độ trễ cố định.",
        },
      ],
    },
    {
      name: "Latency 120 ms, RTT 120 ms",
      steps: [
        {
          note: "Encoder giao gói 4, 5, 6; sender **đóng dấu thời gian gốc** và giữ bản sao trong buffer.",
          msgs: [["enc", "snd", "4 · 5 · 6"]],
          set: { snd: "buffer: 4 5 6" },
          detail: "Cùng luồng như trước, chỉ khác đường mạng: RTT 120 ms. Để dễ tính, ví dụ coi mỗi chiều mất đúng nửa RTT (khoảng 60 ms) và bỏ qua thời gian xử lý, nên các mốc 60, 120, 180 ms ở các bước sau là phép cộng minh hoạ, không phải số đo. Latency vẫn để mặc định 120 ms.",
        },
        {
          note: "Gói 5 **mất**; gói 6 tới receiver sau khoảng 60 ms.",
          msgs: [["snd", "rcv", "gói 4", "ok"], ["snd", "rcv", "gói 5", "err"], ["snd", "rcv", "gói 6", "ok"]],
          set: { rcv: "có 4, 6 · thiếu 5" },
          detail: "Một nửa cửa sổ 120 ms đã trôi qua chỉ để gói 6 đi tới nơi và báo cho receiver biết gói 5 mất.",
        },
        {
          note: "Receiver gửi **NAK**; NAK mất thêm khoảng 60 ms mới về tới sender.",
          msgs: [["rcv", "snd", "NAK: thiếu 5", "warn"]],
          set: { rcv: "thiếu 5 · đã NAK", snd: "nhận NAK · t≈120 ms" },
          detail: "Lúc sender biết gói 5 mất thì cửa sổ 120 ms đã dùng hết. Bản gửi lại cần thêm một chiều nữa nên không thể tới trước hạn giao.",
        },
        {
          note: "Tới giờ giao gói 5 mà chưa có: receiver **bỏ gói 5** và giao gói 6 đúng giờ.",
          msgs: [["rcv", "dec", "giao 4 · 6", "warn"]],
          set: { rcv: "bỏ 5 · giữ 120 ms", dec: "thiếu gói 5: giật" },
          bad: ["dec"],
          detail: "`SRTO_TLPKTDROP` (too-late packet drop) mặc định bật ở live mode: receiver bỏ qua gói chưa tới kịp giờ giao để giao các gói sau đúng giờ (https://github.com/Haivision/srt/blob/master/docs/API/API-socket-options.md). Hình có thể vỡ một đoạn nhưng độ trễ không tăng; TCP thì ngược lại, mọi byte sau phải chờ gói mất.",
        },
        {
          note: "Bản gửi lại của gói 5 tới lúc khoảng 180 ms: **quá muộn**, không còn dùng được.",
          msgs: [["snd", "rcv", "gói 5 (muộn)", "err"]],
          set: { snd: "đã gửi lại 5", rcv: "gói 5 tới muộn" },
          bad: ["rcv"],
          detail: "Sender vẫn còn gói 5 trong buffer: draft khuyên chỉ bỏ gói cũ hơn 1,25 lần latency, và giữ gói ít nhất 1 giây khi ngưỡng đó dưới 1 giây. Nhưng receiver đã bỏ qua vị trí của gói 5, nên lần gửi lại này chỉ tốn băng thông (https://datatracker.ietf.org/doc/html/draft-sharabayko-srt).",
        },
        {
          note: "Cách sửa: đặt **latency gấp 3–4 lần RTT**, ở đây khoảng 360–480 ms.",
          set: { snd: "SRTO_LATENCY=400 ms", rcv: "đủ chỗ gửi lại" },
          good: ["snd", "rcv"],
          detail: "Draft SRT khuyên đặt độ trễ buffer bên nhận gấp 3–4 lần RTT (https://datatracker.ietf.org/doc/html/draft-sharabayko-srt). `SRTO_LATENCY` đặt cùng lúc giá trị bên nhận và bên gửi (https://github.com/Haivision/srt/blob/master/docs/API/API-socket-options.md). Đổi lại, người xem thấy hình trễ thêm chừng đó.",
          lesson: "SRT giữ độ trễ cố định bằng cách bỏ gói không kịp gửi lại; latency nhỏ hơn vài RTT thì gói mất nào cũng thành gói bỏ, nên đặt latency gấp 3–4 lần RTT.",
        },
      ],
    },
  ],
});
