BK.topic({
  id: "lld-delivery",
  track: "lld",
  section: "lld-framework",
  title: "Khung trả lời LLD",
  goal: "Trình bày một bài LLD từ requirements tới class design",
  tldr: {
    t: "+ Requirements → Entities → Class design → Implementation → Extensibility. Nhánh này không có trên Miro.",
    why: "Đi từ thứ rẻ nhất để đổi (câu hỏi) tới đắt nhất (code). Interviewer chấm thiết kế ở bước **Extensibility**: yêu cầu mới chỉ cần thêm class.",
  },
  story: {
    problem: "Nghe đề Parking Lot liền code 20 method, bị hỏi “xe máy thì sao?” là viết lại gần hết.",
    idea: "Đi từ ngoài vào trong: chốt phạm vi, tìm entity, gán trách nhiệm, rồi code; sai sót bị bắt sớm.",
    tradeoff: "Tốn 5–10 phút đầu cho hỏi đáp, đề quá dễ mà đi đủ 5 bước có thể bị xem là chậm.",
  },
  sections: [
    {
      title: "Năm bước trả lời LLD",
      intro: "Đi từ thứ rẻ nhất để đổi (câu hỏi) tới đắt nhất (code).",
      as: "flow",
      flow: true,
      table: {
        head: ["Bước", "Làm gì"],
        rows: [
          {
            cells: ["Requirements", "Hỏi thao tác chính, tình huống lỗi, điều ngoài phạm vi."],
            why: "Đề LLD cố tình mơ hồ. Ghi rõ “ngoài phạm vi” cho bạn quyền từ chối khi bị hỏi lan man.",
          },
          {
            cells: ["Entities & Relationships", "Đổi danh từ thành class, chọn has-a hoặc is-a, chốt ai giữ trạng thái."],
            why: "Danh từ thường là thực thể có trạng thái (Ticket, Spot, Vehicle). Chốt ai giữ trạng thái để hai class không cùng sửa một field.",
          },
          {
            cells: ["Class Design", "Chốt thuộc tính và method public, kiểm bằng SOLID."],
            why: "Method public là hợp đồng giữa các class, nên chốt sớm sẽ lộ class vi phạm SRP hay DIP. Sửa trên giấy rẻ hơn sửa code.",
          },
          {
            cells: ["Implementation", "Code happy path trước, edge case sau."],
            why: "Happy path chứng minh thiết kế chạy end-to-end. Làm edge case trước dễ hết giờ khi luồng chính chưa xong.",
          },
          {
            cells: ["Extensibility", "Thêm yêu cầu mới chỉ bằng cách thêm class."],
            why: "Interviewer thêm xe điện, nhiều tầng là để kiểm tra **OCP**: chỉ thêm `EVSpot` hay `EVPricing`. Phải sửa nhiều class cũ là coupling cao.",
          },
        ],
      },
    },
  ],
  points: [
    {
      t: "+ Bài kinh điển: Parking Lot, Elevator, Vending Machine (State), Rate Limiter (Strategy), Connect Four, LRU Cache.",
      why: "Mỗi bài gắn một pattern rõ: có trạng thái thì State, đổi thuật toán thì Strategy. LRU Cache kiểm tra hash map + doubly linked list để đạt O(1).",
    },
  ],
  cards: [
    [
      "5 bước trả lời Low-Level Design?",
      "Requirements → Entities & relationships → Class design → Implementation → Extensibility (https://www.hellointerview.com/learn/low-level-design/in-a-hurry/delivery).",
    ],
  ],
});
