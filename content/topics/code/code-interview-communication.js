BK.topic({
  id: "code-interview-communication",
  track: "code",
  section: "code-interview",
  title: "Kỹ năng vòng coding",
  goal: "Làm rõ đề, nói to suy nghĩ, đi từ brute force và tự test",
  tldr: {
    t: "Vòng coding chấm giao tiếp, giải quyết vấn đề, code, kiểm thử. Nhịp: làm rõ đề, brute force, tối ưu, code vừa nói, tự test. Kẹt thì nói ra.",
    why: "Interviewer chỉ chấm được thứ họ thấy và nghe (https://www.techinterviewhandbook.org/coding-interview-rubrics/). Lời giải tối ưu viết im lặng, không test vẫn mất điểm hai trục.",
  },
  story: {
    problem: "Ứng viên code ngay, 20 phút sau mới thấy hiểu sai đề; hoặc ngồi im 5 phút, interviewer không gợi ý được.",
    idea: "Biến suy nghĩ thành thứ quan sát được, để interviewer thành người cộng tác gợi ý đúng lúc.",
    tradeoff: "Nói nhiều tốn thời gian, nên chỉ nói **quyết định và lý do**, không đọc từng ký tự.",
  },
  diagrams: [
    {
      src: "content/svg/code-interview-communication-rhythm.svg",
      caption: "Năm nhịp của một bài code trên ví dụ Two Sum, mỗi nhịp kèm thời gian gợi ý và câu nói mẫu.",
      source: "https://www.techinterviewhandbook.org/coding-interview-techniques/",
    },
  ],
  points: [
    {
      t: "**Câu hỏi làm rõ có sẵn**: kích thước input, âm/trùng, rỗng hay `null`, đã sắp xếp chưa, không có đáp án thì trả gì.",
      why: "Kích thước quyết định độ phức tạp: n tới 10⁵ thì O(n²) không kịp, cần O(n log n) hoặc O(n).",
    },
    "Nói to đúng cách: nói **ý định** trước khi gõ, **lý do** khi chọn, lúc đổi hướng. Đừng đọc từng dòng code.",
    {
      t: "**Kẹt thì vẽ ra**, giải tay ví dụ nhỏ, chia bài con, rà các cấu trúc dữ liệu quen. Vừa làm vừa nói.",
      why: "Interviewer biết bạn kẹt ở đâu để gợi ý đúng chỗ (https://www.techinterviewhandbook.org/coding-interview-techniques/).",
    },
    "**Nhận gợi ý**: nhắc lại bằng lời mình, nói nó đổi lời giải ở đâu, làm tiếp. Không cãi, không giả vờ đã biết.",
    {
      t: "**Độ phức tạp nói cả thời gian và bộ nhớ**, theo biến của đề (`O(n log k)`). Tính cả stack của đệ quy.",
      why: "DFS trên cây lệch tốn O(n) bộ nhớ dù không cấp mảng nào.",
    },
    "**Code sạch ở mức đủ**: tên nói nghĩa (`left`, `seen`), hàm phụ `is_valid(r, c)`, edge case ở đầu hàm. Không cần class hay interface.",
  ],
  sections: [
    {
      title: "Nhịp năm bước của một bài code",
      intro: "Đi theo thứ tự này trong vòng 45 phút; thời gian là gợi ý.",
      as: "flow",
      flow: true,
      table: {
        head: ["Nhịp", "Làm gì", "Gợi ý thời gian (vòng 45 phút)"],
        rows: [
          {
            cells: ["Làm rõ đề", "Nhắc lại đề, hỏi input/output, chốt ví dụ.", "3–5 phút"],
            why: "Chi tiết như \"mảng đã sắp xếp\" đổi cả độ phức tạp đạt được (https://www.techinterviewhandbook.org/coding-interview-techniques/). Ví dụ này dùng lại khi test.",
          },
          {
            cells: ["Brute force", "Nói cách thẳng nhất và độ phức tạp của nó.", "1–2 phút"],
            why: "Có lời giải đúng là có điểm sàn. Hỏi \"bước nào làm lại việc cũ?\" thường ra cách tối ưu.",
          },
          {
            cells: ["Tối ưu và chốt hướng", "Thử hash map, heap, rồi xin interviewer xác nhận.", "5–10 phút"],
            why: "Biết cận dưới lý thuyết (đọc hết input thì không dưới O(n)) giúp biết khi nào dừng. Xin xác nhận tránh code sai hướng 20 phút.",
          },
          {
            cells: ["Code", "Viết khung hàm trước, đặt tên rõ, nói quyết định.", "15–20 phút"],
            why: "Khung hàm với tên rõ cho thấy cấu trúc lời giải kể cả khi hết giờ chưa viết xong thân hàm.",
          },
          {
            cells: ["Tự test", "Chạy tay ví dụ và edge case, sửa bug.", "5 phút"],
            why: "Rubric trục kiểm thử ghi nhận việc tự tìm và tự sửa bug; tuyên bố \"xong\" khi còn bug rõ là mức strong no hire (https://www.techinterviewhandbook.org/coding-interview-rubrics/).",
          },
        ],
      },
    },
    {
      title: "Câu nói mẫu theo tình huống",
      table: {
        head: ["Tình huống", "Nói thế nào"],
        rows: [
          { cells: ["Vừa nghe đề", "Nhắc lại đề, hỏi số âm, số trùng"], why: "\"Trả về **index** của hai phần tử có tổng bằng target. Có số âm, số trùng không?\"" },
          { cells: ["Đưa ví dụ", "Ví dụ có số trùng, xin xác nhận"], why: "\"`[2, 7, 11, 15]`, target 9 → `[0, 1]`; `[3, 3]`, target 6 → `[0, 1]`, đúng không?\"" },
          { cells: ["Brute force", "Nêu độ phức tạp và chỗ lãng phí"], why: "\"Thử mọi cặp, O(n²), O(1) bộ nhớ. Làm tốt hơn được vì đang tìm lại phần bù nhiều lần.\"" },
          { cells: ["Chốt hướng", "Cấu trúc, độ phức tạp, xin xác nhận"], why: "\"Hash map từ giá trị sang index, duyệt một lần: O(n) thời gian, O(n) bộ nhớ. Tôi code nhé?\"" },
          { cells: ["Kẹt", "Nói chỗ kẹt và cách đang gỡ"], why: "\"Tôi kẹt ở ký tự trùng. Để tôi chạy tay `abcabcbb` xem con trỏ trái nhảy tới đâu.\"" },
          { cells: ["Tự test", "Đọc giá trị biến từng bước"], why: "\"i = 0, `seen` rỗng, thêm 2 → 0; i = 1, cần 2, có trong `seen`, trả `[0, 1]`.\"" },
          { cells: ["Hết giờ chưa xong", "Mô tả phần còn thiếu"], why: "Mô tả hướng phần chưa viết vẫn ghi điểm giải quyết vấn đề; im lặng thì không." },
        ],
      },
    },
    {
      title: "Checklist trước khi nói \"xong\"",
      points: [
        "Chạy tay ít nhất một ví dụ bình thường, theo dõi giá trị biến.",
        "Thử: rỗng, một phần tử, toàn giống nhau, âm hoặc 0, cực lớn (tràn số?).",
        "Off-by-one: `<` hay `<=`, chỉ số đầu/cuối, cửa sổ đóng hay mở.",
        "Mọi nhánh đều trả giá trị; không biến nào dùng trước khi gán.",
        "Nói lại độ phức tạp thời gian và bộ nhớ của bản cuối.",
      ],
    },
  ],
  tips: [
    "Luyện nói to khi tự giải bài, vì dưới áp lực bạn sẽ quay về thói quen giải im lặng.",
    "JavaScript không có heap sẵn: hỏi \"giả sử có heap push/pop O(log n) được không?\" thay vì tự cài.",
  ],
  cards: [
    ["Bốn trục thường được chấm trong vòng coding?", "Giao tiếp, giải quyết vấn đề, kỹ năng code, kiểm thử."],
    ["Vì sao nên nói brute force dù biết nó chậm?", "Có lời giải đúng làm điểm sàn; chỗ lãng phí của nó thường chỉ ra cách tối ưu."],
    ["Kẹt giữa bài thì vì sao nên nói ra thay vì im lặng nghĩ?", "Interviewer chỉ gợi ý đúng chỗ khi biết bạn kẹt ở đâu; im lặng thì không có gì để chấm."],
  ],
});
