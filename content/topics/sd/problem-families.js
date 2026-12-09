BK.topic({
  id: "problem-families",
  track: "sd",
  section: "sd-patterns",
  title: "Nhận dạng họ đề System Design",
  goal: "Xếp một đề lạ vào họ quen, lấy sẵn HLD khởi đầu và các deep dive hay bị hỏi",
  needs: ["patterns", "delivery"],
  tldr: {
    t: "Đề product design thường thuộc vài **họ**: feed, chat, booking, geo, counter, workflow, file. Nhận họ qua động từ trong FR và con số trong NFR, rồi lấy pattern và deep dive của họ.",
    why: "Hello Interview nêu đa số buổi phỏng vấn là product design, và interviewer chấm khả năng dùng pattern quen để giải (https://www.hellointerview.com/learn/system-design/in-a-hurry/introduction). Bảng họ đề dưới đây do site tự soạn từ các đề trong mục Luyện bài.",
  },
  story: {
    problem: "Gặp đề chưa luyện thì dựng lại từ đầu, mất giờ và dễ bỏ sót bottleneck chính.",
    idea: "Mỗi họ đề có cùng bottleneck, nên mang theo một HLD khởi đầu và danh sách deep dive sẵn.",
    tradeoff: "Ép đề vào họ sai thì giải sai bài; họ chỉ là điểm xuất phát, requirement mới quyết định.",
  },
  table: {
    head: ["Họ đề", "Dấu hiệu trong đề", "Pattern chính", "Deep dive hay bị hỏi"],
    rows: [
      {
        cells: ["Feed, timeline", "Theo dõi người khác, xem bài mới nhất, đọc gấp nhiều lần ghi.", "Scaling Reads, fan-out, cache.", "Fan-out on write hay on read; tài khoản có triệu follower."],
        why: "Hello Interview chọn fan-out on read hay on write làm deep dive mẫu trong ví dụ Twitter (https://www.hellointerview.com/learn/system-design/in-a-hurry/delivery). Xem News Feed (Facebook).",
      },
      {
        cells: ["Chat, realtime", "Tin nhắn, bình luận trực tiếp, trạng thái online, nhiều người sửa chung.", "Realtime Updates, WebSocket, Pub/Sub.", "Định tuyến tin tới đúng server giữ kết nối; giao tin cho user offline."],
        why: "Mỗi kết nối gắn với một server, nên sự kiện phát sinh ở server khác phải đi qua Pub/Sub. Cơ chế ở dòng Realtime Updates trong Common Patterns; đề mẫu là Chat App (WhatsApp).",
      },
      {
        cells: ["Booking, contention", "Số lượng có hạn: ghế, phòng, hàng flash sale, lịch hẹn, đấu giá.", "Dealing with Contention, lock, giữ chỗ có hạn.", "Chống bán trùng; giữ chỗ hết hạn; đám đông dồn vào cùng lúc."],
        why: "Nhiều người đọc rồi ghi cùng một dòng gây lost update, nên cần lock hoặc điều kiện version. Cơ chế ở dòng Dealing with Contention trong Common Patterns; đề mẫu là Ticket Booking (Ticketmaster).",
      },
      {
        cells: ["Geo, proximity", "Tìm gần tôi, bán kính, tài xế, cửa hàng, vị trí cập nhật liên tục.", "Proximity-Based Services, geohash, Redis GEO.", "Index không gian; chịu tần suất cập nhật vị trí cao."],
        why: "B-Tree sắp theo một chiều nên không lọc tốt cả vĩ độ lẫn kinh độ; index không gian chia bản đồ thành ô. Cơ chế ở dòng Proximity-Based Services trong Common Patterns; đề mẫu là Ride Sharing (Uber).",
      },
      {
        cells: ["Counter, aggregation", "Đếm click, top K, rate limit, metric theo thời gian.", "Stream, counter shard, cấu trúc xác suất.", "Đếm chính xác hay gần đúng; counter nóng; event đến trễ."],
        why: "Ghi dồn vào một counter làm nghẽn một key, nên chia nhỏ hoặc gom trước khi ghi. Xem Ad Click Aggregator.",
      },
      {
        cells: ["Workflow, job", "Thanh toán, hẹn giờ chạy, gửi thông báo, chấm bài, việc chạy lâu.", "Multi-step, Long-Running Tasks, queue, idempotency.", "Retry không làm hai lần; lỗi giữa chừng thì bù; trạng thái job."],
        why: "Quy trình qua nhiều service không có một transaction bao trùm, nên cần idempotency và bước bù. Cơ chế ở dòng Multi-Step Processes trong Common Patterns; đề mẫu là Payment System.",
      },
      {
        cells: ["File, media", "Upload ảnh, video, đồng bộ thư mục, file vài GB.", "Handling Large Blobs, presigned URL, CDN.", "Upload trực tiếp lên blob store; resume; xử lý sau upload."],
        why: "File lớn đi qua app server chiếm băng thông và RAM, nên client gửi thẳng lên blob store. Cơ chế ở dòng Handling Large Blobs trong Common Patterns; đề mẫu là File Storage & Sync (Dropbox).",
      },
    ],
  },
  sections: [
    {
      title: "Dùng họ đề khi giải",
      intro: "Họ đề giúp ở bước Requirements và Deep Dives; các bước nối nhau theo khung trả lời.",
      flow: true,
      points: [
        {
          t: "**Đọc động từ trong FR** — \"theo dõi\", \"đặt\", \"tìm gần\", \"đếm\" chỉ ra họ đề.",
          why: "FR viết dạng \"User có thể…\" nên động từ chính là hành động hệ thống phải phục vụ. Hai động từ khác họ cho biết đề ghép hai họ.",
        },
        {
          t: "**Đọc con số trong NFR** — tỉ lệ đọc/ghi, số người tranh một tài nguyên, độ trễ chọn họ trội.",
          why: "Cùng là app đặt xe, tần suất cập nhật vị trí quyết định geo là bottleneck chính; còn ghép chuyến quyết định phần contention. Xem Back-of-the-envelope Estimation.",
        },
        {
          t: "**Vẽ HLD đơn giản** — đủ đường đi cho mọi FR, chưa áp pattern tối ưu của họ.",
          why: "Theo khung trả lời, HLD giải functional requirement; tối ưu thuộc Deep Dives. Áp pattern sớm dễ thêm thành phần không request nào cần.",
        },
        {
          t: "**Mở deep dive theo họ** — lấy hai ba câu hay bị hỏi của họ trội, nói phương án và trade-off.",
          why: "Senior được kỳ vọng tự nêu chỗ cần cải thiện và dẫn deep dive (https://www.hellointerview.com/learn/system-design/in-a-hurry/delivery). Xem Trình bày Deep Dive & Trade-off.",
        },
      ],
    },
    {
      title: "Bẫy khi xếp họ",
      points: [
        {
          t: "Đa số đề **ghép hai ba họ**: Uber là geo, contention và realtime; Dating App (Tinder) là geo và contention.",
          why: "Tinder có contention vì hai người có thể quẹt phải nhau cùng lúc. Chọn họ trội theo NFR để đầu tư thời gian deep dive; các họ phụ chỉ cần một câu trong HLD.",
        },
        {
          t: "Tên sản phẩm không quyết định họ: cùng là Instagram, phần feed và phần tin nhắn riêng thuộc hai họ khác nhau.",
          why: "Requirement mới quyết định bottleneck, nên hỏi rõ FR trước khi gọi tên họ.",
        },
        {
          t: "Đề infrastructure (rate limiter, cache, job scheduler) là **thành phần**, không phải sản phẩm: deep dive xoáy vào thuật toán và lỗi.",
          why: "Đề loại này không có nhiều luồng người dùng, nên interviewer hỏi sâu cơ chế bên trong như thuật toán đếm, cách chia key, failover.",
        },
      ],
    },
  ],
  tips: [
    "Nói to tên họ đề sau phần requirement, ví dụ \"đây là bài booking có contention\", để interviewer biết bạn sắp đào vào đâu.",
  ],
  cards: [
    ["Đề \"thiết kế Ticketmaster\" thuộc họ nào, deep dive đầu tiên là gì?", "Booking có contention; chống bán trùng ghế bằng lock hoặc giữ chỗ có hạn."],
    ["Làm sao biết họ nào trội khi đề ghép nhiều họ?", "Đọc con số NFR: tỉ lệ đọc/ghi, số người tranh một tài nguyên, yêu cầu độ trễ."],
    ["Vì sao không áp pattern của họ ngay khi vẽ HLD?", "HLD chỉ cần đủ đường đi cho FR; tối ưu theo họ thuộc Deep Dives, áp sớm dễ thừa thành phần."],
  ],
});
