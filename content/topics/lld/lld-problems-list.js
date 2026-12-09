BK.topic({
  id: "lld-problems-list",
  track: "lld",
  section: "lld-problems",
  title: "Bài LLD kinh điển",
  goal: "Chuẩn bị sẵn entity và pattern then chốt cho các bài LLD hay gặp",
  needs: ["patterns-gof", "concurrency"],
  tldr: {
    t: "Mỗi bài chuẩn bị sẵn: entity chính, pattern then chốt, câu mở rộng hay gặp.",
    why: "Danh sách lấy từ Hello Interview LLD; trang này chấm năm mặt, trong đó class design và extensibility (nhận yêu cầu mới không phải viết lại) lộ rõ nhất ở câu mở rộng (https://www.hellointerview.com/learn/low-level-design/in-a-hurry/introduction). Bài ngoài danh sách: xem Lời giải LLD: Game bàn cờ theo lượt, Lời giải LLD: Library Management, Lời giải LLD: Task Scheduler, Lời giải LLD: In-memory Pub/Sub. Thêm hai bài nữa: xem Lời giải LLD: KV store có transaction, Lời giải LLD: Đặt phòng theo giờ.",
  },
  story: {
    problem: "Gặp bài chưa nghĩ qua thì mất nửa giờ định hình class, bị hỏi “nhiều thang máy?” là đập đi xây lại.",
    idea: "Phần lớn đề xoay quanh vài bài kinh điển; thuộc khung thì dành thời gian cho phần khó thật.",
    tradeoff: "Học thuộc khuôn dễ trả lời máy móc khi đề biến tấu; phải hiểu vì sao pattern hợp.",
  },
  table: {
    head: ["Bài", "Entity chính", "Pattern / kỹ thuật then chốt", "Câu mở rộng hay gặp"],
    rows: [
      {
        cells: [
          "Connect Four",
          "Game, Board, Player",
          "Xét thắng 4 trục từ ô vừa đặt",
          "Bàn N×M, undo, chơi với máy, ba người chơi",
        ],
        why: "Chỉ quân vừa đặt tạo được chuỗi thắng mới, nên đếm hai phía của ô đó trên 4 trục, mỗi trục tối đa 6 ô, không quét cả bàn. Nước đi chỉ là số cột nên `Move` chưa thành class; thêm undo mới cần. Xem Lời giải LLD: Connect Four.",
      },
      {
        cells: [
          "Amazon Locker",
          "Locker, Compartment (size), AccessToken",
          "Ngăn trống đúng cỡ chọn dưới lock; mã dùng một lần, có hạn",
          "Ngăn lớn hơn khi hết cỡ, ngăn hỏng, trả hàng, nhiều trạm",
        ],
        why: "Luật hết hạn và dùng một lần nằm ở `AccessToken`; mã hết hạn thì hàng nằm lại tới khi nhân viên dọn. Package chỉ có cỡ nên không thành class. Strategy chọn ngăn chỉ cần khi cho gói vào ngăn lớn hơn. Xem Lời giải LLD: Amazon Locker.",
      },
      {
        cells: [
          "Elevator",
          "ElevatorController, Elevator, Request, Direction, Dispatcher",
          "Strategy chọn thang; mỗi thang quét một chiều rồi quay đầu",
          "Giờ cao điểm, thang express, cửa và bảo trì",
        ],
        why: "Chính sách chọn thang đổi theo toà nhà và giờ nên nằm sau interface `Dispatcher`. Thang phục vụ hết yêu cầu phía trước mới quay đầu: Hello Interview gọi là SCAN, theo tên lập lịch đĩa thì là LOOK. Cửa ngoài phạm vi nên `Direction` là enum, chưa cần State pattern. Xem Lời giải LLD: Elevator.",
      },
      {
        cells: [
          "Parking Lot",
          "ParkingLot, Level, Spot (size), Ticket, Vehicle",
          "Strategy tính phí; chỗ nhỏ nhất vừa xe",
          "Phí ngày lễ, xe điện sạc, chọn chỗ gần cổng, đặt trước",
        ],
        why: "Phí đổi theo giờ, cỡ xe, ngày lễ nên `FeePolicy` là Strategy, thay mà không sửa `ParkingLot`. Xe chỉ khác cỡ nên `Vehicle` là class bất biến, không cần cây lớp con. Xem Parking Lot: lời giải LLD.",
      },
      {
        cells: [
          "File System",
          "FileSystem, Entry, File, Directory",
          "Composite (Directory chứa Entry)",
          "Tìm kiếm, quyền truy cập, symlink",
        ],
        why: "File và Directory cùng kế thừa `Entry` với `size()`. Directory cộng đệ quy `size()` của con, không cần phân biệt loại. Path chỉ là chuỗi nên chưa thành class. Xem Lời giải LLD: File System.",
      },
      {
        cells: [
          "Movie Ticket Booking",
          "Show, Booking, BookingService",
          "Giữ ghế có hạn theo show/seat",
          "Giá theo loại ghế, ghế VIP, báo khách, nhiều server",
        ],
        why: "Hai người có thể chọn A5 cách nhau vài giây, nên kiểm và ghi chủ ghế dưới một lock, rồi `Booking` giữ ghế tới `expires_at` trong lúc thanh toán. Hết hạn chưa xác nhận thì ghế trống lại. Trạng thái ghế thuộc Show, Seat chỉ là id. Xem Movie Ticket Booking (LLD).",
      },
      {
        cells: [
          "Logging Service",
          "Logger, Level, LogRecord, Appender, Formatter",
          "Strategy cho đích ghi và định dạng; Decorator ghi async",
          "Xoay file, cây logger theo tên, che PII, gửi qua mạng",
        ],
        why: "Đích ghi và định dạng đổi độc lập nên mỗi trục một interface; `AsyncAppender` bọc appender bằng queue có giới hạn. Không dùng Singleton cứng: `get_logger(name)` trả cùng instance mà test vẫn tạo `Logger` riêng. Lọc level chỉ là một phép so nên không cần chain. Xem Logging Service ở mức class.",
      },
      {
        cells: [
          "Rate Limiter",
          "RateLimiter, Rule, Bucket",
          "Strategy cho thuật toán (token bucket, sliding window log); lock theo key",
          "Nhiều instance chung hạn mức, nhiều rule một request, dọn key nhàn rỗi",
        ],
        why: "Token bucket cho burst, sliding window log chính xác ở ranh giới, và yêu cầu có thể đổi nên mỗi thuật toán là Strategy. Nhiều thread cùng trừ token nên mỗi key có lock riêng. Xem Rate Limiter ở mức class.",
      },
      {
        cells: [
          "Inventory Management",
          "Warehouse, StockLevel, Reservation",
          "Giữ hàng hai pha dưới lock; Strategy chọn kho; Observer cảnh báo tồn thấp",
          "Kho gần khách, một dòng nhiều kho, hết hạn giữ hàng",
        ],
        why: "Đặt đơn chỉ tăng `reserved`, thanh toán mới trừ `on_hand`, huỷ thì nhả. Kiểm tồn và giữ hàng là một bước dưới lock để hai đơn không cùng lấy món cuối. Observer cho nhiều bộ phận biết khi tồn thấp mà kho không phụ thuộc họ. Xem Inventory Management: lời giải LLD.",
      },
    ],
  },
  cards: [
    [
      "Vì sao Elevator bản cơ bản dùng Strategy mà chưa cần State pattern?",
      "Chọn thang đổi theo toà nhà và giờ nên là Strategy; cửa ngoài phạm vi nên chiều chỉ là enum, thêm cửa mới cần state machine.",
    ],
    [
      "Movie Ticket Booking: vì sao giữ ghế có hạn thay vì khoá tới khi thanh toán?",
      "Khách bỏ dở thì ghế tự được thả khi hết hạn; khoá không hạn làm ghế bị chiếm mãi.",
    ],
  ],
});
