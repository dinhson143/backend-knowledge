BK.topic({
  id: "patterns",
  track: "sd",
  section: "sd-patterns",
  title: "Common Patterns",
  goal: "Nhận ra dạng bài và gọi đúng pattern kèm trade-off",
  needs: ["queue", "dist-lock"],
  tldr: {
    t: "Mỗi bài system design là tổ hợp vài pattern. Nhận ra bài toán, gọi đúng pattern, nói **trade-off**.",
    why: "Ràng buộc vật lý (mạng, disk, lock, timeout HTTP) giống nhau ở mọi hệ thống, nên lời giải lặp lại. Trade-off mới là phần interviewer chấm. Xem Nhận dạng họ đề System Design.",
  },
  story: {
    problem: "Bài nào cũng trông mới lạ, thiết kế lại từ đầu thì dễ sót vấn đề cốt lõi và hết giờ.",
    idea: "Bài thường lặp lại vài vấn đề: realtime, việc chạy lâu, contention, đọc nhiều, ghi nhiều, file lớn, nhiều bước, tìm gần.",
    tradeoff: "Áp pattern máy móc dễ thêm thành phần thừa; lock giảm throughput, saga phức tạp, replica có lag.",
  },
  table: {
    head: ["Pattern", "Bài toán", "Giải pháp", "Bài riêng"],
    rows: [
      {
        cells: ["Realtime Updates", "Đẩy dữ liệu mới không cần F5", "SSE, WebSocket + Pub/Sub giữa server", "GĐ3: Realtime Updates"],
        why: "Kết nối mở nên server đẩy được ngay. Mỗi kết nối gắn một server, nên cần Pub/Sub (Redis, Kafka) khi sự kiện phát sinh ở server khác.",
      },
      {
        cells: ["Long-Running Tasks", "Báo cáo 1M dòng, render video 4K", "Queue + worker, trả job ID", "GĐ3: Long-Running Tasks"],
        why: "LB và client thường timeout HTTP sau 30–60s; ví dụ ALB mặc định đóng kết nối rảnh sau 60 giây (https://docs.aws.amazon.com/elasticloadbalancing/latest/application/edit-load-balancer-attributes.html#connection-idle-timeout). Trả job ID ngay, worker xử lý riêng, retry được.",
      },
      {
        cells: ["Dealing with Contention", "Hàng vạn người sửa cùng một dòng", "Pessimistic, optimistic, distributed lock + fencing", "GĐ3: Dealing with Contention"],
        why: "Đọc-rồi-ghi đồng thời gây lost update. Fencing token chặn client giữ lock đã hết hạn mà vẫn ghi, với điều kiện storage kiểm token.",
      },
      {
        cells: ["Scaling Reads", "Đọc gấp 100 lần ghi", "Read replica, cache, CDN, index, denormalize", "GĐ2: Scaling Reads"],
        why: "Đọc không đổi dữ liệu nên nhân bản ra nhiều chỗ mà không cần phối hợp.",
      },
      {
        cells: ["Scaling Writes", "Ghi vượt sức 1 DB", "Sharding, LSM-Tree (Cassandra), batching", "GĐ2: Scaling Writes"],
        why: "Mọi ghi qua primary nên replica không giúp. LSM-Tree biến ghi ngẫu nhiên thành ghi tuần tự.",
      },
      {
        cells: ["Handling Large Blobs", "Upload/download file rất lớn", "S3 + CDN, presigned URL, multipart", "GĐ5: Handling Large Blobs"],
        why: "File GB qua app server chiếm băng thông và RAM. Presigned URL cho client nói thẳng với S3 mà không lộ credential.",
      },
      {
        cells: ["Multi-Step Processes", "Nhiều service, lỗi giữa chừng phải rollback", "Saga + compensating action, Temporal", "GĐ3: Bản đồ Multi-step Processes"],
        why: "Mỗi service có DB riêng, không ACID nào bao trùm; 2PC qua mạng chậm và khoá lâu.",
      },
      {
        cells: ["Proximity-Based Services", "Tìm tài xế trong bán kính 2km", "Geohash, Quadtree, Redis Geo, PostGIS", "GĐ5: Proximity-Based Services"],
        why: "B-Tree sắp một chiều nên lọc lat và long vẫn quét cả dải. Geohash, Quadtree biến 2 chiều thành ô có thứ bậc.",
      },
    ],
  },
  sections: [
    {
      title: "Kỹ thuật hay gặp",
      table: {
        head: ["Kỹ thuật", "Làm gì"],
        rows: [
          {
            cells: ["Optimistic locking", "Ghi kèm kiểm tra version, sai thì làm lại; hợp khi xung đột ít."],
            why: "`UPDATE ... SET version = v+1 WHERE version = v` chỉ thành công cho người ghi đầu. Xung đột dày thì retry liên tục.",
          },
          {
            cells: ["Pessimistic locking", "Khoá dòng, người sau xếp hàng; đúng nhưng dễ nghẽn khi xung đột nhiều."],
            why: "`SELECT ... FOR UPDATE` giữ lock tới hết transaction. Mỗi người chờ giữ một kết nối, dễ cạn pool hoặc deadlock.",
          },
          {
            cells: ["Geohash", "Đổi (lat, long) thành chuỗi; chung prefix thì gần nhau, index bằng B-Tree thường."],
            why: "Mỗi ký tự thêm thu nhỏ ô chứa điểm, nên tìm gần thành query prefix (`LIKE 'w3gv%'`). Điểm sát biên có prefix khác, nên tra thêm 8 ô kề.",
          },
          {
            cells: ["Quadtree", "Chia bản đồ thành ô nhiều cấp, ô dày đặc chia nhỏ hơn."],
            why: "Chỉ chia khi vượt ngưỡng điểm, nên mỗi lá chứa số điểm tương đương dù thành phố dày, nông thôn thưa.",
          },
          {
            cells: ["Saga", "Chuỗi giao dịch cục bộ kèm bước bù, theo choreography hoặc orchestration."],
            why: "Xem Bản đồ Multi-step Processes.",
          },
        ],
      },
    },
  ],
  cards: [
    [
      "Bài đọc nhiều, trả lời \"thêm cache\" đã đủ chưa?",
      "Chưa. Phải nói trade-off: dữ liệu được cũ bao lâu, invalidate thế nào, và miss hay cache trống đổ tải vào đâu.",
    ],
    [
      "Tìm tài xế trong bán kính 2km?",
      "Geohash, Quadtree, Redis GEO, PostGIS; Redis GEO trong RAM hợp vì vị trí cập nhật liên tục.",
    ],
    [
      "Long-running task nên thiết kế API thế nào?",
      "POST trả job ID ngay, job vào queue, client hỏi trạng thái hoặc nhận push. Chi tiết: xem Long-Running Tasks.",
    ],
  ],
});
