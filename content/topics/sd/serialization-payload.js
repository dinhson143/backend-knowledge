BK.topic({
  id: "serialization-payload",
  track: "sd",
  section: "sd-core",
  title: "Serialization & kích thước payload",
  goal: "Chọn định dạng và cách nén, rồi ước lượng băng thông từ kích thước payload đo được",
  needs: ["api-design", "capacity-estimation"],
  tldr: {
    t: "Băng thông bằng QPS nhân **kích thước payload trên dây**. Định dạng (JSON, Protobuf, MessagePack) và **nén** (gzip, Brotli, zstd) quyết định con số đó, nên **đo payload thật**.",
    why: "Payload trên dây là byte sau khi serialize rồi nén theo `Content-Encoding` (https://www.rfc-editor.org/rfc/rfc9110#field.content-encoding). Cùng một object, JSON lặp lại tên field ở mọi bản ghi; Protobuf chỉ ghi số field (https://protobuf.dev/programming-guides/encoding/). Tỉ lệ nén phụ thuộc dữ liệu, nên số đoán có thể lệch nhiều lần.",
  },
  story: {
    problem: "Ước lượng 1 KB mỗi response, nhưng JSON thật nặng 6 KB nên băng thông và egress lệch sáu lần.",
    idea: "Serialize một payload mẫu, nén như production, đo byte, rồi mới nhân với QPS đỉnh.",
    tradeoff: "Định dạng nhị phân và nén mạnh giảm byte nhưng tốn CPU, cần schema và khó debug bằng mắt.",
  },
  diagrams: [
    {
      src: "content/svg/serialization-payload-bytes.svg",
      caption: "Bốn bước ước lượng băng thông chạy trên mẫu 100 sản phẩm: 6.225 byte JSON, còn 462–806 byte sau nén, nhân 10.000 response/s; dưới là số byte của MessagePack và Protobuf.",
      source: "https://protobuf.dev/programming-guides/encoding/",
    },
  ],
  sections: [
    {
      title: "Ước lượng băng thông từ payload",
      intro: "Mỗi bước dùng con số của bước trước; bỏ bước đo thì cả phép tính dựa trên đoán.",
      flow: true,
      points: [
        {
          t: "**Serialize một payload mẫu** bằng đúng định dạng production và đếm byte.",
          why: "Lấy response thật hoặc dựng mẫu có độ dài chuỗi, số phần tử mảng giống thật. Đếm byte UTF-8, không đếm ký tự: JSON giữa các hệ thống phải mã hoá UTF-8 (https://www.rfc-editor.org/rfc/rfc8259#section-8.1), nên chữ có dấu tốn hơn một byte.",
        },
        {
          t: "**Nén như production** với cùng thuật toán và mức nén, rồi đếm byte lần nữa.",
          why: "Client gửi `Accept-Encoding`, server chọn một coding và ghi vào `Content-Encoding` (https://www.rfc-editor.org/rfc/rfc9110#section-12.5.3). Dữ liệu lặp nhiều nén mạnh, dữ liệu ngẫu nhiên hay đã nén gần như không giảm, nên tỉ lệ phải đo trên mẫu thật.",
        },
        {
          t: "**Nhân với QPS đỉnh** của từng chiều: request vào và response ra tính riêng.",
          why: "Ví dụ: 10.000 response/s × 6 KB = 60 MB/s, tức khoảng 480 Mbit/s trước khi nén. Hai chiều có thể lệch nhau nhiều bậc, và chiều ra là chiều tính egress. Xem Back-of-the-envelope Estimation cho cách tính QPS đỉnh.",
        },
        {
          t: "**Chốt quyết định**: phân trang, bỏ field thừa, bật nén, hay đổi sang định dạng nhị phân.",
          why: "Bỏ field không dùng và phân trang giảm byte mà không bắt client đổi parser. Định dạng nhị phân đáng cân nhắc khi service gọi nhau với QPS rất cao và đã có schema chung.",
        },
      ],
    },
    {
      title: "Chọn định dạng",
      table: {
        head: ["Định dạng", "Mã hoá thế nào", "Cần schema", "Hợp khi"],
        rows: [
          {
            cells: ["JSON", "Văn bản UTF-8, lặp tên field ở mọi object", "Không", "API công khai, browser, debug bằng mắt"],
            why: "Mọi ngôn ngữ đọc được, nhưng số chỉ chắc chắn giữ đúng trong khoảng ±(2^53 − 1) vì nhiều parser dùng IEEE 754 double (https://www.rfc-editor.org/rfc/rfc8259#section-6). ID 64 bit nên gửi dạng chuỗi.",
          },
          {
            cells: ["Protobuf", "Nhị phân, khoá là số field, số nguyên dạng varint", "Có (`.proto`)", "gRPC, service nội bộ QPS cao"],
            why: "Tên field không nằm trên dây, chỉ có số field; varint dùng 1 tới 10 byte. Field 1 = 150 mã hoá còn 3 byte `08 96 01` (https://protobuf.dev/programming-guides/encoding/). Đổi lại phải có `.proto` mới đọc được.",
          },
          {
            cells: ["MessagePack", "Nhị phân, vẫn ghi tên field, số nhỏ vừa 1 byte", "Không", "Muốn gọn hơn JSON mà không quản lý schema"],
            why: "Map, chuỗi và số nguyên nhỏ có dạng \"fix\" chỉ tốn 1 byte đầu (https://github.com/msgpack/msgpack/blob/master/spec.md). Tính theo spec: `{\"compact\":true,\"schema\":0}` là 27 byte JSON, 18 byte MessagePack. Tên field vẫn lặp, nên lợi ít hơn Protobuf.",
          },
        ],
      },
    },
    {
      title: "Chọn cách nén HTTP",
      intro: "Mức nén cao cho payload nhỏ hơn nhưng nén lâu hơn (https://nodejs.org/api/zlib.html). Response động nén mỗi request nên dùng mức vừa; asset tĩnh nén một lần nên dùng mức cao.",
      table: {
        head: ["Content-Encoding", "Đặc điểm", "Dùng khi"],
        rows: [
          {
            cells: ["`gzip`", "DEFLATE, client và proxy nào cũng hỗ trợ", "Mặc định an toàn cho response động"],
            why: "gzip là LZ77 kèm CRC 32 bit; `deflate` là cùng thuật toán trong khung zlib (https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Content-Encoding).",
          },
          {
            cells: ["`br` (Brotli)", "Có từ điển tĩnh dựng sẵn, nén chữ tốt hơn gzip", "Asset tĩnh nén trước lúc build"],
            why: "RFC 7932 nói Brotli nén tốt hơn đáng kể so với chương trình gzip, và kèm từ điển tĩnh 122.784 byte gồm các chuỗi hay gặp (https://www.rfc-editor.org/rfc/rfc7932). Nén asset tĩnh một lần lúc build thì mức nén cao không tốn CPU ở mỗi request.",
          },
          {
            cells: ["`zstd`", "Nhiều mức nén, chỉnh được giữa tốc độ và tỉ lệ", "Client và server cùng hỗ trợ, cần nén nhanh"],
            why: "RFC 8878 đăng ký `zstd` làm content coding và khuyên encoder không tạo frame cần cửa sổ quá 8 MB, để decoder bên nhận không phải giữ nhiều RAM (https://www.rfc-editor.org/rfc/rfc8878). Kiểm tra client đích có gửi `zstd` trong `Accept-Encoding` không. Mức âm (`--fast`) nén nhanh hơn nhưng file lớn hơn, còn mức cao nén chặt hơn nhưng chậm hơn. Tốc độ giải nén gần như giữ nguyên ở mọi mức, nên khi tăng mức thì chủ yếu bên nén tốn thêm CPU, bên nhận gần như không bị ảnh hưởng (https://github.com/facebook/zstd).",
          },
          {
            cells: ["Không nén", "Gửi nguyên byte", "Ảnh, video, file zip đã nén sẵn"],
            why: "Nén lại dữ liệu đã nén như `.jpeg`, `.zip` thường không giảm mà còn có thể làm file lớn hơn (https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Content-Encoding).",
          },
        ],
      },
    },
    {
      title: "Định dạng file cho dữ liệu lớn",
      intro: "Lưu theo hàng thì ghi và đọc trọn bản ghi nhanh; lưu theo cột thì query chỉ đọc vài cột và nén tốt hơn.",
      table: {
        head: ["Định dạng", "Bố cục", "Hợp khi"],
        rows: [
          {
            cells: ["Avro", "Theo hàng, nhị phân, schema viết bằng JSON nằm ở đầu file", "Ghi từng bản ghi: event Kafka, log, dữ liệu vừa ingest"],
            why: "Bản ghi nhị phân không chứa tên field, nên reader phải có schema mới giải mã được. Object container file ghi schema một lần ở header, sau đó là các block bản ghi; codec bắt buộc hỗ trợ là `null` và `deflate`, còn snappy, zstandard là tuỳ chọn (https://avro.apache.org/docs/1.11.1/specification/).",
          },
          {
            cells: ["Parquet", "Theo cột, chia row group, mỗi cột nén riêng", "Data lake và query phân tích chỉ cần vài cột"],
            why: "Giá trị cùng cột nằm cạnh nhau nên giống nhau nhiều và nén tốt. Đổi lại, sửa một hàng phải ghi lại cả file, nên định dạng cột không hợp workload giao dịch. Codec hỗ trợ gồm SNAPPY, GZIP, BROTLI, ZSTD, LZ4_RAW (https://parquet.apache.org/docs/file-format/data-pages/compression/).",
          },
          {
            cells: ["ORC", "Theo cột, chia stripe, có min/max của mỗi cột", "Hệ sinh thái Hive; engine đích phải đọc được ORC"],
            why: "Stripe thường khoảng 200 MB và độc lập nhau. Index nhẹ lưu min/max từng cột cho mỗi nhóm 10.000 hàng, nên reader bỏ qua nhóm không thể khớp điều kiện lọc (https://orc.apache.org/specification/ORCv1/).",
          },
          {
            cells: ["Arrow", "Theo cột trong bộ nhớ, giống nhau ở mọi ngôn ngữ", "Chuyển dữ liệu giữa process hoặc ngôn ngữ không cần giải mã"],
            why: "Arrow là đặc tả bố cục bộ nhớ không phụ thuộc ngôn ngữ, đặt được ở vùng nhớ chia sẻ mà không phải sửa con trỏ. Bên nhận dựng lại mảng từ buffer mà không copy dữ liệu; chỉ metadata được serialize bằng Flatbuffers (https://arrow.apache.org/docs/format/Columnar.html).",
          },
        ],
      },
    },
    {
      title: "Chọn codec cho file lưu trữ",
      table: {
        head: ["Codec", "Đánh đổi", "Dùng khi"],
        rows: [
          {
            cells: ["Snappy", "Nén và giải nén rất nhanh, tỉ lệ nén thấp hơn zlib", "Dữ liệu được query thường xuyên, CPU quan trọng hơn dung lượng"],
            why: "Snappy chủ động bỏ tỉ lệ nén để lấy tốc độ: nhanh hơn zlib ở mức nhanh nhất khoảng một bậc, nhưng file lớn hơn 20% tới 100%. Với chữ thường, Snappy nén khoảng 1,5–1,7 lần, zlib khoảng 2,6–2,8 lần (https://github.com/google/snappy).",
          },
          {
            cells: ["gzip hoặc zstd mức cao", "File nhỏ hơn, tốn CPU hơn lúc nén", "Lưu trữ lâu dài, ít đọc, dung lượng quan trọng hơn CPU"],
            why: "Cả Avro, Parquet và ORC đều cho chọn codec riêng, nên một bảng có thể dùng Snappy cho dữ liệu nóng và codec nén mạnh cho dữ liệu cũ. Đo trên dữ liệu thật như với payload HTTP, vì tỉ lệ nén phụ thuộc mức lặp của dữ liệu.",
          },
        ],
      },
    },
    {
      title: "Đo payload và tỉ lệ nén (Node.js)",
      code: {
        lang: "js",
        lines: [
          "import zlib from \"node:zlib\";",
          "",
          ["const items = Array.from({ length: 100 }, (_, i) => ({", "Thay bằng response thật khi đo cho hệ thống của bạn."],
          "  id: 1000 + i,",
          "  name: `product-${i}`,",
          "  price: 199000 + i * 1000,",
          "  inStock: i % 3 !== 0,",
          "}));",
          ["const raw = Buffer.from(JSON.stringify(items));", "Đếm byte UTF-8, không đếm ký tự."],
          "",
          "console.log({",
          "  json: raw.length,",
          "  gzip: zlib.gzipSync(raw).length,",
          "  brotli: zlib.brotliCompressSync(raw).length,",
          ["  zstd: zlib.zstdCompressSync(raw).length,", "Có từ Node 23.8.0 và 22.15.0, đang Experimental."],
          "});",
          ["// { json: 6225, gzip: 806, brotli: 462, zstd: 505 } trên Node 24", "Mẫu lặp nhiều nên nén mạnh; dữ liệu thật có thể nén kém hơn nhiều."],
        ],
      },
    },
    {
      title: "Bẫy làm sai con số",
      points: [
        {
          t: "**Base64 làm payload thành 4/3**: nhúng file nhị phân vào JSON tốn hơn gửi riêng.",
          why: "Base64 biến mỗi nhóm 3 byte thành 4 ký tự (https://www.rfc-editor.org/rfc/rfc4648#section-4), nên payload thành khoảng 4/3. File lớn nên đi qua URL tải riêng, ví dụ presigned URL của blob store.",
        },
        {
          t: "**`int32` âm trong Protobuf tốn 10 byte**; số có thể âm thì dùng `sint32` hoặc `sint64`.",
          why: "`int32` mã hoá số âm bằng bù hai nên luôn dùng đủ 10 byte varint; `sint32` dùng ZigZag, đổi -1 thành 1, nên số âm nhỏ vẫn gọn (https://protobuf.dev/programming-guides/encoding/).",
        },
        {
          t: "**Field 1 tới 15 của Protobuf tốn 1 byte cho khoá**; dành chúng cho field gửi nhiều nhất.",
          why: "Số field từ 16 tới 2047 tốn 2 byte (https://protobuf.dev/programming-guides/proto3/). Số field đã phát hành thì không đổi được, nên chọn từ đầu.",
        },
        {
          t: "**Nén response có secret cùng input của user** mở đường cho tấn công BREACH.",
          why: "BREACH cần ba điều kiện: response nén HTTP, phản chiếu input của user, và chứa secret như CSRF token (https://www.breachattack.com/). Cách chặn: tách secret khỏi input, đổi hoặc mask secret mỗi request, hoặc tắt nén cho trang đó.",
        },
      ],
    },
  ],
  tips: [
    "Khi ước lượng băng thông, nói rõ kích thước payload **sau nén** và cách bạn có con số đó.",
    { t: "Hỏi \"vì sao gRPC nhanh hơn REST JSON\": nói về số byte trên dây (Protobuf không gửi tên field), đừng chỉ nói \"nhị phân\".", why: "Protobuf bỏ tên field và dùng varint nên ít byte hơn (https://protobuf.dev/programming-guides/encoding/). Một lợi thế khác của gRPC là HTTP/2 multiplex. Xem gRPC: deadline, status, retry." },
  ],
  cards: [
    ["10.000 response/s, mỗi response 6 KB JSON trước nén. Băng thông ra là bao nhiêu?", "60 MB/s, tức khoảng 480 Mbit/s trước nén. Nén trên mẫu thật rồi nhân lại để có con số trên dây."],
    ["Vì sao Protobuf nhỏ hơn JSON cho cùng object?", "Protobuf ghi số field thay vì tên field, và số nguyên nhỏ dạng varint chỉ 1 byte. JSON lặp tên field ở mọi object."],
    ["Khi nào không nên bật nén cho response?", "Khi body đã nén sẵn như ảnh hay zip, và khi response chứa secret cùng input của user mà không có biện pháp chống BREACH."],
  ],
});
