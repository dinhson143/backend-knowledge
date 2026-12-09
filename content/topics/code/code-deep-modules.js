BK.topic({
  id: "code-deep-modules",
  track: "code",
  section: "code-clean",
  title: "Module sâu & độ phức tạp",
  goal: "Nhận ra độ phức tạp và thiết kế module có giao diện nhỏ giấu nhiều việc",
  needs: ["code-api-design-code"],
  tldr: {
    t: "Độ phức tạp là mọi thứ khiến code khó hiểu và khó sửa. Chống nó bằng **module sâu**: giao diện đơn giản, giấu nhiều logic bên trong, và đầu tư thiết kế mỗi lần sửa.",
    why: "Ousterhout (A Philosophy of Software Design) coi giảm độ phức tạp là mục tiêu trung tâm của thiết kế (https://web.stanford.edu/~ouster/cgi-bin/book.php). Phức tạp tích tụ từ hàng trăm quyết định nhỏ nên không có một lần sửa nào cứu được.",
  },
  story: {
    problem: "Mỗi class làm một việc nhỏ nên một tác vụ cần gọi năm class, và đổi một quyết định phải sửa bảy nơi.",
    idea: "Gom việc vào module làm trọn một khái niệm, để người gọi biết ít mà dùng được nhiều.",
    tradeoff: "Module sâu to hơn và khó tách khi cần; cắt quá ít thì class phình và gánh nhiều lý do thay đổi.",
  },
  diagrams: [
    {
      src: "content/svg/code-deep-modules-deep-vs-shallow.svg",
      caption: "Module sâu như file I/O của Unix có giao diện năm lời gọi mà giấu cả hệ thống file, còn hàm một dòng bọc lời gọi khác có giao diện rộng ngang phần việc nên không giấu gì.",
      source: "https://web.stanford.edu/~ouster/cgi-bin/cs190-winter21/lecture.php?topic=bookReview",
    },
  ],
  table: {
    head: ["Triệu chứng phức tạp", "Biểu hiện"],
    rows: [
      ["Change amplification", "Một thay đổi đơn giản phải sửa nhiều nơi"],
      ["Cognitive load", "Phải nhớ nhiều thứ mới sửa được một chỗ"],
      {
        cells: ["Unknown unknowns", "Không biết phải sửa gì hoặc xem ở đâu"],
        why: "Ousterhout coi đây là tệ nhất: code trông ổn nhưng đổi nó làm hỏng chỗ không ngờ tới. Ba triệu chứng này là cách nhận ra phức tạp (https://web.stanford.edu/~ouster/cgi-bin/book.php).",
      },
    ],
  },
  points: [
    {
      t: "**Module sâu** — giao diện nhỏ so với phần việc nó làm; module nông thì ngược lại.",
      why: "Chi phí của module là giao diện (người dùng phải học), lợi ích là chức năng. Hàm một dòng chỉ bọc lời gọi khác chỉ thêm tên phải nhớ mà không giấu gì. Ví dụ điển hình của module sâu: file I/O Unix với năm lời gọi `open`, `read`, `write`, `lseek`, `close` che cả hệ thống file.",
    },
    {
      t: "**Information hiding** — mỗi module giấu một quyết định thiết kế.",
      why: "Nếu cùng một quyết định (định dạng file, thứ tự bước) lộ ra ở hai module thì đó là information leakage: đổi một chỗ phải sửa chỗ kia. Cách sửa là gộp chúng hoặc tách thêm module giữ riêng quyết định đó. Gọi tên từng loại phụ thuộc: xem Coupling, Cohesion & Connascence.",
    },
    {
      t: "**Kéo độ phức tạp xuống** — module tự xử lý trường hợp khó thay vì đẩy cho người gọi.",
      why: "Một module có nhiều người gọi, nên xử lý một lần trong module rẻ hơn mọi người gọi tự xử lý. Ví dụ tham số cấu hình: tự chọn giá trị mặc định tốt thay vì bắt người gọi quyết định.",
    },
    {
      t: "**Định nghĩa lỗi biến mất** — thiết kế để tình huống lỗi không còn là lỗi.",
      why: "Xoá một khoá không tồn tại coi như thành công vì trạng thái cuối giống ý muốn. Mỗi ngoại lệ là gánh nặng cho người gọi, nên bớt ngoại lệ là giảm phức tạp, nhưng không áp dụng khi lỗi mang thông tin quan trọng.",
    },
    {
      t: "**Lập trình chiến lược** — mỗi lần sửa dành chút công cải thiện thiết kế.",
      why: "Lập trình chiến thuật (tactical) chỉ lo làm xong tính năng, mỗi lối tắt thêm một chút phức tạp và cộng dồn. Ousterhout gọi người code nhanh mà để lại mớ hỗn độn là tactical tornado. Các ý chính của sách được tóm trong bài giảng CS190 của ông (https://web.stanford.edu/~ouster/cgi-bin/cs190-winter21/lecture.php?topic=bookReview).",
    },
    "Comment mô tả điều code không nói: ý định, giao diện trừu tượng, lý do. Comment lặp tên hàm vô ích.",
  ],
  tips: [
    "Review: nếu giao diện gần bằng độ dài cài đặt, module đang nông. Hỏi nó giấu quyết định nào.",
    "Không dịch máy móc \"hàm ngắn là tốt\": chia nhỏ quá mức tạo nhiều module nông và nhiều phụ thuộc.",
  ],
  cards: [
    [
      "Module sâu là gì?",
      "Module có giao diện đơn giản nhưng làm nhiều việc bên trong, nên người gọi biết ít mà dùng được nhiều.",
    ],
    [
      "Ba triệu chứng của độ phức tạp?",
      "Change amplification, cognitive load, unknown unknowns.",
    ],
    [
      "Vì sao kéo độ phức tạp xuống module?",
      "Module có nhiều người gọi; xử lý một lần bên trong rẻ hơn để mỗi người gọi tự xử lý.",
    ],
  ],
});
