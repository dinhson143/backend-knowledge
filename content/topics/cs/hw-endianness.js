BK.topic({
  id: "hw-endianness",
  track: "cs",
  section: "cs-arch",
  title: "Endianness & Byte Order",
  goal: "Đọc và ghi số nhị phân đúng thứ tự byte giữa CPU, file và mạng",
  needs: ["hw-numbers-float"],
  tldr: {
    t: "**Endianness** là thứ tự byte của một số nhiều byte: **big-endian** đặt byte cao trước, little-endian đặt byte thấp trước. Byte ghi ra file hay mạng theo thứ tự của format, không theo CPU.",
    why: "Trên i386, host byte order là byte thấp trước; network byte order dùng trên Internet là byte cao trước (https://man7.org/linux/man-pages/man3/byteorder.3.html). Cùng bốn byte, đọc nhầm thứ tự cho ra một số khác mà không có lỗi nào được báo.",
  },
  story: {
    problem: "Service ghi số nguyên ra file bằng thứ tự byte của máy; chương trình khác đọc theo thứ tự ngược và nhận số sai.",
    idea: "Mỗi format nhị phân chốt một thứ tự byte; code ghi và code đọc đều nói rõ thứ tự đó.",
    tradeoff: "Phải đổi thứ tự ở mọi chỗ đọc ghi; sót một chỗ thì dữ liệu sai lặng lẽ.",
  },
  diagrams: [
    {
      src: "content/svg/hw-endianness-byte-layout.svg",
      caption: "Big-endian đặt byte cao ở địa chỉ thấp nên so byte khớp thứ tự số, còn little-endian đặt byte thấp trước nên sắp key theo byte ra sai thứ tự.",
      source: "https://man7.org/linux/man-pages/man3/byteorder.3.html",
    },
  ],
  table: {
    head: ["Khía cạnh", "Big-endian", "Little-endian"],
    rows: [
      ["Số `0x01020304` trong 4 byte", "`01 02 03 04`", "`04 03 02 01`"],
      {
        cells: ["Gặp ở đâu", "Network byte order; `ByteBuffer` Java mặc định.", "Host byte order của i386; `fixed32` và `fixed64` của Protobuf."],
        why: "Network byte order là byte cao trước (https://man7.org/linux/man-pages/man3/byteorder.3.html). `ByteBuffer` mới tạo luôn là `BIG_ENDIAN` (https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/nio/ByteBuffer.html). Protobuf mã hoá `fixed32` thành 4 byte little-endian (https://protobuf.dev/programming-guides/encoding/).",
      },
      {
        cells: ["So hai key theo byte", "Khớp thứ tự số với số không âm cùng độ dài.", "Không khớp thứ tự số."],
        why: "Suy ra từ định nghĩa: big-endian đặt byte nặng nhất trước, nên so từng byte từ trái giống so số. Little-endian đặt byte nhẹ nhất trước, nên 256 (`00 01 ...`) đứng trước 1 (`01 00 ...`). Khối code bên dưới chạy thử điều này.",
      },
    ],
  },
  points: [
    {
      t: "**Network byte order** là big-endian; `htonl`, `htons` đổi host sang network, `ntohl`, `ntohs` đổi ngược lại.",
      why: "Hai hàm `hton*` đổi từ host byte order sang network byte order, hai hàm `ntoh*` đổi chiều ngược lại (https://man7.org/linux/man-pages/man3/byteorder.3.html). Code luôn gọi các hàm này thay vì tự đoán máy đang chạy là little hay big.",
    },
    {
      t: "**Python `struct`**: tiền tố `<`, `>`, `!` chốt thứ tự và kích thước chuẩn; không có tiền tố thì dùng `@`, theo máy.",
      why: "`!` là network byte order, luôn big-endian; ký tự đầu không thuộc nhóm tiền tố thì `@` được dùng, tức thứ tự, kích thước và alignment của máy (https://docs.python.org/3/library/struct.html). `sys.byteorder` cho biết máy đang chạy là `little` hay `big`.",
    },
    {
      t: "**Java `ByteBuffer`** mặc định big-endian; đọc format little-endian phải gọi `order(ByteOrder.LITTLE_ENDIAN)`.",
      why: "Thứ tự của `ByteBuffer` mới tạo luôn là `BIG_ENDIAN`; view buffer giữ thứ tự của buffer gốc tại lúc tạo view (https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/nio/ByteBuffer.html). Đổi thứ tự sau khi đã tạo view thì view không đổi theo.",
    },
    {
      t: "**Go `encoding/binary`** có `BigEndian`, `LittleEndian` và `NativeEndian`; code đọc ghi format chọn tường minh một trong hai cái đầu.",
      why: "Package này dịch giữa số và chuỗi byte, kèm mã hoá varint (https://pkg.go.dev/encoding/binary). `NativeEndian` theo máy đang chạy, nên byte ghi ra có thể khác giữa hai máy.",
    },
    {
      t: "**Varint** của Protobuf: mỗi byte có 7 bit dữ liệu và 1 bit nối tiếp; các nhóm 7 bit xếp little-endian, nên 150 thành `96 01`.",
      why: "Bit cao nhất của mỗi byte báo byte sau còn thuộc số này; 7 bit thấp là dữ liệu (https://protobuf.dev/programming-guides/encoding/). Số nhỏ tốn ít byte; `binary.MaxVarintLen64` của Go là 10 byte (https://pkg.go.dev/encoding/binary).",
    },
    {
      t: "**Không ghi struct thô**: byte của struct native mang theo thứ tự byte lẫn padding của máy ghi.",
      why: "Chế độ `@` lấy kích thước và alignment theo `sizeof` của C compiler và tự chèn padding giữa các field; chế độ `<`, `>`, `!` không chèn padding (https://docs.python.org/3/library/struct.html). Tài liệu ghi `calcsize('@llh0l')` ra 24 trên máy 64-bit nhưng 12 trên máy 32-bit.",
    },
  ],
  sections: [
    {
      title: "Ví dụ: thứ tự byte và thứ tự sắp xếp (Python 3.14)",
      code: {
        lang: "python",
        lines: [
          "import struct, sys",
          "",
          "n = 0x01020304",
          ["print(n.to_bytes(4, \"big\").hex(\" \"))", "01 02 03 04"],
          ["print(n.to_bytes(4, \"little\").hex(\" \"))", "04 03 02 01"],
          ["print(sys.byteorder)", "little trên máy chạy thử (x86-64)."],
          "",
          ["wire = struct.pack(\"!I\", n)", "! là network byte order, luôn big-endian."],
          "assert wire == bytes([1, 2, 3, 4])",
          ["assert struct.unpack(\"<I\", wire)[0] == 0x04030201", "Đọc nhầm thứ tự: ra số khác, không có lỗi."],
          "",
          "keys = [1, 256, 2]",
          "big = sorted(k.to_bytes(4, \"big\") for k in keys)",
          "little = sorted(k.to_bytes(4, \"little\") for k in keys)",
          ["print([int.from_bytes(b, \"big\") for b in big])", "[1, 2, 256]: so byte khớp thứ tự số."],
          ["print([int.from_bytes(b, \"little\") for b in little])", "[256, 1, 2]: so byte không khớp thứ tự số."],
        ],
      },
    },
  ],
  tips: [
    "Đọc file hay gói tin nhị phân: tìm trong spec dòng ghi thứ tự byte trước khi viết parser.",
    "Cần key sắp theo byte đúng thứ tự số: ghi số không âm cố định độ dài theo big-endian.",
  ],
  cards: [
    ["Vì sao code mạng gọi `htonl` và `ntohl`?", "Network byte order là big-endian, còn host như i386 là little-endian; đổi thứ tự để mọi máy đọc ra cùng một số."],
    ["Vì sao không ghi thẳng byte của struct ra mạng?", "Layout native mang thứ tự byte và padding của máy ghi; máy đọc có thể khác cả hai."],
    ["Vì sao key số nên ghi big-endian khi store sắp theo byte?", "Big-endian đặt byte nặng nhất trước nên so từng byte giống so số; little-endian làm 256 đứng trước 1."],
  ],
});
