BK.topic({
  id: "lld-delivery",
  track: "lld",
  section: "lld-framework",
  title: "Khung trả lời LLD",
  goal: "Trình bày một bài LLD từ requirements tới class design",
  tldr: {
    t: "Vòng LLD khoảng 35 phút đi năm bước: Requirements, Entities, Class design, Implementation, Extensibility. **Chốt cấu trúc trước khi code**; code mặc định là pseudocode.",
    why: "Hello Interview gợi ý khoảng 5, 3, 10–15, 10 và 5 phút cho từng bước (https://www.hellointerview.com/learn/low-level-design/in-a-hurry/delivery). Hai lỗi hay gặp: code trước khi interviewer hiểu cấu trúc, và chuẩn bị quá lâu nên không kịp thiết kế lõi. Vòng phải ra code chạy được có khung riêng: xem Vòng machine coding.",
  },
  story: {
    problem: "Nghe đề Parking Lot liền code 20 method, bị hỏi “xe máy thì sao?” là viết lại gần hết.",
    idea: "Đi từ ngoài vào trong: chốt phạm vi, tìm entity, gán state và method, rồi mới code.",
    tradeoff: "Tốn 5–10 phút đầu cho hỏi đáp; đề quá dễ mà vẫn đi đủ 5 bước có thể bị xem là chậm.",
  },
  diagrams: [
    {
      src: "content/svg/lld-delivery-timeline.svg",
      caption: "Năm bước của vòng LLD trên một dòng thời gian khoảng 35 phút, kèm thứ cần ra trên bảng và lỗi hay gặp ở từng bước.",
      source: "https://www.hellointerview.com/learn/low-level-design/in-a-hurry/delivery",
    },
  ],
  sections: [
    {
      title: "Năm bước trả lời LLD",
      intro: "Thứ rẻ để đổi (câu hỏi, danh sách class) đi trước thứ đắt (code). Khung giờ là gợi ý cho vòng khoảng 35 phút.",
      flow: true,
      points: [
        {
          t: "**Requirements (~5 phút)** — Hỏi thao tác chính, luật thành công hay thất bại, cách xử lý input sai, ranh giới phạm vi.",
          why: "Đề LLD thường chỉ một câu, nên phút đầu biến nó thành spec để thiết kế theo. Ghi lên bảng một danh sách requirement đánh số và một danh sách “ngoài phạm vi” (UI, lưu trữ, mạng, concurrency), rồi xác nhận cả hai với interviewer. Danh sách ngoài phạm vi chặn phạm vi phình và cho bạn quyền từ chối khi bị hỏi lan man.",
        },
        {
          t: "**Entities (~3 phút)** — Danh từ có state thay đổi hoặc giữ luật thành class; thông tin chỉ gắn vào object khác thành field.",
          why: "Bộ lọc này chặn việc tạo class cho mọi danh từ. Sau đó chốt class nào điều phối luồng chính, class nào giữ state lâu dài, quan hệ là has-a hay uses. Một danh sách entity và vài mũi tên là đủ, đừng sa vào ký hiệu.",
        },
        {
          t: "**Class design (~10–15 phút)** — Đi từ class điều phối xuống; mỗi class trả lời hai câu: cần nhớ gì, cần làm gì.",
          why: "State suy từ requirement: luật nào cần class này theo dõi gì. Behavior là API nhỏ, mỗi nhu cầu một method public. Luật đặt ở class giữ state liên quan (Tell, Don't Ask): luật luồng ở class điều phối, luật dữ liệu ở entity sở hữu dữ liệu. Chốt method public trước thân hàm làm lộ class ôm nhiều việc; kiểm bằng SRP, DIP ở bài SOLID. Ký hiệu class đơn giản là đủ; bị yêu cầu UML thì xem Class & Sequence Diagram.",
        },
        {
          t: "**Implementation (~10 phút)** — Hỏi mức chi tiết mong muốn, mặc định pseudocode; viết vài method chính, happy path trước rồi edge case.",
          why: "Interviewer có thể muốn pseudocode, code gần đủ bằng một ngôn ngữ, hoặc chỉ nói logic, nên hỏi trước. Method chính là method thể hiện các class phối hợp, không phải getter. Edge case gồm input sai, thao tác trái luật, giá trị ngoài miền, gọi sai trạng thái. Dò tay bắt lỗi như quên đổi lượt hay đổi trạng thái sai thứ tự; thấy bug thì sửa ngay.",
          note: "Dành 1–2 phút cuối dò tay một kịch bản không tầm thường: trạng thái đầu, từng thao tác, từng thay đổi state.",
        },
        {
          t: "**Extensibility (~5 phút)** — Interviewer đưa yêu cầu mới; chỉ ra state đổi ở đâu và thêm class nào, không viết lại.",
          why: "Theo Hello Interview, junior gần như không bị hỏi phần này, mid một hai câu, senior nhiều câu “nếu… thì sao” liên tiếp. Trả lời ở mức cao, ví dụ undo bằng stack lịch sử command, mỗi command ghi state trước đó. Thêm xe điện mà phải sửa nhiều class cũ là coupling cao, chưa theo **OCP**.",
        },
      ],
    },
    {
      title: "Vòng LLD khác vòng machine coding",
      intro: "Cùng kiểu đề, khác thứ được chấm. Khung chia module và test cho vòng phải chạy code: xem Vòng machine coding.",
      table: {
        head: ["Tiêu chí", "Vòng LLD", "Machine coding"],
        rows: [
          {
            cells: ["Mức code", "Pseudocode hoặc code một phần, hỏi trước.", "Code chạy được, demo cuối giờ."],
            why: "Hello Interview ghi Big Tech Mỹ nghiêng về code một phần bằng ngôn ngữ thật, Ấn Độ và châu Á gần pseudocode có cấu trúc (https://www.hellointerview.com/learn/low-level-design/in-a-hurry/introduction). Hỏi recruiter để biết công ty mục tiêu chấm kiểu nào.",
          },
          ["Trọng tâm", "Entity, trách nhiệm, luật đặt ở class nào.", "Chia module, nối luồng end-to-end sớm."],
          ["Cách kiểm đúng", "Dò tay một kịch bản trên bảng.", "Chạy unit test và lệnh mẫu."],
        ],
      },
    },
    {
      title: "Lỗi hay gặp",
      points: [
        "**Bỏ danh sách ngoài phạm vi** khiến phạm vi phình và hết giờ trước khi xong thiết kế lõi.",
        "**Lệch mức chi tiết mong muốn**: viết code đầy đủ khi họ chỉ cần pseudocode, hoặc ngược lại.",
        {
          t: "**Ép design pattern** vào chỗ không cần: Singleton, Factory, Builder chỉ dùng khi bớt độ phức tạp thật.",
          why: "Hello Interview ghi ứng viên hay nhét pattern vào chỗ không thêm giá trị. Pattern nên tự hiện ra từ trục hay đổi của đề; xem Design Patterns (GoF).",
        },
        "**Cãi hướng interviewer**: theo hướng họ dẫn, khéo kéo về phần quan trọng.",
      ],
    },
  ],
  points: [
    "Áp khung vào từng đề cụ thể: xem Bài LLD kinh điển.",
  ],
  cards: [
    [
      "Danh từ nào thành class, danh từ nào thành field?",
      "Có state thay đổi hoặc giữ luật thì là class; chỉ là thông tin gắn vào object khác thì là field.",
    ],
    [
      "Luật nghiệp vụ đặt ở class nào?",
      "Ở class giữ state liên quan: luật luồng ở class điều phối, luật dữ liệu ở entity sở hữu dữ liệu.",
    ],
    [
      "Thêm yêu cầu mới mà phải sửa nhiều class cũ nói lên điều gì?",
      "Coupling cao, thiết kế chưa theo OCP. Thiết kế tốt chỉ cần thêm class mới, ví dụ `EVSpot` cho xe điện.",
    ],
  ],
});
