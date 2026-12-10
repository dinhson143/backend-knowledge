BK.sim({
  id: "realtime",
  title: "Polling, SSE và WebSocket",
  topics: ["pattern-realtime", "patterns", "networking"],
  scenario: "Trang live score cần hiện tỉ số mới ngay khi có bàn thắng.",
  context: "HTTP gốc là request–response nên server không tự gửi tỉ số mới; ba variant là short polling, **SSE** (giữ response mở để đẩy) và **WebSocket** (kênh hai chiều). Theo dõi ai khởi tạo mũi tên, bao nhiêu request rỗng, và kết nối có được giữ mở không.",
  h: 250,
  nodes: [{ id: "client", x: 120, y: 115, label: "Browser" }, { id: "server", x: 660, y: 115, label: "Server" }],
  variants: [
    {
      name: "Short polling",
      steps: [
        {
          note: "Browser hỏi server mỗi 2 giây.",
          msgs: [["client", "server", "GET /score"], ["server", "client", "204 không có gì", "warn"]],
          detail: "Browser nhận `204 No Content` vì chưa có bàn thắng. Request rỗng vẫn tốn header (500 byte tới vài KB), load balancer, auth, có khi cả query DB.",
        },
        {
          note: "Lại hỏi, vẫn rỗng, mỗi lần một request đầy đủ header.",
          msgs: [["client", "server", "GET /score"], ["server", "client", "204 không có gì", "warn"]],
          detail: "100,000 người xem × 1 request/2s = **50,000 request/giây**, gần như toàn request rỗng. Chi phí tăng tuyến tính theo người xem, bất kể có bàn thắng hay không.",
        },
        {
          note: "Có bàn thắng, nhưng client chỉ biết ở lượt hỏi kế tiếp.",
          msgs: [["client", "server", "GET /score"], ["server", "client", "200 1-0", "ok"]],
          lesson: "Polling đơn giản nhất, nhưng tốn request rỗng và trễ tới một chu kỳ.",
          detail: "Độ trễ tệ nhất bằng một chu kỳ poll (2 giây), trung bình nửa chu kỳ; giảm xuống 0.5s thì request gấp 4 lần. Polling vẫn hợp khi dữ liệu đổi chậm hoặc ít client vì đi qua mọi proxy, cache.",
        },
      ],
    },
    {
      name: "SSE",
      steps: [
        {
          note: "Client mở một HTTP request; server **giữ** response mở.",
          msgs: [["client", "server", "GET /stream · event-stream"]],
          set: { client: "kết nối mở", server: "giữ response" },
          detail: "Server trả `Content-Type: text/event-stream` và không đóng response, mỗi client chiếm một kết nối thường trực. Vẫn là HTTP thường nên đi qua proxy, load balancer và dùng auth cookie như cũ.",
        },
        {
          note: "Server đẩy event bất cứ lúc nào.",
          msgs: [["server", "client", "data: 1-0", "ok"], ["server", "client", "data: 2-0", "ok"]],
          detail: "Mỗi event là các dòng `data: …` kết thúc bằng dòng trống; đứt kết nối thì `EventSource` **tự reconnect**, và nếu event có trường `id:` thì gửi kèm header `Last-Event-ID` để server gửi tiếp từ đó (https://html.spec.whatwg.org/multipage/server-sent-events.html). Proxy phải tắt buffering và cần heartbeat để không bị timeout đóng.",
        },
        {
          note: "Client muốn gửi lên phải dùng **request riêng** (SSE chỉ một chiều).",
          msgs: [["client", "server", "POST /vote", "warn"]],
          lesson: "SSE đẩy server tới client trên HTTP thường và tự reconnect, hợp live score và notification.",
          detail: "Live score hiếm khi gửi lên nên một chiều không thành vấn đề. Không có HTTP/2 thì trình duyệt chỉ mở 6 kết nối SSE tới mỗi domain, chung mọi tab (https://developer.mozilla.org/en-US/docs/Web/API/Server-sent_events/Using_server-sent_events); HTTP/2 ghép kênh theo `SETTINGS_MAX_CONCURRENT_STREAMS` (https://www.rfc-editor.org/rfc/rfc9113).",
        },
      ],
    },
    {
      name: "WebSocket",
      steps: [
        {
          note: "Client mở kết nối bằng handshake HTTP Upgrade.",
          msgs: [["client", "server", "GET /ws · Upgrade"], ["server", "client", "101 Switching", "ok"]],
          set: { client: "WS open", server: "WS open" },
          detail: "Server trả `101 Switching Protocols` và kết nối TCP **không còn là HTTP**. Từ đó hai bên gửi frame nhỏ (header 2–14 byte), không còn header HTTP mỗi lần.",
        },
        {
          note: "Hai chiều trên **cùng một kết nối**.",
          msgs: [
            { par: [["client", "server", "msg: hi", "ok"], ["server", "client", "msg: hello", "ok"]] },
            { par: [["client", "server", "typing…"], ["server", "client", "goal! 1-0", "ok"]] },
          ],
          detail: "Full-duplex hợp chat, game, editor cộng tác. Cái giá: kết nối **stateful**, server giữ socket từng client, tự lo ping/pong, và client tự viết logic reconnect.",
        },
        {
          note: "Khi scale nhiều server, dùng **Pub/Sub** (Redis) để chuyển tin giữa các server đang giữ kết nối.",
          set: { server: "N server + Redis Pub/Sub" },
          lesson: "WebSocket hai chiều và stateful: LB phải hỗ trợ Upgrade, cần pub/sub khi scale.",
          detail: "User X nối vào server 1 nhưng bàn thắng xử lý ở server 3, nên server 3 publish lên kênh để server 1 đẩy xuống socket. Deploy hay scale down làm hàng nghìn client reconnect dồn dập (cần jitter), và Redis Pub/Sub giao tin at-most-once, nên server mất kết nối Redis sẽ lỡ tin (https://redis.io/docs/latest/develop/pubsub/).",
        },
      ],
    },
  ],
});
