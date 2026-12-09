BK.topic({
  id: "command-delivery-ack",
  track: "sd",
  section: "sd-core",
  title: "Giao lệnh tới thiết bị",
  goal: "Thiết kế kênh giao lệnh at-least-once tới hàng triệu thiết bị bằng push wake, pull và ack",
  needs: ["queue", "idempotency"],
  tldr: {
    t: "Thiết bị **kéo** lệnh định kỳ, push (FCM/APNs) chỉ **đánh thức** cho kéo sớm. Server giao lại tới khi nhận ack tường minh `(id, version)`; thiết bị xử lý idempotent.",
    why: "Push không đảm bảo giao nên không thể là nguồn sự thật. Pull từ DB mới là nguồn sự thật, còn heartbeat rỗng phải bị chặn trước khi chạm DB. Xem MQTT cho thiết bị IoT.",
  },
  story: {
    problem: "Hàng triệu thiết bị hỏi lệnh định kỳ, gần hết lần hỏi là rỗng, nhưng mỗi lần vẫn chạy nhiều SQL và cạn connection pool.",
    idea: "Đệm trạng thái \"không có việc\" ở cache, gộp ghi heartbeat, giao lệnh qua trạng thái trung gian và chỉ chốt khi có ack.",
    tradeoff: "Thêm cache, bảng trạng thái và quy tắc version cần giữ đồng bộ với DB; đổi lại DB chỉ thấy phần nhỏ của traffic.",
  },
  table: {
    head: ["Cách giao", "Khi rớt response", "Chọn khi"],
    rows: [
      {
        cells: ["Serve-is-ack: trả lệnh là coi như xong", "Lệnh mất vĩnh viễn", "Lệnh mất cũng không sao"],
        why: "Server đánh dấu hoàn tất ngay lúc trả; nếu response rớt trên mạng yếu thì thiết bị chưa từng nhận mà server không biết. Đây là at-most-once.",
      },
      {
        cells: ["At-least-once với ack tường minh `(id, version)`", "Lệnh được giao lại", "Mặc định cho lệnh quan trọng"],
        why: "Server giữ trạng thái DELIVERED và giao lại tới khi nhận ack khớp. Thiết bị phải xử lý idempotent theo version vì có thể nhận cùng lệnh hai lần.",
      },
      {
        cells: ["Exactly-once", "Không thực hiện được trên mạng", "Chỉ là at-least-once cộng xử lý idempotent"],
        why: "Request mất và response mất đều hiện ra là timeout nên bên gửi không phân biệt được. Xem Idempotency.",
      },
    ],
  },
  sections: [
    {
      title: "Vòng đời một lệnh",
      intro: "Năm bước nối tiếp từ lúc tạo lệnh tới lúc hoàn tất; đảo thứ tự thì thiết bị tỉnh dậy mà không thấy lệnh.",
      flow: true,
      as: "flow",
      table: {
        head: ["Bước", "Làm gì", "Chi tiết"],
        rows: [
          {
            cells: ["Tạo", "Ghi lệnh trạng thái PENDING và version mới", "Cùng transaction với outbox"],
            why: "Ghi lệnh và bản ghi cần gửi push trong một transaction thì không có lệnh nào tạo ra mà thiếu tín hiệu đánh thức. Xem Outbox & CDC.",
          },
          {
            cells: ["Wake", "Cập nhật cache rồi gửi push", "Push không chứa lệnh"],
            why: "Cache cập nhật trước push để thiết bị tỉnh dậy thấy dữ liệu mới. Push chỉ mang tín hiệu nhỏ; FCM chỉ xác nhận đã nhận để chuyển đi, không xác nhận thiết bị đã nhận (https://firebase.google.com/docs/cloud-messaging/customize-messages/setting-message-lifespan).",
          },
          {
            cells: ["Pull", "Thiết bị gọi API có xác thực, nhận lệnh", "Trạng thái thành DELIVERED"],
            why: "Kéo qua API riêng nên không cần tin nội dung push và xác thực được thiết bị. Thiết bị còn kéo định kỳ phòng khi push mất.",
          },
          {
            cells: ["Ack", "Thiết bị báo `(id, version)` sau khi xử lý", "Server chốt ACKED"],
            why: "Ack trùng trả kết quả an toàn, không đổi trạng thái lần hai. Ack sai version bị bỏ để lệnh mới hơn không bị ghi đè.",
          },
          {
            cells: ["Hoàn tất", "Chuyển bảng current sang rỗng, giữ history", "Job quét lệnh chưa ack quá ngưỡng"],
            why: "Bảng current chỉ giữ trạng thái hiện hành (upsert), bảng history chỉ thêm. Job định kỳ dựng lại cache từ DB cho lệnh kẹt chưa ack nên crash giữa chừng vẫn hội tụ.",
          },
        ],
      },
    },
    {
      title: "Chặn tải heartbeat rỗng",
      points: [
        {
          t: "**Idle heartbeat** chiếm gần hết traffic nhưng chỉ cần câu trả lời \"chưa có việc\".",
          why: "Nếu mỗi heartbeat là một transaction với vài câu SQL, số request mỗi giây nhân lên thành hàng chục nghìn câu SQL mỗi giây. Connection pool nhỏ cạn trước CPU của DB.",
        },
        {
          t: "Cache phân biệt **EMPTY** (biết là không có việc) với **MISS** (chưa biết).",
          why: "Chỉ MISS mới đọc DB, EMPTY trả ngay từ cache nên đa số heartbeat không chạm DB. TTL ngắn có jitter, version và ghi cache có điều kiện: xem Caching.",
        },
        {
          t: "Ghi liveness theo **write-behind coalescing**.",
          why: "Heartbeat chỉ cần cập nhật \"lần cuối thấy\", nên đệm vào Redis rồi flush theo lô bằng một câu cập nhật nhiều dòng thay vì N câu đơn. Mất một lô đệm chỉ làm mốc liveness cũ đi chút, không mất lệnh. Xem Scaling Writes.",
        },
        {
          t: "Khi cache hoặc dependency down, **fail-fast** rồi trả `429` kèm `Retry-After` có jitter.",
          why: "Timeout rất ngắn rồi fallback sang DB qua semaphore giới hạn đồng thời, không đổ toàn bộ vào DB. Dành permit riêng cho request mang ack vì ack giải phóng lệnh. Quá ngưỡng thì từ chối: 429 theo RFC 6585 (https://www.rfc-editor.org/rfc/rfc6585#section-4), `Retry-After` theo RFC 9110 (https://www.rfc-editor.org/rfc/rfc9110#section-10.2.3). Jitter tránh client đồng loạt quay lại.",
        },
      ],
    },
  ],
  points: [
    {
      t: "Push chỉ là **gợi ý đánh thức**, pull mới là nguồn sự thật.",
      why: "FCM giữ tin cho thiết bị offline tới hết TTL, mặc định và tối đa đều là 28 ngày; quá hạn thì tin bị bỏ khỏi kho của FCM (https://firebase.google.com/docs/cloud-messaging/customize-messages/setting-message-lifespan). Với APNs, tin nền (background) được coi là ưu tiên thấp, không đảm bảo giao và có thể bị throttle (https://developer.apple.com/documentation/usernotifications/pushing-background-updates-to-your-app).",
    },
    {
      t: "Lệnh cũ bị lệnh mới **thay thế** theo version, không giao tuần tự hết.",
      why: "Cache và DB chỉ áp bản có version mới hơn, nên sự kiện đến muộn không dựng lại lệnh đã ack. Collapse key của FCM làm việc tương tự ở tầng push: tin chưa giao cùng key bị thay bằng tin mới.",
    },
    "Chống gửi trùng push bằng bảng đánh dấu `command id` có unique index và TTL index.",
    "Giữ thứ tự theo thiết bị bằng queue FIFO với group id là mã thiết bị.",
  ],
  tips: [
    "Nhắc \"serve-is-ack là anti-pattern\" và vẽ trạng thái DELIVERED trung gian.",
    "Ước lượng tải heartbeat trước: tỉ lệ rỗng quyết định cache, không phải DB.",
  ],
  cards: [
    ["Vì sao push không thể là nguồn sự thật?", "Push không đảm bảo giao và có thể bị loại hoặc trễ. Thiết bị phải kéo từ API, push chỉ để kéo sớm."],
    ["Serve-is-ack hỏng ở đâu?", "Response rớt thì lệnh mất vĩnh viễn. Cần trạng thái DELIVERED và ack tường minh `(id, version)`, giao lại tới khi nhận ack."],
    ["Khi cache down thì bảo vệ DB thế nào?", "Timeout ngắn, semaphore giới hạn fallback, permit riêng cho ack, quá ngưỡng trả `429` kèm `Retry-After` có jitter."],
  ],
  related: ["command-ack"],
});
