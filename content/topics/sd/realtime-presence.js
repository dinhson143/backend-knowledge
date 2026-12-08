BK.topic({
  id: "realtime-presence",
  track: "sd",
  section: "sd-patterns",
  title: "Presence: online, offline, last seen",
  goal: "Theo dõi online bằng heartbeat và TTL, chống nhấp nháy, đẩy theo lô cho người đang xem",
  needs: ["pattern-realtime", "redis"],
  tldr: {
    t: "**Presence** (trạng thái online) = heartbeat + TTL: còn heartbeat thì online, hết TTL thì offline. Chỉ đẩy cho người **đang nhìn thấy** user đó, và **gộp** thay đổi thành lô.",
    why: "Presence đổi liên tục và mỗi thay đổi có thể nhân với số người quen. Đẩy từng thay đổi tới mọi người quen thì tải presence vượt cả tải tin nhắn.",
  },
  story: {
    problem: "Mạng di động chập chờn làm user nhấp nháy online, offline; mỗi lần nhấp nháy bắn event tới hàng nghìn người quen.",
    idea: "Lưu lần cuối thấy kèm TTL, chờ ân hạn trước khi báo offline, đẩy theo lô và chỉ cho người đang xem.",
    tradeoff: "Presence trễ vài giây và không chính xác tuyệt đối, đổi lại tải giảm mạnh.",
  },
  diagrams: [
    {
      src: "content/svg/realtime-presence-states.svg",
      caption: "Trạng thái presence của `u42`: online có TTL, heartbeat gia hạn, mất kết nối thì chờ ân hạn, hết TTL thì offline kèm last seen, mọi thay đổi gộp thành lô; khớp năm bước vòng đời online.",
      source: "https://phoenix.hexdocs.pm/Phoenix.Presence.html",
    },
  ],
  sections: [
    {
      title: "Vòng đời trạng thái online",
      flow: true,
      points: [
        {
          t: "**Kết nối thì ghi online** theo từng kết nối, không theo user.",
          why: "Một user mở nhiều thiết bị; user online khi còn ít nhất một kết nối. Slack định nghĩa active là có ít nhất một client kết nối và không bị đánh dấu away (https://docs.slack.dev/apis/web-api/user-presence-and-status). Phoenix Presence giữ danh sách `metas` mỗi key, mỗi kết nối một phần tử (https://phoenix.hexdocs.pm/Phoenix.Presence.html).",
        },
        {
          t: "**Heartbeat gia hạn TTL**; TTL dài bằng vài chu kỳ heartbeat.",
          why: "Gọi `EXPIRE` trên key đã có TTL sẽ đặt lại TTL mới (https://redis.io/docs/latest/commands/expire/). TTL chỉ bằng một chu kỳ thì một heartbeat trễ vì mạng là đủ để báo offline nhầm.",
        },
        {
          t: "**Mất kết nối thì chờ ân hạn** vài giây trước khi báo offline.",
          why: "Client di động thường nối lại ngay sau khi đổi mạng. Kết nối mới tới trong ân hạn thì không phát event nào, nên người quen không thấy nhấp nháy.",
        },
        {
          t: "**Hết TTL thì offline và ghi last seen**, do sweeper của bạn quét, không dựa vào event `expired` của Redis.",
          why: "Redis phát `expired` khi thật sự xoá key, không đúng lúc TTL về 0, và có thể trễ đáng kể khi nhiều key có TTL. Event này cũng fire-and-forget và chỉ phát trên node giữ key trong cluster (https://redis.io/docs/latest/develop/pubsub/keyspace-notifications/). Sorted set với score là giờ heartbeat cuối cho phép sweeper quét theo khoảng thời gian.",
        },
        {
          t: "**Gộp thay đổi theo cửa sổ ngắn** rồi đẩy một lô; cặp online, offline trong cùng cửa sổ thì bỏ.",
          why: "Slack gửi presence dạng lô: event `presence_change` mang mảng `users` thay vì một `user`, bật bằng `batch_presence_aware=1` (https://docs.slack.dev/apis/web-api/user-presence-and-status).",
        },
      ],
    },
    {
      title: "Đẩy presence cho ai",
      table: {
        head: ["Cách", "Hợp khi", "Trả giá"],
        rows: [
          {
            cells: ["Đẩy tới mọi người quen", "Danh bạ nhỏ, ít người dùng", "Một thay đổi nhân với số người quen"],
            why: "Tài khoản có nhiều người theo dõi biến mỗi lần đổi trạng thái thành một đợt fan-out lớn, phần lớn tới người không mở app.",
          },
          {
            cells: ["Chỉ người đang xem subscribe", "Mặc định cho chat và cộng tác", "Client phải subscribe lại khi đổi màn hình"],
            why: "Slack bắt client gửi `presence_sub` cho danh sách user cần theo dõi; subscription chỉ sống trong một phiên WebSocket. `presence_query` hỏi trạng thái tới 500 user một lần (https://docs.slack.dev/apis/web-api/user-presence-and-status).",
          },
          {
            cells: ["Nhóm lớn chỉ gửi người online hoặc số đếm", "Server, group hàng nghìn thành viên", "Muốn xem người offline phải hỏi riêng"],
            why: "Discord có `large_threshold` từ 50 tới 250, mặc định 50: guild đông hơn ngưỡng thì gateway thôi gửi thành viên offline (https://docs.discord.com/developers/events/gateway-events).",
          },
        ],
      },
    },
  ],
  points: [
    {
      t: "Presence là **dữ liệu tạm**: mất thì dựng lại từ heartbeat kế tiếp, không cần lưu bền.",
      why: "Kho presence restart thì mọi user tạm thành offline tới heartbeat sau, sai lệch tự hết trong một chu kỳ. Chỉ last seen mới cần lưu bền nếu sản phẩm hiển thị nó.",
    },
    {
      t: "**Away khác offline**: còn kết nối nhưng không thao tác.",
      why: "Slack tự đánh dấu away sau 10 phút không hoạt động, và away đặt tay thì ghi đè trạng thái tự động (https://docs.slack.dev/apis/web-api/user-presence-and-status). Away cần tín hiệu hoạt động từ client, không chỉ heartbeat của kết nối.",
    },
    {
      t: "**Last seen dùng giờ server**, không dùng giờ client gửi lên.",
      why: "Đồng hồ thiết bị có thể lệch hoặc bị chỉnh tay. Server ghi mốc lúc nhận heartbeat nên mọi user so được với nhau.",
    },
    {
      t: "Heartbeat của presence nên **đi chung kết nối realtime**, không thành request HTTP riêng.",
      why: "Ping/Pong của WebSocket hoặc frame ứng dụng đã có sẵn trên kết nối. Request riêng nhân số request theo số user online, và mỗi request phải xác thực lại.",
    },
  ],
  tips: [
    "Nói rõ presence là eventually consistent: trễ vài giây là chấp nhận được, đổi lại tải giảm mạnh.",
  ],
  cards: [
    ["Vì sao không dùng event `expired` của Redis để báo offline?", "Event phát khi Redis thật sự xoá key, có thể trễ xa sau lúc TTL về 0. Nó còn fire-and-forget và chỉ phát trên node giữ key."],
    ["Làm sao user không nhấp nháy online, offline khi mạng chập chờn?", "TTL bằng vài chu kỳ heartbeat, chờ ân hạn trước khi báo offline, và gộp thay đổi theo cửa sổ để cặp online, offline triệt tiêu."],
    ["Group 10.000 người, đẩy presence thế nào?", "Không đẩy từng thay đổi tới mọi thành viên. Chỉ gửi cho người đang xem, gửi người online hoặc số đếm, ai cần chi tiết thì hỏi riêng."],
  ],
  related: ["realtime"],
});
