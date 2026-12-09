// Nguồn chính: Ford, Richards, Sadalage, Dehghani, "Software Architecture: The Hard Parts", chương 7
// "Service Granularity" (bản Thoughtworks phát hành công khai).
BK.topic({
  id: "arch-service-granularity",
  track: "arch",
  section: "arch-main",
  title: "Service Granularity: tách hay gộp",
  goal: "Cân lực tách và lực gộp để chọn kích thước service, rồi nói đánh đổi với business",
  needs: ["service-decomposition", "arch-characteristics"],
  tldr: {
    t: "**Granularity** là kích thước một service, khác modularity là chia hệ thành phần. Sáu **disintegrator** đẩy tách, bốn **integrator** kéo gộp; kích thước đúng là điểm cân bằng giữa hai lực.",
    why: "Nhóm tác giả Software Architecture: The Hard Parts viết rằng phần lớn vấn đề của hệ phân tán đến từ granularity chứ không từ modularity (https://www.thoughtworks.com/content/dam/thoughtworks/documents/books/bk_software_architecture_hard_parts_ch7_en.pdf). Lỗi phổ biến là chỉ nhìn disintegrator mà quên integrator. Ranh giới theo nghiệp vụ xem Service Decomposition; topic này trả lời câu kế tiếp: cắt nhỏ tới đâu.",
  },
  story: {
    problem: "Team chia Customer thành năm service vì \"mỗi service một việc\", rồi một màn hình phải gọi qua năm hop.",
    idea: "Mỗi lần định tách, đo lực tách có thật không, rồi kiểm từng lực gộp xem tách xong có mất gì.",
    tradeoff: "Phải đo số liệu thật và hỏi business chọn bên nào, không có kích thước đúng cho mọi trường hợp.",
  },
  diagrams: [
    {
      src: "content/svg/arch-service-granularity-forces.svg",
      caption: "Ví dụ Customer Profile trong sách: Security đẩy tách Password, Database transactions kéo gộp, và business chọn bên nào quan trọng hơn.",
      source: "https://www.thoughtworks.com/content/dam/thoughtworks/documents/books/bk_software_architecture_hard_parts_ch7_en.pdf",
    },
  ],
  sections: [
    {
      title: "Sáu lực tách (disintegrator)",
      intro: "Mỗi lực là một câu hỏi về service hiện tại; thường cần vài lực cùng chỉ một hướng mới đủ lý do tách.",
      table: {
        head: ["Lực tách", "Câu hỏi", "Tách để được"],
        rows: [
          {
            cells: ["Service scope and function", "Service có làm nhiều việc không liên quan nhau không?", "Service đơn mục đích, cohesion cao."],
            why: "Lực này gần với single-responsibility principle nhưng chủ quan: \"thông báo khách hàng\" là một việc, hay \"gửi email\" mới là một việc? Vì vậy sách khuyên xét thêm các lực khác trước khi tách (https://www.thoughtworks.com/content/dam/thoughtworks/documents/books/bk_software_architecture_hard_parts_ch7_en.pdf).",
          },
          {
            cells: ["Code volatility", "Thay đổi có dồn vào một phần của service không?", "Phạm vi test và rủi ro deploy nhỏ hơn."],
            why: "Đo tần suất commit theo thư mục bằng version control là đủ. Ví dụ trong sách: phần thư giấy đổi hằng tuần, SMS và email sáu tháng mới đổi, nên tách phần thư giấy ra (https://www.thoughtworks.com/content/dam/thoughtworks/documents/books/bk_software_architecture_hard_parts_ch7_en.pdf).",
          },
          {
            cells: ["Scalability and throughput", "Các phần có cần scale khác nhau không?", "Mỗi phần scale theo tải riêng."],
            why: "Ví dụ trong sách: SMS 220.000 request mỗi phút, thư giấy 1 mỗi phút; gộp chung thì phần thư giấy phải scale theo SMS (https://www.thoughtworks.com/content/dam/thoughtworks/documents/books/bk_software_architecture_hard_parts_ch7_en.pdf).",
          },
          {
            cells: ["Fault tolerance", "Lỗi ở một phần có làm sập chức năng quan trọng khác không?", "Uptime tổng thể tốt hơn."],
            why: "Ví dụ trong sách: Email liên tục crash vì out-of-memory thì kéo sập cả SMS và thư giấy khi chung một service (https://www.thoughtworks.com/content/dam/thoughtworks/documents/books/bk_software_architecture_hard_parts_ch7_en.pdf).",
          },
          {
            cells: ["Security", "Có phần nào cần mức bảo mật cao hơn phần còn lại không?", "Kiểm soát truy cập chặt cho chức năng nhạy cảm."],
            why: "Tách nơi lưu dữ liệu nhạy cảm chưa đủ; đường truy cập vào dữ liệu đó cũng cần tách. Ví dụ trong sách: chức năng quản lý thẻ tín dụng nằm chung Customer Profile Service thì ai vào lấy tên khách cũng có thể chạm tới nó (https://www.thoughtworks.com/content/dam/thoughtworks/documents/books/bk_software_architecture_hard_parts_ch7_en.pdf).",
          },
          {
            cells: ["Extensibility", "Service có liên tục mở rộng thêm loại mới không?", "Thêm loại mới mà không chạm phần cũ."],
            why: "Ví dụ trong sách là thêm phương thức thanh toán. Lực này chỉ đáng khi việc mở rộng đã được lên kế hoạch; chưa chắc thì chờ có pattern rõ rồi mới tách (https://www.thoughtworks.com/content/dam/thoughtworks/documents/books/bk_software_architecture_hard_parts_ch7_en.pdf).",
          },
        ],
      },
    },
    {
      title: "Bốn lực gộp (integrator)",
      intro: "Lực gộp hỏi tách xong thì mất gì; có lực gộp mạnh thì giữ chung, hoặc gộp lại service đã tách.",
      table: {
        head: ["Lực gộp", "Câu hỏi", "Gộp để giữ"],
        rows: [
          {
            cells: ["Database transactions", "Có cần ACID transaction giữa các phần không?", "Data integrity và consistency."],
            why: "Ví dụ trong sách: tách Password khỏi Customer Profile tốt cho bảo mật, nhưng đăng ký khách mới mất ACID transaction. Password Service lỗi giữa chừng thì phải tự viết xử lý lỗi để đảo ngược insert; business cần ACID thì gộp lại (https://www.thoughtworks.com/content/dam/thoughtworks/documents/books/bk_software_architecture_hard_parts_ch7_en.pdf). Xem Distributed Transactions & 2PC.",
          },
          {
            cells: ["Workflow and choreography", "Các phần có phải gọi nhau để xong một request không?", "Fault tolerance, performance, reliability."],
            why: "Gọi đồng bộ dây chuyền làm một service chết kéo các service phụ thuộc chết theo. Sách gợi ý đếm tỉ lệ request cần gọi qua lại: 30% thì có thể giữ tách, 70% thì cân nhắc gộp, và xét riêng request quan trọng cần nhanh (https://www.thoughtworks.com/content/dam/thoughtworks/documents/books/bk_software_architecture_hard_parts_ch7_en.pdf).",
          },
          {
            cells: ["Shared code", "Các phần có dùng chung nhiều code nghiệp vụ không?", "Maintainability, tránh deploy dây chuyền."],
            why: "Chỉ code nghiệp vụ dùng chung mới tính; logging, auth, monitoring dùng chung thì không. Sách nêu ba dấu hiệu: code nghiệp vụ chung chiếm tỉ lệ cao (ví dụ hơn 40% codebase), đổi thường xuyên, hoặc lỗi phải sửa đồng loạt nên không version được (https://www.thoughtworks.com/content/dam/thoughtworks/documents/books/bk_software_architecture_hard_parts_ch7_en.pdf). Xem Shared Library hay Service riêng?",
          },
          {
            cells: ["Data relationships", "Tách service rồi, dữ liệu có tách theo được không?", "Data integrity và correctness."],
            why: "Mỗi service chỉ ghi bảng của mình; nếu mọi thao tác của B cần đọc bảng của C và ngược lại thì hai bên gọi nhau liên tục. Sách coi đây là lực gộp ít đánh đổi nhất, vì hiếm khi sắp lại được quan hệ bảng chỉ để tách service (https://www.thoughtworks.com/content/dam/thoughtworks/documents/books/bk_software_architecture_hard_parts_ch7_en.pdf).",
          },
        ],
      },
    },
    {
      title: "Quyết định kích thước một service",
      flow: true,
      points: [
        {
          t: "**Đo kích thước hiện tại** — đếm số statement và số public operation, không đếm class hay dòng code.",
          why: "Số class và số dòng phụ thuộc phong cách viết; số statement đo được service làm bao nhiêu việc. Sách thừa nhận hai metric này vẫn còn chủ quan nhưng là cách khách quan nhất họ có (https://www.thoughtworks.com/content/dam/thoughtworks/documents/books/bk_software_architecture_hard_parts_ch7_en.pdf).",
        },
        {
          t: "**Tìm lực tách có số liệu** — tần suất commit, tải theo endpoint, lịch sử crash, yêu cầu bảo mật.",
          why: "Sách ghi lý do tách thường dựa trên nhiều lực, và service scope một mình rất chủ quan (https://www.thoughtworks.com/content/dam/thoughtworks/documents/books/bk_software_architecture_hard_parts_ch7_en.pdf). Lực có số đo cụ thể dễ thuyết phục hơn cảm giác \"service này to quá\".",
        },
        {
          t: "**Kiểm từng lực gộp** — vẽ transaction, luồng gọi, code chung và bảng dữ liệu sau khi tách.",
          why: "Suy ra từ các ví dụ chương 7: lực gộp thường chỉ lộ ra khi vẽ phương án tách. Lúc đó mới thấy bảng nào bị đọc chéo, request nào phải đi qua nhiều service, ghi nào cần atomic.",
        },
        {
          t: "**Viết câu đánh đổi cho business** — \"tách để deploy nhanh hơn nhưng mất transaction; bên nào quan trọng hơn?\".",
          why: "Sách khuyên kiến trúc sư không tự quyết mà biến lực tách và lực gộp thành câu hỏi đánh đổi để product owner hoặc sponsor chọn (https://www.thoughtworks.com/content/dam/thoughtworks/documents/books/bk_software_architecture_hard_parts_ch7_en.pdf). Ghi kết quả thành ADR: xem Vòng đời ADR & Tech Radar.",
        },
      ],
    },
  ],
  points: [
    {
      t: "**Một lực ở cả hai phía** — fault tolerance đẩy tách, nhưng workflow đồng bộ làm mất fault tolerance vừa có.",
      why: "Nếu hai phần phải gọi nhau đồng bộ cho mỗi request thì tách chúng không tăng fault tolerance của request đó (https://www.thoughtworks.com/content/dam/thoughtworks/documents/books/bk_software_architecture_hard_parts_ch7_en.pdf).",
    },
    {
      t: "**Kiểm phần còn lại** — sau khi tách, phần bị bỏ lại cũng phải có cohesion và tên rõ nghĩa.",
      why: "Ví dụ trong sách: tách Email vì crash nhưng gộp SMS với thư giấy thì không đặt được tên hợp lý, nên tách thành ba service (https://www.thoughtworks.com/content/dam/thoughtworks/documents/books/bk_software_architecture_hard_parts_ch7_en.pdf).",
    },
  ],
  tips: [
    {
      t: "Phỏng vấn hỏi \"sao không tách nhỏ hơn\": nêu một lực tách có số đo và một lực gộp đang chặn.",
      why: "Câu trả lời có cả hai phía cho thấy bạn cân đánh đổi, không chọn kích thước theo cảm tính.",
    },
  ],
  cards: [
    [
      "Modularity khác granularity thế nào?",
      "Modularity là chia hệ thành các phần; granularity là kích thước của từng phần.",
    ],
    [
      "Vì sao shared logging library không phải lý do gộp service?",
      "Chỉ code nghiệp vụ dùng chung, đổi thường xuyên mới buộc deploy dây chuyền; code hạ tầng xuyên suốt thì không.",
    ],
  ],
});
