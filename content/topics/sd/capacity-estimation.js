BK.topic({
  id: "capacity-estimation",
  track: "sd",
  section: "sd-framework",
  title: "Back-of-the-envelope Estimation",
  goal: "Tính QPS, dung lượng, số máy từ giả định và nói con số đó đổi thiết kế ra sao",
  needs: ["numbers"],
  tldr: {
    t: "**Capacity estimation** (ước lượng tải nhanh) là chuỗi: ghi giả định, đổi ra mỗi giây, nhân kích thước, chia cho năng lực một máy, cộng dự phòng. Chỉ tính khi con số **đổi thiết kế**.",
    why: "Hello Interview khuyên chỉ tính khi kết quả ảnh hưởng trực tiếp tới design, như chọn một instance hay phải shard (https://www.hellointerview.com/learn/system-design/in-a-hurry/delivery). Google SRE gọi cách làm này là non-abstract large system design: mọi hệ thống cuối cùng chạy trên máy, datacenter và mạng thật (https://sre.google/workbook/non-abstract-design/).",
  },
  story: {
    problem: "Ứng viên tính QPS, dung lượng năm phút rồi không dùng con số nào, hoặc vội shard khi một máy còn dư sức.",
    idea: "Đi theo một chuỗi bước cố định, làm tròn lên, và kết thúc bằng một câu: con số này buộc design làm gì.",
    tradeoff: "Kết quả chỉ đúng bậc độ lớn; giả định sai một bậc thì kết luận sai, nên phải nói giả định ra.",
  },
  diagrams: [
    {
      src: "content/svg/capacity-estimation-steps.svg",
      caption: "Bảy bước ước lượng chạy trên một ví dụ giả định: từ 10⁷ DAU ra 1.000 QPS, 3.000 QPS đỉnh, khoảng 110 TB sau một năm, và kết luận phải chia dữ liệu.",
      source: "https://sre.google/workbook/non-abstract-design/",
    },
  ],
  sections: [
    {
      title: "Bảy bước từ giả định tới số máy",
      intro: "Mỗi bước dùng kết quả của bước trước. Bước cuối quan trọng nhất: biến con số thành quyết định.",
      flow: true,
      points: [
        {
          t: "**Ghi giả định** — viết DAU, số hành động mỗi user, kích thước bản ghi, thời gian lưu lên bảng.",
          why: "Google SRE lưu ý giả định ban đầu quyết định mạnh kết quả, nhưng không cần hoàn hảo (https://sre.google/workbook/non-abstract-design/). Giả định viết ra thì interviewer sửa được ngay, thay vì phát hiện sai ở cuối.",
        },
        {
          t: "**Đổi ra mỗi giây** — QPS trung bình bằng tổng request mỗi ngày chia khoảng 10⁵ giây; tách đọc và ghi.",
          why: "Một ngày có 86.400 giây, làm tròn 10⁵ cho dễ nhân. Đọc và ghi thường lệch nhau nhiều bậc, và hai hướng có lời giải khác nhau: đọc nhiều thì cache, replica; ghi nhiều thì shard, queue.",
        },
        {
          t: "**Tính tải đỉnh** — nhân QPS trung bình với hệ số đỉnh lấy từ lịch sử; chưa có dữ liệu thì nêu giả định.",
          why: "Đỉnh phụ thuộc loại dịch vụ: dịch vụ công việc đỉnh đầu giờ sáng ngày thường, dịch vụ mạng xã hội đỉnh chiều muộn, ban đêm và cuối tuần (https://static.googleusercontent.com/media/sre.google/en//static/pdf/login_winter20_10_torres.pdf). Size theo trung bình thì sập đúng giờ đông nhất.",
        },
        {
          t: "**Nhân kích thước** — dung lượng bằng số bản ghi mỗi ngày nhân kích thước, số ngày lưu và số bản sao.",
          why: "Ví dụ của Google: 5 × 10⁵ query/s × 8,64 × 10⁴ s/ngày × 2 × 10³ byte ≈ 86,4 TB/ngày, làm tròn lên 100 TB. Họ làm tròn kích thước bản ghi lên 2 KB để không chạm giới hạn sớm (https://sre.google/workbook/non-abstract-design/).",
        },
        {
          t: "**Chia cho năng lực một máy** — số máy bằng tải đỉnh chia năng lực một máy ở utilization mục tiêu, không phải 100%.",
          why: "Google khuyên không chạy service ở 100% kể cả lúc đỉnh: có runtime bắt đầu GC liên tục trước khi CPU chạm 100%, và chạm 100% RAM là OOM (https://static.googleusercontent.com/media/sre.google/en//static/pdf/login_winter20_10_torres.pdf). Năng lực một máy lấy từ load test; lúc phỏng vấn thì dùng con số bậc độ lớn. Xem Numbers to Know.",
        },
        {
          t: "**Cộng dự phòng N+k** — đủ máy để khi k máy hoặc k region hỏng, phần còn lại vẫn gánh tải đỉnh.",
          why: "Dự phòng kéo utilization tối đa lúc bình thường xuống, nên ước lượng số máy phải tính cả nó. Xem Capacity Planning & Headroom.",
        },
        {
          t: "**Chốt quyết định** — nói con số buộc design làm gì: một Postgres đủ, phải shard ghi, hay cần cache.",
          why: "Con số không dẫn tới quyết định thì chỉ tốn thời gian (https://www.hellointerview.com/learn/system-design/in-a-hurry/delivery).",
        },
      ],
    },
    {
      title: "Little's Law: QPS chưa đủ, cần cả concurrency",
      points: [
        {
          t: "**L = λW** — số request đang xử lý bằng tốc độ request đến nhân thời gian mỗi request ở trong hệ.",
          why: "Đây là định lý của queueing theory, quen gọi là Little's Law, nói về các giá trị trung bình (https://doi.org/10.1287/opre.1110.0940). Nó cho số thread, connection, worker cần có.",
        },
        {
          t: "**2.000 req/s, mỗi request 50 ms** thì trung bình có 100 request đồng thời, cần ít nhất 100 slot xử lý.",
          why: "2.000 × 0,05 = 100. Slot có thể là thread, connection tới DB hay worker; thiếu slot thì request xếp hàng và latency tăng tiếp. Xem Queueing Theory: utilization & latency.",
        },
        {
          t: "**Latency tăng thì concurrency tăng theo**: cùng QPS, DB chậm từ 5 ms lên 500 ms thì cần gấp 100 lần connection.",
          why: "W tăng 100 lần nên L tăng 100 lần với cùng λ. Đó là lý do một dependency chậm làm cạn connection pool rồi kéo sập service gọi nó.",
        },
      ],
    },
    {
      title: "Bẫy hay gặp",
      points: [
        {
          t: "**Tính mọi thứ ngay đầu bài** — chỉ tính khi kết quả chọn giữa hai hướng design.",
          why: "Hello Interview khuyên bỏ qua phần tính toán đầu bài và chỉ làm khi nó ảnh hưởng design (https://www.hellointerview.com/learn/system-design/in-a-hurry/delivery).",
        },
        {
          t: "**Nhân số lẻ** — làm tròn lên bậc 10 và viết bằng ký hiệu khoa học.",
          why: "Google dùng ký hiệu khoa học để tránh lỗi khi nhân các đơn vị khác nhau, và làm tròn lên để không chạm giới hạn sớm (https://sre.google/workbook/non-abstract-design/).",
        },
        {
          t: "**Quên số bản sao** — dung lượng thật bằng dữ liệu nhân replication factor, cộng backup.",
          why: "Một bản ghi lưu ba replica chiếm gấp ba đĩa. Bỏ hệ số này thì ước lượng dung lượng thấp hơn thật cả lần.",
        },
      ],
    },
  ],
  tips: [
    "Mở phần ước lượng bằng câu: tôi tính để quyết định X; kết thúc bằng: nên design làm Y.",
    "Nói giả định trước khi nhân, để interviewer sửa giả định chứ không phải sửa phép tính.",
  ],
  cards: [
    ["1 tỉ request mỗi ngày là khoảng bao nhiêu QPS trung bình?", "Khoảng 10⁴ QPS, vì một ngày làm tròn 10⁵ giây; tải đỉnh còn cao hơn."],
    ["Little's Law nói gì và dùng để làm gì?", "L = λW: số request đồng thời bằng tốc độ đến nhân thời gian mỗi request ở trong hệ; dùng để size thread, connection pool."],
    ["Khi nào nên bỏ qua capacity estimation?", "Khi kết quả không đổi quyết định nào trong design."],
  ],
});
