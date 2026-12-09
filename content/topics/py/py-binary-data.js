// Khối code (D13) đã chạy bằng `python -I -X utf8` trên CPython 3.14.6 (Windows, x86-64), chỉ dùng stdlib; output lấy từ lần chạy đó.
// Ranh giới: str và encoding ở py-str-bytes; độ phức tạp slice ở py-builtin-types-complexity; socket và giới hạn kết nối ở net-sockets.
BK.topic({
  id: "py-binary-data",
  track: "py",
  section: "py-core",
  title: "bytes, struct & memoryview",
  goal: "Đóng gói và tách gói nhị phân bằng struct, đúng byte order, đọc socket không copy thừa",
  needs: ["py-str-bytes"],
  tldr: {
    t: "`bytes` bất biến, `bytearray` sửa được, `memoryview` cắt buffer **không copy**. `struct` đổi số thành byte theo format; mở đầu format bằng **`!`, `<` hoặc `>`** để cố định byte order.",
    why: "`memoryview` truy cập dữ liệu bên trong object hỗ trợ buffer protocol mà không copy (https://docs.python.org/3/library/stdtypes.html#memoryview). Không có tiền tố, `struct` dùng `@`: byte order, kích thước và căn lề theo máy build Python, có thêm pad byte (https://docs.python.org/3/library/struct.html).",
  },
  story: {
    problem: "Parser giao thức nhị phân cộng byte bằng tay, đọc sai endian trên máy khác và copy cả gói mỗi lần cắt.",
    idea: "Mô tả layout header bằng một format `struct`, đọc theo offset trên `memoryview`, đọc socket tới khi đủ số byte.",
    tradeoff: "`struct` chỉ tả layout cố định; phần dài thay đổi phải đọc độ dài trong header trước rồi mới cắt.",
  },
  diagrams: [
    {
      src: "content/svg/py-binary-data-packet.svg",
      caption: "Gói gồm header `!HBBI` 8 byte (magic, version, flags, độ dài) và payload 9 byte; bên nhận đọc lặp bằng `recv_into` tới đủ header, unpack ra độ dài, đọc đúng chừng đó byte rồi mới decode.",
      source: "https://docs.python.org/3/library/struct.html",
    },
  ],
  table: {
    head: ["Kiểu", "Sửa được", "Slice", "Dùng cho"],
    rows: [
      {
        cells: ["`bytes`", "Không.", "Tạo bản sao.", "Dữ liệu gửi đi, key dict, hằng số."],
        why: "Docs: `bytes` là dãy byte bất biến (https://docs.python.org/3/library/stdtypes.html#bytes-objects). Bất biến nên hash được và dùng làm key dict.",
      },
      {
        cells: ["`bytearray`", "Có, mỗi phần tử 0–255.", "Tạo bản sao.", "Buffer nhận dữ liệu, nối nhiều khúc."],
        why: "Docs khuyên nối nhiều `bytes` bằng `b\"\".join`, `io.BytesIO` hoặc `+=` trên `bytearray`, vì `bytearray` sửa tại chỗ và cấp dư bộ nhớ (https://docs.python.org/3/library/stdtypes.html#common-sequence-operations). `bytes +=` trong vòng lặp tạo object mới mỗi lần.",
      },
      {
        cells: ["`memoryview`", "Theo object gốc.", "Không copy, trỏ vào buffer gốc.", "Cắt gói lớn, `recv_into`, `cast`."],
        why: "Cắt `memoryview` một chiều cho ra view con trên cùng buffer (https://docs.python.org/3/library/stdtypes.html#memoryview). View trên `bytearray` ghi được, nên ghi qua view là sửa buffer gốc.",
      },
    ],
  },
  sections: [
    {
      title: "Tiền tố byte order của `struct`",
      table: {
        head: ["Tiền tố", "Byte order", "Kích thước, padding", "Dùng khi"],
        rows: [
          ["`@` (mặc định)", "Theo máy.", "Theo máy, có padding.", "Khớp struct C trên cùng máy."],
          ["`=`", "Theo máy.", "Chuẩn, không padding.", "Hiếm khi cần."],
          {
            cells: ["`<`", "Little-endian.", "Chuẩn, không padding.", "Định dạng file ghi little-endian."],
            why: "Kích thước chuẩn của `B`, `H`, `I`, `Q` là 1, 2, 4, 8 byte (https://docs.python.org/3/library/struct.html#format-characters). Thứ tự byte của CPU, file và mạng: xem Endianness & Byte Order.",
          },
          {
            cells: ["`>` hoặc `!`", "Big-endian.", "Chuẩn, không padding.", "Giao thức mạng."],
            why: "Docs: `!` là network byte order, luôn big-endian theo RFC 1700 (https://docs.python.org/3/library/struct.html#byte-order-size-and-alignment).",
          },
        ],
      },
    },
    {
      title: "Nhận một gói qua TCP",
      intro: "Bốn bước theo đúng số trong hình, khớp hàm `recv_exact` trong ví dụ dưới.",
      flow: true,
      points: [
        {
          t: "**Đọc đủ 8 byte header** bằng vòng `recv_into`.",
          why: "`recv` có thể trả ít byte hơn yêu cầu, nên phải gọi lại tới khi đủ (https://docs.python.org/3/howto/sockets.html). `recv_into(view[got:])` ghi thẳng vào buffer có sẵn; dùng `recv` rồi nối `bytes` thì mỗi lần tạo object mới.",
        },
        {
          t: "**Unpack header** lấy magic, version, flags và độ dài `n`.",
          why: "Tiền tố `!` cố định big-endian và bỏ padding, nên `!HBBI` luôn là 8 byte trên mọi máy (https://docs.python.org/3/library/struct.html#byte-order-size-and-alignment). Không có tiền tố thì `@` căn lề theo máy và kích thước có thể khác.",
        },
        {
          t: "**Đọc đúng `n` byte payload** bằng cùng vòng lặp.",
          why: "TCP không giữ ranh giới message, nên độ dài trong header là cách duy nhất biết gói kết thúc ở đâu. `recv` trả 0 byte nghĩa là bên kia đã đóng, nên vòng lặp ném lỗi thay vì chờ mãi (https://docs.python.org/3/howto/sockets.html).",
        },
        {
          t: "**Decode khi đã đủ payload**.",
          why: "Payload `\"xin chào\"` có chữ `à` 2 byte; decode trước khi đủ có thể cắt giữa ký tự và ném `UnicodeDecodeError`. Xem str, bytes & Encoding Errors.",
        },
      ],
    },
    {
      title: "Đóng gói header, cắt không copy, đọc đủ n byte",
      code: {
        lang: "python",
        lines: [
          "import socket, struct",
          "",
          ["HDR = struct.Struct(\"!HBBI\")", "magic, version, flags, độ dài payload; big-endian."],
          ["print(HDR.size)", "→ `8`."],
          "payload = \"xin chào\".encode()",
          "pkt = HDR.pack(0xCAFE, 1, 0b10, len(payload)) + payload",
          ["print(pkt[:HDR.size].hex(\" \"))", "→ `ca fe 01 02 00 00 00 09`."],
          "magic, ver, flags, n = HDR.unpack_from(pkt, 0)",
          ["print(hex(magic), ver, flags, n)", "→ `0xcafe 1 2 9`."],
          ["print(pkt[HDR.size:HDR.size + n].decode())", "→ `xin chào`."],
          "",
          ["print(struct.calcsize(\"@BI\"), struct.calcsize(\"<BI\"))", "→ `8 5`: `@` chèn 3 pad byte trước `I`."],
          ["print(int.from_bytes(b\"\\xff\\xfe\", \"big\", signed=True))", "→ `-2`."],
          "try:",
          "    struct.pack(\"!H\", 70_000)",
          "except struct.error as e:",
          ["    print(\"struct.error:\", e)", "→ `'H' format requires 0 <= number <= 65535`."],
          ["print([v for (v,) in struct.iter_unpack(\"<H\", struct.pack(\"<3H\", 10, 20, 30))])", "→ `[10, 20, 30]`."],
          "",
          "buf = bytearray(b\"hello world\")",
          "view = memoryview(buf)",
          ["part = view[6:]", "View con, không copy."],
          "part[0] = ord(\"W\")",
          ["print(buf)", "→ `bytearray(b'hello World')`: ghi qua view là sửa buffer gốc."],
          "try:",
          "    buf.extend(b\"!\")",
          "except BufferError as e:",
          ["    print(\"BufferError:\", e)", "→ `Existing exports of data: object cannot be re-sized`."],
          "part.release()",
          "view.release()",
          ["buf.extend(b\"!\")", "Hết view thì đổi kích thước được."],
          ["print(buf)", "→ `bytearray(b'hello World!')`."],
          "",
          "def recv_exact(sock: socket.socket, n: int) -> bytes:",
          "    buf = bytearray(n)",
          "    view = memoryview(buf)",
          "    got = 0",
          "    while got < n:",
          ["        k = sock.recv_into(view[got:], n - got)", "Ghi thẳng vào buffer, không tạo bytes mới."],
          "        if k == 0:",
          "            raise ConnectionError(\"bên kia đóng giữa chừng\")",
          "        got += k",
          "    return bytes(buf)",
          "",
          "a, b = socket.socketpair()",
          "with a, b:",
          "    a.sendall(pkt[:3])",
          ["    a.sendall(pkt[3:])", "Gửi hai lần: bên nhận không thấy ranh giới."],
          "    *_, n = HDR.unpack(recv_exact(b, HDR.size))",
          ["    print(recv_exact(b, n).decode())", "→ `xin chào`."],
        ],
      },
    },
  ],
  points: [
    {
      t: "**Số trước `s` là độ dài**: `10s` là một chuỗi 10 byte, còn `10c` là 10 ký tự riêng.",
      why: "Với các mã khác, số đứng trước là số lần lặp (https://docs.python.org/3/library/struct.html#format-characters). Khi pack, `s` cắt bớt hoặc đệm byte 0 cho đủ độ dài, nên chuỗi dài thay đổi phải gửi kèm độ dài.",
    },
    {
      t: "**Dùng `struct.Struct` cho format lặp lại**; nó biên dịch format một lần.",
      why: "Docs: tạo `Struct` một lần rồi gọi phương thức nhanh hơn hàm cấp module vì format chỉ biên dịch một lần (https://docs.python.org/3/library/struct.html#classes). Hàm cấp module có cache vài format gần nhất, nên script ít format không cần lo.",
    },
    {
      t: "**`unpack` đòi buffer đúng kích thước**; `unpack_from(buf, offset)` đọc header ở giữa gói mà không cần cắt.",
      why: "`unpack_from` chỉ cần phần từ `offset` trở đi dài ít nhất `calcsize(format)`; `iter_unpack` đọc lần lượt các bản ghi cùng kích thước (https://docs.python.org/3/library/struct.html#struct.unpack_from). Số ngoài dải của mã số nguyên ném `struct.error`.",
    },
    {
      t: "**Số nguyên lẻ kích thước dùng `int.to_bytes` và `int.from_bytes`**, với `byteorder` và `signed` ghi rõ.",
      why: "`byteorder` mặc định `\"big\"` từ 3.11; `signed=False` mà số âm, hoặc số không vừa `length` byte, thì ném `OverflowError` (https://docs.python.org/3/library/stdtypes.html#int.to_bytes).",
    },
    {
      t: "**`memoryview` giữ buffer**: `bytearray` không đổi kích thước được khi còn view; gọi `release()` hoặc dùng `with`.",
      why: "Docs: object bị giữ view có thể hạn chế thao tác, ví dụ `bytearray` tạm cấm đổi kích thước (https://docs.python.org/3/library/stdtypes.html#memoryview.release). Sau `release()`, mọi thao tác trên view ném `ValueError`.",
    },
    {
      t: "**TCP không giữ ranh giới message**: một `recv` có thể trả ít byte hơn; đọc lặp tới đủ độ dài khai trong header.",
      why: "HOWTO: `send` và `recv` làm việc với network buffer, trả số byte đã xử lý, và bạn phải gọi lại tới khi xong message (https://docs.python.org/3/howto/sockets.html). `recv` trả 0 byte nghĩa là bên kia đã đóng kết nối.",
    },
  ],
  tips: [
    { t: "Thiết kế giao thức nhị phân: header cố định có magic, version, độ dài, rồi payload; format `struct` bắt đầu bằng `!`.", why: "Magic giúp nhận gói lạ, version cho phép đổi layout, độ dài cho bên nhận biết phải đọc thêm bao nhiêu byte." },
  ],
  cards: [
    ["`struct.calcsize(\"BI\")` và `struct.calcsize(\"<BI\")` khác nhau thế nào?", "Không tiền tố là `@`: căn lề theo máy nên thường ra 8. `<` không padding nên ra 5."],
    ["Slice `bytes` và slice `memoryview` khác gì?", "Slice `bytes` copy ra object mới; slice `memoryview` cho view con trỏ vào cùng buffer, không copy."],
    ["Vì sao `sock.recv(8)` chưa chắc đủ header 8 byte?", "TCP là luồng byte, `recv` trả những gì đang có trong buffer. Phải đọc lặp tới đủ 8 byte."],
  ],
});
