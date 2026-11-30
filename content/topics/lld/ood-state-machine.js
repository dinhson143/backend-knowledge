BK.topic({
  id: "ood-state-machine",
  track: "lld",
  section: "lld-patterns",
  title: "State machine trong LLD",
  goal: "Mô hình hoá trạng thái đơn hàng, thang máy và chặn chuyển sai",
  needs: ["patterns-gof"],
  tldr: {
    t: "**State machine** (máy trạng thái): trạng thái hữu hạn cộng bảng chuyển `(state, event) → state`. Mọi thay đổi đi qua một hàm; ngoài bảng thì từ chối.",
    why: "Một chỗ kiểm tra thay cho `if status == ...` rải khắp code. Hello Interview xếp state transitions và trạng thái được quản lý tốt vào những thứ vòng LLD xem (https://www.hellointerview.com/learn/low-level-design/in-a-hurry/introduction).",
  },
  story: {
    problem: "Đơn đã giao vẫn bị huỷ vì một endpoint mới quên kiểm tra trạng thái.",
    idea: "Viết bảng chuyển trạng thái; mọi thay đổi đi qua một method tra bảng.",
    tradeoff: "Thêm trạng thái phải sửa bảng và test; nhiều cờ phụ đi kèm thì bảng phình nhanh.",
  },
  diagrams: [
    {
      src: "content/svg/ood-state-machine-order.svg",
      caption: "Đơn đi created → paid → shipped → delivered hoặc rẽ sang cancelled, mỗi cạnh ghi trigger [guard] / effect, còn cancel khi đã shipped không có cạnh nên bị từ chối.",
      source: "https://www.omg.org/spec/UML/2.5.1/PDF",
    },
  ],
  table: {
    head: ["Từ", "Sự kiện", "Sang", "Ghi chú"],
    rows: [
      ["`created`", "`pay`", "`paid`", "Thanh toán thành công"],
      ["`created`", "`cancel`", "`cancelled`", "Chưa trả tiền, huỷ ngay"],
      ["`paid`", "`ship`", "`shipped`", "Kho đã bàn giao"],
      {
        cells: ["`paid`", "`cancel`", "`cancelled`", "Kèm hoàn tiền"],
        why: "Cùng sự kiện `cancel` nhưng hành động đi kèm khác nhau theo trạng thái nguồn; UML gọi phần này là effect của transition.",
      },
      ["`shipped`", "`deliver`", "`delivered`", "Đơn đã giao, trạng thái cuối"],
      {
        cells: ["`shipped`", "`cancel`", "(từ chối)", "Không có dòng nào trong bảng"],
        why: "Huỷ sau khi giao cho vận chuyển là một quy trình khác (trả hàng), nên được mô hình thành sự kiện riêng nếu cần.",
      },
    ],
  },
  table2Title: "Thang máy: cùng cách, thêm guard",
  table2: {
    head: ["Trạng thái", "Sự kiện", "Guard", "Sang"],
    rows: [
      ["Idle", "call(tầng)", "Tầng khác tầng hiện tại", "MovingUp hoặc MovingDown"],
      ["Idle", "call(tầng)", "Đúng tầng hiện tại", "DoorOpen"],
      {
        cells: ["MovingUp, MovingDown", "arrive(tầng)", "Tầng có yêu cầu dừng", "DoorOpen"],
        why: "Không có dòng nào cho `open_door` khi đang chạy, nên mở cửa lúc di chuyển bị chặn bởi chính bảng.",
      },
      {
        cells: ["DoorOpen", "`timeout`", "Còn yêu cầu, cửa không bị chặn", "MovingUp hoặc MovingDown"],
        why: "Guard là điều kiện Boolean; UML viết transition là `trigger [guard] / effect` (UML 2.5.1 §14.2.4.8, https://www.omg.org/spec/UML/2.5.1/PDF).",
      },
      ["DoorOpen", "`timeout`", "Hết yêu cầu", "Idle"],
    ],
  },
  points: [
    {
      t: "+ Khi vẽ: chấm đen đặc là **trạng thái đầu**, vòng tròn bọc chấm là **trạng thái cuối**, mũi tên ghi `trigger [guard] / effect`.",
      why: "UML 2.5.1 §14.2.4.5, §14.2.4.6 và §14.2.4.8. Vẽ trạng thái cuối cho thấy ngay đơn nào không đổi được nữa.",
    },
    {
      t: "+ Lưu **lịch sử chuyển** (từ, sự kiện, sang, thời điểm) cạnh trạng thái hiện tại.",
      why: "Khi khách hỏi vì sao đơn bị huỷ, chỉ có trạng thái cuối thì không trả lời được.",
    },
  ],
  sections: [
    {
      title: "Code: bảng chuyển trạng thái trong Python",
      points: [
        "Chạy được với `python -I -X utf8` trên CPython 3.14.6; `StrEnum` có từ Python 3.11 (https://docs.python.org/3/library/enum.html).",
      ],
      code: {
        lang: "python",
        lines: [
          "from enum import StrEnum",
          "",
          "",
          ["class Status(StrEnum):", "Thành viên vừa là enum vừa là chuỗi, lưu thẳng xuống cột DB."],
          "    CREATED = \"created\"",
          "    PAID = \"paid\"",
          "    SHIPPED = \"shipped\"",
          "    DELIVERED = \"delivered\"",
          "    CANCELLED = \"cancelled\"",
          "",
          "",
          ["TRANSITIONS = {", "Toàn bộ luật nằm ở đây; đọc bảng là biết đơn đi được những đường nào."],
          "    (Status.CREATED, \"pay\"): Status.PAID,",
          "    (Status.CREATED, \"cancel\"): Status.CANCELLED,",
          "    (Status.PAID, \"ship\"): Status.SHIPPED,",
          "    (Status.PAID, \"cancel\"): Status.CANCELLED,",
          "    (Status.SHIPPED, \"deliver\"): Status.DELIVERED,",
          "}",
          "",
          "",
          "class InvalidTransition(Exception):",
          "    pass",
          "",
          "",
          "class Order:",
          "    def __init__(self, order_id):",
          "        self.id = order_id",
          "        self.status = Status.CREATED",
          "        self.history = []",
          "",
          ["    def apply(self, event):", "Cửa duy nhất để đổi trạng thái; không ai gán `status` trực tiếp."],
          "        nxt = TRANSITIONS.get((self.status, event))",
          ["        if nxt is None:", "Không có trong bảng là từ chối, không cần liệt kê các đường cấm."],
          "            raise InvalidTransition(f\"{event} không hợp lệ khi {self.status}\")",
          "        self.history.append((self.status, event, nxt))",
          "        self.status = nxt",
          "",
          "",
          "o = Order(42)",
          "o.apply(\"pay\")",
          "o.apply(\"ship\")",
          "try:",
          "    o.apply(\"cancel\")",
          "    raise AssertionError(\"phải chặn cancel sau ship\")",
          "except InvalidTransition as e:",
          ["    print(e)", "In ra: cancel không hợp lệ khi shipped"],
          "o.apply(\"deliver\")",
          "assert o.status == \"delivered\"",
          "assert [h[1] for h in o.history] == [\"pay\", \"ship\", \"deliver\"]",
          ["assert not any(s == Status.DELIVERED for s, _ in TRANSITIONS)", "delivered là trạng thái cuối: không có đường đi ra."],
          "print(\"ok\", o.status)",
        ],
      },
    },
    {
      title: "Chặn chuyển sai khi nhiều request cùng lúc",
      points: [
        {
          t: "Đọc trạng thái, kiểm tra trong code, rồi ghi là **race**: hai request cùng thấy `paid`, một bên ship, một bên cancel.",
          why: "Kiểm tra và ghi là hai bước tách rời; giữa chúng request kia đã đổi trạng thái. Xem `conc-race-condition`.",
        },
        {
          t: "Đưa trạng thái nguồn vào điều kiện `UPDATE`; số dòng cập nhật bằng 0 nghĩa là trạng thái đã bị đổi.",
          why: "PostgreSQL trả `UPDATE count`, count 0 không phải lỗi (https://www.postgresql.org/docs/current/sql-update.html). Ở READ COMMITTED, bên ghi sau chờ bên trước commit rồi kiểm lại `WHERE` trên bản mới (https://www.postgresql.org/docs/current/transaction-iso.html).",
        },
      ],
      code: {
        lang: "sql",
        lines: [
          ["UPDATE orders SET status = 'shipped'", "Bảng chuyển `paid → shipped` viết thành điều kiện."],
          ["WHERE id = 42 AND status = 'paid';", "Trả `UPDATE 0` nếu request khác đã huỷ đơn: báo lỗi cho người gọi."],
        ],
      },
    },
    {
      title: "Bảng chuyển hay State pattern",
      table: {
        head: ["Cách", "Hợp khi", "Ví dụ"],
        rows: [
          {
            cells: ["Bảng chuyển (`dict`)", "Trạng thái chỉ khác nhau ở đường đi", "Đơn hàng, ticket hỗ trợ"],
            why: "Một bảng dữ liệu, dễ đọc, dễ test hết các cặp; thêm trạng thái là thêm dòng.",
          },
          {
            cells: ["State pattern", "Mỗi trạng thái xử lý method khác nhau", "Máy bán hàng, thang máy"],
            why: "Mỗi trạng thái là một class implement cùng interface, thay chuỗi `if` trong từng method. Xem `patterns-gof` và mô phỏng máy bán hàng.",
          },
        ],
      },
    },
  ],
  tips: [
    "Vẽ bảng chuyển trạng thái trước khi viết class; hỏi interviewer những đường nào được phép.",
    "Nói rõ chỗ chặn chuyển sai ở hai tầng: method `apply` trong code và điều kiện `UPDATE` trong DB.",
  ],
  cards: [
    [
      "State machine gồm những phần nào?",
      "Tập trạng thái hữu hạn, sự kiện, bảng chuyển (trạng thái, sự kiện) sang trạng thái mới; có thể thêm guard và effect.",
    ],
    [
      "Chặn chuyển trạng thái sai ở đâu?",
      "Một method duy nhất tra bảng chuyển; khi có đồng thời, thêm trạng thái nguồn vào điều kiện `UPDATE` và kiểm số dòng.",
    ],
    [
      "Khi nào dùng State pattern thay cho bảng `dict`?",
      "Khi mỗi trạng thái xử lý nhiều method khác nhau, như máy bán hàng; chỉ khác đường đi thì bảng là đủ.",
    ],
  ],
  related: ["vending"],
});
