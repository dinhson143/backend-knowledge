BK.topic({
  id: "lld-problems-list",
  track: "lld",
  section: "lld-problems",
  title: "Bài LLD kinh điển",
  goal: "Chuẩn bị sẵn entity và pattern then chốt cho các bài LLD hay gặp",
  needs: ["patterns-gof", "concurrency"],
  tldr: {
    t: "Mỗi bài chuẩn bị sẵn: entity chính, pattern then chốt, câu mở rộng hay gặp.",
    why: "Danh sách lấy từ Hello Interview LLD; trang này chấm năm mặt, trong đó class design và extensibility (nhận yêu cầu mới không phải viết lại) lộ rõ nhất ở câu mở rộng (https://www.hellointerview.com/learn/low-level-design/in-a-hurry/introduction). Bài ngoài danh sách: xem Lời giải LLD: Game bàn cờ theo lượt, Lời giải LLD: Library Management, Lời giải LLD: Task Scheduler, Lời giải LLD: In-memory Pub/Sub. Bài có transaction và khoảng thời gian: xem Lời giải LLD: KV store có transaction, Lời giải LLD: Đặt phòng theo giờ.",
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
          "Game, Board, Player, Move",
          "Xét thắng 4 hướng từ ô vừa đặt",
          "Bàn N, nhiều người chơi, undo",
        ],
        why: "Chỉ quân vừa đặt tạo được chuỗi thắng mới, nên đếm từ ô đó theo 4 hướng, mỗi phía tối đa 3 ô. Số bước cố định, O(1) thay vì O(rows×cols). Xem Lời giải LLD: Connect Four.",
      },
      {
        cells: [
          "Amazon Locker",
          "Locker, Compartment (size), Package, AccessCode",
          "Strategy chọn ngăn vừa cỡ; mã hết hạn",
          "Nhiều kích thước, hết chỗ, trả hàng",
        ],
        why: "Chính sách chọn ngăn có thể đổi (vừa nhất, gần nhất) nên tách Strategy. Mã có TTL để khách không đến thì ngăn không bị chiếm mãi. Xem Lời giải LLD: Amazon Locker.",
      },
      {
        cells: [
          "Elevator",
          "ElevatorController, Elevator, Request, Direction",
          "State (Idle/Moving/DoorOpen) + Strategy (SCAN/LOOK)",
          "Nhiều thang, cao điểm, bảo trì",
        ],
        why: "State chặn thao tác sai trạng thái (mở cửa khi đang chạy). Điều phối (SCAN: đi hết một chiều rồi quay đầu) là chính sách thay được nên dùng Strategy. Xem Lời giải LLD: Elevator.",
      },
      {
        cells: [
          "Parking Lot",
          "ParkingLot, Level, Spot (type), Ticket, Vehicle",
          "Strategy tính phí, Factory tạo spot/vehicle",
          "Nhiều tầng, xe điện sạc, đặt trước",
        ],
        why: "Phí đổi theo giờ, loại xe, ngày lễ nên Strategy cho thay mà không sửa `ParkingLot`. Factory gom logic tạo, thêm xe điện chỉ thêm class. Xem Parking Lot: lời giải LLD.",
      },
      {
        cells: [
          "File System",
          "Entry, File, Directory, Path",
          "Composite (Directory chứa Entry)",
          "Quyền truy cập, symlink, tìm kiếm",
        ],
        why: "File và Directory cùng implement `Entry` với `getSize()`. Directory đệ quy gọi `getSize()` của con, không cần phân biệt loại. Xem Lời giải LLD: File System.",
      },
      {
        cells: [
          "Movie Ticket Booking",
          "Movie, Show, Screen, Seat, Booking",
          "Giữ ghế có hạn theo show/seat",
          "Nhiều người chọn cùng ghế",
        ],
        why: "Hai người có thể chọn A5 cách nhau vài giây, nên giữ ghế (lock hoặc `held_until`) trong lúc thanh toán. Hết hạn chưa trả tiền thì thả ghế. Xem Movie Ticket Booking (LLD).",
      },
      {
        cells: [
          "Logging Service",
          "Logger, LogLevel, Appender, Formatter",
          "Singleton + Chain of Responsibility / Strategy",
          "Ghi async (queue), xoay file",
        ],
        why: "Mọi module ghi chung cấu hình nên Logger là Singleton (hoặc một instance inject qua DI để test). Chain cho message đi qua handler theo level; Strategy đổi đích ghi. Xem Logging Service ở mức class.",
      },
      {
        cells: [
          "Rate Limiter",
          "RateLimiter, Rule, Bucket",
          "Strategy cho thuật toán (token bucket, sliding window)",
          "Thread-safe, nhiều rule, cấu hình động",
        ],
        why: "Token bucket cho burst, sliding window đều hơn, và yêu cầu có thể đổi nên mỗi thuật toán là Strategy. Nhiều thread cùng trừ token nên Bucket phải thread-safe. Xem Rate Limiter ở mức class.",
      },
      {
        cells: [
          "Inventory Management",
          "Product, Warehouse, StockLevel, Order",
          "Observer cảnh báo tồn thấp; trừ kho atomic",
          "Nhiều kho, đặt trước, trừ đồng thời",
        ],
        why: "Observer cho nhiều bộ phận biết khi tồn thấp mà kho không phụ thuộc họ. Kiểm tra và trừ trong cùng transaction để hai đơn không cùng lấy món cuối. Xem Inventory Management: lời giải LLD.",
      },
    ],
  },
  cards: [
    [
      "Vì sao Elevator dùng cả State lẫn Strategy?",
      "State chặn thao tác sai trạng thái (mở cửa khi đang chạy); Strategy tách thuật toán điều phối (SCAN, LOOK, gần nhất) để thay mà không sửa thang.",
    ],
    [
      "Movie Ticket Booking: vì sao giữ ghế có hạn thay vì khoá tới khi thanh toán?",
      "Khách bỏ dở thì ghế tự được thả khi hết hạn; khoá không hạn làm ghế bị chiếm mãi.",
    ],
  ],
});
