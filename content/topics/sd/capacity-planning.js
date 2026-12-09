BK.topic({
  id: "capacity-planning",
  track: "sd",
  section: "sd-core",
  title: "Capacity Planning & Headroom",
  goal: "Tính số instance cho peak theo N+2, đo capacity bằng tài nguyên và tránh bẫy autoscaling",
  needs: ["load-testing", "capacity-estimation"],
  tldr: {
    t: "**Capacity planning**: dự báo peak xa hơn thời gian chờ có thêm capacity, đổi peak thành số instance bằng load test, rồi chừa **N+2**. Autoscaling không thay được nó.",
    why: "N+2 nghĩa là N instance gánh được peak, có thể ở chế độ giảm chức năng, khi 2 instance lớn nhất đang vắng: một bảo trì theo kế hoạch, một hỏng bất ngờ (https://sre.google/sre-book/service-best-practices/).",
  },
  story: {
    problem: "Ngày khuyến mãi tải gấp ba, pod mới mất vài phút mới nhận traffic, cache lạnh và database không scale theo.",
    idea: "Dự báo peak, đo capacity mỗi instance bằng load test, chừa N+2 và headroom cho lúc chờ scale.",
    tradeoff: "Capacity dư tốn tiền lúc thấp điểm; dự báo sai vẫn cần load shedding đỡ.",
  },
  diagrams: [
    {
      src: "content/svg/capacity-planning-n-plus-2.svg",
      caption: "Ví dụ tính số instance: peak 1200 rps chia capacity 150 rps mỗi instance được 8, cộng 2 thành 10, rồi chừa headroom.",
      source: "https://sre.google/sre-book/service-best-practices/",
    },
  ],
  sections: [
    {
      title: "Từ dự báo tới số instance",
      intro: "Năm bước, lặp lại theo chu kỳ và trước mỗi đợt ra mắt lớn.",
      flow: true,
      points: [
        {
          t: "**Dự báo nhu cầu** — tách tăng trưởng tự nhiên (organic) và tăng đột biến do ra mắt, khuyến mãi (inorganic).",
          why: "Dự báo organic phải xa hơn lead time để có thêm capacity, nếu không thì biết thiếu khi đã muộn. Đối chiếu dự báo cũ với thực tế tới khi khớp ổn định (https://sre.google/sre-book/introduction/, https://sre.google/sre-book/service-best-practices/).",
        },
        {
          t: "**Đo capacity một instance** — load test tới điểm gãy, ghi tải tối đa mà p99 còn đạt SLO.",
          why: "Dùng load test thay vì kinh nghiệm cũ: cụm X máy chịu Y request ba tháng trước chưa chắc còn đúng sau nhiều thay đổi (https://sre.google/sre-book/service-best-practices/).",
        },
        {
          t: "**Tính N rồi cộng 2** — N = peak chia capacity mỗi đơn vị, làm tròn lên.",
          why: "Ví dụ của sách SRE: mỗi cluster gãy ở 5.000 QPS, peak 19.000 QPS thì N = 4 và cần khoảng 6 cluster cho N+2 (https://sre.google/sre-book/addressing-cascading-failures/).",
        },
        {
          t: "**Chừa headroom cho spike** — instance mới cần thời gian khởi động và làm nóng.",
          why: "Tạo instance mới không bao giờ tức thì; instance chậm khởi động thì cần capacity dư để đỡ khoảng trống đó. Càng xa ngưỡng CPU, càng đỡ được spike lớn (https://sre.google/workbook/managing-load/).",
        },
        {
          t: "**Đo lại sau thay đổi lớn** — release, đổi mix request hay đổi phần cứng làm capacity mỗi instance đổi theo.",
          why: "Chi phí mỗi request đổi theo client, giờ trong ngày và version phần mềm, nên tỉ lệ tài nguyên trên capacity trôi dần (https://sre.google/sre-book/handling-overload/).",
        },
      ],
    },
    {
      title: "N+2 kéo utilization xuống",
      intro: "Ví dụ của Google: service cần 100 rps, chịu được hai replica hỏng cùng lúc.",
      table: {
        head: ["Số replica", "Mỗi replica phải chịu", "Utilization tối đa lúc bình thường"],
        rows: [
          {
            cells: ["3 replica", "100 rps, vì có thể chỉ còn 1 replica", "Khoảng 33%"],
            why: "Tổng năng lực 3 × 100 = 300 rps cho tải 100 rps (https://static.googleusercontent.com/media/sre.google/en//static/pdf/login_winter20_10_torres.pdf).",
          },
          {
            cells: ["5 replica", "Khoảng 34 rps, vì còn ít nhất 3 replica", "Khoảng 59%"],
            why: "Tổng năng lực 5 × 34 = 170 rps cho tải 100 rps, chỉ tốn khoảng 56,6% so với cách 3 replica ở cùng mức N+2 (https://static.googleusercontent.com/media/sre.google/en//static/pdf/login_winter20_10_torres.pdf).",
          },
        ],
      },
    },
  ],
  table: {
    head: ["Bẫy autoscaling", "Hậu quả", "Cách phòng"],
    rows: [
      {
        cells: ["Scale theo CPU khi có bug đốt CPU", "Thêm instance mãi tới hết quota.", "Đặt min, max và kiểm quota đủ cho max."],
        why: "Bug đốt CPU mà không làm việc có ích vẫn đẩy CPU lên, nên autoscaler hiểu là thiếu capacity (https://sre.google/workbook/managing-load/).",
      },
      {
        cells: ["Phụ thuộc chậm làm request ứ lại", "Thêm instance càng dồn tải lên phụ thuộc.", "Phân tích phụ thuộc; database phải scale theo."],
        why: "Request chờ phụ thuộc làm app trông bận, autoscaler thêm instance, và instance mới gửi thêm tải vào chính phụ thuộc đang hồi phục (https://sre.google/workbook/managing-load/).",
      },
      {
        cells: ["Instance mới hoặc zombie bị tính vào trung bình", "Utilization trung bình thấp giả, scale không chạy.", "Scale theo capacity do load balancer thấy; có cool-down."],
        why: "Instance đang khởi động hoặc kẹt ở trạng thái không phục vụ kéo trung bình xuống. Load balancer bỏ qua instance không khoẻ khi tính (https://sre.google/workbook/managing-load/).",
      },
      {
        cells: ["Load shedding trả lỗi rẻ", "Load balancer thấy tải thấp, dồn thêm traffic vào.", "Tính request bị shed vào utilization."],
        why: "Request bị từ chối xử lý rất nhanh nên trông như thành công rẻ. Đặt ngưỡng shed cao hơn ngưỡng autoscale để scale chạy trước (https://sre.google/workbook/managing-load/).",
      },
      {
        cells: ["Không có cách tắt nhanh", "Autoscaler sai thì không ai dừng được.", "Có kill switch có tài liệu, scale tay được."],
        why: "Scale down nên thận trọng hơn scale up. Operator cần cách tắt autoscaling nhanh và rõ ràng (https://sre.google/workbook/managing-load/).",
      },
    ],
  },
  points: [
    {
      t: "**Đo capacity bằng tài nguyên, thường là CPU**, không bằng QPS.",
      why: "Request khác nhau tốn khác nhau và tỉ lệ đó đổi theo thời gian, nên một con số QPS nhanh chóng sai. Ở nền tảng có GC, thiếu bộ nhớ cũng hiện ra thành CPU tăng (https://sre.google/sre-book/handling-overload/).",
    },
    {
      t: "**Phân biệt latency cache và capacity cache** trước khi tính số instance.",
      why: "Latency cache: service vẫn chịu tải khi cache rỗng, chỉ chậm hơn. Capacity cache: cache rỗng thì service không chịu nổi tải, nên restart hay mất cache là sự cố capacity (https://sre.google/sre-book/addressing-cascading-failures/).",
    },
    {
      t: "**Instance mới chạy chậm** — cần làm nóng trước khi nhận đủ tải.",
      why: "Process mới còn khởi tạo, JIT và nạp class trễ, cache lạnh thì mọi request đều đắt. Tăng tải từ từ để cache kịp nóng (https://sre.google/sre-book/addressing-cascading-failures/).",
    },
    {
      t: "**Đo nhu cầu gần client** — backend quá tải che mất nhu cầu thật.",
      why: "Khi ra mắt Pokémon GO, nhu cầu thật cao hơn mức quan sát khoảng 200%, vì backend quá tải trả timeout. Load test tới 5 lần ước lượng lạc quan, traffic thật gần 50 lần (https://sre.google/workbook/managing-load/).",
    },
    {
      t: "**Tải ngày ra mắt không phải tải ổn định**; tính riêng cho đợt ra mắt.",
      why: "Ra mắt thường kéo nhiều traffic hơn, và cũng là lúc sản phẩm cần chạy tốt nhất (https://sre.google/sre-book/service-best-practices/).",
    },
    {
      t: "**Capacity đủ vẫn chưa an toàn**: vẫn cần load shedding và giảm chức năng khi quá tải.",
      why: "Sách SRE nói capacity planning giảm khả năng lỗi dây chuyền nhưng không đủ để bảo vệ service. Dự báo sai hay một cluster chết dồn tải vào phần còn lại (https://sre.google/sre-book/addressing-cascading-failures/).",
    },
  ],
  tips: [
    "Nói N+2 thì nói luôn cái giá: càng ít replica thì utilization tối đa lúc bình thường càng thấp.",
    "Nói autoscaling thì kèm giới hạn: độ trễ tạo instance, cache lạnh, database có scale theo không.",
  ],
  cards: [
    ["Peak 19.000 QPS, mỗi cluster gãy ở 5.000 QPS. Cần bao nhiêu cluster cho N+2?", "N = 4 (làm tròn lên 3,8), cộng 2 là 6 cluster."],
    ["N+2 chừa hai đơn vị cho việc gì?", "Một đơn vị bảo trì theo kế hoạch và một đơn vị hỏng bất ngờ xảy ra cùng lúc lúc peak."],
    ["Vì sao QPS là thước đo capacity kém?", "Chi phí mỗi request khác nhau và đổi theo client, giờ, version; đo bằng CPU ổn định hơn."],
  ],
  related: ["lb", "stampede"],
});
