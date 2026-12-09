BK.topic({
  id: "stability-antipatterns",
  track: "sd",
  section: "sd-core",
  title: "Antipattern làm sập hệ thống",
  goal: "Nhận ra sáu kiểu lỗi làm sập production và chọn cách phòng cho từng kiểu",
  needs: ["resilience"],
  tldr: {
    t: "Hệ thống sập hiếm khi vì một bug lớn, mà vì lỗi nhỏ **lan dây chuyền** qua điểm tích hợp, truy vấn không giới hạn hay rò rỉ tài nguyên.",
    why: "Nygard (Release It!) gom các lỗi lặp lại ở nhiều hệ thống thành danh sách, và coi điểm tích hợp là rủi ro ổn định số một (https://pragprog.com/titles/mnee2/release-it-second-edition/). Hệ thống chạy lâu dưới tải thật phơi ra những lỗi mà test ngắn không thấy.",
  },
  story: {
    problem: "Test sạch, nhưng sau ba tuần production chậm dần rồi treo vì log đầy ổ, cache phình và một query không có LIMIT.",
    idea: "Coi mỗi lời gọi ngoài, tập kết quả và tài nguyên sống lâu là điểm có thể hỏng, rồi đặt giới hạn.",
    tradeoff: "Giới hạn và dọn dẹp thêm việc, và ngưỡng chặt quá làm từ chối cả tải hợp lệ.",
  },
  diagrams: [
    {
      src: "content/svg/stability-antipatterns-cascade.svg",
      caption: "Một Payment API chậm làm thread của order service kẹt, rồi front-end kẹt theo, trong khi health check nông vẫn xanh; chữ xanh là cách chặn ở từng tầng.",
      source: "https://sre.google/sre-book/addressing-cascading-failures/",
    },
  ],
  table: {
    head: ["Antipattern", "Dấu hiệu", "Cách phòng"],
    rows: [
      {
        cells: ["Integration points", "Mọi lời gọi ra ngoài process đều có thể treo", "Timeout, circuit breaker, bulkhead"],
        why: "Nygard gọi đây là \"number-one killer\", kể cả lời gọi DB cũng treo được (https://media.pragprog.com/titles/mnee2/antipatterns.pdf). Phụ thuộc chậm giữ thread của bạn, pool cạn, rồi lỗi lan ngược lên (https://sre.google/sre-book/addressing-cascading-failures/).",
      },
      {
        cells: ["Unbounded result sets", "Query chạy tốt ở dev, chậm dần khi dữ liệu thật lớn", "LIMIT và phân trang cho mọi query"],
        why: "Test dùng dữ liệu nhỏ nên không lộ. ORM tải cả quan hệ càng dễ bùng nổ. Truyền tham số truy vấn qua ranh giới chứ không truyền cả tập kết quả.",
      },
      {
        cells: ["Slow responses", "Chậm còn nguy hơn lỗi hẳn", "Timeout theo cả cuộc gọi, fail fast"],
        why: "Lỗi hẳn trả về ngay và giải phóng thread, còn phản hồi chậm giữ thread suốt (https://media.pragprog.com/titles/mnee2/antipatterns.pdf). Timeout phải bao cả đọc dữ liệu, không chỉ bước kết nối.",
      },
      {
        cells: ["Blocked threads", "Process còn sống nhưng mọi thread đều đang chờ", "Timeout cho mọi lần chờ pool, khoá, I/O"],
        why: "Thread chờ connection pool, khoá hay socket mà không có hạn thì kẹt mãi. Health check nông có thể vẫn xanh trong khi không request nào được phục vụ.",
      },
      {
        cells: ["Self-denial attack", "Chính ta tạo đợt tải đột biến", "Báo trước, xếp hàng, rải thời điểm"],
        why: "Email khuyến mãi gửi cùng lúc làm cả nghìn người bấm link trong một phút. Marketing và kỹ thuật phải thống nhất lịch.",
      },
      {
        cells: ["Unbalanced capacities", "Tầng trước mạnh hơn tầng sau nhiều lần", "Giới hạn tầng trước theo tầng sau"],
        why: "Front-end có 100 thread gọi back-end chịu được 10 request đồng thời thì back-end luôn quá tải. Cần backpressure và load shedding.",
      },
    ],
  },
  sections: [
    {
      title: "Một integration point chậm lan thành sập",
      flow: true,
      points: [
        {
          t: "**Phụ thuộc chậm** — Payment API trả lời chậm chứ không lỗi hẳn.",
          why: "Đây là antipattern slow responses: lỗi hẳn trả thread về ngay, còn phản hồi chậm giữ thread suốt thời gian chờ, nên chậm nguy hơn chết (https://media.pragprog.com/titles/mnee2/antipatterns.pdf).",
        },
        {
          t: "**Thread kẹt, pool cạn** — order service chờ không timeout nên mọi thread đều đang chờ.",
          why: "Process vẫn sống nhưng không phục vụ được request nào. Timeout bao cả bước đọc dữ liệu và circuit breaker làm lời gọi thất bại nhanh, trả thread về pool.",
        },
        {
          t: "**Tầng trước kẹt theo** — front-end 100 thread dồn vào back-end chỉ chịu 10 request đồng thời.",
          why: "Phụ thuộc chậm giữ thread của bạn, pool cạn, rồi lỗi lan ngược lên (https://sre.google/sre-book/addressing-cascading-failures/). Giới hạn tầng trước theo sức tầng sau, và bulkhead tách pool theo đích để một đích chậm không ăn hết thread.",
        },
        {
          t: "**Không ai thấy** — health check nông vẫn xanh nên load balancer vẫn gửi người dùng vào.",
          why: "Health check chỉ hỏi process có sống không thì không thấy pool đã cạn. Load shedding từ chối sớm phần vượt sức để phần còn lại vẫn được phục vụ.",
        },
      ],
    },
  ],
  points: [
    {
      t: "**Fail fast** — từ chối ngay khi biết chắc không làm xong, trước khi tốn tài nguyên.",
      why: "Kiểm tham số, trạng thái phụ thuộc (breaker mở) và ngân sách thời gian còn lại ở đầu request. Từ chối sau 5 giây xử lý là phí cả thread, cả công của client.",
    },
    {
      t: "**Handshaking** — tầng sau báo được tầng trước biết mình còn nhận thêm không.",
      why: "HTTP thuần không có kênh báo \"tôi bận\", nên cần health check, `503` kèm `Retry-After` hoặc cửa sổ cấp phát. Không có kênh này thì chỉ còn timeout để phát hiện quá tải.",
    },
    {
      t: "**Steady state** — thiết kế để chạy vô hạn mà không cần người dọn tay.",
      why: "Mọi tài nguyên chỉ tăng cần một cơ chế giảm tương ứng. Việc dọn tay là toil và sẽ bị quên đúng vào đêm ổ đầy.",
    },
    {
      t: "**Test harness** — dựng một đối tác giả cố tình lỗi để kiểm tra phản ứng của mình.",
      why: "Mock thường chỉ trả đúng và nhanh. Harness thật phải mô phỏng kết nối nhận rồi im lặng, trả byte chậm từng giọt, đóng giữa chừng, trả dữ liệu rác. Kèm soak test nhiều ngày và query trên dữ liệu cỡ production để lộ rò rỉ và unbounded result set.",
    },
    {
      t: "**Decoupling middleware** — đặt queue giữa hai bên để không phụ thuộc đồng bộ.",
      why: "Bên gọi không chờ bên nhận, nên bên nhận chậm hay chết không giữ thread bên gọi. Cái giá: tính nhất quán eventual và thêm một thành phần phải vận hành.",
    },
  ],
  tips: [
    "Hỏi phỏng vấn \"hệ thống chạy 3 tuần rồi chậm dần\": nghĩ steady state, rò rỉ, dữ liệu phình trước.",
    "Với mỗi hộp trong sơ đồ, hỏi nó làm gì khi hộp bên cạnh chậm gấp 10 lần.",
  ],
  cards: [
    [
      "Vì sao phản hồi chậm nguy hơn lỗi hẳn?",
      "Lỗi hẳn trả về ngay, thread được giải phóng. Phản hồi chậm giữ thread, cạn pool và lan ngược lên các tầng trên.",
    ],
    [
      "Steady state là gì?",
      "Thiết kế để mọi tài nguyên chỉ tăng đều có cơ chế dọn tự động, để hệ thống chạy lâu mà không cần dọn tay.",
    ],
    [
      "Fail fast khác timeout ở đâu?",
      "Fail fast từ chối ngay khi đã biết chắc không xong. Timeout chỉ cắt sau khi đã chờ hết thời gian cho phép.",
    ],
  ],
  related: ["retry-storm", "stampede", "queue", "lb"],
});
