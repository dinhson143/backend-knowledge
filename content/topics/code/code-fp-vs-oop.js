BK.topic({
  id: "code-fp-vs-oop",
  track: "code",
  section: "code-clean",
  title: "Functional hay OOP?",
  goal: "Chọn composition, pure function hay kế thừa cho từng tình huống",
  needs: ["oop-pillars"],
  tldr: {
    t: "Không chọn phe. Logic tính toán viết **pure function**; trạng thái có vòng đời gói trong object; dùng lại hành vi bằng **composition** trước, inheritance sau.",
    why: "Python là ngôn ngữ đa mô hình: viết được kiểu thủ tục, OOP hay functional (https://docs.python.org/3/howto/functional.html).",
  },
  story: {
    problem: "Cây kế thừa `BaseReport → PdfReport → SignedPdfReport` sâu 5 tầng, sửa lớp gốc làm vỡ lớp lá.",
    idea: "Tách phần tính toán thành pure function, ghép hành vi bằng cách truyền object vào.",
    tradeoff: "Composition thêm code nối dây; kế thừa ngắn hơn khi quan hệ \"là một\" thật sự ổn định.",
  },
  diagrams: [
    {
      src: "content/svg/code-fp-vs-oop-composition.svg",
      caption: "Cây kế thừa sâu vỡ khi sửa lớp gốc, còn `Checkout` gọi lõi thuần `apply_discount` và nhận `notify` từ ngoài, nên test cắm `sent.append` thay cho `print`.",
      source: "https://docs.python.org/3/howto/functional.html",
    },
  ],
  table: {
    head: ["Tình huống", "Chọn", "Lý do"],
    rows: [
      { cells: ["Tính giá, thuế, biến đổi dữ liệu", "Pure function", "Cùng input, cùng output; test không cần mock"] },
      { cells: ["Đối tượng có trạng thái và vòng đời", "Class (OOP)", "Gói dữ liệu và luật đổi trạng thái"] },
      {
        cells: ["Ghép nhiều hành vi (log, retry, cache)", "Composition", "Đổi từng phần mà không đụng phần khác"],
        why: "Go bỏ hẳn subclassing, chỉ có embedding để mượn implementation (https://go.dev/doc/effective_go#embedding).",
      },
      { cells: ["Quan hệ \"là một\" ổn định, ít tầng", "Inheritance", "Dùng lại code và polymorphism sẵn có"], why: "Lớp con phải thay được lớp cha (Liskov); xem SOLID." },
      ["Đổi thuật toán lúc chạy", "Truyền hàm hoặc Strategy", "Python truyền hàm thẳng, không cần class"],
    ],
  },
  points: [
    {
      t: "**Pure function**: output chỉ phụ thuộc input, không có side effect (ghi file, sửa biến ngoài, gọi mạng).",
      why: "HOWTO liệt kê lợi ích: dễ chứng minh đúng, module hoá, ghép được, dễ debug và test.",
    },
    {
      t: "**Đẩy side effect ra rìa**: lõi tính toán thuần, lớp ngoài đọc DB, gọi API rồi truyền dữ liệu vào lõi.",
      why: "Không tránh được hết side effect (in ra màn hình, ghi đĩa), nên gom chúng về một chỗ; xem Viết code dễ test.",
    },
    {
      t: "**Composition over inheritance**: object chứa object khác và gọi nó, thay vì kế thừa để lấy method.",
      why: "Kế thừa buộc lớp con vào chi tiết lớp cha (fragile base class): đổi lớp cha có thể làm vỡ mọi lớp con. Lớp cha đổi thường xuyên là dấu hiệu nên chuyển sang composition.",
    },
    "**Công cụ functional của Python**: `map`, `filter`, comprehension, `functools.reduce`, `functools.partial`, `itertools`; comprehension thường dễ đọc hơn `map` + `lambda`.",
    {
      t: "**FP hay dùng dữ liệu immutable**: hàm trả dữ liệu mới thay vì sửa input.",
      why: "HOWTO: tránh side effect nghĩa là không dùng cấu trúc dữ liệu bị cập nhật khi chương trình chạy; xem Immutability & Value Object.",
    },
  ],
  sections: [
    {
      title: "Ví dụ Python: kế thừa sang composition và pure function",
      code: {
        lang: "python",
        lines: [
          "from dataclasses import dataclass",
          "from typing import Callable",
          "",
          ["def apply_discount(total: int, percent: int) -> int:", "Pure function: test bằng một dòng assert."],
          "    return total - total * percent // 100",
          "",
          ["Notifier = Callable[[str], None]", "Hành vi là một hàm, không cần cây class."],
          "",
          "@dataclass",
          "class Checkout:",
          ["    notify: Notifier", "Composition: chứa hành vi, không kế thừa nó."],
          "    percent: int = 0",
          "",
          "    def pay(self, total: int) -> int:",
          ["        amount = apply_discount(total, self.percent)", "Lõi thuần."],
          ["        self.notify(f\"paid {amount}\")", "Side effect ở rìa."],
          "        return amount",
          "",
          "assert apply_discount(1000, 10) == 900",
          "sent = []",
          ["c = Checkout(notify=sent.append, percent=10)", "Test truyền `list.append` thay vì gửi email thật."],
          "assert c.pay(1000) == 900 and sent == [\"paid 900\"]",
          ["Checkout(notify=print).pay(500)", "Production đổi hành vi mà không viết lớp con."],
        ],
      },
    },
  ],
  tips: [
    "Bị hỏi \"FP hay OOP\": trả lời theo từng phần của bài, ví dụ \"tính giá là pure function, giỏ hàng là object\".",
  ],
  cards: [
    ["Pure function là gì?", "Output chỉ phụ thuộc input và không có side effect như ghi file, sửa biến ngoài, gọi mạng."],
    ["Khi nào vẫn nên dùng inheritance?", "Quan hệ \"là một\" ổn định, ít tầng, lớp con thay được lớp cha (Liskov)."],
    ["Đẩy side effect ra rìa có lợi gì khi test?", "Lõi thuần test bằng assert trên giá trị, không cần mock; chỉ lớp vỏ mỏng cần vài integration test."],
  ],
});
