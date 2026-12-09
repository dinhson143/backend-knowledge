BK.topic({
  id: "arch-risk-storming",
  track: "arch",
  section: "arch-main",
  title: "Risk Storming: tìm rủi ro kiến trúc",
  goal: "Tìm rủi ro kiến trúc cùng cả team trên sơ đồ, chấm điểm và chọn cách giảm",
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
  diagrams: [
    {
      src: "content/svg/arch-risk-storming-board.svg",
      caption: "Năm bước một buổi risk storming trên sơ đồ container, từ sticky note chấm điểm tới risk register theo màu.",
      source: "https://riskstorming.com/",
    },
  ],
  sections: [
    {
      title: "Chạy một buổi risk storming",
      flow: true,
      points: [
        {
          t: "**Vẽ sơ đồ** thứ sắp build hoặc sắp đổi, ở vài mức trừu tượng.",
          why: "Trang gốc khuyên dùng nhiều sơ đồ ở các mức khác nhau, gợi ý C4 model (https://riskstorming.com/). Xem C4 Model: vẽ sơ đồ kiến trúc.",
        },
        {
          t: "**Mỗi người tự ghi và chấm rủi ro** lên sticky note, im lặng, có timebox.",
          why: "Ghi riêng và giấu note để không ai dẫn dắt suy nghĩ của người khác; trang gốc gợi ý timebox khoảng 10 phút (https://riskstorming.com/). Mỗi rủi ro được chấm probability và impact, màu note chỉ mức ưu tiên, ví dụ hồng là cao, vàng là trung bình, xanh là thấp.",
        },
        {
          t: "**Dán note lên sơ đồ**, gần đúng phần bị ảnh hưởng.",
          why: "Dán gần phần bị ảnh hưởng để thấy rủi ro tập trung ở khối nào (https://riskstorming.com/). Cả team tham gia: architect, developer, tester, PM, người vận hành.",
        },
        {
          t: "**Gộp thành risk register** với mức ưu tiên đã thống nhất, xem kỹ rủi ro chỉ một người thấy.",
          why: "Trang gốc nhấn mạnh xem kỹ rủi ro chỉ một người nêu và chỗ bất đồng về mức ưu tiên (https://riskstorming.com/). Rủi ro là cảm nhận theo kinh nghiệm, nên người đó có thể thấy điều cả team chưa gặp. Rủi ro bị đánh giá là không ảnh hưởng vẫn ghi lại, để biết team đã loại nó có chủ đích.",
        },
        {
          t: "**Chọn cách giảm**, bắt đầu từ rủi ro ưu tiên cao: ngăn nó xảy ra hoặc chuẩn bị sửa khi nó xảy ra.",
          why: "Mitigation có hai hướng: phòng trước, hoặc hành động khắc phục khi rủi ro thành sự thật (https://riskstorming.com/). Rủi ro đã xếp ưu tiên nên team tập trung vào nhóm cao nhất trước.",
        },
      ],
    },
    {
      title: "Chấm điểm rủi ro",
      intro: "Ví dụ chấm probability và impact từ 1 tới 3; tích của hai số cho mức ưu tiên.",
      table: {
        head: ["Điểm (probability × impact)", "Mức ưu tiên", "Màu note gợi ý"],
        rows: [
          {
            cells: ["6 hoặc 9", "Cao", "Hồng"],
            why: "Trang gốc chấm low, medium, high hoặc thang số 1–3, 1–5, rồi nhân trong risk matrix; với thang 1–3, điểm 6 hoặc 9 là ưu tiên cao (https://riskstorming.com/).",
          },
          {
            cells: ["3 hoặc 4", "Trung bình", "Vàng"],
            why: "Cùng nguồn: điểm 3 hoặc 4 là ưu tiên trung bình (https://riskstorming.com/).",
          },
          {
            cells: ["1 hoặc 2", "Thấp", "Xanh lá"],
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
            why: "Trang gốc liệt kê viết code (prototype, walking skeleton) và re-work kiến trúc là cách giảm rủi ro (https://riskstorming.com/). Đổi kiến trúc xong thì chạy lại risk storming để chắc không sinh rủi ro ưu tiên cao mới.",
          },
        ],
      },
    },
  ],
  points: [
    {
      t: "**Risk storming khác FMA**: risk storming tìm mọi loại rủi ro của dự án; FMA hỏi từng thành phần hỏng kiểu gì.",
      why: "FMA đi theo critical flow của hệ thống; risk storming gồm cả rủi ro về con người và quy trình (https://riskstorming.com/). Xem Failure Mode Analysis (FMA).",
    },
  ],
  tips: [
    {
      t: "Phỏng vấn senior: kể một rủi ro kiến trúc bạn phát hiện sớm, điểm của nó và cách bạn giảm nó bằng prototype.",
      why: "Câu chuyện có rủi ro, mức ưu tiên và hành động cho thấy bạn quản lý rủi ro chứ không chỉ phản ứng khi sự cố xảy ra.",
    },
  ],
  cards: [
    ["Vì sao bước ghi rủi ro phải im lặng và riêng từng người?", "Để không ai dẫn dắt suy nghĩ người khác; rủi ro là cảm nhận chủ quan nên càng nhiều góc nhìn càng đủ."],
    ["Vì sao probability 2, impact 3 trên thang 1–3 là ưu tiên cao?", "Vì tích bằng 6, thuộc nhóm điểm 6 hoặc 9 mà riskstorming.com xếp ưu tiên cao."],
    ["Vì sao phải xem kỹ rủi ro chỉ một người nêu?", "Rủi ro là cảm nhận theo kinh nghiệm; người đó có thể đã gặp điều cả team chưa gặp."],
  ],
});
