BK.topic({
  id: "lld-delivery",
  track: "lld",
  section: "lld-framework",
  title: "Khung trả lời LLD",
  goal: "Trình bày một bài LLD từ requirements tới class design",
  tldr: {
    t: "Năm bước theo thứ tự: Requirements, Entities, Class design, Implementation, Extensibility.",
    why: "Hello Interview gợi ý khoảng 5, 3, 10–15, 10 và 5 phút cho từng bước; Extensibility làm khi còn giờ và theo level (https://www.hellointerview.com/learn/low-level-design/in-a-hurry/delivery). Bước cuối kiểm thiết kế có nhận yêu cầu mới mà không phải viết lại không.",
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
    "Áp khung vào từng đề cụ thể: xem Bài LLD kinh điển.",
  ],
  cards: [
    [
      "Vì sao chốt method public trước khi viết thân hàm?",
      "Method public là hợp đồng giữa các class; chốt sớm lộ ra class ôm nhiều việc, và sửa trên giấy rẻ hơn sửa code.",
    ],
    [
      "Thêm yêu cầu mới mà phải sửa nhiều class cũ nói lên điều gì?",
      "Coupling cao, thiết kế chưa theo OCP. Thiết kế tốt chỉ cần thêm class mới, ví dụ `EVSpot` cho xe điện.",
    ],
  ],
});
