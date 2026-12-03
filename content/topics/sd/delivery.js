BK.topic({
  id: "delivery",
  track: "sd",
  section: "sd-framework",
  title: "Khung trả lời System Design",
  goal: "Trình bày một bài theo 6 bước cố định mà không lạc đề",
  tldr: {
    t: "Requirements → Core Entities → API → (Data Flow) → High-Level Design → Deep Dives. **HLD** giải functional, **Deep Dives** giải non-functional.",
    why: "Nguồn: https://www.hellointerview.com/learn/system-design/in-a-hurry/delivery. Mỗi bước dùng output bước trước, đi sai thứ tự là phải quay lại sửa. NFR là bài toán tối ưu trên một design đã chạy đúng.",
  },
  story: {
    problem: "Buổi chỉ 45–60 phút, đề cố tình mơ hồ; lao vào vẽ Kafka ngay thì phút 30 mới thấy sai bài.",
    idea: "Requirement sinh entity, entity sinh API, API quyết định box trong HLD, NFR quyết định deep dive vào đâu.",
    tradeoff: "Khung tốn ~10 phút đầu; áp máy móc thì ăn mất thời gian deep dive, phần phân loại level rõ nhất.",
  },
  sections: [
    {
      title: "6 bước theo thứ tự",
      intro: "Sáu bước nối tiếp: mỗi bước dùng output của bước trước.",
      flow: true,
      as: "flow",
      table: {
        head: ["Bước", "Mục tiêu", "Thời gian", "Output trên bảng"],
        rows: [
          {
            cells: ["Requirements", "Chốt functional + non-functional", "~5 phút", "3–5 FR “User có thể…”, NFR có số"],
            why: "“10M DAU, read-heavy” dẫn tới cache + replica. Chỉ 3–5 FR vì thời gian chỉ đủ làm kỹ vài luồng chính.",
          },
          {
            cells: ["Core Entities", "Liệt kê danh từ chính", "~2 phút", "User, Event, Ticket, Booking…"],
            why: "Dùng chung một bộ từ vựng với interviewer. Chưa cần cột, chỉ cần tên.",
          },
          {
            cells: ["API / System Interface", "Hợp đồng giữa client và hệ thống", "~5 phút", "Endpoint REST / RPC / GraphQL mỗi FR"],
            why: "Mỗi endpoint thành một luồng để vẽ trong HLD, tránh vẽ box không phục vụ request nào.",
          },
          {
            cells: ["Data Flow (optional)", "Chỉ cho hệ thống dạng pipeline", "~5 phút", "Chuỗi bước xử lý dữ liệu"],
            why: "Crawler, ETL, ad-click aggregation có giá trị ở chuỗi biến đổi. App CRUD thì bước này trùng HLD.",
          },
          {
            cells: ["High-Level Design", "Vẽ kiến trúc thoả từng FR", "~10–15 phút", "Client → LB/Gateway → Service → DB/Cache"],
            why: "Mọi FR phải có đường đi end-to-end trước khi tối ưu. Design nhanh mà thiếu tính năng vẫn là sai.",
          },
          {
            cells: ["Deep Dives", "Đáp ứng NFR, xử lý bottleneck", "~10 phút", "Scale, consistency, failure, edge cases"],
            why: "Phần phân biệt mid với senior: tính tải trên design, chỉ chỗ nghẽn (DB ghi 50k/s, hot key), đưa giải pháp kèm trade-off.",
          },
        ],
      },
    },
    {
      title: "Điều cần nhớ",
      points: [
        "**Functional Requirements** — hệ thống phải làm gì (“User có thể đặt vé”). Mỗi câu map thẳng ra một endpoint.",
        {
          t: "**Non-functional Requirements** — CAP, Environment Constraints, Scalability, Latency, Durability, Security, Fault Tolerance, Compliance.",
          why: "Cùng FR đặt vé: 100 user/ngày thì một Postgres đủ, 1M user tranh vé thì cần queue và lock phân tán.",
        },
        {
          t: "**HLD rồi mới Deep Dives** — HLD đơn giản, chưa tối ưu; deep dive xử lý NFR trên design đó.",
          why: "Phải có HLD mới thấy DB nào bị đọc nhiều, rồi mới biết đặt cache, replica hay shard ở đâu.",
        },
        {
          t: "+ **Capacity Estimation** — chỉ tính khi con số **đổi thiết kế**: 400k write/s thì không dùng Postgres; 500GB thì một DB đủ.",
          why: "Con số chỉ cần đủ để biết tải có vượt sức một node hay không. Tính QPS không dẫn tới quyết định nào chỉ tốn 5 phút của deep dive.",
        },
        {
          t: "+ NFR phải **có con số** và **ngữ cảnh**: “search < 500ms”, “10M DAU”, “strong khi đặt vé, eventual khi xem danh sách”.",
          why: "“Hệ thống phải nhanh” không giúp chọn gì. Đặt vé sai là bán trùng ghế, còn danh sách trễ vài giây không ai để ý.",
        },
        {
          t: "+ Bước API: mỗi FR ít nhất một endpoint; lấy user từ JWT, không truyền `userId` trong body.",
          why: "Body do client tự điền, đổi thành id người khác là đặt vé thay họ.",
        },
        "+ Senior/Staff: **tự dẫn** Deep Dives, tự nêu bottleneck, không chờ interviewer hỏi.",
      ],
    },
  ],
  tips: [
    "Chốt FR/NFR trước rồi mới vẽ: nhảy vào vẽ sớm là lỗi bị trừ điểm phổ biến nhất.",
    "Giữ HLD đơn giản, ghi chú “quay lại ở deep dive” cho điểm nóng để không hết giờ trước khi vẽ xong các FR.",
  ],
  cards: [
    [
      "Vì sao vẽ HLD đơn giản trước rồi mới tối ưu?",
      "Có đường đi end-to-end cho mọi FR mới thấy chỗ nghẽn thật; tối ưu sớm tốn giờ và dễ tối ưu sai chỗ.",
    ],
    [
      "HLD và Deep Dives giải loại requirement nào?",
      "HLD: functional. Deep Dives: non-functional (scale, latency, consistency, fault tolerance).",
    ],
    [
      "Khi nào làm capacity estimation?",
      "Khi kết quả đổi quyết định thiết kế (shard, cache, chọn DB). Không thì nói sẽ ước lượng lúc deep dive.",
    ],
  ],
});
