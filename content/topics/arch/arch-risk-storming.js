BK.topic({
  id: "arch-risk-storming",
  track: "arch",
  section: "arch-main",
  title: "Risk Storming: tìm rủi ro kiến trúc",
  goal: "Cùng team tìm rủi ro trên sơ đồ kiến trúc, chấm điểm và chọn cách giảm trước khi build",
  needs: ["arch-c4-model"],
  tldr: {
    t: "**Risk storming**: cả team tự ghi rủi ro, dán lên **sơ đồ kiến trúc**, rồi gộp và chấm điểm **probability × impact** thành risk register. Rủi ro điểm cao được giảm trước.",
    why: "Theo riskstorming.com, đây là kỹ thuật nhanh, làm được ở đầu dự án hoặc trong iteration planning và retrospective (https://riskstorming.com/). Rủi ro là cảm nhận chủ quan theo kinh nghiệm, nên một người, kể cả architect, chỉ thấy một phần.",
  },
  story: {
    problem: "Architect tự liệt kê rủi ro, team thấy thư viện mới chưa ai dùng nhưng không nói; ba tháng sau nó sập lúc tải cao.",
    idea: "Cho mọi vai trò cùng tìm rủi ro trên sơ đồ, gộp lại, rồi xử lý từ rủi ro điểm cao nhất.",
    tradeoff: "Tốn một buổi của cả team, và điểm số vẫn là ước lượng chủ quan chứ không phải phép đo.",
  },
  sections: [
    {
      title: "Chạy một buổi risk storming",
      flow: true,
      points: [
        {
          t: "**Vẽ sơ đồ** thứ sắp build hoặc sắp đổi, ở vài mức trừu tượng.",
          why: "Trang gốc khuyên dùng nhiều sơ đồ ở các mức khác nhau, gợi ý C4 model (https://riskstorming.com/). Ví dụ: rủi ro chọn database lộ ra ở mức container, rủi ro tích hợp hệ ngoài lộ ra ở mức system context. Xem C4 Model: vẽ sơ đồ kiến trúc.",
        },
        {
          t: "**Mỗi người tự ghi rủi ro** lên sticky note, im lặng, có timebox.",
          why: "Ghi riêng và giấu note để không ai dẫn dắt suy nghĩ của người khác; trang gốc gợi ý timebox khoảng 10 phút (https://riskstorming.com/). Cả team tham gia: architect, developer, tester, PM, người vận hành.",
        },
        {
          t: "**Dán note lên sơ đồ**, gần đúng phần bị ảnh hưởng.",
          why: "Note dồn quanh một khối cho thấy chỗ cả team cùng lo. Màu note chỉ mức ưu tiên, ví dụ hồng là cao, vàng là trung bình, xanh là thấp (https://riskstorming.com/).",
        },
        {
          t: "**Gộp và chấm điểm** thành risk register, chú ý rủi ro chỉ một người thấy.",
          why: "Trang gốc nhấn mạnh xem kỹ rủi ro chỉ một người nêu, vì người đó có thể có kinh nghiệm người khác thiếu (https://riskstorming.com/). Rủi ro bị đánh giá là không ảnh hưởng vẫn ghi lại, để biết team đã loại nó có chủ đích.",
        },
        {
          t: "**Chọn cách giảm** cho rủi ro cao trước: ngăn nó xảy ra hoặc chuẩn bị sửa khi nó xảy ra.",
          why: "Mitigation có hai hướng: phòng trước, hoặc hành động khắc phục khi rủi ro thành sự thật (https://riskstorming.com/). Gắn mỗi việc giảm rủi ro với người nhận và mốc kiểm lại.",
        },
      ],
    },
    {
      title: "Chấm điểm rủi ro",
      intro: "Probability và impact chấm từ 1 tới 3; tích của hai số là mức ưu tiên.",
      table: {
        head: ["Điểm (probability × impact)", "Mức ưu tiên", "Xử lý"],
        rows: [
          {
            cells: ["6 hoặc 9", "Cao", "Giảm trước khi build phần liên quan."],
            why: "Trang gốc chấm low, medium, high hoặc thang số 1–3, 1–5, rồi nhân trong risk matrix; với thang 1–3, điểm 6 hoặc 9 là ưu tiên cao (https://riskstorming.com/).",
          },
          {
            cells: ["3 hoặc 4", "Trung bình", "Lên kế hoạch giảm, theo dõi ở các buổi sau."],
            why: "Cùng nguồn: điểm 3 hoặc 4 là ưu tiên trung bình (https://riskstorming.com/).",
          },
          {
            cells: ["1 hoặc 2", "Thấp", "Ghi vào register, chưa cần làm gì."],
            why: "Cùng nguồn: điểm 1 hoặc 2 là ưu tiên thấp (https://riskstorming.com/). Điểm chỉ dùng để xếp thứ tự, không phải xác suất thật.",
          },
        ],
      },
    },
    {
      title: "Tìm rủi ro ở đâu và giảm thế nào",
      table: {
        head: ["Nhóm", "Câu hỏi gợi ý", "Cách giảm thường dùng"],
        rows: [
          {
            cells: ["People", "Team có đủ kỹ năng với công nghệ đã chọn không?", "Đào tạo hoặc tuyển người có kinh nghiệm."],
            why: "Trang gốc chia rủi ro thành people, process, technology; education là một cách giảm (https://riskstorming.com/).",
          },
          {
            cells: ["Process", "Có đủ ngân sách, thời gian, quyền quyết định không?", "Cắt phạm vi hoặc đổi thứ tự giao."],
            why: "Câu hỏi về ngân sách lấy từ trang gốc (https://riskstorming.com/). Cách giảm ở dòng này là suy luận, nguồn không liệt kê.",
          },
          {
            cells: ["Technology", "Công nghệ đủ ổn định để xây trên đó chưa?", "Viết prototype hoặc walking skeleton, hoặc đổi kiến trúc."],
            why: "Trang gốc liệt kê viết code (prototype, walking skeleton) và re-work kiến trúc là cách giảm rủi ro (https://riskstorming.com/). Walking skeleton là bản chạy thử nối đủ các thành phần chính từ đầu tới cuối.",
          },
        ],
      },
    },
  ],
  points: [
    {
      t: "**Risk storming khác FMA**: risk storming tìm mọi loại rủi ro của dự án; FMA chỉ hỏi từng thành phần hỏng kiểu gì.",
      why: "FMA đi theo critical flow của hệ thống đang chạy. Risk storming gồm cả rủi ro về con người và quy trình, thường làm trước khi build. Xem Failure Mode Analysis (FMA).",
    },
  ],
  tips: [
    {
      t: "Phỏng vấn senior: kể một rủi ro kiến trúc bạn phát hiện sớm, điểm của nó và cách bạn giảm nó bằng prototype.",
      why: "Câu chuyện có rủi ro, mức ưu tiên và hành động cho thấy bạn quản lý rủi ro chứ không chỉ phản ứng khi sự cố xảy ra.",
    },
  ],
  cards: [
    ["Vì sao bước ghi rủi ro phải im lặng và riêng từng người?", "Để không ai dẫn dắt suy nghĩ người khác; rủi ro là chủ quan nên càng nhiều góc nhìn càng đủ."],
    ["Thang 1–3, probability 2 và impact 3 thì ưu tiên gì?", "Điểm 6 nên là ưu tiên cao, cần giảm trước khi build phần liên quan."],
    ["Ba cách giảm rủi ro kiến trúc là gì?", "Học hoặc tuyển người có kinh nghiệm, viết code thử như prototype hay walking skeleton, và đổi kiến trúc."],
  ],
});
