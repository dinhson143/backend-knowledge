BK.topic({
  id: "aws-lambda",
  track: "cloud",
  section: "cloud-containers",
  title: "AWS Lambda & Serverless",
  goal: "Chọn Lambda khi hợp và xử lý đúng cold start, concurrency, timeout, retry",
  needs: ["aws-iam", "queue", "ecs-vs-eks"],
  tldr: {
    t: "**Lambda** chạy function theo event, mỗi request đồng thời một execution environment riêng. Ba giới hạn cần nắm: **cold start** khi tạo môi trường mới, concurrency chung cả region, **timeout** mỗi lần gọi.",
    why: "Môi trường được giữ lại để dùng tiếp; cold start chỉ xảy ra khi Lambda phải tạo môi trường mới (https://docs.aws.amazon.com/lambda/latest/dg/lambda-runtime-environment.html). Mặc định cả account có 1.000 concurrency mỗi region, chia chung cho mọi function (https://docs.aws.amazon.com/lambda/latest/dg/lambda-concurrency.html).",
  },
  story: {
    problem: "Job xử lý ảnh chạy vài lần mỗi giờ mà vẫn giữ một service chạy suốt ngày đêm, phải tự vá và scale.",
    idea: "Viết function, để nền tảng tạo môi trường theo số request đồng thời và co về 0 khi không có việc.",
    tradeoff: "Đổi lấy cold start, trần thời gian chạy, giới hạn concurrency và retry ngầm phải tự xử lý trùng.",
  },
  sections: [
    {
      title: "Vòng đời execution environment",
      flow: true,
      points: [
        {
          t: "**Init** — tải code, khởi động runtime và extension, chạy code ngoài handler.",
          why: "Init giới hạn 10 giây; quá hạn thì Lambda thử lại Init ở lần gọi đầu với timeout của function. Provisioned concurrency và SnapStart cho Init chạy lâu hơn (https://docs.aws.amazon.com/lambda/latest/dg/lambda-runtime-environment.html).",
        },
        {
          t: "**Invoke** — chạy handler cho một request, giới hạn bởi timeout của function.",
          why: "Timeout mặc định 3 giây, tối đa 1.800 giây (30 phút) (https://docs.aws.amazon.com/lambda/latest/dg/configuration-timeout.html). Crash hoặc timeout thì Lambda reset môi trường, lần sau phải Init lại.",
        },
        {
          t: "**Freeze và dùng lại** — xong request, môi trường đóng băng rồi nhận request kế (warm start).",
          why: "Biến toàn cục, kết nối DB, nội dung `/tmp` còn lại giữa các lần gọi. Process nền chưa xong cũng chạy tiếp khi môi trường được dùng lại, nên phải chờ chúng xong trước khi trả kết quả (https://docs.aws.amazon.com/lambda/latest/dg/lambda-runtime-environment.html).",
        },
        {
          t: "**Shutdown** — Lambda bỏ môi trường sau thời gian rảnh, và vài giờ một lần kể cả khi bận.",
          why: "Lambda thay môi trường định kỳ để cập nhật runtime, nên không được giả định môi trường sống mãi (https://docs.aws.amazon.com/lambda/latest/dg/lambda-runtime-environment.html). State cần giữ phải nằm ở DB hay cache ngoài.",
        },
      ],
    },
    {
      title: "Concurrency và scaling",
      table: {
        head: ["Khái niệm", "Nghĩa", "Cần nhớ"],
        rows: [
          {
            cells: ["Concurrency", "Số request đang chạy cùng lúc", "Bằng số request mỗi giây nhân thời gian chạy trung bình."],
            why: "100 request/giây, mỗi request 0,5 giây thì concurrency là 50 (https://docs.aws.amazon.com/lambda/latest/dg/lambda-concurrency.html). Function nhanh dưới 100 ms còn vướng trần request mỗi giây bằng 10 lần concurrency.",
          },
          {
            cells: ["Giới hạn account", "1.000 mặc định mỗi region, chung cho mọi function", "Hết thì request bị throttle."],
            why: "Xin tăng qua Service Quotas. Lambda luôn để lại 100 cho các function không đặt reserved concurrency (https://docs.aws.amazon.com/lambda/latest/dg/lambda-concurrency.html).",
          },
          {
            cells: ["Reserved concurrency", "Phần concurrency dành riêng cho một function", "Vừa là sàn vừa là trần; không tính thêm phí."],
            why: "Function khác không lấn được phần này, và function cũng không vượt được nó. Dùng để chặn một function nuốt hết concurrency hoặc làm sập DB phía sau (https://docs.aws.amazon.com/lambda/latest/dg/lambda-concurrency.html).",
          },
          {
            cells: ["Provisioned concurrency", "Số môi trường khởi tạo sẵn", "Bỏ cold start cho phần tải đó; tính thêm phí."],
            why: "Vượt số đã cấp thì phần dư dùng concurrency thường và lại có cold start. Không bật chung với SnapStart trên cùng một version (https://docs.aws.amazon.com/lambda/latest/dg/lambda-concurrency.html).",
          },
          {
            cells: ["Tốc độ scale", "1.000 môi trường mới mỗi 10 giây cho mỗi function", "Tải tăng đột ngột hơn mức này thì bị throttle."],
            why: "Đây là giới hạn theo từng function, nên các function scale độc lập với nhau (https://docs.aws.amazon.com/lambda/latest/dg/lambda-concurrency.html).",
          },
        ],
      },
    },
    {
      title: "Ba cách gọi function",
      table: {
        head: ["Cách gọi", "Ai retry", "Giới hạn và bẫy"],
        rows: [
          {
            cells: ["Đồng bộ (API Gateway, SDK)", "Bên gọi tự retry", "Payload 6 MB mỗi chiều; bên gọi có timeout riêng."],
            why: "Request và response đồng bộ tối đa 6 MB mỗi chiều (https://docs.aws.amazon.com/lambda/latest/dg/gettingstarted-limits.html). Service gọi đồng bộ có thể thôi chờ trước khi function hết timeout (https://docs.aws.amazon.com/lambda/latest/dg/configuration-timeout.html).",
          },
          {
            cells: ["Bất đồng bộ (S3, SNS, `Event`)", "Lambda retry thêm 2 lần", "Payload 1 MB; event có thể tới hai lần."],
            why: "Lỗi của function thì thử lại sau 1 rồi 2 phút; throttle thì xếp lại tới 6 giờ. Hết lượt thì event bị bỏ, nên cấu hình DLQ hoặc on-failure destination (https://docs.aws.amazon.com/lambda/latest/dg/invocation-async-error-handling.html).",
          },
          {
            cells: ["Event source mapping (SQS, Kinesis)", "Lambda poll và gọi lại theo batch", "At-least-once; một message lỗi làm cả batch chạy lại."],
            why: "Mặc định lỗi thì cả batch hiện lại sau visibility timeout. Bật `ReportBatchItemFailures` để chỉ trả lại message lỗi (https://docs.aws.amazon.com/lambda/latest/dg/services-sqs-errorhandling.html).",
          },
        ],
      },
    },
    {
      title: "Handler SQS trả lỗi từng message",
      intro: "Bắt lỗi từng message thay vì để cả batch fail; event source mapping phải bật `ReportBatchItemFailures`.",
      code: {
        lang: "python",
        lines: [
          "import json",
          "",
          ["SEEN = set()", "Chỉ để demo; production dùng ghi có điều kiện vào DynamoDB."],
          "",
          "",
          "def process(order):",
          "    if order[\"qty\"] <= 0:",
          "        raise ValueError(\"qty phải dương\")",
          ["    if order[\"id\"] in SEEN:", "Message có thể tới hai lần: bỏ qua bản trùng."],
          "        return",
          "    SEEN.add(order[\"id\"])",
          "",
          "",
          "def handler(event, context):",
          "    failures = []",
          "    for record in event[\"Records\"]:",
          "        try:",
          "            process(json.loads(record[\"body\"]))",
          ["        except Exception:", "Không ném ra ngoài: ném thì cả batch bị coi là lỗi."],
          "            failures.append({\"itemIdentifier\": record[\"messageId\"]})",
          ["    return {\"batchItemFailures\": failures}", "Danh sách rỗng nghĩa là cả batch thành công."],
        ],
      },
    },
    {
      title: "Bẫy hay gặp",
      points: [
        {
          t: "**Kết nối database** bùng theo concurrency; đặt kết nối ngoài handler và dùng **RDS Proxy**.",
          why: "Mỗi môi trường mở kết nối riêng, nên 500 môi trường là 500 kết nối. RDS Proxy giữ pool chung để function đạt concurrency cao mà không cạn kết nối DB (https://docs.aws.amazon.com/lambda/latest/dg/services-rds.html).",
        },
        {
          t: "**Visibility timeout của SQS** đặt ít nhất sáu lần timeout của function.",
          why: "Khoảng dư cho Lambda retry khi bị throttle. Timeout của function lớn hơn visibility timeout thì message hiện lại khi đang xử lý và chạy hai lần (https://docs.aws.amazon.com/lambda/latest/dg/services-sqs-configure.html).",
        },
        {
          t: "**Không giữ state theo request** trong biến toàn cục; chỉ cache thứ dùng chung như client SDK.",
          why: "Môi trường được dùng lại cho request khác, nên biến toàn cục rò dữ liệu từ lần gọi trước. Khởi tạo client ngoài handler thì lần gọi warm khỏi làm lại (https://docs.aws.amazon.com/lambda/latest/dg/lambda-runtime-environment.html).",
        },
        {
          t: "**Việc dài hơn 30 phút** không hợp một lần gọi Lambda; chia bước bằng workflow hoặc chạy trên container.",
          why: "Timeout tối đa của một lần gọi là 30 phút (https://docs.aws.amazon.com/lambda/latest/dg/gettingstarted-limits.html). Chia bước xem Durable Execution; chạy dài liên tục xem ECS chuyên sâu.",
        },
      ],
    },
  ],
  tips: [
    "Hỏi “Lambda hay container?” thì so hình dạng tải: việc ngắn, lẻ tẻ, đột biến hợp Lambda; tải đều, chạy dài hợp container.",
    {
      t: "Nhắc cold start thì kể luôn cách giảm: code init nhỏ, provisioned concurrency cho đường nóng, SnapStart nếu runtime hỗ trợ.",
      why: "Init gồm tải code, khởi động runtime và chạy code ngoài handler, nên package nhỏ và import ít làm cold start ngắn lại (https://docs.aws.amazon.com/lambda/latest/dg/lambda-runtime-environment.html).",
    },
  ],
  cards: [
    [
      "200 request/giây, mỗi request 0,25 giây. Concurrency là bao nhiêu?",
      "50, vì concurrency bằng request mỗi giây nhân thời gian chạy trung bình.",
    ],
    [
      "Reserved concurrency và provisioned concurrency khác nhau thế nào?",
      "Reserved giữ phần concurrency riêng và đặt trần, không khởi tạo sẵn. Provisioned khởi tạo sẵn môi trường để bỏ cold start.",
    ],
    [
      "Vì sao handler xử lý SQS phải idempotent?",
      "Event source mapping giao at-least-once; batch lỗi hoặc visibility timeout hết hạn làm message chạy lại.",
    ],
  ],
});
