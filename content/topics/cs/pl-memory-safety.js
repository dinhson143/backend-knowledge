BK.topic({
  id: "pl-memory-safety",
  track: "cs",
  section: "cs-lang",
  title: "Memory Safety & Undefined Behavior",
  goal: "Giải thích undefined behavior và cách ngôn ngữ, công cụ chặn lỗi bộ nhớ",
  needs: ["os-memory-layout", "pl-compile-vs-interpret"],
  tldr: {
    t: "**Undefined behavior** (UB) là thao tác chuẩn C không ràng buộc kết quả, như đọc ngoài mảng. Ngôn ngữ **memory-safe** chặn lỗi bộ nhớ bằng kiểm lúc chạy hoặc luật compile.",
    why: "Với UB, chương trình không bị ràng buộc gì, compiler không phải báo lỗi và bản build không phải làm gì có nghĩa (https://en.cppreference.com/w/c/language/behavior). Khoảng 70% bug bảo mật mức cao của Chromium là lỗi memory unsafety, tức lỗi con trỏ C/C++ (https://www.chromium.org/Home/chromium-security/memory-safety/).",
  },
  story: {
    problem: "Vòng lặp C đọc quá cuối mảng một phần tử vẫn qua test, rồi bản build tối ưu trả kết quả sai.",
    idea: "Compiler được tối ưu như thể UB không bao giờ xảy ra; chặn UB bằng ngôn ngữ an toàn hoặc sanitizer.",
    tradeoff: "Kiểm biên và GC tốn chi phí lúc chạy; ownership của Rust không tốn lúc chạy nhưng compiler từ chối nhiều code.",
  },
  diagrams: [
    {
      src: "content/svg/pl-memory-safety-out-of-bounds.svg",
      caption: "Cùng lỗi đọc quá cuối mảng thành kết quả sai lặng lẽ trong C tối ưu, thành báo lỗi khi bật ASan, và thành panic trong Rust, Go.",
      source: "https://en.cppreference.com/w/c/language/behavior",
    },
  ],
  table: {
    head: ["Loại hành vi trong C", "Chuẩn cho phép gì", "Ví dụ"],
    rows: [
      {
        cells: ["Undefined", "Không ràng buộc gì; compiler không phải báo lỗi.", "Đọc ngoài mảng, tràn số có dấu, dereference null."],
        why: "Danh sách ví dụ còn có sửa một biến hai lần trong một biểu thức không có sequence point và truy cập object qua con trỏ khác kiểu (https://en.cppreference.com/w/c/language/behavior).",
      },
      ["Unspecified", "Một trong vài kết quả hợp lệ, không cần ghi tài liệu.", "Thứ tự tính các toán hạng của một biểu thức."],
      {
        cells: ["Implementation-defined", "Một trong vài kết quả, compiler ghi rõ chọn cái nào.", "Số bit của một byte; dịch phải số âm."],
        why: "Implementation-defined là unspecified mà mỗi implementation có ghi tài liệu cách chọn (https://en.cppreference.com/w/c/language/behavior). Code dựa vào nó chạy đúng trên một compiler nhưng có thể khác trên compiler khác.",
      },
    ],
  },
  points: [
    {
      t: "**Optimizer giả định không có UB**: `return x + 1 > x;` với `int` có thể biên dịch thành luôn trả 1.",
      why: "Chương trình C đúng không có UB, nên bản build tối ưu của chương trình có UB có thể cho kết quả bất ngờ (https://en.cppreference.com/w/c/language/behavior). Vòng lặp đọc `table[4]` của mảng 4 phần tử cũng có thể bị biên dịch thành luôn trả 1.",
    },
    {
      t: "**Kiểm null muộn bị xoá**: con trỏ đã dereference thì compiler suy ra nó không null.",
      why: "Trong ví dụ của cppreference, hàm đọc `*p` rồi mới `if (!p)`; bản tối ưu bỏ hẳn nhánh đó và luôn trả 0 (https://en.cppreference.com/w/c/language/behavior). Kiểm điều kiện phải đứng trước thao tác có thể gây UB.",
    },
    {
      t: "**Rust `unsafe`** mở thêm năm quyền, như dereference raw pointer; borrow checker vẫn kiểm phần còn lại.",
      why: "Năm quyền là dereference raw pointer, gọi hàm unsafe, đọc ghi biến static mutable, implement unsafe trait và truy cập field của `union` (https://doc.rust-lang.org/book/ch20-01-unsafe-rust.html). Tài liệu khuyên giữ khối `unsafe` nhỏ để dễ khoanh vùng khi điều tra lỗi bộ nhớ.",
    },
    {
      t: "**AddressSanitizer** (ASan) bắt đọc ghi ngoài vùng, use-after-free và double free lúc chạy; chậm khoảng 2 lần.",
      why: "Bật bằng `-fsanitize=address` khi compile và link; thêm `-O1` để có tốc độ chấp nhận được và `-fno-omit-frame-pointer` để stack trace dễ đọc (https://clang.llvm.org/docs/AddressSanitizer.html). ASan chỉ bắt lỗi trên đường code test thực sự chạy qua.",
    },
    {
      t: "**UBSan** bắt tràn số có dấu, con trỏ null hoặc lệch alignment lúc chạy; bật bằng `-fsanitize=undefined`.",
      why: "UBSan sửa chương trình lúc compile để bắt UB khi chạy; ví dụ báo `signed integer overflow: 2147483647 + 1 cannot be represented in type 'int'` (https://clang.llvm.org/docs/UndefinedBehaviorSanitizer.html). Nhóm `undefined` bỏ vài check như tràn số không dấu, vì đó không phải UB.",
    },
    {
      t: "**Data race trong C++ cũng là UB**; memory-safe khi chạy single-thread chưa đủ cho code multi-thread.",
      why: "Hai thao tác xung đột có thể chạy đồng thời, ít nhất một không atomic và không cái nào happens-before cái kia, là data race, và mọi data race đều dẫn tới UB (https://eel.is/c++draft/intro.races). Xem Memory Model & Happens-before.",
    },
  ],
  sections: [
    {
      title: "Ngôn ngữ chặn lỗi bộ nhớ thế nào",
      table: {
        head: ["Cách chặn", "Ngôn ngữ", "Giá phải trả"],
        rows: [
          {
            cells: ["Kiểm biên lúc chạy", "Rust và Go panic khi index ngoài mảng.", "Kiểm lúc chạy mỗi lần index; chương trình dừng thay vì đọc bậy."],
            why: "Rust kiểm index nhỏ hơn độ dài và panic nếu không; nhiều ngôn ngữ cấp thấp không kiểm nên đọc phải bộ nhớ không hợp lệ (https://doc.rust-lang.org/book/ch03-02-data-types.html). Go panic khi index ngoài khoảng lúc chạy; index hằng ngoài mảng là lỗi compile (https://go.dev/ref/spec#Index_expressions).",
          },
          {
            cells: ["Garbage collection", "Go, Java, Python không cho code tự `free`.", "CPU cho GC và pause; vẫn leak nếu còn tham chiếu."],
            why: "Suy ra từ cơ chế: GC chỉ dọn object không còn với tới, nên không có con trỏ nào còn trỏ vào vùng đã giải phóng. Xem Memory & Garbage Collection.",
          },
          {
            cells: ["Ownership lúc compile", "Rust: mỗi giá trị một owner, ra khỏi scope thì bị drop.", "Không tốn lúc chạy; code vi phạm luật không compile được."],
            why: "Compiler kiểm luật ownership; vi phạm thì không compile, và ownership không làm chương trình chậm khi chạy (https://doc.rust-lang.org/book/ch04-01-what-is-ownership.html). Luật này chặn double free: hai biến không cùng giải phóng một vùng nhớ.",
          },
          ["Không chặn", "C và C++ để lập trình viên tự quản lý.", "Phải dựa vào review, sanitizer và fuzzing để bắt lỗi."],
        ],
      },
    },
  ],
  tips: [
    "Bị hỏi \"UB là gì\": nói chuẩn không ràng buộc kết quả, rồi dẫn ví dụ `x + 1 > x` bị tối ưu thành luôn đúng.",
    "Code C/C++: chạy test và fuzzing trong CI với ASan và UBSan bật sẵn.",
  ],
  cards: [
    ["Vì sao nên chạy test C/C++ với ASan và UBSan?", "C/C++ không tự kiểm biên hay tràn số; sanitizer chèn kiểm lúc chạy, bắt lỗi trên đường code test đi qua."],
    ["Vì sao code có UB chạy đúng ở bản debug mà sai ở bản tối ưu?", "Optimizer giả định chương trình không có UB, nên xoá nhánh kiểm hoặc gộp phép so dựa trên giả định đó."],
    ["Vì sao Rust chặn được double free mà không cần GC?", "Mỗi giá trị chỉ có một owner, owner ra khỏi scope thì drop; compiler từ chối code vi phạm."],
  ],
});
